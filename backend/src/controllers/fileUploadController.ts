import { Request, Response } from 'express';
import multer from 'multer';
import { body, param, query, validationResult } from 'express-validator';
import winston from 'winston';
import { fileUploadService, UploadProgress } from '../services/fileUploadService';
import { fileValidationService } from '../services/fileValidationService';
import { cloudStorageService } from '../services/cloudStorageService';
import { videoProcessingService } from '../services/videoProcessingService';
import { filePreviewService } from '../services/filePreviewService';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'logs/upload-controller.log' }),
    new winston.transports.Console({ format: winston.format.simple() })
  ]
});

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024 * 1024, // 5GB max file size
    fieldSize: 1024 * 1024, // 1MB max field size
  },
  fileFilter: (req, file, cb) => {
    // Basic file type filtering - more detailed validation happens in the service
    const allowedMimes = [
      'image/jpeg', 'image/png', 'image/gif', 'image/webp', 'image/bmp',
      'video/mp4', 'video/webm', 'video/ogg', 'video/quicktime', 'video/x-msvideo',
      'audio/mpeg', 'audio/wav', 'audio/ogg', 'audio/aac',
      'application/pdf',
      'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'text/plain', 'text/csv', 'text/markdown',
      'application/zip', 'application/x-rar-compressed', 'application/x-7z-compressed'
    ];

    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`File type ${file.mimetype} is not allowed`));
    }
  }
});

export class FileUploadController {
  /**
   * Initialize file upload
   */
  async initializeUpload(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const {
        fileName,
        fileSize,
        mimeType,
        chunkSize,
        accessLevel = 'private',
        organizationId,
        metadata = {}
      } = req.body;

      const userId = (req as any).user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const uploadOptions = {
        userId,
        organizationId: organizationId ? parseInt(organizationId) : undefined,
        fileName,
        fileSize: parseInt(fileSize),
        mimeType,
        chunkSize: chunkSize ? parseInt(chunkSize) : undefined,
        accessLevel,
        metadata
      };

      const result = await fileUploadService.initializeUpload(uploadOptions);

      res.json({
        success: true,
        data: result
      });

    } catch (error) {
      logger.error('Failed to initialize upload', { error: error.message, body: req.body });
      res.status(500).json({
        error: 'Failed to initialize upload',
        message: error.message
      });
    }
  }

  /**
   * Upload file chunk
   */
  async uploadChunk(req: Request, res: Response): Promise<void> {
    try {
      const { taskId } = req.params;
      const { chunkIndex, chunkHash } = req.body;
      const chunkData = req.file?.buffer;

      if (!chunkData) {
        res.status(400).json({ error: 'No chunk data provided' });
        return;
      }

      const result = await fileUploadService.uploadChunk(
        taskId,
        parseInt(chunkIndex),
        chunkData,
        chunkHash
      );

      res.json({
        success: true,
        data: result
      });

    } catch (error) {
      logger.error('Failed to upload chunk', {
        taskId: req.params.taskId,
        chunkIndex: req.body.chunkIndex,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to upload chunk',
        message: error.message
      });
    }
  }

  /**
   * Complete file upload
   */
  async completeUpload(req: Request, res: Response): Promise<void> {
    try {
      const { taskId } = req.params;
      const { processVideo = false, videoOptions = {} } = req.body;

      const userId = (req as any).user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      // Complete the upload
      const uploadResult = await fileUploadService.completeUpload(taskId);

      // Get upload task details for validation and processing
      const uploadTask = await prisma.uploadTask.findUnique({
        where: { taskId },
        include: {
          chunks: true
        }
      });

      if (!uploadTask) {
        res.status(404).json({ error: 'Upload task not found' });
        return;
      }

      let validationResult;
      let processingResult = null;

      try {
        // Validate the file
        validationResult = await fileValidationService.validateFile(
          uploadTask.storagePath!,
          uploadTask.originalFileName,
          {
            scanForMalware: true,
            checkFileSignature: true,
            extractMetadata: true
          }
        );

        if (!validationResult.isValid) {
          // Mark upload as failed if validation fails
          await prisma.uploadTask.update({
            where: { id: uploadTask.id },
            data: {
              status: 'failed',
              errorMessage: `Validation failed: ${validationResult.errors.join(', ')}`
            }
          });

          res.status(400).json({
            error: 'File validation failed',
            details: validationResult.errors
          });
          return;
        }

        // Update metadata with validation results
        await prisma.uploadTask.update({
          where: { id: uploadTask.id },
          data: {
            metadata: {
              ...uploadTask.metadata,
              validation: validationResult.metadata
            }
          }
        });

      } catch (validationError) {
        logger.error('File validation failed', {
          taskId,
          error: validationError.message
        });

        // Continue with upload but mark validation issue
        await prisma.uploadTask.update({
          where: { id: uploadTask.id },
          data: {
            metadata: {
              ...uploadTask.metadata,
              validationError: validationError.message
            }
          }
        });
      }

      // Process video if requested and file is a video
      if (processVideo && uploadTask.mimeType.startsWith('video/')) {
        try {
          processingResult = await videoProcessingService.processVideo(
            uploadTask.storagePath!,
            uploadTask.id,
            videoOptions
          );

          if (processingResult.success) {
            // Update upload task with processing results
            await prisma.uploadTask.update({
              where: { id: uploadTask.id },
              data: {
                metadata: {
                  ...uploadTask.metadata,
                  videoProcessing: processingResult.metadata
                }
              }
            });
          }

        } catch (processingError) {
          logger.error('Video processing failed', {
            taskId,
            error: processingError.message
          });

          // Don't fail the upload, just log the error
          processingResult = {
            success: false,
            error: processingError.message
          };
        }
      }

      // Upload to cloud storage if configured
      let cloudUploadResult = null;
      if (process.env.STORAGE_PROVIDER !== 'local') {
        try {
          cloudUploadResult = await cloudStorageService.uploadFile(
            uploadTask.storagePath!,
            {
              key: `${uploadTask.userId}/${uploadTask.fileName}`,
              contentType: uploadTask.mimeType,
              metadata: {
                originalName: uploadTask.originalFileName,
                uploadedBy: uploadTask.userId.toString(),
                uploadedAt: new Date().toISOString()
              }
            }
          );

          // Update upload task with cloud storage info
          await prisma.uploadTask.update({
            where: { id: uploadTask.id },
            data: {
              storageType: process.env.STORAGE_PROVIDER as any,
              storagePath: cloudUploadResult.key
            }
          });

        } catch (cloudError) {
          logger.error('Cloud upload failed', {
            taskId,
            error: cloudError.message
          });

          // Don't fail the upload, just log the error
          cloudUploadResult = {
            success: false,
            error: cloudError.message
          };
        }
      }

      res.json({
        success: true,
        data: {
          fileId: uploadResult.fileId,
          fileUrl: uploadResult.fileUrl,
          validation: validationResult,
          videoProcessing: processingResult,
          cloudStorage: cloudUploadResult
        }
      });

    } catch (error) {
      logger.error('Failed to complete upload', {
        taskId: req.params.taskId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to complete upload',
        message: error.message
      });
    }
  }

  /**
   * Get upload progress
   */
  async getUploadProgress(req: Request, res: Response): Promise<void> {
    try {
      const { taskId } = req.params;

      const progress = fileUploadService.getUploadProgress(taskId);

      if (!progress) {
        res.status(404).json({ error: 'Upload task not found' });
        return;
      }

      res.json({
        success: true,
        data: progress
      });

    } catch (error) {
      logger.error('Failed to get upload progress', {
        taskId: req.params.taskId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to get upload progress',
        message: error.message
      });
    }
  }

  /**
   * Resume upload
   */
  async resumeUpload(req: Request, res: Response): Promise<void> {
    try {
      const { taskId } = req.params;

      const result = await fileUploadService.resumeUpload(taskId);

      res.json({
        success: true,
        data: result
      });

    } catch (error) {
      logger.error('Failed to resume upload', {
        taskId: req.params.taskId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to resume upload',
        message: error.message
      });
    }
  }

  /**
   * Pause upload
   */
  async pauseUpload(req: Request, res: Response): Promise<void> {
    try {
      const { taskId } = req.params;

      await fileUploadService.pauseUpload(taskId);

      res.json({
        success: true,
        message: 'Upload paused successfully'
      });

    } catch (error) {
      logger.error('Failed to pause upload', {
        taskId: req.params.taskId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to pause upload',
        message: error.message
      });
    }
  }

  /**
   * Cancel upload
   */
  async cancelUpload(req: Request, res: Response): Promise<void> {
    try {
      const { taskId } = req.params;

      await fileUploadService.cancelUpload(taskId);

      res.json({
        success: true,
        message: 'Upload cancelled successfully'
      });

    } catch (error) {
      logger.error('Failed to cancel upload', {
        taskId: req.params.taskId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to cancel upload',
        message: error.message
      });
    }
  }

  /**
   * Get uploaded chunks list
   */
  async getUploadedChunks(req: Request, res: Response): Promise<void> {
    try {
      const { taskId } = req.params;

      const chunks = await fileUploadService.getUploadedChunks(taskId);

      res.json({
        success: true,
        data: { chunks }
      });

    } catch (error) {
      logger.error('Failed to get uploaded chunks', {
        taskId: req.params.taskId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to get uploaded chunks',
        message: error.message
      });
    }
  }

  /**
   * Upload file directly (for smaller files)
   */
  async uploadFileDirectly(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      if (!req.file) {
        res.status(400).json({ error: 'No file provided' });
        return;
      }

      const userId = (req as any).user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const { accessLevel = 'private', organizationId, metadata = {} } = req.body;

      // Initialize upload
      const uploadOptions = {
        userId,
        organizationId: organizationId ? parseInt(organizationId) : undefined,
        fileName: req.file.originalname,
        fileSize: req.file.size,
        mimeType: req.file.mimetype,
        chunkSize: req.file.size, // Single chunk
        accessLevel,
        metadata
      };

      const initResult = await fileUploadService.initializeUpload(uploadOptions);

      // Upload the single chunk
      await fileUploadService.uploadChunk(
        initResult.taskId,
        0,
        req.file.buffer
      );

      // Complete upload
      const completeResult = await fileUploadService.completeUpload(initResult.taskId);

      res.json({
        success: true,
        data: {
          fileId: completeResult.fileId,
          fileUrl: completeResult.fileUrl,
          fileName: req.file.originalname,
          fileSize: req.file.size,
          mimeType: req.file.mimetype
        }
      });

    } catch (error) {
      logger.error('Failed to upload file directly', {
        fileName: req.file?.originalname,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to upload file',
        message: error.message
      });
    }
  }

  /**
   * Get file preview
   */
  async getFilePreview(req: Request, res: Response): Promise<void> {
    try {
      const { fileId } = req.params;
      const {
        width,
        height,
        quality,
        format,
        page,
        time
      } = req.query;

      const uploadTaskId = parseInt(fileId);

      // Check if user has access to the file
      const uploadTask = await prisma.uploadTask.findUnique({
        where: { id: uploadTaskId }
      });

      if (!uploadTask) {
        res.status(404).json({ error: 'File not found' });
        return;
      }

      const userId = (req as any).user?.id;
      if (uploadTask.userId !== userId && uploadTask.accessLevel !== 'public') {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      const options = {
        width: width ? parseInt(width as string) : undefined,
        height: height ? parseInt(height as string) : undefined,
        quality: quality ? parseInt(quality as string) : undefined,
        format: format as any,
        page: page ? parseInt(page as string) : undefined,
        time: time ? parseFloat(time as string) : undefined
      };

      const preview = await filePreviewService.generatePreview(uploadTaskId, options);

      res.setHeader('Content-Type', preview.mimeType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(preview.buffer);

    } catch (error) {
      logger.error('Failed to generate file preview', {
        fileId: req.params.fileId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to generate preview',
        message: error.message
      });
    }
  }

  /**
   * Stream file
   */
  async streamFile(req: Request, res: Response): Promise<void> {
    try {
      const { fileId } = req.params;
      const uploadTaskId = parseInt(fileId);

      // Check if user has access to the file
      const uploadTask = await prisma.uploadTask.findUnique({
        where: { id: uploadTaskId }
      });

      if (!uploadTask) {
        res.status(404).json({ error: 'File not found' });
        return;
      }

      const userId = (req as any).user?.id;
      if (uploadTask.userId !== userId && uploadTask.accessLevel !== 'public') {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      // Handle range requests
      const rangeHeader = req.headers.range;
      const range = rangeHeader ? this.parseRangeHeader(rangeHeader) : undefined;

      const options = {
        range,
        quality: req.query.quality as any,
        resolution: req.query.resolution as string
      };

      await filePreviewService.streamFile(uploadTaskId, res, options);

    } catch (error) {
      logger.error('Failed to stream file', {
        fileId: req.params.fileId,
        error: error.message
      });

      if (!res.headersSent) {
        res.status(500).json({
          error: 'Failed to stream file',
          message: error.message
        });
      }
    }
  }

  /**
   * Get preview info
   */
  async getPreviewInfo(req: Request, res: Response): Promise<void> {
    try {
      const { fileId } = req.params;
      const uploadTaskId = parseInt(fileId);

      // Check if user has access to the file
      const uploadTask = await prisma.uploadTask.findUnique({
        where: { id: uploadTaskId }
      });

      if (!uploadTask) {
        res.status(404).json({ error: 'File not found' });
        return;
      }

      const userId = (req as any).user?.id;
      if (uploadTask.userId !== userId && uploadTask.accessLevel !== 'public') {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      const previewInfo = await filePreviewService.getPreviewInfo(uploadTaskId);

      res.json({
        success: true,
        data: previewInfo
      });

    } catch (error) {
      logger.error('Failed to get preview info', {
        fileId: req.params.fileId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to get preview info',
        message: error.message
      });
    }
  }

  /**
   * List user files
   */
  async listUserFiles(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const {
        page = 1,
        limit = 20,
        fileType,
        status,
        search
      } = req.query;

      const skip = (parseInt(page as string) - 1) * parseInt(limit as string);
      const take = parseInt(limit as string);

      const where: any = { userId };

      if (fileType) {
        where.fileType = fileType;
      }

      if (status) {
        where.status = status;
      }

      if (search) {
        where.OR = [
          { originalFileName: { contains: search as string, mode: 'insensitive' } },
          { fileName: { contains: search as string, mode: 'insensitive' } }
        ];
      }

      const [files, total] = await Promise.all([
        prisma.uploadTask.findMany({
          where,
          select: {
            id: true,
            taskId: true,
            originalFileName: true,
            fileName: true,
            fileSize: true,
            fileType: true,
            mimeType: true,
            status: true,
            accessLevel: true,
            createdAt: true,
            updatedAt: true,
            metadata: true
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take
        }),
        prisma.uploadTask.count({ where })
      ]);

      res.json({
        success: true,
        data: {
          files,
          pagination: {
            page: parseInt(page as string),
            limit: take,
            total,
            totalPages: Math.ceil(total / take)
          }
        }
      });

    } catch (error) {
      logger.error('Failed to list user files', {
        userId: (req as any).user?.id,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to list files',
        message: error.message
      });
    }
  }

  /**
   * Parse range header
   */
  private parseRangeHeader(rangeHeader: string): { start: number; end: number } | undefined {
    const matches = rangeHeader.match(/bytes=(\d+)-(\d*)/);
    if (!matches) {
      return undefined;
    }

    const start = parseInt(matches[1]);
    const end = matches[2] ? parseInt(matches[2]) : undefined;

    return { start, end: end || start + 1024 * 1024 - 1 }; // Default 1MB chunks
  }
}

export const fileUploadController = new FileUploadController();

// Validation middleware
export const validateInitializeUpload = [
  body('fileName').notEmpty().withMessage('File name is required'),
  body('fileSize').isInt({ min: 1 }).withMessage('File size must be a positive integer'),
  body('mimeType').notEmpty().withMessage('MIME type is required'),
  body('chunkSize').optional().isInt({ min: 1024 }).withMessage('Chunk size must be at least 1024 bytes'),
  body('accessLevel').optional().isIn(['private', 'organization', 'course', 'public']).withMessage('Invalid access level'),
  body('organizationId').optional().isInt().withMessage('Organization ID must be an integer')
];

export const validateUploadChunk = [
  param('taskId').isUUID().withMessage('Invalid task ID'),
  body('chunkIndex').isInt({ min: 0 }).withMessage('Chunk index must be a non-negative integer'),
  body('chunkHash').optional().isLength({ min: 64, max: 64 }).withMessage('Chunk hash must be 64 characters')
];

export const validateCompleteUpload = [
  param('taskId').isUUID().withMessage('Invalid task ID'),
  body('processVideo').optional().isBoolean().withMessage('processVideo must be a boolean'),
  body('videoOptions').optional().isObject().withMessage('videoOptions must be an object')
];

export const validateGetPreview = [
  param('fileId').isInt().withMessage('File ID must be an integer'),
  query('width').optional().isInt({ min: 1, max: 4096 }).withMessage('Width must be between 1 and 4096'),
  query('height').optional().isInt({ min: 1, max: 4096 }).withMessage('Height must be between 1 and 4096'),
  query('quality').optional().isInt({ min: 1, max: 100 }).withMessage('Quality must be between 1 and 100'),
  query('format').optional().isIn(['jpeg', 'png', 'webp']).withMessage('Invalid format'),
  query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
  query('time').optional().isFloat({ min: 0 }).withMessage('Time must be a non-negative number')
];

// Multer middleware for chunk uploads
export const uploadChunk = upload.single('chunk');
export const uploadFileDirectly = upload.single('file');