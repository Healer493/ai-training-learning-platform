import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import winston from 'winston';
import { cloudStorageService } from './cloudStorageService';
import { fileValidationService } from './fileValidationService';

const prisma = new PrismaClient();

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'logs/file-management.log' }),
    new winston.transports.Console({ format: winston.format.simple() })
  ]
});

export interface FileVersionOptions {
  versionName?: string;
  versionDescription?: string;
  parentVersionId?: number;
  changeSummary?: string;
  metadata?: Record<string, any>;
  isDraft?: boolean;
}

export interface FileOperationResult {
  success: boolean;
  versionId?: number;
  fileId?: number;
  error?: string;
  metadata?: any;
}

export interface FileSearchOptions {
  query?: string;
  fileType?: string;
  tags?: string[];
  dateFrom?: Date;
  dateTo?: Date;
  sizeMin?: number;
  sizeMax?: number;
  userId?: number;
  organizationId?: number;
  status?: string;
  sortBy?: 'name' | 'size' | 'date' | 'type';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface FileStatistics {
  totalFiles: number;
  totalSize: number;
  fileTypeDistribution: Record<string, number>;
  uploadTrend: Array<{ date: string; count: number; size: number }>;
  storageUsage: {
    used: number;
    quota: number;
    percentage: number;
  };
  topUsers: Array<{ userId: number; fileCount: number; totalSize: number }>;
}

export class FileManagementService {
  /**
   * 创建文件版本
   */
  async createFileVersion(
    uploadTaskId: number,
    options: FileVersionOptions = {}
  ): Promise<FileOperationResult> {
    try {
      // 获取原始上传任务
      const uploadTask = await prisma.uploadTask.findUnique({
        where: { id: uploadTaskId },
        include: {
          versions: {
            where: { isCurrent: true }
          }
        }
      });

      if (!uploadTask) {
        return { success: false, error: 'Upload task not found' };
      }

      // 获取当前版本号
      const currentVersion = uploadTask.versions[0];
      const nextVersionNumber = currentVersion ? currentVersion.versionNumber + 1 : 1;

      // 计算文件哈希
      let fileHash: string;
      if (uploadTask.storageType === 'local') {
        const fileBuffer = await fs.readFile(uploadTask.storagePath!);
        fileHash = crypto.createHash('sha256').update(fileBuffer).digest('hex');
      } else {
        // 对于云存储文件，从上传任务获取哈希或重新计算
        fileHash = uploadTask.fileHash || '';
      }

      // 创建新版本记录
      const newVersion = await prisma.fileVersion.create({
        data: {
          uploadTaskId,
          versionNumber: nextVersionNumber,
          versionName: options.versionName || `v${nextVersionNumber}`,
          versionDescription: options.versionDescription,
          parentVersionId: options.parentVersionId,
          changeSummary: options.changeSummary,
          fileHash,
          metadata: options.metadata || {},
          status: options.isDraft ? 'draft' : 'active',
          isCurrent: true,
          createdBy: uploadTask.userId
        }
      });

      // 如果存在当前版本，将其标记为非当前版本
      if (currentVersion) {
        await prisma.fileVersion.update({
          where: { id: currentVersion.id },
          data: { isCurrent: false }
        });
      }

      logger.info('File version created', {
        uploadTaskId,
        versionId: newVersion.id,
        versionNumber: nextVersionNumber
      });

      return {
        success: true,
        versionId: newVersion.id,
        fileId: uploadTaskId,
        metadata: {
          versionNumber: nextVersionNumber,
          isCurrent: true
        }
      };

    } catch (error) {
      logger.error('Failed to create file version', {
        uploadTaskId,
        error: error.message
      });

      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 获取文件的所有版本
   */
  async getFileVersions(uploadTaskId: number): Promise<any[]> {
    try {
      const versions = await prisma.fileVersion.findMany({
        where: { uploadTaskId },
        include: {
          creator: {
            select: {
              id: true,
              email: true,
              profile: {
                select: {
                  displayName: true
                }
              }
            }
          }
        },
        orderBy: { versionNumber: 'desc' }
      });

      return versions;

    } catch (error) {
      logger.error('Failed to get file versions', {
        uploadTaskId,
        error: error.message
      });

      throw error;
    }
  }

  /**
   * 恢复到指定版本
   */
  async restoreFileVersion(
    uploadTaskId: number,
    versionId: number,
    userId: number
  ): Promise<FileOperationResult> {
    try {
      // 检查版本是否存在
      const targetVersion = await prisma.fileVersion.findUnique({
        where: { id: versionId }
      });

      if (!targetVersion || targetVersion.uploadTaskId !== uploadTaskId) {
        return { success: false, error: 'Version not found' };
      }

      // 获取当前版本
      const currentVersion = await prisma.fileVersion.findFirst({
        where: {
          uploadTaskId,
          isCurrent: true
        }
      });

      // 创建新版本（基于要恢复的版本）
      const restoreVersion = await prisma.fileVersion.create({
        data: {
          uploadTaskId,
          versionNumber: await this.getNextVersionNumber(uploadTaskId),
          versionName: `v${await this.getNextVersionNumber(uploadTaskId)} (restored from v${targetVersion.versionNumber})`,
          versionDescription: `Restored from version ${targetVersion.versionNumber}`,
          parentVersionId: targetVersion.id,
          changeSummary: `File restored to version ${targetVersion.versionNumber} by user ${userId}`,
          fileHash: targetVersion.fileHash,
          metadata: {
            ...targetVersion.metadata,
            restoredFrom: targetVersion.versionNumber,
            restoredBy: userId,
            restoredAt: new Date().toISOString()
          },
          isCurrent: true,
          createdBy: userId
        }
      });

      // 将当前版本标记为非当前版本
      if (currentVersion) {
        await prisma.fileVersion.update({
          where: { id: currentVersion.id },
          data: { isCurrent: false }
        });
      }

      logger.info('File version restored', {
        uploadTaskId,
        fromVersion: targetVersion.versionNumber,
        toVersion: restoreVersion.versionNumber,
        userId
      });

      return {
        success: true,
        versionId: restoreVersion.id,
        fileId: uploadTaskId,
        metadata: {
          restoredFrom: targetVersion.versionNumber,
          newVersion: restoreVersion.versionNumber
        }
      };

    } catch (error) {
      logger.error('Failed to restore file version', {
        uploadTaskId,
        versionId,
        error: error.message
      });

      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 删除文件版本
   */
  async deleteFileVersion(
    versionId: number,
    userId: number
  ): Promise<FileOperationResult> {
    try {
      const version = await prisma.fileVersion.findUnique({
        where: { id: versionId },
        include: {
          uploadTask: true
        }
      });

      if (!version) {
        return { success: false, error: 'Version not found' };
      }

      // 不允许删除当前版本
      if (version.isCurrent) {
        return { success: false, error: 'Cannot delete current version' };
      }

      // 检查权限
      if (version.uploadTask.userId !== userId) {
        return { success: false, error: 'Permission denied' };
      }

      // 删除版本记录
      await prisma.fileVersion.delete({
        where: { id: versionId }
      });

      logger.info('File version deleted', {
        versionId,
        uploadTaskId: version.uploadTaskId,
        versionNumber: version.versionNumber,
        userId
      });

      return {
        success: true,
        fileId: version.uploadTaskId
      };

    } catch (error) {
      logger.error('Failed to delete file version', {
        versionId,
        error: error.message
      });

      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 比较文件版本
   */
  async compareFileVersions(
    versionId1: number,
    versionId2: number
  ): Promise<any> {
    try {
      const [version1, version2] = await Promise.all([
        prisma.fileVersion.findUnique({
          where: { id: versionId1 },
          include: {
            uploadTask: true
          }
        }),
        prisma.fileVersion.findUnique({
          where: { id: versionId2 },
          include: {
            uploadTask: true
          }
        })
      ]);

      if (!version1 || !version2) {
        throw new Error('One or both versions not found');
      }

      if (version1.uploadTaskId !== version2.uploadTaskId) {
        throw new Error('Versions belong to different files');
      }

      const comparison = {
        version1: {
          id: version1.id,
          versionNumber: version1.versionNumber,
          versionName: version1.versionName,
          fileHash: version1.fileHash,
          createdAt: version1.createdAt,
          createdBy: version1.createdBy,
          metadata: version1.metadata
        },
        version2: {
          id: version2.id,
          versionNumber: version2.versionNumber,
          versionName: version2.versionName,
          fileHash: version2.fileHash,
          createdAt: version2.createdAt,
          createdBy: version2.createdBy,
          metadata: version2.metadata
        },
        differences: {
          hashChanged: version1.fileHash !== version2.fileHash,
          metadataChanged: JSON.stringify(version1.metadata) !== JSON.stringify(version2.metadata),
          sizeDifference: null, // Would need to calculate from file sizes
          timeDifference: version2.createdAt.getTime() - version1.createdAt.getTime()
        }
      };

      return comparison;

    } catch (error) {
      logger.error('Failed to compare file versions', {
        versionId1,
        versionId2,
        error: error.message
      });

      throw error;
    }
  }

  /**
   * 复制文件
   */
  async copyFile(
    uploadTaskId: number,
    targetUserId: number,
    options: {
      newFileName?: string;
      includeVersions?: boolean;
      targetOrganizationId?: number;
    } = {}
  ): Promise<FileOperationResult> {
    try {
      const originalTask = await prisma.uploadTask.findUnique({
        where: { id: uploadTaskId },
        include: {
          versions: true
        }
      });

      if (!originalTask) {
        return { success: false, error: 'Original file not found' };
      }

      // 检查权限
      if (originalTask.userId !== targetUserId) {
        return { success: false, error: 'Permission denied' };
      }

      // 创建新的上传任务记录
      const newTask = await prisma.uploadTask.create({
        data: {
          userId: targetUserId,
          organizationId: options.targetOrganizationId || originalTask.organizationId,
          originalFileName: options.newFileName || originalTask.originalFileName,
          fileName: this.generateUniqueFileName(options.newFileName || originalTask.originalFileName),
          fileSize: originalTask.fileSize,
          fileType: originalTask.fileType,
          mimeType: originalTask.mimeType,
          chunkSize: originalTask.chunkSize,
          totalChunks: originalTask.totalChunks,
          uploadedChunks: originalTask.uploadedChunks,
          status: 'completed',
          progress: 100,
          fileHash: originalTask.fileHash,
          storageType: originalTask.storageType,
          storagePath: originalTask.storagePath,
          storageBucket: originalTask.storageBucket,
          storageRegion: originalTask.storageRegion,
          accessLevel: originalTask.accessLevel,
          metadata: {
            ...originalTask.metadata,
            copiedFrom: originalTask.id,
            copiedAt: new Date().toISOString(),
            originalFileName: originalTask.originalFileName
          },
          tags: originalTask.tags,
          isScanned: originalTask.isScanned,
          scanResult: originalTask.scanResult,
          scanAt: originalTask.scanAt,
          completedAt: new Date()
        }
      });

      // 复制版本（如果需要）
      if (options.includeVersions && originalTask.versions.length > 0) {
        const versionCopies = originalTask.versions.map(version => ({
          uploadTaskId: newTask.id,
          versionNumber: version.versionNumber,
          versionName: version.versionName,
          versionDescription: version.versionDescription,
          parentVersionId: version.parentVersionId,
          changeSummary: version.changeSummary,
          fileHash: version.fileHash,
          metadata: {
            ...version.metadata,
            copiedFrom: version.id
          },
          isCurrent: version.isCurrent,
          status: version.status,
          createdBy: targetUserId
        }));

        await prisma.fileVersion.createMany({
          data: versionCopies
        });
      }

      logger.info('File copied successfully', {
        originalTaskId: uploadTaskId,
        newTaskId: newTask.id,
        targetUserId
      });

      return {
        success: true,
        fileId: newTask.id,
        metadata: {
          originalFileName: originalTask.originalFileName,
          newFileName: newTask.fileName,
          versionsCopied: options.includeVersions ? originalTask.versions.length : 0
        }
      };

    } catch (error) {
      logger.error('Failed to copy file', {
        uploadTaskId,
        targetUserId,
        error: error.message
      });

      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 移动文件
   */
  async moveFile(
    uploadTaskId: number,
    targetOrganizationId: number,
    userId: number
  ): Promise<FileOperationResult> {
    try {
      const uploadTask = await prisma.uploadTask.findUnique({
        where: { id: uploadTaskId }
      });

      if (!uploadTask) {
        return { success: false, error: 'File not found' };
      }

      // 检查权限
      if (uploadTask.userId !== userId) {
        return { success: false, error: 'Permission denied' };
      }

      // 更新组织ID
      const updatedTask = await prisma.uploadTask.update({
        where: { id: uploadTaskId },
        data: {
          organizationId: targetOrganizationId,
          metadata: {
            ...uploadTask.metadata,
            movedFrom: uploadTask.organizationId,
            movedTo: targetOrganizationId,
            movedAt: new Date().toISOString(),
            movedBy: userId
          }
        }
      });

      logger.info('File moved successfully', {
        uploadTaskId,
        fromOrganization: uploadTask.organizationId,
        toOrganization: targetOrganizationId,
        userId
      });

      return {
        success: true,
        fileId: updatedTask.id,
        metadata: {
          fromOrganization: uploadTask.organizationId,
          toOrganization: targetOrganizationId
        }
      };

    } catch (error) {
      logger.error('Failed to move file', {
        uploadTaskId,
        targetOrganizationId,
        error: error.message
      });

      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * 搜索文件
   */
  async searchFiles(options: FileSearchOptions): Promise<{
    files: any[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    try {
      const {
        query,
        fileType,
        tags,
        dateFrom,
        dateTo,
        sizeMin,
        sizeMax,
        userId,
        organizationId,
        status,
        sortBy = 'date',
        sortOrder = 'desc',
        page = 1,
        limit = 20
      } = options;

      const skip = (page - 1) * limit;

      // 构建查询条件
      const where: any = {};

      if (query) {
        where.OR = [
          { originalFileName: { contains: query, mode: 'insensitive' } },
          { fileName: { contains: query, mode: 'insensitive' } },
          { metadata: { path: [], string_contains: query } }
        ];
      }

      if (fileType) {
        where.fileType = fileType;
      }

      if (tags && tags.length > 0) {
        where.tags = { hasSome: tags };
      }

      if (dateFrom || dateTo) {
        where.createdAt = {};
        if (dateFrom) where.createdAt.gte = dateFrom;
        if (dateTo) where.createdAt.lte = dateTo;
      }

      if (sizeMin || sizeMax) {
        where.fileSize = {};
        if (sizeMin) where.fileSize.gte = sizeMin;
        if (sizeMax) where.fileSize.lte = sizeMax;
      }

      if (userId) {
        where.userId = userId;
      }

      if (organizationId) {
        where.organizationId = organizationId;
      }

      if (status) {
        where.status = status;
      }

      // 构建排序条件
      const orderBy: any = {};
      switch (sortBy) {
        case 'name':
          orderBy.originalFileName = sortOrder;
          break;
        case 'size':
          orderBy.fileSize = sortOrder;
          break;
        case 'type':
          orderBy.fileType = sortOrder;
          break;
        case 'date':
        default:
          orderBy.createdAt = sortOrder;
          break;
      }

      // 执行查询
      const [files, total] = await Promise.all([
        prisma.uploadTask.findMany({
          where,
          include: {
            versions: {
              where: { isCurrent: true },
              select: {
                versionNumber: true,
                versionName: true,
                createdAt: true
              }
            },
            _count: {
              select: {
                versions: true
              }
            }
          },
          orderBy,
          skip,
          take: limit
        }),
        prisma.uploadTask.count({ where })
      ]);

      const totalPages = Math.ceil(total / limit);

      return {
        files,
        total,
        page,
        limit,
        totalPages
      };

    } catch (error) {
      logger.error('Failed to search files', {
        options,
        error: error.message
      });

      throw error;
    }
  }

  /**
   * 获取文件统计信息
   */
  async getFileStatistics(
    organizationId?: number,
    userId?: number,
    dateFrom?: Date,
    dateTo?: Date
  ): Promise<FileStatistics> {
    try {
      const where: any = {};

      if (organizationId) {
        where.organizationId = organizationId;
      }

      if (userId) {
        where.userId = userId;
      }

      if (dateFrom || dateTo) {
        where.createdAt = {};
        if (dateFrom) where.createdAt.gte = dateFrom;
        if (dateTo) where.createdAt.lte = dateTo;
      }

      // 获取总文件数和大小
      const [totalFiles, totalSize] = await Promise.all([
        prisma.uploadTask.count({ where }),
        prisma.uploadTask.aggregate({
          where,
          _sum: {
            fileSize: true
          }
        })
      ]);

      // 获取文件类型分布
      const fileTypeDistribution = await prisma.uploadTask.groupBy({
        by: ['fileType'],
        where,
        _count: {
          fileType: true
        }
      });

      const typeDistribution: Record<string, number> = {};
      fileTypeDistribution.forEach(item => {
        typeDistribution[item.fileType] = item._count.fileType;
      });

      // 获取上传统计（最近30天）
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const uploadStats = await prisma.uploadTask.groupBy({
        by: ['createdAt'],
        where: {
          ...where,
          createdAt: {
            gte: thirtyDaysAgo
          }
        },
        _sum: {
          fileSize: true
        },
        _count: {
          id: true
        }
      });

      // 处理上传统计数据
      const uploadTrend = this.processUploadStats(uploadStats);

      // 获取存储配额信息
      const storageUsage = await this.getStorageUsage(organizationId, userId);

      // 获取活跃用户统计
      const topUsers = await this.getTopUsers(organizationId, dateFrom, dateTo);

      return {
        totalFiles,
        totalSize: totalSize._sum.fileSize || 0,
        fileTypeDistribution: typeDistribution,
        uploadTrend,
        storageUsage,
        topUsers
      };

    } catch (error) {
      logger.error('Failed to get file statistics', {
        organizationId,
        userId,
        error: error.message
      });

      throw error;
    }
  }

  /**
   * 获取下一个版本号
   */
  private async getNextVersionNumber(uploadTaskId: number): Promise<number> {
    const lastVersion = await prisma.fileVersion.findFirst({
      where: { uploadTaskId },
      orderBy: { versionNumber: 'desc' }
    });

    return lastVersion ? lastVersion.versionNumber + 1 : 1;
  }

  /**
   * 生成唯一文件名
   */
  private generateUniqueFileName(originalName: string): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 15);
    const ext = path.extname(originalName);
    const name = path.basename(originalName, ext);

    return `${name}_${timestamp}_${random}${ext}`;
  }

  /**
   * 处理上传统计数据
   */
  private processUploadStats(stats: any[]): Array<{ date: string; count: number; size: number }> {
    const groupedStats: Record<string, { count: number; size: number }> = {};

    stats.forEach(stat => {
      const date = stat.createdAt.toISOString().split('T')[0];
      if (!groupedStats[date]) {
        groupedStats[date] = { count: 0, size: 0 };
      }
      groupedStats[date].count += stat._count.id;
      groupedStats[date].size += stat._sum.fileSize || 0;
    });

    return Object.entries(groupedStats).map(([date, data]) => ({
      date,
      count: data.count,
      size: data.size
    })).sort((a, b) => a.date.localeCompare(b.date));
  }

  /**
   * 获取存储使用情况
   */
  private async getStorageUsage(organizationId?: number, userId?: number): Promise<{
    used: number;
    quota: number;
    percentage: number;
  }> {
    // 这里应该从实际存储配额表中获取数据
    // 暂时返回模拟数据
    const used = 0; // 从数据库计算实际使用量
    const quota = organizationId ? 10 * 1024 * 1024 * 1024 : 1024 * 1024 * 1024; // 10GB for org, 1GB for user
    const percentage = quota > 0 ? (used / quota) * 100 : 0;

    return { used, quota, percentage };
  }

  /**
   * 获取活跃用户统计
   */
  private async getTopUsers(
    organizationId?: number,
    dateFrom?: Date,
    dateTo?: Date
  ): Promise<Array<{ userId: number; fileCount: number; totalSize: number }>> {
    const where: any = {};

    if (organizationId) {
      where.organizationId = organizationId;
    }

    if (dateFrom || dateTo) {
      where.createdAt = {};
      if (dateFrom) where.createdAt.gte = dateFrom;
      if (dateTo) where.createdAt.lte = dateTo;
    }

    const userStats = await prisma.uploadTask.groupBy({
      by: ['userId'],
      where,
      _count: {
        id: true
      },
      _sum: {
        fileSize: true
      },
      orderBy: {
        _count: {
          id: 'desc'
        }
      },
      take: 10
    });

    return userStats.map(stat => ({
      userId: stat.userId,
      fileCount: stat._count.id,
      totalSize: stat._sum.fileSize || 0
    }));
  }

  /**
   * 清理孤立文件
   */
  async cleanupOrphanedFiles(): Promise<number> {
    try {
      // 查找没有对应上传任务的文件版本
      const orphanedVersions = await prisma.fileVersion.findMany({
        where: {
          uploadTask: {
            is: null
          }
        }
      });

      // 删除孤立版本
      await prisma.fileVersion.deleteMany({
        where: {
          id: {
            in: orphanedVersions.map(v => v.id)
          }
        }
      });

      logger.info('Cleaned up orphaned file versions', {
        count: orphanedVersions.length
      });

      return orphanedVersions.length;

    } catch (error) {
      logger.error('Failed to cleanup orphaned files', {
        error: error.message
      });

      throw error;
    }
  }
}

export const fileManagementService = new FileManagementService();