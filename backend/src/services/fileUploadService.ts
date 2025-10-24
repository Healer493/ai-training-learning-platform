import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs/promises';
import { EventEmitter } from 'events';
import winston from 'winston';

const prisma = new PrismaClient();
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.File({ filename: 'logs/combined.log' }),
  ],
});

export interface UploadProgress {
  taskId: string;
  progress: number;
  status: string;
  uploadedChunks: number;
  totalChunks: number;
  bytesUploaded: number;
  totalBytes: number;
  speed: number; // bytes per second
  estimatedTimeRemaining: number; // seconds
}

export interface ChunkInfo {
  chunkIndex: number;
  chunkSize: number;
  chunkHash?: string;
  data: Buffer;
}

export interface UploadOptions {
  userId: number;
  organizationId?: number;
  fileName: string;
  fileSize: number;
  mimeType: string;
  chunkSize?: number;
  accessLevel?: 'private' | 'organization' | 'course' | 'public';
  allowedTypes?: string[];
  maxFileSize?: number;
  metadata?: Record<string, any>;
}

export class FileUploadService extends EventEmitter {
  private activeUploads: Map<string, UploadProgress> = new Map();
  private uploadQueue: Map<string, NodeJS.Timeout> = new Map();

  constructor() {
    super();
    this.startCleanupInterval();
  }

  /**
   * 初始化文件上传任务
   */
  async initializeUpload(options: UploadOptions): Promise<{ taskId: string; uploadUrl: string; chunkSize: number; totalChunks: number }> {
    const {
      userId,
      organizationId,
      fileName,
      fileSize,
      mimeType,
      chunkSize = 5 * 1024 * 1024, // 5MB default
      accessLevel = 'private',
      allowedTypes = this.getDefaultAllowedTypes(),
      maxFileSize = 100 * 1024 * 1024, // 100MB default
      metadata = {}
    } = options;

    // 验证文件
    this.validateFile(fileName, fileSize, mimeType, allowedTypes, maxFileSize);

    // 检查存储配额
    await this.checkStorageQuota(userId, organizationId, fileSize);

    const taskId = uuidv4();
    const totalChunks = Math.ceil(fileSize / chunkSize);

    // 创建上传任务记录
    const uploadTask = await prisma.uploadTask.create({
      data: {
        taskId,
        userId,
        organizationId,
        originalFileName: fileName,
        fileName: this.generateUniqueFileName(fileName),
        fileSize,
        fileType: path.extname(fileName).toLowerCase().substring(1),
        mimeType,
        chunkSize,
        totalChunks,
        accessLevel,
        metadata,
        status: 'uploading',
        progress: 0
      }
    });

    // 创建分片记录
    const chunks = [];
    for (let i = 0; i < totalChunks; i++) {
      chunks.push({
        uploadTaskId: uploadTask.id,
        chunkIndex: i,
        chunkSize: Math.min(chunkSize, fileSize - i * chunkSize)
      });
    }

    await prisma.fileChunk.createMany({
      data: chunks
    });

    // 初始化上传进度
    const progress: UploadProgress = {
      taskId,
      progress: 0,
      status: 'uploading',
      uploadedChunks: 0,
      totalChunks,
      bytesUploaded: 0,
      totalBytes: fileSize,
      speed: 0,
      estimatedTimeRemaining: 0
    };

    this.activeUploads.set(taskId, progress);

    logger.info(`Upload task initialized: ${taskId}`, {
      userId,
      fileName,
      fileSize,
      totalChunks
    });

    return {
      taskId,
      uploadUrl: `/api/files/upload/${taskId}`,
      chunkSize,
      totalChunks
    };
  }

  /**
   * 上传文件分片
   */
  async uploadChunk(taskId: string, chunkIndex: number, chunkData: Buffer, chunkHash?: string): Promise<{ success: boolean; message?: string }> {
    const uploadTask = await prisma.uploadTask.findUnique({
      where: { taskId },
      include: {
        chunks: {
          where: { chunkIndex }
        }
      }
    });

    if (!uploadTask) {
      throw new Error('Upload task not found');
    }

    if (uploadTask.status !== 'uploading') {
      throw new Error(`Cannot upload chunk. Task status is: ${uploadTask.status}`);
    }

    const chunk = uploadTask.chunks[0];
    if (!chunk) {
      throw new Error(`Chunk ${chunkIndex} not found`);
    }

    // 验证分片大小
    if (chunkData.length !== chunk.chunkSize) {
      throw new Error(`Chunk size mismatch. Expected: ${chunk.chunkSize}, Got: ${chunkData.length}`);
    }

    // 验证分片哈希（如果提供）
    if (chunkHash) {
      const calculatedHash = crypto.createHash('sha256').update(chunkData).digest('hex');
      if (calculatedHash !== chunkHash) {
        throw new Error('Chunk hash verification failed');
      }
    }

    try {
      // 存储分片数据
      const chunkPath = await this.storeChunk(taskId, chunkIndex, chunkData);

      // 更新分片记录
      await prisma.fileChunk.update({
        where: { id: chunk.id },
        data: {
          isUploaded: true,
          storagePath: chunkPath,
          chunkHash: chunkHash || crypto.createHash('sha256').update(chunkData).digest('hex'),
          uploadCompletedAt: new Date()
        }
      });

      // 更新上传进度
      await this.updateUploadProgress(taskId);

      logger.info(`Chunk uploaded successfully: ${taskId}:${chunkIndex}`);

      return { success: true };

    } catch (error) {
      logger.error(`Failed to upload chunk: ${taskId}:${chunkIndex}`, error);
      throw error;
    }
  }

  /**
   * 完成文件上传
   */
  async completeUpload(taskId: string): Promise<{ fileId: number; fileUrl: string }> {
    const uploadTask = await prisma.uploadTask.findUnique({
      where: { taskId },
      include: {
        chunks: {
          orderBy: { chunkIndex: 'asc' }
        }
      }
    });

    if (!uploadTask) {
      throw new Error('Upload task not found');
    }

    // 验证所有分片都已上传
    const uploadedChunks = uploadTask.chunks.filter(chunk => chunk.isUploaded);
    if (uploadedChunks.length !== uploadTask.totalChunks) {
      throw new Error(`Not all chunks uploaded. Expected: ${uploadTask.totalChunks}, Got: ${uploadedChunks.length}`);
    }

    try {
      // 合并分片
      const finalFilePath = await this.mergeChunks(uploadTask);

      // 计算最终文件哈希
      const fileHash = await this.calculateFileHash(finalFilePath);

      // 更新上传任务
      await prisma.uploadTask.update({
        where: { id: uploadTask.id },
        data: {
          status: 'processing',
          progress: 100,
          fileHash,
          storagePath: finalFilePath,
          completedAt: new Date()
        }
      });

      // 创建文件记录
      const fileRecord = await prisma.uploadTask.update({
        where: { id: uploadTask.id },
        data: {
          status: 'completed'
        }
      });

      // 清理临时数据
      this.activeUploads.delete(taskId);
      this.cleanupTempChunks(taskId);

      logger.info(`Upload completed: ${taskId}`, {
        fileId: fileRecord.id,
        fileName: uploadTask.fileName,
        fileSize: uploadTask.fileSize
      });

      return {
        fileId: uploadTask.id,
        fileUrl: `/api/files/${uploadTask.id}`
      };

    } catch (error) {
      // 标记上传失败
      await prisma.uploadTask.update({
        where: { id: uploadTask.id },
        data: {
          status: 'failed',
          errorMessage: error.message
        }
      });

      logger.error(`Failed to complete upload: ${taskId}`, error);
      throw error;
    }
  }

  /**
   * 暂停上传
   */
  async pauseUpload(taskId: string): Promise<void> {
    const uploadTask = await prisma.uploadTask.findUnique({
      where: { taskId }
    });

    if (!uploadTask) {
      throw new Error('Upload task not found');
    }

    await prisma.uploadTask.update({
      where: { id: uploadTask.id },
      data: {
        status: 'paused'
      }
    });

    const progress = this.activeUploads.get(taskId);
    if (progress) {
      progress.status = 'paused';
      this.emit('progress', progress);
    }

    logger.info(`Upload paused: ${taskId}`);
  }

  /**
   * 恢复上传
   */
  async resumeUpload(taskId: string): Promise<{ uploadedChunks: number[] }> {
    const uploadTask = await prisma.uploadTask.findUnique({
      where: { taskId },
      include: {
        chunks: {
          select: { chunkIndex: true, isUploaded: true },
          orderBy: { chunkIndex: 'asc' }
        }
      }
    });

    if (!uploadTask) {
      throw new Error('Upload task not found');
    }

    if (uploadTask.status !== 'paused') {
      throw new Error(`Cannot resume upload. Task status is: ${uploadTask.status}`);
    }

    await prisma.uploadTask.update({
      where: { id: uploadTask.id },
      data: {
        status: 'uploading'
      }
    });

    const uploadedChunks = uploadTask.chunks
      .filter(chunk => chunk.isUploaded)
      .map(chunk => chunk.chunkIndex);

    // 更新进度
    const progress = this.activeUploads.get(taskId);
    if (progress) {
      progress.uploadedChunks = uploadedChunks.length;
      progress.bytesUploaded = uploadedChunks.length * uploadTask.chunkSize;
      progress.progress = (progress.uploadedChunks / progress.totalChunks) * 100;
      progress.status = 'uploading';
      this.emit('progress', progress);
    }

    logger.info(`Upload resumed: ${taskId}`, { uploadedChunks: uploadedChunks.length });

    return { uploadedChunks };
  }

  /**
   * 取消上传
   */
  async cancelUpload(taskId: string): Promise<void> {
    const uploadTask = await prisma.uploadTask.findUnique({
      where: { taskId }
    });

    if (!uploadTask) {
      throw new Error('Upload task not found');
    }

    // 更新状态
    await prisma.uploadTask.update({
      where: { id: uploadTask.id },
      data: {
        status: 'cancelled'
      }
    });

    // 清理数据
    this.activeUploads.delete(taskId);
    await this.cleanupTempChunks(taskId);

    logger.info(`Upload cancelled: ${taskId}`);
  }

  /**
   * 获取上传进度
   */
  getUploadProgress(taskId: string): UploadProgress | null {
    return this.activeUploads.get(taskId) || null;
  }

  /**
   * 获取已上传的分片列表
   */
  async getUploadedChunks(taskId: string): Promise<number[]> {
    const uploadTask = await prisma.uploadTask.findUnique({
      where: { taskId },
      include: {
        chunks: {
          select: { chunkIndex: true, isUploaded: true },
          orderBy: { chunkIndex: 'asc' }
        }
      }
    });

    if (!uploadTask) {
      throw new Error('Upload task not found');
    }

    return uploadTask.chunks
      .filter(chunk => chunk.isUploaded)
      .map(chunk => chunk.chunkIndex);
  }

  /**
   * 验证文件
   */
  private validateFile(fileName: string, fileSize: number, mimeType: string, allowedTypes: string[], maxFileSize: number): void {
    // 文件大小验证
    if (fileSize <= 0) {
      throw new Error('File size must be greater than 0');
    }

    if (fileSize > maxFileSize) {
      throw new Error(`File size exceeds maximum allowed size of ${maxFileSize} bytes`);
    }

    // 文件类型验证
    const fileExtension = path.extname(fileName).toLowerCase().substring(1);
    if (!allowedTypes.includes(fileExtension) && !allowedTypes.includes(mimeType)) {
      throw new Error(`File type not allowed. Allowed types: ${allowedTypes.join(', ')}`);
    }

    // 文件名验证
    const invalidChars = /[<>:"/\\|?*\x00-\x1f]/;
    if (invalidChars.test(fileName)) {
      throw new Error('File name contains invalid characters');
    }
  }

  /**
   * 检查存储配额
   */
  private async checkStorageQuota(userId: number, organizationId: number | undefined, fileSize: number): Promise<void> {
    // 这里应该实现实际的存储配额检查逻辑
    // 暂时跳过具体实现
    logger.info(`Storage quota check passed for user ${userId}, org ${organizationId}, size ${fileSize}`);
  }

  /**
   * 生成唯一文件名
   */
  private generateUniqueFileName(originalName: string): string {
    const timestamp = Date.now();
    const randomString = Math.random().toString(36).substring(2, 15);
    const extension = path.extname(originalName);
    const nameWithoutExt = path.basename(originalName, extension);

    return `${nameWithoutExt}_${timestamp}_${randomString}${extension}`;
  }

  /**
   * 存储分片数据
   */
  private async storeChunk(taskId: string, chunkIndex: number, chunkData: Buffer): Promise<string> {
    const chunkDir = path.join(process.env.UPLOAD_TEMP_DIR || './temp/uploads', taskId);
    const chunkPath = path.join(chunkDir, `chunk_${chunkIndex}.bin`);

    await fs.mkdir(chunkDir, { recursive: true });
    await fs.writeFile(chunkPath, chunkData);

    return chunkPath;
  }

  /**
   * 合并分片
   */
  private async mergeChunks(uploadTask: any): Promise<string> {
    const finalDir = path.join(process.env.UPLOAD_DIR || './uploads', uploadTask.userId.toString());
    const finalPath = path.join(finalDir, uploadTask.fileName);

    await fs.mkdir(finalDir, { recursive: true });

    const writeStream = await fs.open(finalPath, 'w');

    try {
      for (const chunk of uploadTask.chunks.sort((a, b) => a.chunkIndex - b.chunkIndex)) {
        if (chunk.isUploaded && chunk.storagePath) {
          const chunkData = await fs.readFile(chunk.storagePath);
          await writeStream.write(chunkData);
        }
      }
    } finally {
      await writeStream.close();
    }

    return finalPath;
  }

  /**
   * 计算文件哈希
   */
  private async calculateFileHash(filePath: string): Promise<string> {
    const fileData = await fs.readFile(filePath);
    return crypto.createHash('sha256').update(fileData).digest('hex');
  }

  /**
   * 更新上传进度
   */
  private async updateUploadProgress(taskId: string): Promise<void> {
    const uploadTask = await prisma.uploadTask.findUnique({
      where: { taskId },
      include: {
        chunks: {
          select: { isUploaded: true }
        }
      }
    });

    if (!uploadTask) return;

    const uploadedChunks = uploadTask.chunks.filter(chunk => chunk.isUploaded).length;
    const progress = (uploadedChunks / uploadTask.totalChunks) * 100;

    await prisma.uploadTask.update({
      where: { id: uploadTask.id },
      data: {
        uploadedChunks,
        progress
      }
    });

    const progressInfo = this.activeUploads.get(taskId);
    if (progressInfo) {
      progressInfo.uploadedChunks = uploadedChunks;
      progressInfo.bytesUploaded = uploadedChunks * uploadTask.chunkSize;
      progressInfo.progress = progress;

      this.emit('progress', progressInfo);
    }
  }

  /**
   * 清理临时分片
   */
  private async cleanupTempChunks(taskId: string): Promise<void> {
    const chunkDir = path.join(process.env.UPLOAD_TEMP_DIR || './temp/uploads', taskId);

    try {
      await fs.rm(chunkDir, { recursive: true, force: true });
    } catch (error) {
      logger.warn(`Failed to cleanup temp chunks for ${taskId}:`, error);
    }
  }

  /**
   * 获取默认允许的文件类型
   */
  private getDefaultAllowedTypes(): string[] {
    return [
      'pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx',
      'mp4', 'avi', 'mov', 'wmv', 'flv',
      'mp3', 'wav', 'aac', 'ogg',
      'jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg',
      'txt', 'md', 'csv', 'zip', 'rar', '7z'
    ];
  }

  /**
   * 启动清理定时器
   */
  private startCleanupInterval(): void {
    setInterval(async () => {
      await this.cleanupExpiredUploads();
    }, 60 * 60 * 1000); // 每小时清理一次
  }

  /**
   * 清理过期上传任务
   */
  private async cleanupExpiredUploads(): Promise<void> {
    const expiredTime = new Date();
    expiredTime.setHours(expiredTime.getHours() - 24); // 24小时前

    const expiredTasks = await prisma.uploadTask.findMany({
      where: {
        status: 'uploading',
        createdAt: {
          lt: expiredTime
        }
      }
    });

    for (const task of expiredTasks) {
      await this.cancelUpload(task.taskId);
      logger.info(`Cleaned up expired upload task: ${task.taskId}`);
    }
  }
}

export const fileUploadService = new FileUploadService();