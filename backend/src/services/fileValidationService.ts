import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { exec } from 'child_process';
import { promisify } from 'util';
import winston from 'winston';
import { PrismaClient } from '@prisma/client';

const execAsync = promisify(exec);
const prisma = new PrismaClient();

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'logs/security.log', level: 'warn' }),
    new winston.transports.File({ filename: 'logs/error.log', level: 'error' }),
    new winston.transports.Console({ format: winston.format.simple() })
  ]
});

export interface ValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  metadata: {
    actualMimeType?: string;
    fileSize?: number;
    dimensions?: { width: number; height: number };
    duration?: number;
    pageCount?: number;
    detectedType?: string;
  };
}

export interface SecurityScanResult {
  isClean: boolean;
  threatType?: string;
  threatName?: string;
  threatLevel?: 'low' | 'medium' | 'high' | 'critical';
  scanDetails: any;
  signaturesFound: string[];
}

export interface FileValidationOptions {
  allowedTypes?: string[];
  maxFileSize?: number;
  scanForMalware?: boolean;
  checkFileSignature?: boolean;
  extractMetadata?: boolean;
  quarantineSuspicious?: boolean;
}

export class FileValidationService {
  private readonly DANGEROUS_EXTENSIONS = [
    'exe', 'bat', 'cmd', 'com', 'pif', 'scr', 'vbs', 'js', 'jar', 'app', 'deb',
    'pkg', 'dmg', 'rpm', 'deb', 'msi', 'msp', 'msu', 'ps1', 'sh', 'php', 'asp',
    'aspx', 'jsp', 'jspx', 'py', 'rb', 'pl', 'cgi', 'dll', 'so', 'dylib'
  ];

  private readonly MAX_FILE_SIZES = {
    image: 50 * 1024 * 1024,      // 50MB
    video: 2 * 1024 * 1024 * 1024, // 2GB
    audio: 500 * 1024 * 1024,      // 500MB
    document: 200 * 1024 * 1024,   // 200MB
    archive: 1 * 1024 * 1024 * 1024 // 1GB
  };

  private readonly FILE_SIGNATURES = {
    // Images
    'jpeg': ['FF D8 FF'],
    'png': ['89 50 4E 47 0D 0A 1A 0A'],
    'gif': ['47 49 46 38'],
    'bmp': ['42 4D'],
    'webp': ['52 49 46 46', '57 45 42 50'],

    // Documents
    'pdf': ['25 50 44 46'],
    'doc': ['D0 CF 11 E0'],
    'docx': ['50 4B 03 04'],
    'xls': ['D0 CF 11 E0'],
    'xlsx': ['50 4B 03 04'],
    'ppt': ['D0 CF 11 E0'],
    'pptx': ['50 4B 03 04'],

    // Videos
    'mp4': ['66 74 79 70', '6D 70 34 31', '6D 70 34 32'],
    'avi': ['52 49 46 46', '41 56 49 20'],
    'mov': ['6D 6F 6F 76'],
    'wmv': ['30 26 B2 75 8E 66 CF 11'],
    'flv': ['46 4C 56'],

    // Audio
    'mp3': ['49 44 33', 'FF FB', 'FF F3', 'FF F2'],
    'wav': ['52 49 46 46', '57 41 56 45'],
    'aac': ['FF F1', 'FF F9'],
    'ogg': ['4F 67 67 53'],

    // Archives
    'zip': ['50 4B 03 04', '50 4B 05 06', '50 4B 07 08'],
    'rar': ['52 61 72 21 1A 07 00', '52 61 72 21 1A 07 01'],
    '7z': ['37 7A BC AF 27 1C']
  };

  /**
   * 验证文件
   */
  async validateFile(filePath: string, originalName: string, options: FileValidationOptions = {}): Promise<ValidationResult> {
    const {
      allowedTypes = this.getAllowedTypes(),
      maxFileSize,
      scanForMalware = true,
      checkFileSignature = true,
      extractMetadata = true,
      quarantineSuspicious = true
    } = options;

    const result: ValidationResult = {
      isValid: true,
      errors: [],
      warnings: [],
      metadata: {}
    };

    try {
      // 检查文件是否存在
      await this.checkFileExists(filePath);

      // 获取文件基本信息
      const stats = await fs.stat(filePath);
      result.metadata.fileSize = stats.size;

      // 验证文件大小
      await this.validateFileSize(filePath, originalName, maxFileSize, result);

      // 验证文件扩展名
      this.validateFileExtension(originalName, allowedTypes, result);

      // 检查文件签名
      if (checkFileSignature) {
        await this.checkFileSignature(filePath, originalName, result);
      }

      // 提取元数据
      if (extractMetadata) {
        await this.extractFileMetadata(filePath, originalName, result);
      }

      // 安全扫描
      if (scanForMalware) {
        const scanResult = await this.scanForMalware(filePath);
        if (!scanResult.isClean) {
          result.isValid = false;
          result.errors.push(`Security threat detected: ${scanResult.threatName || 'Unknown threat'}`);

          if (quarantineSuspicious) {
            await this.quarantineFile(filePath, scanResult);
          }
        }
      }

      // 内容验证
      await this.validateFileContent(filePath, originalName, result);

      return result;

    } catch (error) {
      logger.error('File validation failed', { filePath, error: error.message });
      result.isValid = false;
      result.errors.push(`Validation error: ${error.message}`);
      return result;
    }
  }

  /**
   * 扫描恶意软件
   */
  async scanForMalware(filePath: string): Promise<SecurityScanResult> {
    const scanResult: SecurityScanResult = {
      isClean: true,
      scanDetails: {},
      signaturesFound: []
    };

    try {
      // ClamAV 扫描
      if (process.env.CLAMAV_ENABLED === 'true') {
        const clamavResult = await this.scanWithClamAV(filePath);
        if (!clamavResult.isClean) {
          return clamavResult;
        }
      }

      // 基础安全检查
      const basicSecurityResult = await this.performBasicSecurityScan(filePath);
      if (!basicSecurityResult.isClean) {
        return basicSecurityResult;
      }

      // 内容模式扫描
      const patternResult = await this.scanForSuspiciousPatterns(filePath);
      if (!patternResult.isClean) {
        return patternResult;
      }

      return scanResult;

    } catch (error) {
      logger.error('Malware scan failed', { filePath, error: error.message });
      return {
        isClean: false,
        threatType: 'scan_error',
        threatName: 'Scan failed',
        threatLevel: 'medium',
        scanDetails: { error: error.message },
        signaturesFound: []
      };
    }
  }

  /**
   * ClamAV 扫描
   */
  private async scanWithClamAV(filePath: string): Promise<SecurityScanResult> {
    try {
      const { stdout } = await execAsync(`clamscan --no-summary "${filePath}"`);

      if (stdout.includes('FOUND')) {
        const lines = stdout.split('\n');
        const infectedLine = lines.find(line => line.includes('FOUND'));

        if (infectedLine) {
          const parts = infectedLine.split(':');
          const threatName = parts[1]?.trim().split(' ')[0];

          return {
            isClean: false,
            threatType: 'malware',
            threatName: threatName || 'Unknown',
            threatLevel: this.determineThreatLevel(threatName),
            scanDetails: { engine: 'ClamAV', rawOutput: stdout },
            signaturesFound: [threatName || 'Unknown']
          };
        }
      }

      return {
        isClean: true,
        scanDetails: { engine: 'ClamAV', result: 'Clean' },
        signaturesFound: []
      };

    } catch (error) {
      logger.warn('ClamAV scan failed', { filePath, error: error.message });
      return {
        isClean: true,
        scanDetails: { engine: 'ClamAV', error: error.message },
        signaturesFound: []
      };
    }
  }

  /**
   * 基础安全扫描
   */
  private async performBasicSecurityScan(filePath: string): Promise<SecurityScanResult> {
    const result: SecurityScanResult = {
      isClean: true,
      scanDetails: { engine: 'Basic Security' },
      signaturesFound: []
    };

    try {
      // 检查文件是否包含可执行代码
      const fileContent = await fs.readFile(filePath, 'utf-8');

      const suspiciousPatterns = [
        /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
        /javascript:/gi,
        /vbscript:/gi,
        /on\w+\s*=/gi,
        /eval\s*\(/gi,
        /exec\s*\(/gi,
        /system\s*\(/gi,
        /document\.write/gi,
        /innerHTML\s*=/gi
      ];

      for (const pattern of suspiciousPatterns) {
        if (pattern.test(fileContent)) {
          result.isClean = false;
          result.threatType = 'suspicious_content';
          result.threatName = 'Executable code detected';
          result.threatLevel = 'medium';
          result.signaturesFound.push('executable_code');
          break;
        }
      }

      return result;

    } catch (error) {
      // 如果无法读取为文本，说明可能是二进制文件，这是正常的
      return result;
    }
  }

  /**
   * 扫描可疑模式
   */
  private async scanForSuspiciousPatterns(filePath: string): Promise<SecurityScanResult> {
    const result: SecurityScanResult = {
      isClean: true,
      scanDetails: { engine: 'Pattern Scanner' },
      signaturesFound: []
    };

    try {
      const buffer = await fs.readFile(filePath);
      const hexContent = buffer.toString('hex');

      // 检查常见的恶意软件特征
      const maliciousSignatures = [
        '4d5a90000300000004000000ffff0000', // PE header
        '7f454c46010101000000000000000000', // ELF header
        'cafebabe000000000000000000000000', // Java class
        'fe250000000000000000000000000000', // Mach-O binary
        '3c3f786d6c2076657273696f6e3d', // XML header (potential XXE)
        '504b0304140008000800', // ZIP with suspicious signature
      ];

      for (const signature of maliciousSignatures) {
        if (hexContent.includes(signature)) {
          result.isClean = false;
          result.threatType = 'malicious_signature';
          result.threatName = 'Malicious file signature detected';
          result.threatLevel = 'high';
          result.signaturesFound.push(signature);
          break;
        }
      }

      return result;

    } catch (error) {
      logger.warn('Pattern scan failed', { filePath, error: error.message });
      return result;
    }
  }

  /**
   * 隔离文件
   */
  private async quarantineFile(filePath: string, scanResult: SecurityScanResult): Promise<void> {
    const quarantineDir = process.env.QUARANTINE_DIR || './quarantine';
    const fileName = path.basename(filePath);
    const quarantinePath = path.join(quarantineDir, `${fileName}_${Date.now()}`);

    try {
      await fs.mkdir(quarantineDir, { recursive: true });
      await fs.rename(filePath, quarantinePath);

      // 记录隔离信息到数据库
      await prisma.fileSecurityScan.create({
        data: {
          uploadTaskId: 0, // 这里需要根据实际情况获取
          scanEngine: 'combined',
          isClean: false,
          threatType: scanResult.threatType,
          threatName: scanResult.threatName,
          threatLevel: scanResult.threatLevel,
          scanDetails: {
            ...scanResult.scanDetails,
            quarantinePath,
            quarantinedAt: new Date()
          },
          signaturesFound: scanResult.signaturesFound,
          scannedAt: new Date()
        }
      });

      logger.warn('File quarantined', {
        originalPath: filePath,
        quarantinePath,
        threat: scanResult.threatName
      });

    } catch (error) {
      logger.error('Failed to quarantine file', {
        filePath,
        error: error.message
      });
    }
  }

  /**
   * 检查文件是否存在
   */
  private async checkFileExists(filePath: string): Promise<void> {
    try {
      await fs.access(filePath);
    } catch (error) {
      throw new Error(`File does not exist: ${filePath}`);
    }
  }

  /**
   * 验证文件大小
   */
  private async validateFileSize(filePath: string, originalName: string, maxFileSize?: number, result: ValidationResult): Promise<void> {
    const stats = await fs.stat(filePath);
    const fileExtension = path.extname(originalName).toLowerCase().substring(1);
    const fileType = this.getFileType(fileExtension);

    // 检查绝对最大值
    const absoluteMaxSize = 5 * 1024 * 1024 * 1024; // 5GB
    if (stats.size > absoluteMaxSize) {
      result.isValid = false;
      result.errors.push(`File size exceeds absolute maximum limit of 5GB`);
      return;
    }

    // 检查类型特定限制
    const typeMaxSize = this.MAX_FILE_SIZES[fileType] || this.MAX_FILE_SIZES.document;
    if (stats.size > typeMaxSize) {
      result.isValid = false;
      result.errors.push(`File size exceeds maximum limit for ${fileType} files (${typeMaxSize / 1024 / 1024}MB)`);
      return;
    }

    // 检查自定义限制
    if (maxFileSize && stats.size > maxFileSize) {
      result.isValid = false;
      result.errors.push(`File size exceeds maximum allowed size (${maxFileSize / 1024 / 1024}MB)`);
      return;
    }
  }

  /**
   * 验证文件扩展名
   */
  private validateFileExtension(fileName: string, allowedTypes: string[], result: ValidationResult): void {
    const extension = path.extname(fileName).toLowerCase().substring(1);

    // 检查危险扩展名
    if (this.DANGEROUS_EXTENSIONS.includes(extension)) {
      result.isValid = false;
      result.errors.push(`Dangerous file type not allowed: .${extension}`);
      return;
    }

    // 检查是否在允许列表中
    if (!allowedTypes.includes(extension) && !allowedTypes.includes('*')) {
      result.isValid = false;
      result.errors.push(`File type not allowed: .${extension}. Allowed types: ${allowedTypes.join(', ')}`);
    }
  }

  /**
   * 检查文件签名
   */
  private async checkFileSignature(filePath: string, originalName: string, result: ValidationResult): Promise<void> {
    const fileBuffer = await fs.readFile(filePath);
    const hexSignature = fileBuffer.slice(0, 32).toString('hex').toUpperCase();
    const expectedExtension = path.extname(originalName).toLowerCase().substring(1);

    let matchedType = null;

    for (const [type, signatures] of Object.entries(this.FILE_SIGNATURES)) {
      for (const signature of signatures) {
        if (hexSignature.startsWith(signature.replace(/\s/g, ''))) {
          matchedType = type;
          break;
        }
      }
      if (matchedType) break;
    }

    result.metadata.detectedType = matchedType;

    // 检查文件签名是否与扩展名匹配
    if (matchedType && expectedExtension !== matchedType) {
      result.warnings.push(`File signature indicates ${matchedType} but extension is ${expectedExtension}`);

      // 对于某些类型，不匹配可能是可疑的
      const criticalTypes = ['exe', 'bat', 'cmd', 'scr', 'js'];
      if (criticalTypes.includes(matchedType)) {
        result.isValid = false;
        result.errors.push(`Suspicious file: Extension mismatch (detected: ${matchedType}, extension: ${expectedExtension})`);
      }
    }
  }

  /**
   * 提取文件元数据
   */
  private async extractFileMetadata(filePath: string, originalName: string, result: ValidationResult): Promise<void> {
    const extension = path.extname(originalName).toLowerCase().substring(1);

    try {
      switch (extension) {
        case 'jpg':
        case 'jpeg':
        case 'png':
        case 'gif':
        case 'bmp':
        case 'webp':
          await this.extractImageMetadata(filePath, result);
          break;
        case 'mp4':
        case 'avi':
        case 'mov':
        case 'wmv':
        case 'flv':
          await this.extractVideoMetadata(filePath, result);
          break;
        case 'mp3':
        case 'wav':
        case 'aac':
        case 'ogg':
          await this.extractAudioMetadata(filePath, result);
          break;
        case 'pdf':
          await this.extractPdfMetadata(filePath, result);
          break;
      }
    } catch (error) {
      result.warnings.push(`Failed to extract metadata: ${error.message}`);
    }
  }

  /**
   * 提取图片元数据
   */
  private async extractImageMetadata(filePath: string, result: ValidationResult): Promise<void> {
    try {
      // 这里可以使用 sharp 库来获取图片信息
      const sharp = require('sharp');
      const metadata = await sharp(filePath).metadata();

      result.metadata.dimensions = {
        width: metadata.width,
        height: metadata.height
      };
      result.metadata.actualMimeType = metadata.format;
    } catch (error) {
      // Sharp 不可用时的备用方案
      logger.warn('Failed to extract image metadata with sharp', { error: error.message });
    }
  }

  /**
   * 提取视频元数据
   */
  private async extractVideoMetadata(filePath: string, result: ValidationResult): Promise<void> {
    try {
      // 使用 ffprobe 获取视频信息
      const { stdout } = await execAsync(`ffprobe -v quiet -print_format json -show_format -show_streams "${filePath}"`);
      const metadata = JSON.parse(stdout);

      const videoStream = metadata.streams.find(stream => stream.codec_type === 'video');
      if (videoStream) {
        result.metadata.dimensions = {
          width: videoStream.width,
          height: videoStream.height
        };
        result.metadata.duration = videoStream.duration;
      }

      result.metadata.actualMimeType = metadata.format.format_name;
    } catch (error) {
      logger.warn('Failed to extract video metadata', { error: error.message });
    }
  }

  /**
   * 提取音频元数据
   */
  private async extractAudioMetadata(filePath: string, result: ValidationResult): Promise<void> {
    try {
      const { stdout } = await execAsync(`ffprobe -v quiet -print_format json -show_format "${filePath}"`);
      const metadata = JSON.parse(stdout);

      result.metadata.duration = parseFloat(metadata.format.duration);
      result.metadata.actualMimeType = metadata.format.format_name;
    } catch (error) {
      logger.warn('Failed to extract audio metadata', { error: error.message });
    }
  }

  /**
   * 提取PDF元数据
   */
  private async extractPdfMetadata(filePath: string, result: ValidationResult): Promise<void> {
    try {
      // 这里可以使用 pdf-parse 或其他PDF库
      // 暂时跳过具体实现
      result.metadata.pageCount = 0;
      result.metadata.actualMimeType = 'application/pdf';
    } catch (error) {
      logger.warn('Failed to extract PDF metadata', { error: error.message });
    }
  }

  /**
   * 验证文件内容
   */
  private async validateFileContent(filePath: string, originalName: string, result: ValidationResult): Promise<void> {
    const extension = path.extname(originalName).toLowerCase().substring(1);
    const stats = await fs.stat(filePath);

    // 检查空文件
    if (stats.size === 0) {
      result.isValid = false;
      result.errors.push('File is empty');
      return;
    }

    // 检查文件是否为纯文本但扩展名不是文本类型
    const textExtensions = ['txt', 'md', 'csv', 'json', 'xml', 'yaml', 'yml'];
    if (!textExtensions.includes(extension)) {
      try {
        const sample = await fs.readFile(filePath, { encoding: 'utf-8', start: 0, end: Math.min(1024, stats.size - 1) });

        // 如果文件看起来像纯文本但扩展名不是文本类型，给出警告
        if (this.isLikelyText(sample)) {
          result.warnings.push('File appears to be text but has non-text extension');
        }
      } catch (error) {
        // 不是文本文件，这是正常的
      }
    }
  }

  /**
   * 判断内容是否像文本
   */
  private isLikelyText(sample: string): boolean {
    const textCharacters = sample.match(/[\x20-\x7E\r\n\t]/g) || [];
    const totalCharacters = sample.length;
    const textRatio = textCharacters.length / totalCharacters;

    return textRatio > 0.95;
  }

  /**
   * 获取文件类型
   */
  private getFileType(extension: string): string {
    const imageTypes = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp'];
    const videoTypes = ['mp4', 'avi', 'mov', 'wmv', 'flv', 'mkv', 'webm'];
    const audioTypes = ['mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a'];
    const documentTypes = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'md'];
    const archiveTypes = ['zip', 'rar', '7z', 'tar', 'gz'];

    if (imageTypes.includes(extension)) return 'image';
    if (videoTypes.includes(extension)) return 'video';
    if (audioTypes.includes(extension)) return 'audio';
    if (documentTypes.includes(extension)) return 'document';
    if (archiveTypes.includes(extension)) return 'archive';

    return 'document';
  }

  /**
   * 获取允许的文件类型
   */
  private getAllowedTypes(): string[] {
    return [
      'pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx',
      'mp4', 'avi', 'mov', 'wmv', 'flv', 'mkv', 'webm',
      'mp3', 'wav', 'aac', 'ogg', 'flac', 'm4a',
      'jpg', 'jpeg', 'png', 'gif', 'bmp', 'svg', 'webp',
      'txt', 'md', 'csv', 'json', 'xml', 'yaml', 'yml',
      'zip', 'rar', '7z', 'tar', 'gz'
    ];
  }

  /**
   * 确定威胁等级
   */
  private determineThreatLevel(threatName?: string): 'low' | 'medium' | 'high' | 'critical' {
    if (!threatName) return 'medium';

    const highThreats = ['trojan', 'virus', 'worm', 'ransomware', 'rootkit'];
    const criticalThreats = ['backdoor', 'keylogger', 'spyware', 'botnet'];

    threatName = threatName.toLowerCase();

    if (criticalThreats.some(threat => threatName.includes(threat))) {
      return 'critical';
    }

    if (highThreats.some(threat => threatName.includes(threat))) {
      return 'high';
    }

    return 'medium';
  }
}

export const fileValidationService = new FileValidationService();