import express from 'express';
import { body, query } from 'express-validator';
import AnalyticsController from '../controllers/analytics.controller';
import { authenticateToken, requireRole } from '../middleware/auth.middleware';
import { asyncHandler } from '../middleware/asyncHandler';

const router = express.Router();
const analyticsController = new AnalyticsController();

// 验证中间件
const dateValidation = [
  query('startDate').optional().isISO8601().withMessage('Start date must be a valid date'),
  query('endDate').optional().isISO8601().withMessage('End date must be a valid date')
];

const timeRangeValidation = [
  query('timeRange').optional().isIn(['today', 'week', 'month', 'quarter', 'year'])
    .withMessage('Time range must be one of: today, week, month, quarter, year')
];

const exportValidation = [
  body('type').isIn(['userBehavior', 'coursePerformance', 'learningEffectiveness', 'aiUsage', 'financial'])
    .withMessage('Invalid export type'),
  body('format').isIn(['csv', 'json', 'excel'])
    .withMessage('Export format must be csv, json, or excel'),
  body('filter').optional().isObject()
];

// 用户行为分析
router.get(
  '/users/behavior',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  dateValidation,
  timeRangeValidation,
  asyncHandler(analyticsController.getUserBehaviorMetrics)
);

// 课程表现分析
router.get(
  '/courses/performance',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  dateValidation,
  timeRangeValidation,
  asyncHandler(analyticsController.getCoursePerformanceMetrics)
);

// 学习效果评估
router.get(
  '/learning/effectiveness',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  dateValidation,
  timeRangeValidation,
  asyncHandler(analyticsController.getLearningEffectivenessMetrics)
);

// AI助手使用统计
router.get(
  '/ai/usage',
  authenticateToken,
  requireRole(['ADMIN']),
  dateValidation,
  timeRangeValidation,
  asyncHandler(analyticsController.getAIUsageMetrics)
);

// 财务指标分析
router.get(
  '/financial/metrics',
  authenticateToken,
  requireRole(['ADMIN']),
  dateValidation,
  timeRangeValidation,
  asyncHandler(analyticsController.getFinancialMetrics)
);

// 实时监控数据（SSE流）
router.get(
  '/realtime/metrics',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  asyncHandler(analyticsController.getRealtimeMetrics)
);

// 综合仪表板数据
router.get(
  '/dashboard',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  dateValidation,
  timeRangeValidation,
  asyncHandler(analyticsController.getDashboardData)
);

// 缓存管理
router.post(
  '/cache/clear',
  authenticateToken,
  requireRole(['ADMIN']),
  asyncHandler(analyticsController.clearCache)
);

router.get(
  '/cache/stats',
  authenticateToken,
  requireRole(['ADMIN']),
  asyncHandler(analyticsController.getCacheStats)
);

// 数据导出
router.post(
  '/export',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  exportValidation,
  asyncHandler(analyticsController.exportData)
);

// 高级分析端点

// 用户学习路径分析
router.get(
  '/users/learning-paths',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  [
    query('userId').optional().isUUID(),
    query('courseId').optional().isUUID(),
    query('startDate').optional().isISO8601(),
    query('endDate').optional().isISO8601()
  ],
  asyncHandler(async (req, res) => {
    try {
      // 这里可以实现用户学习路径分析
      // 包括：课程完成顺序、学习时间分布、知识点掌握轨迹等
      const learningPaths = {
        paths: [
          {
            userId: 'user1',
            path: ['course1', 'course2', 'course3'],
            completionTimes: [120, 180, 150],
            scores: [85, 92, 88]
          }
        ],
        insights: [
          '多数用户先学习基础课程再进阶',
          '平均学习时间呈现递增趋势'
        ]
      };

      res.json({
        success: true,
        message: 'Learning paths analysis retrieved successfully',
        data: learningPaths
      });
    } catch (error) {
      console.error('Error fetching learning paths:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch learning paths analysis'
      });
    }
  })
);

// 课程难度分析
router.get(
  '/courses/difficulty-analysis',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  [
    query('courseId').optional().isUUID(),
    query('timeRange').optional().isIn(['today', 'week', 'month', 'quarter', 'year'])
  ],
  asyncHandler(async (req, res) => {
    try {
      // 课程难度分析
      // 包括：完成率分布、平均学习时间、重试次数等
      const difficultyAnalysis = {
        overallDifficulty: 3.5, // 1-5 scale
        completionRates: {
          easy: 95,
          medium: 75,
          hard: 45
        },
        averageTimeSpent: {
          easy: 60,
          medium: 120,
          hard: 180
        },
        retryRates: {
          easy: 0.1,
          medium: 0.3,
          hard: 0.6
        },
        recommendations: [
          '建议增加更多练习题',
          '考虑添加前置知识检查'
        ]
      };

      res.json({
        success: true,
        message: 'Course difficulty analysis retrieved successfully',
        data: difficultyAnalysis
      });
    } catch (error) {
      console.error('Error fetching difficulty analysis:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch difficulty analysis'
      });
    }
  })
);

// 用户参与度分析
router.get(
  '/users/engagement',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  dateValidation,
  timeRangeValidation,
  asyncHandler(async (req, res) => {
    try {
      // 用户参与度分析
      // 包括：登录频率、学习时长、交互深度等
      const engagementAnalysis = {
        overallEngagement: 78,
        dailyActiveUsers: 1250,
        weeklyActiveUsers: 3400,
        monthlyActiveUsers: 8900,
        engagementBreakdown: {
          loginFrequency: 85,
          sessionDuration: 72,
          contentInteraction: 80,
          socialFeatures: 65
        },
        trends: [
          { date: '2024-01-01', engagement: 75 },
          { date: '2024-01-02', engagement: 78 },
          { date: '2024-01-03', engagement: 82 }
        ]
      };

      res.json({
        success: true,
        message: 'User engagement analysis retrieved successfully',
        data: engagementAnalysis
      });
    } catch (error) {
      console.error('Error fetching engagement analysis:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch engagement analysis'
      });
    }
  })
);

// 知识点掌握度分析
router.get(
  '/learning/knowledge-mastery',
  authenticateToken,
  requireRole(['ADMIN', 'INSTRUCTOR']),
  [
    query('knowledgePoint').optional().isString(),
    query('courseId').optional().isUUID(),
    query('userId').optional().isUUID()
  ],
  asyncHandler(async (req, res) => {
    try {
      // 知识点掌握度分析
      const masteryAnalysis = {
        overallMastery: 72,
        knowledgePoints: [
          {
            name: 'JavaScript基础',
            mastery: 85,
            userCount: 1200,
            improvementRate: 15
          },
          {
            name: 'React组件',
            mastery: 68,
            userCount: 800,
            improvementRate: 22
          }
        ],
        difficultyDistribution: {
          mastered: 45,
          learning: 35,
          struggling: 20
        },
        recommendations: [
          '需要加强React组件的练习',
          'JavaScript基础掌握良好'
        ]
      };

      res.json({
        success: true,
        message: 'Knowledge mastery analysis retrieved successfully',
        data: masteryAnalysis
      });
    } catch (error) {
      console.error('Error fetching mastery analysis:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch mastery analysis'
      });
    }
  })
);

// 预测性分析
router.get(
  '/predictive/churn-risk',
  authenticateToken,
  requireRole(['ADMIN']),
  asyncHandler(async (req, res) => {
    try {
      // 用户流失风险预测
      const churnRiskAnalysis = {
        highRiskUsers: 125,
        mediumRiskUsers: 340,
        lowRiskUsers: 2400,
        riskFactors: [
          { factor: '登录频率下降', weight: 0.35 },
          { factor: '学习时长减少', weight: 0.28 },
          { factor: '课程完成率低', weight: 0.22 },
          { factor: '社交互动少', weight: 0.15 }
        ],
        predictions: [
          {
            userId: 'user1',
            risk: 'high',
            probability: 0.85,
            reasons: ['30天未登录', '课程进度停滞']
          }
        ],
        interventions: [
          '发送个性化提醒',
          '推荐相关课程',
          '提供学习支持'
        ]
      };

      res.json({
        success: true,
        message: 'Churn risk analysis retrieved successfully',
        data: churnRiskAnalysis
      });
    } catch (error) {
      console.error('Error fetching churn risk analysis:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to fetch churn risk analysis'
      });
    }
  })
);

export default router;