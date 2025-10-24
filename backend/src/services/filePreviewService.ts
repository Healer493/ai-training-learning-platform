import fs from 'fs/promises';
import path from 'path';
import { Readable } from 'stream';
import { Response } from 'express';
import sharp from 'sharp';
import { exec } from 'child_process';
import { promisify } from 'util';
import winston from 'winston';
import { PrismaClient } from '@prisma/client';
import { cloudStorageService } from './cloudStorageService';

const execAsync = promisify(exec);
const prisma = new PrismaClient();

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'logs/file-preview.log' }),
    new winston.transports.Console({ format: winston.format.simple() })
  ]
});

export interface PreviewOptions {
  width?: number;
  height?: number;
  quality?: number;
  format?: 'jpeg' | 'png' | 'webp';
  page?: number; // for PDF
  time?: number; // for video (seconds)
  fit?: 'cover' | 'contain' | 'fill' | 'inside' | 'outside';
}

export interface StreamOptions {
  range?: { start: number; end: number };
  headers?: Record<string, string>;
  quality?: 'low' | 'medium' | 'high';
  resolution?: string; // for video
  subtitles?: boolean;
}

export interface PreviewInfo {
  type: 'image' | 'video' | 'audio' | 'pdf' | 'text' | 'unknown';
  canPreview: boolean;
  canStream: boolean;
  supportedFormats: string[];
  defaultPreview: string;
  metadata?: any;
}

export class FilePreviewService {
  private readonly previewCacheDir: string;
  private readonly streamCacheDir: string;
  private readonly supportedImageFormats = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'tiff'];
  private readonly supportedVideoFormats = ['mp4', 'webm', 'ogg', 'avi', 'mov', 'wmv'];
  private readonly supportedAudioFormats = ['mp3', 'wav', 'ogg', 'aac', 'flac', 'm4a'];
  private readonly supportedDocumentFormats = ['pdf', 'txt', 'md', 'json', 'xml'];

  constructor() {
    this.previewCacheDir = process.env.PREVIEW_CACHE_DIR || './cache/previews';
    this.streamCacheDir = process.env.STREAM_CACHE_DIR || './cache/streams';
    this.initializeCacheDirectories();
  }

  /**
   * 初始化缓存目录
   */
  private async initializeCacheDirectories(): Promise<void> {
    try {
      await fs.mkdir(this.previewCacheDir, { recursive: true });
      await fs.mkdir(this.streamCacheDir, { recursive: true });
    } catch (error) {
      logger.error('Failed to initialize cache directories', { error: error.message });
    }
  }

  /**
   * 获取文件预览信息
   */
  async getPreviewInfo(uploadTaskId: number): Promise<PreviewInfo> {
    const uploadTask = await prisma.uploadTask.findUnique({
      where: { id: uploadTaskId },
      include: {
        previews: true
      }
    });

    if (!uploadTask) {
      throw new Error('Upload task not found');
    }

    const extension = uploadTask.fileType.toLowerCase();
    const mimeType = uploadTask.mimeType;

    let type: PreviewInfo['type'] = 'unknown';
    let canPreview = false;
    let canStream = false;
    let supportedFormats: string[] = [];
    let defaultPreview = '';

    // Determine file type and capabilities
    if (this.supportedImageFormats.includes(extension) || mimeType.startsWith('image/')) {
      type = 'image';
      canPreview = true;
      canStream = false;
      supportedFormats = ['jpeg', 'png', 'webp'];
      defaultPreview = 'jpeg';
    } else if (this.supportedVideoFormats.includes(extension) || mimeType.startsWith('video/')) {
      type = 'video';
      canPreview = true;
      canStream = true;
      supportedFormats = ['mp4', 'webm'];
      defaultPreview = 'mp4';
    } else if (this.supportedAudioFormats.includes(extension) || mimeType.startsWith('audio/')) {
      type = 'audio';
      canPreview = false;
      canStream = true;
      supportedFormats = ['mp3', 'wav'];
      defaultPreview = 'mp3';
    } else if (extension === 'pdf' || mimeType === 'application/pdf') {
      type = 'pdf';
      canPreview = true;
      canStream = false;
      supportedFormats = ['jpeg', 'png'];
      defaultPreview = 'jpeg';
    } else if (this.supportedDocumentFormats.includes(extension) || mimeType.startsWith('text/')) {
      type = 'text';
      canPreview = true;
      canStream = false;
      supportedFormats = ['txt'];
      defaultPreview = 'txt';
    }

    // Check if preview exists in database
    const existingPreview = uploadTask.previews.find(p => p.previewType === 'thumbnail');
    if (existingPreview) {
      canPreview = true;
    }

    return {
      type,
      canPreview,
      canStream,
      supportedFormats,
      defaultPreview,
      metadata: {
        fileName: uploadTask.fileName,
        fileSize: uploadTask.fileSize,
        mimeType: uploadTask.mimeType,
        fileType: uploadTask.fileType
      }
    };
  }

  /**
   * 生成文件预览
   */
  async generatePreview(
    uploadTaskId: number,
    options: PreviewOptions = {}
  ): Promise<{ buffer: Buffer; mimeType: string; cacheKey: string }> {
    const uploadTask = await prisma.uploadTask.findUnique({
      where: { id: uploadTaskId }
    });

    if (!uploadTask) {
      throw new Error('Upload task not found');
    }

    const cacheKey = this.generateCacheKey(uploadTaskId, options);
    const cachedPreview = await this.getCachedPreview(cacheKey);

    if (cachedPreview) {
      return cachedPreview;
    }

    let buffer: Buffer;
    let mimeType: string;

    const extension = uploadTask.fileType.toLowerCase();

    try {
      if (this.supportedImageFormats.includes(extension)) {
        const result = await this.generateImagePreview(uploadTask, options);
        buffer = result.buffer;
        mimeType = result.mimeType;
      } else if (this.supportedVideoFormats.includes(extension)) {
        const result = await this.generateVideoPreview(uploadTask, options);
        buffer = result.buffer;
        mimeType = result.mimeType;
      } else if (extension === 'pdf') {
        const result = await this.generatePdfPreview(uploadTask, options);
        buffer = result.buffer;
        mimeType = result.mimeType;
      } else if (this.supportedDocumentFormats.includes(extension)) {
        const result = await this.generateTextPreview(uploadTask);
        buffer = result.buffer;
        mimeType = result.mimeType;
      } else {
        throw new Error('Preview not supported for this file type');
      }

      // Cache the preview
      await this.cachePreview(cacheKey, buffer, mimeType);

      // Save preview to database
      await prisma.filePreview.create({
        data: {
          uploadTaskId,
          previewType: 'thumbnail',
          format: options.format || 'jpeg',
          filePath: cacheKey,
          width: options.width,
          height: options.height,
          accessUrl: `/api/files/preview/${uploadTaskId}`,
          metadata: options
        }
      });

      return { buffer, mimeType, cacheKey };

    } catch (error) {
      logger.error('Failed to generate preview', {
        uploadTaskId,
        extension,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * 生成图片预览
   */
  private async generateImagePreview(
    uploadTask: any,
    options: PreviewOptions
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    let imageBuffer: Buffer;

    // Get image from cloud storage or local
    if (uploadTask.storageType !== 'local') {
      imageBuffer = await cloudStorageService.downloadFile(uploadTask.storagePath);
    } else {
      imageBuffer = await fs.readFile(uploadTask.storagePath);
    }

    const sharpInstance = sharp(imageBuffer);

    // Apply transformations
    if (options.width || options.height) {
      sharpInstance.resize(options.width, options.height, {
        fit: options.fit || 'cover',
        withoutEnlargement: true
      });
    }

    // Set format and quality
    const format = options.format || 'jpeg';
    const quality = options.quality || 80;

    switch (format) {
      case 'png':
        sharpInstance.png({ quality });
        break;
      case 'webp':
        sharpInstance.webp({ quality });
        break;
      case 'jpeg':
      default:
        sharpInstance.jpeg({ quality });
        break;
    }

    const buffer = await sharpInstance.toBuffer();
    const mimeType = `image/${format}`;

    return { buffer, mimeType };
  }

  /**
   * 生成视频预览
   */
  private async generateVideoPreview(
    uploadTask: any,
    options: PreviewOptions
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    let videoPath: string;

    // Get video path
    if (uploadTask.storageType !== 'local') {
      videoPath = await this.downloadToTemp(uploadTask);
    } else {
      videoPath = uploadTask.storagePath;
    }

    const time = options.time || 10; // Default to 10 seconds
    const width = options.width || 320;
    const height = options.height || 240;

    const thumbnailPath = path.join(this.previewCacheDir, `video_${uploadTask.id}_${Date.now()}.jpg`);

    try {
      // Generate thumbnail using ffmpeg
      await execAsync(
        `ffmpeg -i "${videoPath}" -ss ${time} -vframes 1 -vf "scale=${width}:${height}" -y "${thumbnailPath}"`
      );

      const buffer = await fs.readFile(thumbnailPath);

      // Clean up temp file
      await fs.unlink(thumbnailPath);
      if (videoPath !== uploadTask.storagePath) {
        await fs.unlink(videoPath);
      }

      return { buffer, mimeType: 'image/jpeg' };

    } catch (error) {
      // Clean up on error
      try {
        await fs.unlink(thumbnailPath);
        if (videoPath !== uploadTask.storagePath) {
          await fs.unlink(videoPath);
        }
      } catch (cleanupError) {
        // Ignore cleanup errors
      }

      throw error;
    }
  }

  /**
   * 生成 PDF 预览
   */
  private async generatePdfPreview(
    uploadTask: any,
    options: PreviewOptions
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    let pdfPath: string;

    // Get PDF path
    if (uploadTask.storageType !== 'local') {
      pdfPath = await this.downloadToTemp(uploadTask);
    } else {
      pdfPath = uploadTask.storagePath;
    }

    const page = options.page || 1;
    const width = options.width || 800;
    const height = options.height || 600;

    const imagePath = path.join(this.previewCacheDir, `pdf_${uploadTask.id}_page_${page}.jpg`);

    try {
      // Convert PDF page to image using ImageMagick or poppler
      await execAsync(
        `convert -density 150 "${pdfPath}[${page - 1}]" -resize ${width}x${height} "${imagePath}"`
      );

      const buffer = await fs.readFile(imagePath);

      // Clean up temp files
      await fs.unlink(imagePath);
      if (pdfPath !== uploadTask.storagePath) {
        await fs.unlink(pdfPath);
      }

      return { buffer, mimeType: 'image/jpeg' };

    } catch (error) {
      // Clean up on error
      try {
        await fs.unlink(imagePath);
        if (pdfPath !== uploadTask.storagePath) {
          await fs.unlink(pdfPath);
        }
      } catch (cleanupError) {
        // Ignore cleanup errors
      }

      // Fallback: try pdftoppm if convert fails
      try {
        await execAsync(
          `pdftoppm -png -f ${page} -l ${page} -scale-to ${width} "${pdfPath}" "${imagePath.replace('.jpg', '')}"`
        );

        const buffer = await fs.readFile(imagePath.replace('.jpg', '-1.png'));

        if (pdfPath !== uploadTask.storagePath) {
          await fs.unlink(pdfPath);
        }

        return { buffer, mimeType: 'image/png' };

      } catch (fallbackError) {
        throw new Error(`Failed to generate PDF preview: ${fallbackError.message}`);
      }
    }
  }

  /**
   * 生成文本预览
   */
  private async generateTextPreview(
    uploadTask: any
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    let textContent: string;

    // Get text content
    if (uploadTask.storageType !== 'local') {
      const buffer = await cloudStorageService.downloadFile(uploadTask.storagePath);
      textContent = buffer.toString('utf-8');
    } else {
      textContent = await fs.readFile(uploadTask.storagePath, 'utf-8');
    }

    // Limit preview size
    const maxLength = 50000; // 50KB
    if (textContent.length > maxLength) {
      textContent = textContent.substring(0, maxLength) + '\n\n... (truncated)';
    }

    // Convert to HTML for better display
    const htmlContent = this.textToHtml(textContent, uploadTask.fileType);
    const buffer = Buffer.from(htmlContent, 'utf-8');

    return { buffer, mimeType: 'text/html' };
  }

  /**
   * 流式传输文件
   */
  async streamFile(
    uploadTaskId: number,
    response: Response,
    options: StreamOptions = {}
  ): Promise<void> {
    const uploadTask = await prisma.uploadTask.findUnique({
      where: { id: uploadTaskId }
    });

    if (!uploadTask) {
      throw new Error('Upload task not found');
    }

    try {
      const extension = uploadTask.fileType.toLowerCase();

      // Set appropriate headers
      response.setHeader('Content-Type', uploadTask.mimeType);
      response.setHeader('Accept-Ranges', 'bytes');
      response.setHeader('Cache-Control', 'public, max-age=3600');

      if (this.supportedVideoFormats.includes(extension) || this.supportedAudioFormats.includes(extension)) {
        await this.streamMedia(uploadTask, response, options);
      } else {
        await this.streamRegularFile(uploadTask, response, options);
      }

    } catch (error) {
      logger.error('Failed to stream file', {
        uploadTaskId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * 流式传输媒体文件
   */
  private async streamMedia(
    uploadTask: any,
    response: Response,
    options: StreamOptions
  ): Promise<void> {
    let filePath: string;

    // Get file path
    if (uploadTask.storageType !== 'local') {
      filePath = await this.downloadToTemp(uploadTask);
    } else {
      filePath = uploadTask.storagePath;
    }

    try {
      const stats = await fs.stat(filePath);
      const fileSize = stats.size;
      const range = options.range;

      // Handle range requests
      if (range) {
        const start = range.start;
        const end = range.end || fileSize - 1;
        const chunkSize = (end - start) + 1;

        response.status(206);
        response.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
        response.setHeader('Content-Length', chunkSize);

        const fileStream = await fs.open(filePath, 'r');
        const buffer = Buffer.allocUnsafe(chunkSize);

        await fileStream.read(buffer, 0, chunkSize, start);
        await fileStream.close();

        response.end(buffer);
      } else {
        response.setHeader('Content-Length', fileSize);

        const fileStream = await fs.open(filePath, 'r');
        const buffer = Buffer.allocUnsafe(fileSize);

        await fileStream.read(buffer, 0, fileSize, 0);
        await fileStream.close();

        response.end(buffer);
      }

    } finally {
      // Clean up temp file
      if (filePath !== uploadTask.storagePath) {
        await fs.unlink(filePath).catch(() => {});
      }
    }
  }

  /**
   * 流式传输普通文件
   */
  private async streamRegularFile(
    uploadTask: any,
    response: Response,
    options: StreamOptions
  ): Promise<void> {
    let buffer: Buffer;

    // Get file content
    if (uploadTask.storageType !== 'local') {
      buffer = await cloudStorageService.downloadFile(uploadTask.storagePath);
    } else {
      buffer = await fs.readFile(uploadTask.storagePath);
    }

    response.setHeader('Content-Length', buffer.length);
    response.setHeader('Content-Disposition', `inline; filename="${uploadTask.originalFileName}"`);

    if (options.range) {
      const start = options.range.start;
      const end = options.range.end || buffer.length - 1;
      const chunk = buffer.slice(start, end + 1);

      response.status(206);
      response.setHeader('Content-Range', `bytes ${start}-${end}/${buffer.length}`);
      response.setHeader('Content-Length', chunk.length);
      response.end(chunk);
    } else {
      response.end(buffer);
    }
  }

  /**
   * 下载文件到临时目录
   */
  private async downloadToTemp(uploadTask: any): Promise<string> {
    const tempDir = path.join(this.streamCacheDir, uploadTask.id.toString());
    await fs.mkdir(tempDir, { recursive: true });

    const tempPath = path.join(tempDir, uploadTask.fileName);
    const buffer = await cloudStorageService.downloadFile(uploadTask.storagePath);
    await fs.writeFile(tempPath, buffer);

    return tempPath;
  }

  /**
   * 生成缓存键
   */
  private generateCacheKey(uploadTaskId: number, options: PreviewOptions): string {
    const optionsHash = Buffer.from(JSON.stringify(options)).toString('base64');
    return `preview_${uploadTaskId}_${optionsHash}`;
  }

  /**
   * 获取缓存的预览
   */
  private async getCachedPreview(cacheKey: string): Promise<{ buffer: Buffer; mimeType: string; cacheKey: string } | null> {
    try {
      const cachePath = path.join(this.previewCacheDir, cacheKey);
      const metaPath = `${cachePath}.meta`;

      const [buffer, metaBuffer] = await Promise.all([
        fs.readFile(cachePath),
        fs.readFile(metaPath)
      ]);

      const metadata = JSON.parse(metaBuffer.toString());

      // Check if cache is still valid (24 hours)
      const cacheAge = Date.now() - metadata.createdAt;
      if (cacheAge > 24 * 60 * 60 * 1000) {
        await fs.unlink(cachePath);
        await fs.unlink(metaPath);
        return null;
      }

      return { buffer, mimeType: metadata.mimeType, cacheKey };

    } catch (error) {
      return null;
    }
  }

  /**
   * 缓存预览
   */
  private async cachePreview(cacheKey: string, buffer: Buffer, mimeType: string): Promise<void> {
    try {
      const cachePath = path.join(this.previewCacheDir, cacheKey);
      const metaPath = `${cachePath}.meta`;

      await Promise.all([
        fs.writeFile(cachePath, buffer),
        fs.writeFile(metaPath, JSON.stringify({
          mimeType,
          createdAt: Date.now(),
          size: buffer.length
        }))
      ]);

    } catch (error) {
      logger.warn('Failed to cache preview', { cacheKey, error: error.message });
    }
  }

  /**
   * 将文本转换为 HTML
   */
  private textToHtml(text: string, fileType: string): string {
    const escapedText = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

    const htmlContent = fileType === 'md'
      ? this.markdownToHtml(escapedText)
      : `<pre style="white-space: pre-wrap; font-family: monospace; padding: 20px;">${escapedText}</pre>`;

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <title>File Preview</title>
        <style>
          body { font-family: Arial, sans-serif; margin: 20px; }
          pre { background: #f5f5f5; border: 1px solid #ddd; border-radius: 4px; }
        </style>
      </head>
      <body>
        ${htmlContent}
      </body>
      </html>
    `;
  }

  /**
   * 简单的 Markdown 转 HTML
   */
  private markdownToHtml(text: string): string {
    return text
      .replace(/^### (.*$)/gim, '<h3>$1</h3>')
      .replace(/^## (.*$)/gim, '<h2>$1</h2>')
      .replace(/^# (.*$)/gim, '<h1>$1</h1>')
      .replace(/\*\*(.*)\*\*/gim, '<strong>$1</strong>')
      .replace(/\*(.*)\*/gim, '<em>$1</em>')
      .replace(/```(.*?)```/gs, '<pre><code>$1</code></pre>')
      .replace(/`(.*?)`/g, '<code>$1</code>')
      .replace(/\n\n/g, '</p><p>')
      .replace(/\n/g, '<br>')
      .replace(/^(.*)$/gim, '<p>$1</p>');
  }

  /**
   * 清理缓存
   */
  async cleanupCache(): Promise<void> {
    try {
      const maxAge = 7 * 24 * 60 * 60 * 1000; // 7 days
      const now = Date.now();

      const cleanDir = async (dir: string) => {
        const files = await fs.readdir(dir);

        for (const file of files) {
          const filePath = path.join(dir, file);
          const stats = await fs.stat(filePath);

          if (now - stats.mtime.getTime() > maxAge) {
            await fs.rm(filePath, { recursive: true, force: true });
            logger.info('Cleaned up cache file', { filePath });
          }
        }
      };

      await Promise.all([
        cleanDir(this.previewCacheDir),
        cleanDir(this.streamCacheDir)
      ]);

    } catch (error) {
      logger.error('Failed to cleanup cache', { error: error.message });
    }
  }

  /**
   * 获取文件 MIME 类型
   */
  getMimeType(extension: string): string {
    const mimeTypes: Record<string, string> = {
      'jpg': 'image/jpeg',
      'jpeg': 'image/jpeg',
      'png': 'image/png',
      'gif': 'image/gif',
      'webp': 'image/webp',
      'mp4': 'video/mp4',
      'webm': 'video/webm',
      'ogg': 'video/ogg',
      'mp3': 'audio/mpeg',
      'wav': 'audio/wav',
      'pdf': 'application/pdf',
      'txt': 'text/plain',
      'json': 'application/json',
      'xml': 'application/xml'
    };

    return mimeTypes[extension.toLowerCase()] || 'application/octet-stream';
  }
}

export const filePreviewService = new FilePreviewService();

// Schedule cache cleanup
setInterval(() => {
  filePreviewService.cleanupCache();
}, 60 * 60 * 1000); // Every hour