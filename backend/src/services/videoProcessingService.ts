import ffmpeg from 'fluent-ffmpeg';
import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import path from 'path';
import { EventEmitter } from 'events';
import winston from 'winston';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';

const execAsync = promisify(exec);
const prisma = new PrismaClient();

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'logs/video-processing.log' }),
    new winston.transports.Console({ format: winston.format.simple() })
  ]
});

export interface VideoProcessingOptions {
  compress?: boolean;
  resolution?: string; // '720p', '1080p', '480p'
  quality?: number; // 1-51 (lower is better)
  format?: string; // 'mp4', 'webm', 'avi'
  generateThumbnail?: boolean;
  generatePreview?: boolean;
  extractAudio?: boolean;
  watermark?: {
    text?: string;
    imagePath?: string;
    position?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right' | 'center';
    opacity?: number;
  };
  trim?: {
    startTime: number;
    endTime: number;
  };
}

export interface VideoMetadata {
  duration: number;
  size: number;
  bitrate: number;
  format: string;
  codec: string;
  width: number;
  height: number;
  fps: number;
  audioCodec?: string;
  audioBitrate?: number;
  sampleRate?: number;
  channels?: number;
}

export interface ProcessingProgress {
  taskId: string;
  progress: number;
  status: string;
  currentOperation: string;
  timeElapsed: number;
  estimatedTimeRemaining: number;
  currentFps?: number;
  bitrate?: number;
  size: number;
}

export interface ProcessingResult {
  success: boolean;
  outputPath?: string;
  thumbnailPath?: string;
  previewPath?: string;
  audioPath?: string;
  metadata: VideoMetadata;
  error?: string;
  processingTime: number;
}

export class VideoProcessingService extends EventEmitter {
  private activeTasks: Map<string, ProcessingProgress> = new Map();
  private readonly processingDir: string;
  private readonly outputDir: string;
  private readonly thumbnailDir: string;

  constructor() {
    super();
    this.processingDir = process.env.VIDEO_PROCESSING_DIR || './temp/video-processing';
    this.outputDir = process.env.VIDEO_OUTPUT_DIR || './uploads/videos';
    this.thumbnailDir = process.env.THUMBNAIL_DIR || './uploads/thumbnails';
    this.initializeDirectories();
  }

  /**
   * 初始化目录
   */
  private async initializeDirectories(): Promise<void> {
    try {
      await fs.mkdir(this.processingDir, { recursive: true });
      await fs.mkdir(this.outputDir, { recursive: true });
      await fs.mkdir(this.thumbnailDir, { recursive: true });
    } catch (error) {
      logger.error('Failed to initialize directories', { error: error.message });
    }
  }

  /**
   * 获取视频元数据
   */
  async getVideoMetadata(filePath: string): Promise<VideoMetadata> {
    return new Promise((resolve, reject) => {
      ffmpeg.ffprobe(filePath, (err, metadata) => {
        if (err) {
          logger.error('Failed to get video metadata', { filePath, error: err.message });
          return reject(err);
        }

        const videoStream = metadata.streams.find(s => s.codec_type === 'video');
        const audioStream = metadata.streams.find(s => s.codec_type === 'audio');

        const result: VideoMetadata = {
          duration: metadata.format.duration || 0,
          size: metadata.format.size || 0,
          bitrate: parseInt(metadata.format.bit_rate || '0'),
          format: metadata.format.format_name || 'unknown',
          codec: videoStream?.codec_name || 'unknown',
          width: videoStream?.width || 0,
          height: videoStream?.height || 0,
          fps: this.parseFps(videoStream?.r_frame_rate),
          audioCodec: audioStream?.codec_name,
          audioBitrate: parseInt(audioStream?.bit_rate || '0'),
          sampleRate: parseInt(audioStream?.sample_rate || '0'),
          channels: audioStream?.channels || 0
        };

        resolve(result);
      });
    });
  }

  /**
   * 处理视频
   */
  async processVideo(
    inputPath: string,
    uploadTaskId: number,
    options: VideoProcessingOptions = {}
  ): Promise<ProcessingResult> {
    const taskId = uuidv4();
    const startTime = Date.now();

    // 创建处理任务记录
    const processingTask = await prisma.fileProcessingTask.create({
      data: {
        taskId,
        uploadTaskId,
        processingType: 'video_processing',
        status: 'processing',
        progress: 0,
        inputFile: inputPath,
        processingParams: options
      }
    });

    // 初始化进度跟踪
    const progress: ProcessingProgress = {
      taskId,
      progress: 0,
      status: 'processing',
      currentOperation: 'initializing',
      timeElapsed: 0,
      estimatedTimeRemaining: 0,
      size: 0
    };

    this.activeTasks.set(taskId, progress);
    this.emit('progress', progress);

    try {
      // 获取原始视频信息
      const originalMetadata = await this.getVideoMetadata(inputPath);
      this.updateProgress(taskId, 5, 'analyzing_video', 'Analyzing original video');

      const result: ProcessingResult = {
        success: false,
        metadata: originalMetadata,
        processingTime: 0
      };

      // 生成输出文件名
      const outputFileName = this.generateOutputFileName(inputPath, options.format || 'mp4');
      const outputPath = path.join(this.outputDir, outputFileName);

      // 处理视频
      if (options.compress || options.resolution || options.quality || options.format || options.watermark || options.trim) {
        result.outputPath = await this.compressVideo(inputPath, outputPath, taskId, options);
      } else {
        // 如果不需要压缩，直接复制文件
        await fs.copyFile(inputPath, outputPath);
        result.outputPath = outputPath;
      }

      // 生成缩略图
      if (options.generateThumbnail !== false) {
        this.updateProgress(taskId, 80, 'generating_thumbnail', 'Generating thumbnail');
        result.thumbnailPath = await this.generateThumbnail(result.outputPath || inputPath, taskId);
      }

      // 生成预览
      if (options.generatePreview) {
        this.updateProgress(taskId, 85, 'generating_preview', 'Generating preview');
        result.previewPath = await this.generatePreview(result.outputPath || inputPath, taskId);
      }

      // 提取音频
      if (options.extractAudio) {
        this.updateProgress(taskId, 90, 'extracting_audio', 'Extracting audio');
        result.audioPath = await this.extractAudio(result.outputPath || inputPath, taskId);
      }

      // 获取处理后视频的元数据
      if (result.outputPath) {
        result.metadata = await this.getVideoMetadata(result.outputPath);
      }

      result.success = true;
      result.processingTime = Date.now() - startTime;

      // 更新数据库记录
      await prisma.fileProcessingTask.update({
        where: { id: processingTask.id },
        data: {
          status: 'completed',
          progress: 100,
          outputFile: [result.outputPath, result.thumbnailPath, result.previewPath, result.audioPath].filter(Boolean) as string[],
          resultMetadata: result.metadata,
          completedAt: new Date()
        }
      });

      this.updateProgress(taskId, 100, 'completed', 'Processing completed');
      this.activeTasks.delete(taskId);

      logger.info('Video processing completed', {
        taskId,
        inputPath,
        outputPath: result.outputPath,
        processingTime: result.processingTime
      });

      return result;

    } catch (error) {
      logger.error('Video processing failed', {
        taskId,
        inputPath,
        error: error.message
      });

      // 更新数据库记录为失败状态
      await prisma.fileProcessingTask.update({
        where: { id: processingTask.id },
        data: {
          status: 'failed',
          errorMessage: error.message,
          completedAt: new Date()
        }
      });

      this.updateProgress(taskId, 0, 'failed', `Processing failed: ${error.message}`);
      this.activeTasks.delete(taskId);

      return {
        success: false,
        metadata: {} as VideoMetadata,
        error: error.message,
        processingTime: Date.now() - startTime
      };
    }
  }

  /**
   * 压缩视频
   */
  private async compressVideo(
    inputPath: string,
    outputPath: string,
    taskId: string,
    options: VideoProcessingOptions
  ): Promise<string> {
    return new Promise((resolve, reject) => {
      let command = ffmpeg(inputPath);

      // 设置分辨率
      if (options.resolution) {
        const resolutionMap: Record<string, string> = {
          '720p': '1280x720',
          '1080p': '1920x1080',
          '480p': '854x480',
          '360p': '640x360'
        };
        const resolution = resolutionMap[options.resolution];
        if (resolution) {
          command = command.size(resolution);
        }
      }

      // 设置质量
      if (options.quality) {
        command = command.videoCodec('libx264').crf(options.quality);
      }

      // 设置格式
      if (options.format) {
        command = command.format(options.format);
      }

      // 添加水印
      if (options.watermark) {
        if (options.watermark.text) {
          command = command.videoFilters(
            `drawtext=text='${options.watermark.text}':` +
            `fontcolor=white@${options.watermark.opacity || 0.5}:` +
            `fontsize=24:` +
            `x=${this.getWatermarkPosition(options.watermark.position || 'bottom-right')}:` +
            `y=${this.getWatermarkPosition(options.watermark.position || 'bottom-right', true)}`
          );
        } else if (options.watermark.imagePath) {
          command = command.input(options.watermark.imagePath)
            .complexFilter([
              `[0:v][1:v] overlay=${this.getWatermarkOverlayPosition(options.watermark.position || 'bottom-right')}`
            ]);
        }
      }

      // 裁剪视频
      if (options.trim) {
        command = command
          .seekInput(options.trim.startTime)
          .duration(options.trim.endTime - options.trim.startTime);
      }

      // 监听进度
      command.on('progress', (progress) => {
        const percent = Math.round(progress.percent || 0);
        this.updateProgress(taskId, 20 + Math.floor(percent * 0.6), 'compressing', `Compressing video: ${percent}%`);
      });

      command.on('end', () => {
        resolve(outputPath);
      });

      command.on('error', (err) => {
        logger.error('Video compression failed', { inputPath, outputPath, error: err.message });
        reject(err);
      });

      // 开始处理
      command.save(outputPath);
    });
  }

  /**
   * 生成缩略图
   */
  private async generateThumbnail(inputPath: string, taskId: string): Promise<string> {
    const thumbnailPath = path.join(this.thumbnailDir, `${path.basename(inputPath, path.extname(inputPath))}_thumb.jpg`);

    return new Promise((resolve, reject) => {
      ffmpeg(inputPath)
        .screenshots({
          timestamps: ['10%'], // 在视频10%的位置截取
          filename: path.basename(thumbnailPath),
          folder: path.dirname(thumbnailPath),
          size: '320x240'
        })
        .on('end', () => {
          resolve(thumbnailPath);
        })
        .on('error', (err) => {
          logger.error('Thumbnail generation failed', { inputPath, error: err.message });
          reject(err);
        });
    });
  }

  /**
   * 生成预览视频
   */
  private async generatePreview(inputPath: string, taskId: string): Promise<string> {
    const previewPath = path.join(this.outputDir, 'previews', `${path.basename(inputPath, path.extname(inputPath))}_preview.mp4`);

    await fs.mkdir(path.dirname(previewPath), { recursive: true });

    return new Promise((resolve, reject) => {
      ffmpeg(inputPath)
        .seekInput(10) // 从第10秒开始
        .duration(30) // 30秒预览
        .videoCodec('libx264')
        .audioCodec('aac')
        .size('640x360')
        .videoBitrate('500k')
        .audioBitrate('64k')
        .format('mp4')
        .on('end', () => {
          resolve(previewPath);
        })
        .on('error', (err) => {
          logger.error('Preview generation failed', { inputPath, error: err.message });
          reject(err);
        })
        .save(previewPath);
    });
  }

  /**
   * 提取音频
   */
  private async extractAudio(inputPath: string, taskId: string): Promise<string> {
    const audioPath = path.join(this.outputDir, 'audio', `${path.basename(inputPath, path.extname(inputPath))}.mp3`);

    await fs.mkdir(path.dirname(audioPath), { recursive: true });

    return new Promise((resolve, reject) => {
      ffmpeg(inputPath)
        .noVideo()
        .audioCodec('mp3')
        .audioBitrate('128k')
        .format('mp3')
        .on('end', () => {
          resolve(audioPath);
        })
        .on('error', (err) => {
          logger.error('Audio extraction failed', { inputPath, error: err.message });
          reject(err);
        })
        .save(audioPath);
    });
  }

  /**
   * 批量处理视频
   */
  async batchProcessVideos(
    videos: Array<{ inputPath: string; uploadTaskId: number; options?: VideoProcessingOptions }>
  ): Promise<ProcessingResult[]> {
    const results: ProcessingResult[] = [];
    const maxConcurrent = 3; // 限制并发处理数量

    for (let i = 0; i < videos.length; i += maxConcurrent) {
      const batch = videos.slice(i, i + maxConcurrent);
      const promises = batch.map(video =>
        this.processVideo(video.inputPath, video.uploadTaskId, video.options)
      );

      const batchResults = await Promise.allSettled(promises);

      batchResults.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          results.push({
            success: false,
            metadata: {} as VideoMetadata,
            error: result.reason?.message || 'Unknown error',
            processingTime: 0
          });
        }
      });
    }

    return results;
  }

  /**
   * 获取处理进度
   */
  getProcessingProgress(taskId: string): ProcessingProgress | null {
    return this.activeTasks.get(taskId) || null;
  }

  /**
   * 取消处理任务
   */
  async cancelProcessing(taskId: string): Promise<void> {
    const progress = this.activeTasks.get(taskId);
    if (progress) {
      progress.status = 'cancelled';
      this.emit('progress', progress);
      this.activeTasks.delete(taskId);

      // 更新数据库
      await prisma.fileProcessingTask.updateMany({
        where: { taskId },
        data: {
          status: 'failed',
          errorMessage: 'Processing cancelled'
        }
      });

      logger.info('Video processing cancelled', { taskId });
    }
  }

  /**
   * 清理临时文件
   */
  async cleanupTempFiles(): Promise<void> {
    try {
      const files = await fs.readdir(this.processingDir);
      const now = Date.now();
      const maxAge = 24 * 60 * 60 * 1000; // 24小时

      for (const file of files) {
        const filePath = path.join(this.processingDir, file);
        const stats = await fs.stat(filePath);

        if (now - stats.mtime.getTime() > maxAge) {
          await fs.rm(filePath, { recursive: true, force: true });
          logger.info('Cleaned up temp file', { filePath });
        }
      }
    } catch (error) {
      logger.error('Failed to cleanup temp files', { error: error.message });
    }
  }

  /**
   * 更新进度
   */
  private updateProgress(taskId: string, progress: number, operation: string, description: string): void {
    const taskProgress = this.activeTasks.get(taskId);
    if (taskProgress) {
      taskProgress.progress = progress;
      taskProgress.currentOperation = operation;
      taskProgress.timeElapsed = Date.now() - (taskProgress.timeElapsed || Date.now());

      if (progress > 0) {
        taskProgress.estimatedTimeRemaining = Math.round(
          (taskProgress.timeElapsed / progress) * (100 - progress) / 1000
        );
      }

      this.emit('progress', taskProgress);
    }
  }

  /**
   * 生成输出文件名
   */
  private generateOutputFileName(inputPath: string, format: string): string {
    const basename = path.basename(inputPath, path.extname(inputPath));
    const timestamp = Date.now();
    return `${basename}_processed_${timestamp}.${format}`;
  }

  /**
   * 解析帧率
   */
  private parseFps(frameRate?: string): number {
    if (!frameRate) return 0;

    const parts = frameRate.split('/');
    if (parts.length === 2) {
      const numerator = parseInt(parts[0]);
      const denominator = parseInt(parts[1]);
      return denominator > 0 ? numerator / denominator : 0;
    }

    return parseFloat(frameRate) || 0;
  }

  /**
   * 获取水印位置
   */
  private getWatermarkPosition(position: string, isY: boolean = false): string {
    const positions: Record<string, { x: string; y: string }> = {
      'top-left': { x: '10', y: '10' },
      'top-right': { x: 'w-tw-10', y: '10' },
      'bottom-left': { x: '10', y: 'h-th-10' },
      'bottom-right': { x: 'w-tw-10', y: 'h-th-10' },
      'center': { x: '(w-tw)/2', y: '(h-th)/2' }
    };

    return positions[position]?.[isY ? 'y' : 'x'] || positions['bottom-right'][isY ? 'y' : 'x'];
  }

  /**
   * 获取水印叠加位置
   */
  private getWatermarkOverlayPosition(position: string): string {
    const positions: Record<string, string> = {
      'top-left': '10:10',
      'top-right': 'main_w-overlay_w-10:10',
      'bottom-left': '10:main_h-overlay_h-10',
      'bottom-right': 'main_w-overlay_w-10:main_h-overlay_h-10',
      'center': '(main_w-overlay_w)/2:(main_h-overlay_h)/2'
    };

    return positions[position] || positions['bottom-right'];
  }

  /**
   * 定期清理任务
   */
  startCleanupInterval(): void {
    setInterval(() => {
      this.cleanupTempFiles();
    }, 60 * 60 * 1000); // 每小时清理一次
  }
}

export const videoProcessingService = new VideoProcessingService();
videoProcessingService.startCleanupInterval();