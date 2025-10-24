import express from 'express';
import { body, query } from 'express-validator';
import ExportController from '../controllers/export.controller';
import { authenticateToken, requireRole } from '../middleware/auth.middleware';
import { asyncHandler } from '../middleware/asyncHandler';

const router = express.Router();
const exportController = new ExportController();

// 验证中间件
const exportValidation = [
  body('type').isIn(['user_behavior', 'course_performance', 'learning_effectiveness', 'ai_usage', 'financial', 'dashboard'])
    .withMessage('Invalid export type'),
  body('format').isIn(['excel', 'csv', 'json', 'pdf'])
    .withMessage('Format must be excel, csv, json, or pdf'),
  body('filters').optional().isObject(),
  body('options').optional().isObject()
];

const shareValidation = [
  body('type').isIn(['link', 'email', 'embed'])
    .withMessage('Invalid share type'),
  body('recipients').optional().isArray(),
  body('permissions').isObject().withMessage('Permissions are required'),
  body('permissions.canDownload').isBoolean().withMessage('canDownload must be boolean'),
  body('permissions.canShare').isBoolean().withMessage('canShare must be boolean'),
  body('permissions.expiresAt').optional().isISO8601().withMessage('expiresAt must be a valid date'),
  body('permissions.password').optional().isString()
];

const batchExportValidation = [
  body('exports').isArray({ min: 1, max: 10 }).withMessage('Exports must be an array with 1-10 items'),
  body('exports.*').custom((value) => {
    if (!value.type || !value.format) {
      throw new Error('Each export must have type and format');
    }
    return true;
  })
];

// 主要导出功能

// 导出数据
router.post(
  '/',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  exportValidation,
  asyncHandler(exportController.exportData)
);

// 预览导出数据
router.post(
  '/preview',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  [body('type').isIn(['user_behavior', 'course_performance', 'learning_effectiveness', 'ai_usage', 'financial', 'dashboard'])],
  asyncHandler(exportController.previewExport)
);

// 批量导出
router.post(
  '/batch',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  batchExportValidation,
  asyncHandler(exportController.batchExport)
);

// 导出历史和管理

// 获取导出历史
router.get(
  '/history',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('type').optional().isIn(['user_behavior', 'course_performance', 'learning_effectiveness', 'ai_usage', 'financial', 'dashboard']),
    query('format').optional().isIn(['excel', 'csv', 'json', 'pdf']),
    query('status').optional().isIn(['generating', 'completed', 'failed'])
  ],
  asyncHandler(exportController.getExportHistory)
);

// 获取导出统计
router.get(
  '/stats',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  asyncHandler(exportController.getExportStats)
);

// 下载导出文件
router.get(
  '/download/:exportId',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  asyncHandler(exportController.downloadExport)
);

// 删除导出文件
router.delete(
  '/:exportId',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  asyncHandler(exportController.deleteExport)
);

// 分享功能

// 分享导出文件
router.post(
  '/:exportId/share',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  shareValidation,
  asyncHandler(exportController.shareExport)
);

// 获取分享的文件
router.get(
  '/shared/:shareId',
  // 公开访问，不需要认证
  [
    query('password').optional().isString()
  ],
  asyncHandler(exportController.getSharedFile)
);

// 模板和工具

// 获取导出模板
router.get(
  '/templates',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  asyncHandler(exportController.getExportTemplates)
);

// 快速导出（使用模板）
router.post(
  '/quick',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  [
    body('templateId').notEmpty().withMessage('Template ID is required'),
    body('filters').optional().isObject(),
    body('format').optional().isIn(['excel', 'csv', 'pdf'])
  ],
  asyncHandler(async (req, res) => {
    try {
      const { templateId, filters, format } = req.body;
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: 'User not authenticated'
        });
      }

      // 这里应该根据templateId获取预配置的导出设置
      // 然后调用exportService.exportData

      res.json({
        success: true,
        message: 'Quick export initiated successfully',
        data: {
          exportId: `export_${Date.now()}`,
          templateId,
          status: 'processing'
        }
      });
    } catch (error) {
      console.error('Quick export error:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to initiate quick export'
      });
    }
  })
);

// 导出配置管理

// 保存导出配置
router.post(
  '/configs',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  [
    body('name').notEmpty().withMessage('Config name is required'),
    body('type').isIn(['user_behavior', 'course_performance', 'learning_effectiveness', 'ai_usage', 'financial', 'dashboard']),
    body('format').isIn(['excel', 'csv', 'json', 'pdf']),
    body('filters').isObject(),
    body('isDefault').optional().isBoolean()
  ],
  asyncHandler(async (req, res) => {
    try {
      const userId = req.user?.id;
      const configData = {
        ...req.body,
        createdBy: userId
      };

      // 这里应该保存配置到数据库
      console.log('Saving export config:', configData);

      res.json({
        success: true,
        message: 'Export configuration saved successfully',
        data: {
          id: `config_${Date.now()}`,
          ...configData
        }
      });
    } catch (error) {
      console.error('Save export config error:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to save export configuration'
      });
    }
  })
);

// 获取导出配置列表
router.get(
  '/configs',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('type').optional().isIn(['user_behavior', 'course_performance', 'learning_effectiveness', 'ai_usage', 'financial', 'dashboard'])
  ],
  asyncHandler(async (req, res) => {
    try {
      const userId = req.user?.id;
      const { page = 1, limit = 20, type } = req.query;

      // 这里应该从数据库获取配置
      const mockConfigs = [
        {
          id: 'config_1',
          name: '月度用户行为报告',
          type: 'user_behavior',
          format: 'excel',
          filters: { timeRange: 'month', includeCharts: true },
          isDefault: true,
          createdAt: '2024-01-10T10:00:00Z'
        },
        {
          id: 'config_2',
          name: '课程表现详细分析',
          type: 'course_performance',
          format: 'excel',
          filters: { timeRange: 'month', includeRawData: true },
          isDefault: false,
          createdAt: '2024-01-08T15:30:00Z'
        }
      ];

      res.json({
        success: true,
        message: 'Export configurations retrieved successfully',
        data: {
          configs: mockConfigs,
          pagination: {
            page: parseInt(page as string),
            limit: parseInt(limit as string),
            total: mockConfigs.length,
            totalPages: 1
          }
        }
      });
    } catch (error) {
      console.error('Get export configs error:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get export configurations'
      });
    }
  })
);

// 使用配置导出
router.post(
  '/configs/:configId/export',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  [
    body('filters').optional().isObject(),
    body('format').optional().isIn(['excel', 'csv', 'pdf'])
  ],
  asyncHandler(async (req, res) => {
    try {
      const { configId } = req.params;
      const { filters, format } = req.body;
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          success: false,
          message: 'User not authenticated'
        });
      }

      // 这里应该根据configId获取配置并执行导出
      console.log(`Exporting with config ${configId} for user ${userId}`);

      res.json({
        success: true,
        message: 'Export initiated successfully',
        data: {
          exportId: `export_${Date.now()}`,
          configId,
          status: 'processing'
        }
      });
    } catch (error) {
      console.error('Export with config error:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to export with configuration'
      });
    }
  })
);

export default router;