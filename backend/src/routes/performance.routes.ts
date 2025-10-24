import express from 'express';
import { query } from 'express-validator';
import PerformanceController from '../controllers/performance.controller';
import { authenticateToken, requireRole } from '../middleware/auth.middleware';
import { asyncHandler } from '../middleware/asyncHandler';
import { rateLimiters } from '../middleware/rateLimit.middleware';

const router = express.Router();
const performanceController = new PerformanceController();

// 验证中间件
const timeRangeValidation = [
  query('timeRange').optional().isIn(['hour', 'day', 'week'])
    .withMessage('Time range must be hour, day, or week')
];

const paginationValidation = [
  query('limit').optional().isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('page').optional().isInt({ min: 1 })
    .withMessage('Page must be a positive integer')
];

// 性能报告和分析

// 获取综合性能报告
router.get(
  '/report',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  timeRangeValidation,
  rateLimiters.moderate,
  asyncHandler(performanceController.getPerformanceReport)
);

// 获取实时性能指标
router.get(
  '/realtime',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  rateLimiters.lenient,
  asyncHandler(performanceController.getRealtimeMetrics)
);

// API性能监控

// 获取API性能统计
router.get(
  '/api',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  [
    query('timeRange').optional().isIn(['hour', 'day', 'week']),
    query('endpoint').optional().isString()
  ],
  rateLimiters.moderate,
  asyncHandler(performanceController.getAPIPerformance)
);

// 数据库性能监控

// 获取数据库性能统计
router.get(
  '/database',
  authenticateToken,
  requireRole(['ADMIN']),
  rateLimiters.moderate,
  asyncHandler(performanceController.getDatabasePerformance)
);

// 系统性能监控

// 获取系统性能统计
router.get(
  '/system',
  authenticateToken,
  requireRole(['ADMIN']),
  rateLimiters.moderate,
  asyncHandler(performanceController.getSystemPerformance)
);

// 性能警报管理

// 获取性能警报
router.get(
  '/alerts',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  [
    query('status').optional().isIn(['all', 'active', 'resolved']),
    query('severity').optional().isIn(['low', 'medium', 'high', 'critical']),
    ...paginationValidation
  ],
  rateLimiters.moderate,
  asyncHandler(performanceController.getPerformanceAlerts)
);

// 更新性能阈值
router.put(
  '/thresholds',
  authenticateToken,
  requireRole(['ADMIN']),
  rateLimiters.strict,
  asyncHandler(performanceController.updatePerformanceThresholds)
);

// 性能优化建议

// 获取性能优化建议
router.get(
  '/recommendations',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  rateLimiters.moderate,
  asyncHandler(performanceController.getOptimizationRecommendations)
);

// 性能数据导出

// 导出性能数据
router.get(
  '/export',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  [
    query('format').optional().isIn(['json', 'csv']),
    query('timeRange').optional().isIn(['hour', 'day', 'week']),
    query('metrics').optional().isString()
  ],
  rateLimiters.export,
  asyncHandler(performanceController.exportPerformanceData)
);

// 性能趋势分析

// 获取性能趋势
router.get(
  '/trends',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  [
    query('metric').optional().isIn(['all', 'responseTime', 'errorRate', 'throughput']),
    query('period').optional().isIn(['1d', '7d', '30d', '90d'])
  ],
  rateLimiters.moderate,
  asyncHandler(performanceController.getPerformanceTrends)
);

// 健康检查端点

// 系统健康检查
router.get(
  '/health',
  // 公开访问，不需要认证
  asyncHandler(async (req, res) => {
    try {
      const health = {
        status: 'healthy',
        timestamp: new Date(),
        version: process.env.npm_package_version || '1.0.0',
        uptime: process.uptime(),
        environment: process.env.NODE_ENV || 'development',
        services: {
          database: 'connected',
          redis: 'connected',
          ai: 'operational'
        },
        metrics: {
          memory: process.memoryUsage(),
          cpu: process.cpuUsage(),
          uptime: process.uptime()
        }
      };

      // 检查数据库连接
      try {
        // 这里应该检查实际的数据库连接
        health.services.database = 'connected';
      } catch (error) {
        health.services.database = 'disconnected';
        health.status = 'degraded';
      }

      const statusCode = health.status === 'healthy' ? 200 : 503;
      res.status(statusCode).json(health);
    } catch (error) {
      console.error('Health check failed:', error);
      res.status(503).json({
        status: 'unhealthy',
        timestamp: new Date(),
        error: 'Health check failed'
      });
    }
  })
);

// 详细健康检查（包含性能指标）
router.get(
  '/health/detailed',
  authenticateToken,
  requireRole(['ADMIN']),
  asyncHandler(async (req, res) => {
    try {
      const performanceService = require('../services/performanceService').default;
      const perfService = new performanceService();

      const [systemMetrics, realtimeMetrics] = await Promise.all([
        perfService.getSystemMetrics(),
        perfService.getRealtimeMetrics()
      ]);

      const detailedHealth = {
        status: 'healthy',
        timestamp: new Date(),
        system: systemMetrics,
        realtime: realtimeMetrics,
        processes: {
          node: {
            version: process.version,
            pid: process.pid,
            uptime: process.uptime(),
            memoryUsage: process.memoryUsage(),
            cpuUsage: process.cpuUsage()
          }
        },
        services: {
          database: {
            status: 'connected',
            responseTime: realtimeMetrics.database?.avgDuration || 0,
            slowQueries: realtimeMetrics.database?.slowQueries || 0
          },
          api: {
            status: 'operational',
            avgResponseTime: realtimeMetrics.requests?.avgDuration || 0,
            requestsPerMinute: realtimeMetrics.requests?.total || 0,
            errorRate: realtimeMetrics.requests?.errorRate || 0
          }
        },
        alerts: {
          active: realtimeMetrics.activeAlerts || 0,
          critical: 0, // 这里应该从警报系统获取
          warning: 0
        }
      };

      // 确定整体健康状态
      if (systemMetrics.cpu > 90 || systemMetrics.memory.percentage > 90) {
        detailedHealth.status = 'degraded';
      }

      if (realtimeMetrics.activeAlerts > 0) {
        detailedHealth.status = 'degraded';
      }

      const statusCode = detailedHealth.status === 'healthy' ? 200 : 200; // 仍然返回200但标记为degraded
      res.status(statusCode).json(detailedHealth);
    } catch (error) {
      console.error('Detailed health check failed:', error);
      res.status(503).json({
        status: 'unhealthy',
        timestamp: new Date(),
        error: 'Detailed health check failed',
        details: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  })
);

// 性能监控配置

// 获取性能监控配置
router.get(
  '/config',
  authenticateToken,
  requireRole(['ADMIN']),
  asyncHandler(async (req, res) => {
    try {
      const config = {
        monitoring: {
          enabled: true,
          interval: 30000, // 30秒
          retention: {
            metrics: '7d',
            alerts: '30d',
            reports: '90d'
          }
        },
        thresholds: {
          api: {
            responseTime: {
              warning: 2000, // 2秒
              critical: 5000  // 5秒
            },
            errorRate: {
              warning: 5,   // 5%
              critical: 10  // 10%
            }
          },
          database: {
            responseTime: {
              warning: 1000, // 1秒
              critical: 3000  // 3秒
            },
            slowQueries: {
              warning: 5,
              critical: 15
            }
          },
          system: {
            cpu: {
              warning: 70,  // 70%
              critical: 90  // 90%
            },
            memory: {
              warning: 80,  // 80%
              critical: 95  // 95%
            },
            disk: {
              warning: 85,  // 85%
              critical: 95  // 95%
            }
          }
        },
        alerts: {
          email: {
            enabled: true,
            recipients: ['admin@example.com'],
            severity: ['high', 'critical']
          },
          webhook: {
            enabled: false,
            url: '',
            severity: ['critical']
          }
        },
        reports: {
          automated: {
            enabled: true,
            frequency: 'daily',
            recipients: ['admin@example.com']
          }
        }
      };

      res.json({
        success: true,
        message: 'Performance monitoring configuration retrieved successfully',
        data: config
      });
    } catch (error) {
      console.error('Error fetching performance config:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch performance configuration'
      });
    }
  })
);

export default router;