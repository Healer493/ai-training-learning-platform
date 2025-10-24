import AWS from 'aws-sdk';
import OSS from 'ali-oss';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { Readable } from 'stream';
import winston from 'winston';
import { PrismaClient } from '@prisma/client';
import { EventEmitter } from 'events';

const prisma = new PrismaClient();

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'logs/cloud-storage.log' }),
    new winston.transports.Console({ format: winston.format.simple() })
  ]
});

export type StorageProvider = 'aws-s3' | 'aliyun-oss' | 'local';

export interface StorageConfig {
  provider: StorageProvider;
  region?: string;
  bucket?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
  endpoint?: string;
  internal?: boolean;
  secure?: boolean;
  cname?: boolean;
  isPublic?: boolean;
  cdnDomain?: string;
}

export interface UploadOptions {
  key?: string;
  contentType?: string;
  metadata?: Record<string, string>;
  tags?: Record<string, string>;
  isPublic?: boolean;
  expires?: Date;
  storageClass?: string;
}

export interface UploadResult {
  key: string;
  url: string;
  etag?: string;
  size: number;
  contentType?: string;
  lastModified?: Date;
  storageProvider: StorageProvider;
  bucket: string;
}

export interface PresignedUrlOptions {
  key: string;
  expires?: number; // seconds
  contentType?: string;
  method?: 'GET' | 'PUT' | 'DELETE';
}

export interface CloudFileInfo {
  key: string;
  size: number;
  lastModified: Date;
  etag: string;
  contentType?: string;
  metadata?: Record<string, string>;
  tags?: Record<string, string>;
  url: string;
}

export class CloudStorageService extends EventEmitter {
  private s3Clients: Map<string, AWS.S3> = new Map();
  private ossClients: Map<string, OSS> = new Map();
  private defaultConfig: StorageConfig;

  constructor() {
    super();
    this.defaultConfig = this.getDefaultConfig();
    this.initializeClients();
  }

  /**
   * 获取默认配置
   */
  private getDefaultConfig(): StorageConfig {
    return {
      provider: (process.env.STORAGE_PROVIDER as StorageProvider) || 'local',
      region: process.env.AWS_REGION || process.env.OSS_REGION || 'us-east-1',
      bucket: process.env.S3_BUCKET || process.env.OSS_BUCKET || '',
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || process.env.OSS_ACCESS_KEY_ID || '',
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || process.env.OSS_SECRET_ACCESS_KEY || '',
      endpoint: process.env.OSS_ENDPOINT || '',
      secure: process.env.STORAGE_SECURE !== 'false',
      isPublic: process.env.STORAGE_PUBLIC === 'true',
      cdnDomain: process.env.CDN_DOMAIN || ''
    };
  }

  /**
   * 初始化客户端
   */
  private initializeClients(): void {
    if (this.defaultConfig.provider === 'aws-s3' && this.defaultConfig.accessKeyId) {
      this.s3Clients.set('default', new AWS.S3({
        accessKeyId: this.defaultConfig.accessKeyId,
        secretAccessKey: this.defaultConfig.secretAccessKey,
        region: this.defaultConfig.region,
        signatureVersion: 'v4'
      }));
    }

    if (this.defaultConfig.provider === 'aliyun-oss' && this.defaultConfig.accessKeyId) {
      this.ossClients.set('default', new OSS({
        region: this.defaultConfig.region?.replace('oss-', '') || '',
        accessKeyId: this.defaultConfig.accessKeyId,
        accessKeySecret: this.defaultConfig.secretAccessKey,
        bucket: this.defaultConfig.bucket,
        endpoint: this.defaultConfig.endpoint,
        secure: this.defaultConfig.secure
      }));
    }
  }

  /**
   * 上传文件
   */
  async uploadFile(
    filePath: string,
    options: UploadOptions = {},
    config?: StorageConfig
  ): Promise<UploadResult> {
    const storageConfig = config || this.defaultConfig;
    const fileBuffer = await fs.readFile(filePath);
    const fileStats = await fs.stat(filePath);

    const key = options.key || this.generateKey(filePath);
    const contentType = options.contentType || this.getContentType(filePath);

    try {
      let result: UploadResult;

      switch (storageConfig.provider) {
        case 'aws-s3':
          result = await this.uploadToS3(fileBuffer, key, {
            ...options,
            contentType,
            bucket: storageConfig.bucket
          });
          break;
        case 'aliyun-oss':
          result = await this.uploadToOSS(fileBuffer, key, {
            ...options,
            contentType,
            bucket: storageConfig.bucket
          });
          break;
        case 'local':
        default:
          result = await this.uploadToLocal(filePath, key, {
            ...options,
            contentType
          });
          break;
      }

      logger.info('File uploaded successfully', {
        provider: storageConfig.provider,
        key,
        size: result.size
      });

      return result;

    } catch (error) {
      logger.error('File upload failed', {
        provider: storageConfig.provider,
        key,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * 上传到 AWS S3
   */
  private async uploadToS3(
    data: Buffer,
    key: string,
    options: UploadOptions & { bucket?: string }
  ): Promise<UploadResult> {
    const client = this.s3Clients.get('default');
    if (!client) {
      throw new Error('S3 client not initialized');
    }

    const params: AWS.S3.PutObjectRequest = {
      Bucket: options.bucket || this.defaultConfig.bucket!,
      Key: key,
      Body: data,
      ContentType: options.contentType,
      Metadata: options.metadata,
      TagSet: options.tags ? Object.entries(options.tags).map(([Key, Value]) => ({ Key, Value })) : undefined,
      ACL: options.isPublic !== false ? 'public-read' : 'private',
      StorageClass: (options.storageClass as any) || 'STANDARD'
    };

    if (options.expires) {
      params.Expires = options.expires;
    }

    const result = await client.upload(params).promise();

    return {
      key: result.Key,
      url: this.buildS3Url(result.Key, options.bucket),
      etag: result.ETag,
      size: data.length,
      contentType: options.contentType,
      lastModified: new Date(),
      storageProvider: 'aws-s3',
      bucket: result.Bucket
    };
  }

  /**
   * 上传到阿里云 OSS
   */
  private async uploadToOSS(
    data: Buffer,
    key: string,
    options: UploadOptions & { bucket?: string }
  ): Promise<UploadResult> {
    const client = this.ossClients.get('default');
    if (!client) {
      throw new Error('OSS client not initialized');
    }

    const result = await client.put(key, data, {
      headers: {
        'Content-Type': options.contentType,
        'x-oss-object-acl': options.isPublic !== false ? 'public-read' : 'private',
        'x-oss-storage-class': options.storageClass || 'Standard',
        ...options.metadata
      },
      meta: options.tags
    });

    return {
      key: result.name,
      url: this.buildOSSUrl(result.name),
      etag: result.etag,
      size: data.length,
      contentType: options.contentType,
      lastModified: new Date(result.res.headers['last-modified']),
      storageProvider: 'aliyun-oss',
      bucket: result.bucket || this.defaultConfig.bucket!
    };
  }

  /**
   * 上传到本地存储
   */
  private async uploadToLocal(
    filePath: string,
    key: string,
    options: UploadOptions
  ): Promise<UploadResult> {
    const uploadDir = process.env.LOCAL_UPLOAD_DIR || './uploads';
    const targetPath = path.join(uploadDir, key);

    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.copyFile(filePath, targetPath);

    const stats = await fs.stat(targetPath);

    return {
      key,
      url: `/uploads/${key}`,
      etag: crypto.createHash('md5').update(await fs.readFile(targetPath)).digest('hex'),
      size: stats.size,
      contentType: options.contentType,
      lastModified: stats.mtime,
      storageProvider: 'local',
      bucket: 'local'
    };
  }

  /**
   * 上传流
   */
  async uploadStream(
    stream: Readable,
    key: string,
    options: UploadOptions = {},
    config?: StorageConfig
  ): Promise<UploadResult> {
    const storageConfig = config || this.defaultConfig;

    try {
      let result: UploadResult;

      switch (storageConfig.provider) {
        case 'aws-s3':
          result = await this.uploadStreamToS3(stream, key, {
            ...options,
            bucket: storageConfig.bucket
          });
          break;
        case 'aliyun-oss':
          result = await this.uploadStreamToOSS(stream, key, {
            ...options,
            bucket: storageConfig.bucket
          });
          break;
        case 'local':
        default:
          throw new Error('Stream upload not supported for local storage');
      }

      return result;

    } catch (error) {
      logger.error('Stream upload failed', {
        provider: storageConfig.provider,
        key,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * 流上传到 S3
   */
  private async uploadStreamToS3(
    stream: Readable,
    key: string,
    options: UploadOptions & { bucket?: string }
  ): Promise<UploadResult> {
    const client = this.s3Clients.get('default');
    if (!client) {
      throw new Error('S3 client not initialized');
    }

    const chunks: Buffer[] = [];
    let size = 0;

    return new Promise((resolve, reject) => {
      stream.on('data', (chunk) => {
        chunks.push(chunk);
        size += chunk.length;
      });

      stream.on('end', async () => {
        try {
          const data = Buffer.concat(chunks);
          const result = await this.uploadToS3(data, key, {
            ...options,
            contentType: options.contentType
          });
          resolve(result);
        } catch (error) {
          reject(error);
        }
      });

      stream.on('error', reject);
    });
  }

  /**
   * 流上传到 OSS
   */
  private async uploadStreamToOSS(
    stream: Readable,
    key: string,
    options: UploadOptions & { bucket?: string }
  ): Promise<UploadResult> {
    const client = this.ossClients.get('default');
    if (!client) {
      throw new Error('OSS client not initialized');
    }

    try {
      const result = await client.putStream(key, stream, {
        headers: {
          'Content-Type': options.contentType,
          'x-oss-object-acl': options.isPublic !== false ? 'public-read' : 'private'
        },
        meta: options.metadata
      });

      return {
        key: result.name,
        url: this.buildOSSUrl(result.name),
        etag: result.etag,
        size: result.res.size,
        contentType: options.contentType,
        lastModified: new Date(result.res.headers['last-modified']),
        storageProvider: 'aliyun-oss',
        bucket: result.bucket || this.defaultConfig.bucket!
      };

    } catch (error) {
      throw error;
    }
  }

  /**
   * 下载文件
   */
  async downloadFile(key: string, config?: StorageConfig): Promise<Buffer> {
    const storageConfig = config || this.defaultConfig;

    try {
      switch (storageConfig.provider) {
        case 'aws-s3':
          return await this.downloadFromS3(key, storageConfig.bucket);
        case 'aliyun-oss':
          return await this.downloadFromOSS(key);
        case 'local':
        default:
          return await this.downloadFromLocal(key);
      }

    } catch (error) {
      logger.error('File download failed', {
        provider: storageConfig.provider,
        key,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * 从 S3 下载
   */
  private async downloadFromS3(key: string, bucket?: string): Promise<Buffer> {
    const client = this.s3Clients.get('default');
    if (!client) {
      throw new Error('S3 client not initialized');
    }

    const result = await client.getObject({
      Bucket: bucket || this.defaultConfig.bucket!,
      Key: key
    }).promise();

    return result.Body as Buffer;
  }

  /**
   * 从 OSS 下载
   */
  private async downloadFromOSS(key: string): Promise<Buffer> {
    const client = this.ossClients.get('default');
    if (!client) {
      throw new Error('OSS client not initialized');
    }

    const result = await client.get(key);
    return result.content;
  }

  /**
   * 从本地下载
   */
  private async downloadFromLocal(key: string): Promise<Buffer> {
    const filePath = path.join(process.env.LOCAL_UPLOAD_DIR || './uploads', key);
    return await fs.readFile(filePath);
  }

  /**
   * 删除文件
   */
  async deleteFile(key: string, config?: StorageConfig): Promise<void> {
    const storageConfig = config || this.defaultConfig;

    try {
      switch (storageConfig.provider) {
        case 'aws-s3':
          await this.deleteFromS3(key, storageConfig.bucket);
          break;
        case 'aliyun-oss':
          await this.deleteFromOSS(key);
          break;
        case 'local':
        default:
          await this.deleteFromLocal(key);
          break;
      }

      logger.info('File deleted successfully', {
        provider: storageConfig.provider,
        key
      });

    } catch (error) {
      logger.error('File deletion failed', {
        provider: storageConfig.provider,
        key,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * 从 S3 删除
   */
  private async deleteFromS3(key: string, bucket?: string): Promise<void> {
    const client = this.s3Clients.get('default');
    if (!client) {
      throw new Error('S3 client not initialized');
    }

    await client.deleteObject({
      Bucket: bucket || this.defaultConfig.bucket!,
      Key: key
    }).promise();
  }

  /**
   * 从 OSS 删除
   */
  private async deleteFromOSS(key: string): Promise<void> {
    const client = this.ossClients.get('default');
    if (!client) {
      throw new Error('OSS client not initialized');
    }

    await client.delete(key);
  }

  /**
   * 从本地删除
   */
  private async deleteFromLocal(key: string): Promise<void> {
    const filePath = path.join(process.env.LOCAL_UPLOAD_DIR || './uploads', key);
    await fs.unlink(filePath);
  }

  /**
   * 生成预签名 URL
   */
  async generatePresignedUrl(options: PresignedUrlOptions, config?: StorageConfig): Promise<string> {
    const storageConfig = config || this.defaultConfig;

    try {
      switch (storageConfig.provider) {
        case 'aws-s3':
          return await this.generateS3PresignedUrl(options, storageConfig.bucket);
        case 'aliyun-oss':
          return await this.generateOSSPresignedUrl(options);
        case 'local':
        default:
          return this.buildLocalUrl(options.key);
      }

    } catch (error) {
      logger.error('Failed to generate presigned URL', {
        provider: storageConfig.provider,
        key: options.key,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * 生成 S3 预签名 URL
   */
  private async generateS3PresignedUrl(
    options: PresignedUrlOptions,
    bucket?: string
  ): Promise<string> {
    const client = this.s3Clients.get('default');
    if (!client) {
      throw new Error('S3 client not initialized');
    }

    const params: any = {
      Bucket: bucket || this.defaultConfig.bucket!,
      Key: options.key,
      Expires: options.expires || 3600
    };

    if (options.contentType) {
      params.ContentType = options.contentType;
    }

    const method = options.method || 'GET';

    return client.getSignedUrl(`${method.toLowerCase()}Object`, params);
  }

  /**
   * 生成 OSS 预签名 URL
   */
  private async generateOSSPresignedUrl(options: PresignedUrlOptions): Promise<string> {
    const client = this.ossClients.get('default');
    if (!client) {
      throw new Error('OSS client not initialized');
    }

    const method = options.method || 'GET';
    const expires = options.expires || 3600;

    const url = client.signatureUrl(options.key, {
      method,
      expires
    });

    return url;
  }

  /**
   * 检查文件是否存在
   */
  async fileExists(key: string, config?: StorageConfig): Promise<boolean> {
    const storageConfig = config || this.defaultConfig;

    try {
      switch (storageConfig.provider) {
        case 'aws-s3':
          await this.getFileInfoS3(key, storageConfig.bucket);
          return true;
        case 'aliyun-oss':
          await client.head(key);
          return true;
        case 'local':
        default:
          await fs.access(path.join(process.env.LOCAL_UPLOAD_DIR || './uploads', key));
          return true;
      }

    } catch (error) {
      return false;
    }
  }

  /**
   * 获取文件信息
   */
  async getFileInfo(key: string, config?: StorageConfig): Promise<CloudFileInfo> {
    const storageConfig = config || this.defaultConfig;

    try {
      switch (storageConfig.provider) {
        case 'aws-s3':
          return await this.getFileInfoS3(key, storageConfig.bucket);
        case 'aliyun-oss':
          return await this.getFileInfoOSS(key);
        case 'local':
        default:
          return await this.getFileInfoLocal(key);
      }

    } catch (error) {
      logger.error('Failed to get file info', {
        provider: storageConfig.provider,
        key,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * 获取 S3 文件信息
   */
  private async getFileInfoS3(key: string, bucket?: string): Promise<CloudFileInfo> {
    const client = this.s3Clients.get('default');
    if (!client) {
      throw new Error('S3 client not initialized');
    }

    const result = await client.headObject({
      Bucket: bucket || this.defaultConfig.bucket!,
      Key: key
    }).promise();

    return {
      key,
      size: result.ContentLength || 0,
      lastModified: result.LastModified || new Date(),
      etag: result.ETag || '',
      contentType: result.ContentType,
      metadata: result.Metadata,
      url: this.buildS3Url(key, bucket)
    };
  }

  /**
   * 获取 OSS 文件信息
   */
  private async getFileInfoOSS(key: string): Promise<CloudFileInfo> {
    const client = this.ossClients.get('default');
    if (!client) {
      throw new Error('OSS client not initialized');
    }

    const result = await client.head(key);

    return {
      key,
      size: result.res.size || 0,
      lastModified: new Date(result.res.headers['last-modified']),
      etag: result.res.headers.etag || '',
      contentType: result.res.headers['content-type'],
      metadata: result.meta || {},
      url: this.buildOSSUrl(key)
    };
  }

  /**
   * 获取本地文件信息
   */
  private async getFileInfoLocal(key: string): Promise<CloudFileInfo> {
    const filePath = path.join(process.env.LOCAL_UPLOAD_DIR || './uploads', key);
    const stats = await fs.stat(filePath);

    return {
      key,
      size: stats.size,
      lastModified: stats.mtime,
      etag: crypto.createHash('md5').update(await fs.readFile(filePath)).digest('hex'),
      url: `/uploads/${key}`
    };
  }

  /**
   * 生成文件键
   */
  private generateKey(filePath: string): string {
    const ext = path.extname(filePath);
    const timestamp = Date.now();
    const random = crypto.randomBytes(8).toString('hex');
    const name = path.basename(filePath, ext);

    return `${name}_${timestamp}_${random}${ext}`;
  }

  /**
   * 获取内容类型
   */
  private getContentType(filePath: string): string {
    const ext = path.extname(filePath).toLowerCase();
    const mimeTypes: Record<string, string> = {
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.png': 'image/png',
      '.gif': 'image/gif',
      '.pdf': 'application/pdf',
      '.mp4': 'video/mp4',
      '.mp3': 'audio/mpeg',
      '.txt': 'text/plain',
      '.json': 'application/json'
    };

    return mimeTypes[ext] || 'application/octet-stream';
  }

  /**
   * 构建 S3 URL
   */
  private buildS3Url(key: string, bucket?: string): string {
    const cdnDomain = this.defaultConfig.cdnDomain;
    if (cdnDomain) {
      return `https://${cdnDomain}/${key}`;
    }

    const region = this.defaultConfig.region;
    const bucketName = bucket || this.defaultConfig.bucket;

    if (region === 'us-east-1') {
      return `https://${bucketName}.s3.amazonaws.com/${key}`;
    }

    return `https://${bucketName}.s3.${region}.amazonaws.com/${key}`;
  }

  /**
   * 构建 OSS URL
   */
  private buildOSSUrl(key: string): string {
    const cdnDomain = this.defaultConfig.cdnDomain;
    if (cdnDomain) {
      return `https://${cdnDomain}/${key}`;
    }

    const bucket = this.defaultConfig.bucket;
    const endpoint = this.defaultConfig.endpoint;

    if (endpoint) {
      return `https://${bucket}.${endpoint}/${key}`;
    }

    return `https://${bucket}.oss-${this.defaultConfig.region}.aliyuncs.com/${key}`;
  }

  /**
   * 构建本地 URL
   */
  private buildLocalUrl(key: string): string {
    return `/uploads/${key}`;
  }

  /**
   * 批量上传
   */
  async batchUpload(
    files: Array<{ filePath: string; key?: string; options?: UploadOptions }>
  ): Promise<UploadResult[]> {
    const results: UploadResult[] = [];
    const maxConcurrent = 5;

    for (let i = 0; i < files.length; i += maxConcurrent) {
      const batch = files.slice(i, i + maxConcurrent);
      const promises = batch.map(file =>
        this.uploadFile(file.filePath, file.options, this.defaultConfig)
      );

      const batchResults = await Promise.allSettled(promises);

      batchResults.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          logger.error('Batch upload failed', {
            file: files[i + index].filePath,
            error: result.reason?.message
          });
        }
      });
    }

    return results;
  }

  /**
   * 同步文件到云存储
   */
  async syncToCloud(localPath: string, cloudKey: string): Promise<UploadResult> {
    if (this.defaultConfig.provider === 'local') {
      throw new Error('Cannot sync to cloud storage when using local provider');
    }

    return await this.uploadFile(localPath, { key: cloudKey }, this.defaultConfig);
  }
}

export const cloudStorageService = new CloudStorageService();