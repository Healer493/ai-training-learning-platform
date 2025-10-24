import { Request, Response } from 'express';
import { body, param, query, validationResult } from 'express-validator';
import winston from 'winston';
import { fileManagementService } from '../services/fileManagementService';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'logs/file-management-controller.log' }),
    new winston.transports.Console({ format: winston.format.simple() })
  ]
});

export class FileManagementController {
  /**
   * Create file version
   */
  async createVersion(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const { fileId } = req.params;
      const {
        versionName,
        versionDescription,
        changeSummary,
        metadata,
        isDraft = false
      } = req.body;

      const userId = (req as any).user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const result = await fileManagementService.createFileVersion(
        parseInt(fileId),
        {
          versionName,
          versionDescription,
          changeSummary,
          metadata,
          isDraft
        }
      );

      if (result.success) {
        res.json({
          success: true,
          data: {
            versionId: result.versionId,
            fileId: result.fileId,
            metadata: result.metadata
          }
        });
      } else {
        res.status(400).json({
          error: 'Failed to create version',
          message: result.error
        });
      }

    } catch (error) {
      logger.error('Failed to create file version', {
        fileId: req.params.fileId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to create version',
        message: error.message
      });
    }
  }

  /**
   * Get file versions
   */
  async getVersions(req: Request, res: Response): Promise<void> {
    try {
      const { fileId } = req.params;
      const userId = (req as any).user?.id;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      // Check if user has access to the file
      const uploadTask = await prisma.uploadTask.findUnique({
        where: { id: parseInt(fileId) }
      });

      if (!uploadTask) {
        res.status(404).json({ error: 'File not found' });
        return;
      }

      if (uploadTask.userId !== userId && uploadTask.accessLevel !== 'public') {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      const versions = await fileManagementService.getFileVersions(parseInt(fileId));

      res.json({
        success: true,
        data: { versions }
      });

    } catch (error) {
      logger.error('Failed to get file versions', {
        fileId: req.params.fileId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to get versions',
        message: error.message
      });
    }
  }

  /**
   * Restore file version
   */
  async restoreVersion(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const { fileId, versionId } = req.params;
      const userId = (req as any).user?.id;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      // Check if user has access to the file
      const uploadTask = await prisma.uploadTask.findUnique({
        where: { id: parseInt(fileId) }
      });

      if (!uploadTask) {
        res.status(404).json({ error: 'File not found' });
        return;
      }

      if (uploadTask.userId !== userId) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      const result = await fileManagementService.restoreFileVersion(
        parseInt(fileId),
        parseInt(versionId),
        userId
      );

      if (result.success) {
        res.json({
          success: true,
          data: {
            versionId: result.versionId,
            fileId: result.fileId,
            metadata: result.metadata
          }
        });
      } else {
        res.status(400).json({
          error: 'Failed to restore version',
          message: result.error
        });
      }

    } catch (error) {
      logger.error('Failed to restore file version', {
        fileId: req.params.fileId,
        versionId: req.params.versionId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to restore version',
        message: error.message
      });
    }
  }

  /**
   * Delete file version
   */
  async deleteVersion(req: Request, res: Response): Promise<void> {
    try {
      const { fileId, versionId } = req.params;
      const userId = (req as any).user?.id;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const result = await fileManagementService.deleteFileVersion(
        parseInt(versionId),
        userId
      );

      if (result.success) {
        res.json({
          success: true,
          message: 'Version deleted successfully'
        });
      } else {
        res.status(400).json({
          error: 'Failed to delete version',
          message: result.error
        });
      }

    } catch (error) {
      logger.error('Failed to delete file version', {
        fileId: req.params.fileId,
        versionId: req.params.versionId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to delete version',
        message: error.message
      });
    }
  }

  /**
   * Compare file versions
   */
  async compareVersions(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const { fileId, versionId1, versionId2 } = req.params;
      const userId = (req as any).user?.id;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      // Check if user has access to the file
      const uploadTask = await prisma.uploadTask.findUnique({
        where: { id: parseInt(fileId) }
      });

      if (!uploadTask) {
        res.status(404).json({ error: 'File not found' });
        return;
      }

      if (uploadTask.userId !== userId && uploadTask.accessLevel !== 'public') {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      const comparison = await fileManagementService.compareFileVersions(
        parseInt(versionId1),
        parseInt(versionId2)
      );

      res.json({
        success: true,
        data: { comparison }
      });

    } catch (error) {
      logger.error('Failed to compare file versions', {
        fileId: req.params.fileId,
        versionId1: req.params.versionId1,
        versionId2: req.params.versionId2,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to compare versions',
        message: error.message
      });
    }
  }

  /**
   * Copy file
   */
  async copyFile(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const { fileId } = req.params;
      const {
        newFileName,
        includeVersions = false,
        targetOrganizationId
      } = req.body;

      const userId = (req as any).user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const result = await fileManagementService.copyFile(
        parseInt(fileId),
        userId,
        {
          newFileName,
          includeVersions,
          targetOrganizationId
        }
      );

      if (result.success) {
        res.json({
          success: true,
          data: {
            fileId: result.fileId,
            metadata: result.metadata
          }
        });
      } else {
        res.status(400).json({
          error: 'Failed to copy file',
          message: result.error
        });
      }

    } catch (error) {
      logger.error('Failed to copy file', {
        fileId: req.params.fileId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to copy file',
        message: error.message
      });
    }
  }

  /**
   * Move file
   */
  async moveFile(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const { fileId } = req.params;
      const { targetOrganizationId } = req.body;

      const userId = (req as any).user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const result = await fileManagementService.moveFile(
        parseInt(fileId),
        parseInt(targetOrganizationId),
        userId
      );

      if (result.success) {
        res.json({
          success: true,
          data: {
            fileId: result.fileId,
            metadata: result.metadata
          }
        });
      } else {
        res.status(400).json({
          error: 'Failed to move file',
          message: result.error
        });
      }

    } catch (error) {
      logger.error('Failed to move file', {
        fileId: req.params.fileId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to move file',
        message: error.message
      });
    }
  }

  /**
   * Search files
   */
  async searchFiles(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const {
        query,
        fileType,
        tags,
        dateFrom,
        dateTo,
        sizeMin,
        sizeMax,
        organizationId,
        status,
        sortBy = 'date',
        sortOrder = 'desc',
        page = 1,
        limit = 20
      } = req.query;

      const searchOptions = {
        query: query as string,
        fileType: fileType as string,
        tags: tags ? (tags as string).split(',') : undefined,
        dateFrom: dateFrom ? new Date(dateFrom as string) : undefined,
        dateTo: dateTo ? new Date(dateTo as string) : undefined,
        sizeMin: sizeMin ? parseInt(sizeMin as string) : undefined,
        sizeMax: sizeMax ? parseInt(sizeMax as string) : undefined,
        organizationId: organizationId ? parseInt(organizationId as string) : undefined,
        status: status as string,
        sortBy: sortBy as any,
        sortOrder: sortOrder as any,
        page: parseInt(page as string),
        limit: Math.min(parseInt(limit as string), 100) // Limit max 100 results
      };

      const result = await fileManagementService.searchFiles(searchOptions);

      res.json({
        success: true,
        data: result
      });

    } catch (error) {
      logger.error('Failed to search files', {
        userId: (req as any).user?.id,
        query: req.query,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to search files',
        message: error.message
      });
    }
  }

  /**
   * Get file statistics
   */
  async getStatistics(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.id;
      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const {
        organizationId,
        dateFrom,
        dateTo,
        includeUserStats = false
      } = req.query;

      const stats = await fileManagementService.getFileStatistics(
        organizationId ? parseInt(organizationId as string) : undefined,
        includeUserStats === 'true' ? userId : undefined,
        dateFrom ? new Date(dateFrom as string) : undefined,
        dateTo ? new Date(dateTo as string) : undefined
      );

      res.json({
        success: true,
        data: stats
      });

    } catch (error) {
      logger.error('Failed to get file statistics', {
        userId: (req as any).user?.id,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to get statistics',
        message: error.message
      });
    }
  }

  /**
   * Get file details
   */
  async getFileDetails(req: Request, res: Response): Promise<void> {
    try {
      const { fileId } = req.params;
      const userId = (req as any).user?.id;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const uploadTask = await prisma.uploadTask.findUnique({
        where: { id: parseInt(fileId) },
        include: {
          versions: {
            where: { isCurrent: true },
            select: {
              versionNumber: true,
              versionName: true,
              createdAt: true,
              metadata: true
            }
          },
          _count: {
            select: {
              versions: true,
              chunks: true
            }
          }
        }
      });

      if (!uploadTask) {
        res.status(404).json({ error: 'File not found' });
        return;
      }

      if (uploadTask.userId !== userId && uploadTask.accessLevel !== 'public') {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      res.json({
        success: true,
        data: uploadTask
      });

    } catch (error) {
      logger.error('Failed to get file details', {
        fileId: req.params.fileId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to get file details',
        message: error.message
      });
    }
  }

  /**
   * Delete file
   */
  async deleteFile(req: Request, res: Response): Promise<void> {
    try {
      const { fileId } = req.params;
      const userId = (req as any).user?.id;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const uploadTask = await prisma.uploadTask.findUnique({
        where: { id: parseInt(fileId) }
      });

      if (!uploadTask) {
        res.status(404).json({ error: 'File not found' });
        return;
      }

      if (uploadTask.userId !== userId) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      // Soft delete - mark as deleted
      await prisma.uploadTask.update({
        where: { id: parseInt(fileId) },
        data: {
          status: 'deleted',
          metadata: {
            ...uploadTask.metadata,
            deletedAt: new Date().toISOString(),
            deletedBy: userId
          }
        }
      });

      res.json({
        success: true,
        message: 'File deleted successfully'
      });

    } catch (error) {
      logger.error('Failed to delete file', {
        fileId: req.params.fileId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to delete file',
        message: error.message
      });
    }
  }

  /**
   * Update file metadata
   */
  async updateFileMetadata(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({ errors: errors.array() });
        return;
      }

      const { fileId } = req.params;
      const { metadata, tags, accessLevel } = req.body;
      const userId = (req as any).user?.id;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const uploadTask = await prisma.uploadTask.findUnique({
        where: { id: parseInt(fileId) }
      });

      if (!uploadTask) {
        res.status(404).json({ error: 'File not found' });
        return;
      }

      if (uploadTask.userId !== userId) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      const updateData: any = {};
      if (metadata) updateData.metadata = { ...uploadTask.metadata, ...metadata };
      if (tags) updateData.tags = tags;
      if (accessLevel) updateData.accessLevel = accessLevel;

      const updatedTask = await prisma.uploadTask.update({
        where: { id: parseInt(fileId) },
        data: updateData
      });

      res.json({
        success: true,
        data: updatedTask
      });

    } catch (error) {
      logger.error('Failed to update file metadata', {
        fileId: req.params.fileId,
        error: error.message
      });

      res.status(500).json({
        error: 'Failed to update metadata',
        message: error.message
      });
    }
  }
}

export const fileManagementController = new FileManagementController();

// Validation middleware
export const validateCreateVersion = [
  param('fileId').isInt().withMessage('File ID must be an integer'),
  body('versionName').optional().isString().isLength({ max: 200 }).withMessage('Version name must be at most 200 characters'),
  body('versionDescription').optional().isString().isLength({ max: 1000 }).withMessage('Version description must be at most 1000 characters'),
  body('changeSummary').optional().isString().isLength({ max: 500 }).withMessage('Change summary must be at most 500 characters'),
  body('metadata').optional().isObject().withMessage('Metadata must be an object'),
  body('isDraft').optional().isBoolean().withMessage('isDraft must be a boolean')
];

export const validateRestoreVersion = [
  param('fileId').isInt().withMessage('File ID must be an integer'),
  param('versionId').isInt().withMessage('Version ID must be an integer')
];

export const validateCompareVersions = [
  param('fileId').isInt().withMessage('File ID must be an integer'),
  param('versionId1').isInt().withMessage('Version ID 1 must be an integer'),
  param('versionId2').isInt().withMessage('Version ID 2 must be an integer')
];

export const validateCopyFile = [
  param('fileId').isInt().withMessage('File ID must be an integer'),
  body('newFileName').optional().isString().isLength({ max: 500 }).withMessage('New file name must be at most 500 characters'),
  body('includeVersions').optional().isBoolean().withMessage('includeVersions must be a boolean'),
  body('targetOrganizationId').optional().isInt().withMessage('Target organization ID must be an integer')
];

export const validateMoveFile = [
  param('fileId').isInt().withMessage('File ID must be an integer'),
  body('targetOrganizationId').isInt().withMessage('Target organization ID must be an integer')
];

export const validateUpdateMetadata = [
  param('fileId').isInt().withMessage('File ID must be an integer'),
  body('metadata').optional().isObject().withMessage('Metadata must be an object'),
  body('tags').optional().isArray().withMessage('Tags must be an array'),
  body('accessLevel').optional().isIn(['private', 'organization', 'course', 'public']).withMessage('Invalid access level')
];

export const validateSearchFiles = [
  query('query').optional().isString().isLength({ max: 200 }).withMessage('Search query must be at most 200 characters'),
  query('fileType').optional().isString().withMessage('File type must be a string'),
  query('tags').optional().isString().withMessage('Tags must be a comma-separated string'),
  query('dateFrom').optional().isISO8601().withMessage('Date from must be a valid date'),
  query('dateTo').optional().isISO8601().withMessage('Date to must be a valid date'),
  query('sizeMin').optional().isInt({ min: 0 }).withMessage('Minimum size must be a non-negative integer'),
  query('sizeMax').optional().isInt({ min: 0 }).withMessage('Maximum size must be a non-negative integer'),
  query('organizationId').optional().isInt().withMessage('Organization ID must be an integer'),
  query('status').optional().isString().withMessage('Status must be a string'),
  query('sortBy').optional().isIn(['name', 'size', 'date', 'type']).withMessage('Invalid sort field'),
  query('sortOrder').optional().isIn(['asc', 'desc']).withMessage('Sort order must be asc or desc'),
  query('page').optional().isInt({ min: 1 }).withMessage('Page must be a positive integer'),
  query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100')
];