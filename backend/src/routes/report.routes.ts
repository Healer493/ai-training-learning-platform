import express from 'express';
import { body, query } from 'express-validator';
import ReportController from '../controllers/report.controller';
import { authenticateToken, requireRole } from '../middleware/auth.middleware';
import { asyncHandler } from '../middleware/asyncHandler';

const router = express.Router();
const reportController = new ReportController();

// 验证中间件
const reportConfigValidation = [
  body('name').notEmpty().withMessage('Report name is required'),
  body('type').isIn(['USER_ACTIVITY', 'COURSE_PERFORMANCE', 'LEARNING_PROGRESS', 'FINANCIAL_SUMMARY', 'AI_USAGE_STATS', 'SYSTEM_HEALTH', 'CUSTOM'])
    .withMessage('Invalid report type'),
  body('format').isIn(['excel', 'pdf', 'csv'])
    .withMessage('Format must be excel, pdf, or csv'),
  body('filters').optional().isObject(),
  body('schedule').optional().isObject(),
  body('isActive').optional().isBoolean()
];

const generateReportValidation = [
  body('configId').notEmpty().withMessage('Config ID is required')
];

const updateConfigValidation = [
  body('name').optional().notEmpty().withMessage('Report name cannot be empty'),
  body('type').optional().isIn(['USER_ACTIVITY', 'COURSE_PERFORMANCE', 'LEARNING_PROGRESS', 'FINANCIAL_SUMMARY', 'AI_USAGE_STATS', 'SYSTEM_HEALTH', 'CUSTOM']),
  body('format').optional().isIn(['excel', 'pdf', 'csv']),
  body('filters').optional().isObject(),
  body('schedule').optional().isObject(),
  body('isActive').optional().isBoolean()
];

// 报表配置管理

// 创建报表配置
router.post(
  '/configs',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  reportConfigValidation,
  asyncHandler(reportController.createReportConfig)
);

// 获取报表配置列表
router.get(
  '/configs',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('type').optional().isIn(['USER_ACTIVITY', 'COURSE_PERFORMANCE', 'LEARNING_PROGRESS', 'FINANCIAL_SUMMARY', 'AI_USAGE_STATS', 'SYSTEM_HEALTH', 'CUSTOM']),
    query('isActive').optional().isBoolean()
  ],
  asyncHandler(reportController.getReportConfigs)
);

// 获取单个报表配置
router.get(
  '/configs/:id',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  asyncHandler(reportController.getReportConfig)
);

// 更新报表配置
router.put(
  '/configs/:id',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  updateConfigValidation,
  asyncHandler(reportController.updateReportConfig)
);

// 删除报表配置
router.delete(
  '/configs/:id',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  asyncHandler(reportController.deleteReportConfig)
);

// 报表生成和管理

// 生成报表
router.post(
  '/generate',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  generateReportValidation,
  asyncHandler(reportController.generateReport)
);

// 预览报表
router.post(
  '/preview',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  [
    body('config').isObject().withMessage('Report config is required')
  ],
  asyncHandler(reportController.previewReport)
);

// 获取报表历史
router.get(
  '/history',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  [
    query('page').optional().isInt({ min: 1 }),
    query('limit').optional().isInt({ min: 1, max: 100 }),
    query('type').optional().isIn(['USER_ACTIVITY', 'COURSE_PERFORMANCE', 'LEARNING_PROGRESS', 'FINANCIAL_SUMMARY', 'AI_USAGE_STATS', 'SYSTEM_HEALTH', 'CUSTOM']),
    query('status').optional().isIn(['generating', 'completed', 'failed']),
    query('format').optional().isIn(['excel', 'pdf', 'csv'])
  ],
  asyncHandler(reportController.getReportHistory)
);

// 下载报表
router.get(
  '/download/:id',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  asyncHandler(reportController.downloadReport)
);

// 删除报表
router.delete(
  '/:id',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  asyncHandler(reportController.deleteReport)
);

// 报表模板

// 获取报表模板
router.get(
  '/templates',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  asyncHandler(reportController.getReportTemplates)
);

// 报表调度

// 调度报表生成
router.post(
  '/schedule',
  authenticateToken,
  requireRole(['ADMIN']),
  [
    body('configId').notEmpty().withMessage('Config ID is required'),
    body('schedule').isObject().withMessage('Schedule configuration is required'),
    body('schedule.enabled').isBoolean().withMessage('Schedule enabled must be boolean'),
    body('schedule.frequency').isIn(['daily', 'weekly', 'monthly']).withMessage('Invalid frequency'),
    body('schedule.time').matches(/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/).withMessage('Invalid time format (HH:mm)'),
    body('schedule.recipients').isArray().withMessage('Recipients must be an array')
  ],
  asyncHandler(reportController.scheduleReport)
);

export default router;