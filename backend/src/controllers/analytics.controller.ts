import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import AnalyticsService, { AnalyticsFilter } from '../services/analyticsService';
import { ApiResponse } from '../utils/response';

export class AnalyticsController {
  private analyticsService: AnalyticsService;

  constructor() {
    this.analyticsService = new AnalyticsService();
  }

  // 获取用户行为分析数据
  getUserBehaviorMetrics = async (req: Request, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return ApiResponse.badRequest(res, 'Validation failed', errors.array());
      }

      const filter: AnalyticsFilter = {
        startDate: req.query.startDate ? new Date(req.query.startDate as string) : undefined,
        endDate: req.query.endDate ? new Date(req.query.endDate as string) : undefined,
        userId: req.query.userId as string,
        roleId: req.query.roleId as any,
        timeRange: req.query.timeRange as any
      };

      const metrics = await this.analyticsService.getUserBehaviorMetrics(filter);

      ApiResponse.success(res, 'User behavior metrics retrieved successfully', metrics);
    } catch (error) {
      console.error('Error fetching user behavior metrics:', error);
      ApiResponse.internalError(res, 'Failed to fetch user behavior metrics');
    }
  };

  // 获取课程表现分析数据
  getCoursePerformanceMetrics = async (req: Request, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return ApiResponse.badRequest(res, 'Validation failed', errors.array());
      }

      const filter: AnalyticsFilter = {
        startDate: req.query.startDate ? new Date(req.query.startDate as string) : undefined,
        endDate: req.query.endDate ? new Date(req.query.endDate as string) : undefined,
        courseId: req.query.courseId as string,
        timeRange: req.query.timeRange as any
      };

      const metrics = await this.analyticsService.getCoursePerformanceMetrics(filter);

      ApiResponse.success(res, 'Course performance metrics retrieved successfully', metrics);
    } catch (error) {
      console.error('Error fetching course performance metrics:', error);
      ApiResponse.internalError(res, 'Failed to fetch course performance metrics');
    }
  };

  // 获取学习效果评估数据
  getLearningEffectivenessMetrics = async (req: Request, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return ApiResponse.badRequest(res, 'Validation failed', errors.array());
      }

      const filter: AnalyticsFilter = {
        startDate: req.query.startDate ? new Date(req.query.startDate as string) : undefined,
        endDate: req.query.endDate ? new Date(req.query.endDate as string) : undefined,
        userId: req.query.userId as string,
        courseId: req.query.courseId as string,
        timeRange: req.query.timeRange as any
      };

      const metrics = await this.analyticsService.getLearningEffectivenessMetrics(filter);

      ApiResponse.success(res, 'Learning effectiveness metrics retrieved successfully', metrics);
    } catch (error) {
      console.error('Error fetching learning effectiveness metrics:', error);
      ApiResponse.internalError(res, 'Failed to fetch learning effectiveness metrics');
    }
  };

  // 获取AI助手使用统计数据
  getAIUsageMetrics = async (req: Request, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return ApiResponse.badRequest(res, 'Validation failed', errors.array());
      }

      const filter: AnalyticsFilter = {
        startDate: req.query.startDate ? new Date(req.query.startDate as string) : undefined,
        endDate: req.query.endDate ? new Date(req.query.endDate as string) : undefined,
        userId: req.query.userId as string,
        timeRange: req.query.timeRange as any
      };

      const metrics = await this.analyticsService.getAIUsageMetrics(filter);

      ApiResponse.success(res, 'AI usage metrics retrieved successfully', metrics);
    } catch (error) {
      console.error('Error fetching AI usage metrics:', error);
      ApiResponse.internalError(res, 'Failed to fetch AI usage metrics');
    }
  };

  // 获取财务和业务指标
  getFinancialMetrics = async (req: Request, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return ApiResponse.badRequest(res, 'Validation failed', errors.array());
      }

      const filter: AnalyticsFilter = {
        startDate: req.query.startDate ? new Date(req.query.startDate as string) : undefined,
        endDate: req.query.endDate ? new Date(req.query.endDate as string) : undefined,
        courseId: req.query.courseId as string,
        timeRange: req.query.timeRange as any
      };

      const metrics = await this.analyticsService.getFinancialMetrics(filter);

      ApiResponse.success(res, 'Financial metrics retrieved successfully', metrics);
    } catch (error) {
      console.error('Error fetching financial metrics:', error);
      ApiResponse.internalError(res, 'Failed to fetch financial metrics');
    }
  };

  // 获取实时监控数据
  getRealtimeMetrics = async (req: Request, res: Response) => {
    try {
      const metrics = await this.analyticsService.getRealtimeMetrics();

      // 设置SSE headers for real-time updates
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Cache-Control'
      });

      // 发送初始数据
      res.write(`data: ${JSON.stringify(metrics)}\n\n`);

      // 定期发送更新
      const interval = setInterval(async () => {
        try {
          const updatedMetrics = await this.analyticsService.getRealtimeMetrics();
          res.write(`data: ${JSON.stringify(updatedMetrics)}\n\n`);
        } catch (error) {
          console.error('Error sending real-time updates:', error);
          clearInterval(interval);
        }
      }, 30000); // 每30秒更新一次

      // 处理客户端断开连接
      req.on('close', () => {
        clearInterval(interval);
      });

    } catch (error) {
      console.error('Error fetching real-time metrics:', error);
      ApiResponse.internalError(res, 'Failed to fetch real-time metrics');
    }
  };

  // 获取综合仪表板数据
  getDashboardData = async (req: Request, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return ApiResponse.badRequest(res, 'Validation failed', errors.array());
      }

      const filter: AnalyticsFilter = {
        startDate: req.query.startDate ? new Date(req.query.startDate as string) : undefined,
        endDate: req.query.endDate ? new Date(req.query.endDate as string) : undefined,
        timeRange: (req.query.timeRange as any) || 'month'
      };

      // 并行获取所有核心指标
      const [
        userBehaviorMetrics,
        coursePerformanceMetrics,
        learningEffectivenessMetrics,
        aiUsageMetrics,
        financialMetrics,
        realtimeMetrics
      ] = await Promise.all([
        this.analyticsService.getUserBehaviorMetrics(filter),
        this.analyticsService.getCoursePerformanceMetrics(filter),
        this.analyticsService.getLearningEffectivenessMetrics(filter),
        this.analyticsService.getAIUsageMetrics(filter),
        this.analyticsService.getFinancialMetrics(filter),
        this.analyticsService.getRealtimeMetrics()
      ]);

      const dashboardData = {
        summary: {
          totalUsers: userBehaviorMetrics.totalUsers,
          activeUsers: userBehaviorMetrics.activeUsers,
          totalCourses: coursePerformanceMetrics.totalCourses,
          publishedCourses: coursePerformanceMetrics.publishedCourses,
          totalRevenue: financialMetrics.totalRevenue,
          onlineUsers: realtimeMetrics.onlineUsers
        },
        userBehavior: userBehaviorMetrics,
        coursePerformance: coursePerformanceMetrics,
        learningEffectiveness: learningEffectivenessMetrics,
        aiUsage: aiUsageMetrics,
        financial: financialMetrics,
        realtime: realtimeMetrics,
        lastUpdated: new Date()
      };

      ApiResponse.success(res, 'Dashboard data retrieved successfully', dashboardData);
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
      ApiResponse.internalError(res, 'Failed to fetch dashboard data');
    }
  };

  // 清理缓存
  clearCache = async (req: Request, res: Response) => {
    try {
      this.analyticsService.clearCache();
      ApiResponse.success(res, 'Cache cleared successfully');
    } catch (error) {
      console.error('Error clearing cache:', error);
      ApiResponse.internalError(res, 'Failed to clear cache');
    }
  };

  // 获取缓存统计
  getCacheStats = async (req: Request, res: Response) => {
    try {
      const stats = this.analyticsService.getCacheStats();
      ApiResponse.success(res, 'Cache stats retrieved successfully', stats);
    } catch (error) {
      console.error('Error fetching cache stats:', error);
      ApiResponse.internalError(res, 'Failed to fetch cache stats');
    }
  };

  // 导出数据
  exportData = async (req: Request, res: Response) => {
    try {
      const { type, format, filter } = req.body;

      const analyticsFilter: AnalyticsFilter = {
        startDate: filter?.startDate ? new Date(filter.startDate) : undefined,
        endDate: filter?.endDate ? new Date(filter.endDate) : undefined,
        userId: filter?.userId,
        courseId: filter?.courseId,
        roleId: filter?.roleId,
        timeRange: filter?.timeRange
      };

      let data;
      let filename;

      switch (type) {
        case 'userBehavior':
          data = await this.analyticsService.getUserBehaviorMetrics(analyticsFilter);
          filename = `user_behavior_${new Date().toISOString().split('T')[0]}`;
          break;
        case 'coursePerformance':
          data = await this.analyticsService.getCoursePerformanceMetrics(analyticsFilter);
          filename = `course_performance_${new Date().toISOString().split('T')[0]}`;
          break;
        case 'learningEffectiveness':
          data = await this.analyticsService.getLearningEffectivenessMetrics(analyticsFilter);
          filename = `learning_effectiveness_${new Date().toISOString().split('T')[0]}`;
          break;
        case 'aiUsage':
          data = await this.analyticsService.getAIUsageMetrics(analyticsFilter);
          filename = `ai_usage_${new Date().toISOString().split('T')[0]}`;
          break;
        case 'financial':
          data = await this.analyticsService.getFinancialMetrics(analyticsFilter);
          filename = `financial_metrics_${new Date().toISOString().split('T')[0]}`;
          break;
        default:
          return ApiResponse.badRequest(res, 'Invalid export type');
      }

      if (format === 'csv') {
        // CSV导出逻辑
        const csv = this.convertToCSV(data);
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}.csv"`);
        res.send(csv);
      } else if (format === 'json') {
        // JSON导出逻辑
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}.json"`);
        res.json(data);
      } else if (format === 'excel') {
        // Excel导出逻辑（需要额外的库如exceljs）
        const excelBuffer = await this.convertToExcel(data);
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}.xlsx"`);
        res.send(excelBuffer);
      } else {
        ApiResponse.badRequest(res, 'Unsupported export format');
      }
    } catch (error) {
      console.error('Error exporting data:', error);
      ApiResponse.internalError(res, 'Failed to export data');
    }
  };

  // 私有辅助方法
  private convertToCSV(data: any): string {
    // 简化的CSV转换实现
    const headers = Object.keys(data);
    const csvRows = [headers.join(',')];

    const flattenObject = (obj: any, prefix = ''): string[] => {
      const rows: string[] = [];

      for (const key in obj) {
        const value = obj[key];
        const newKey = prefix ? `${prefix}.${key}` : key;

        if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
          rows.push(...flattenObject(value, newKey));
        } else if (Array.isArray(value)) {
          rows.push(`${newKey},"${JSON.stringify(value).replace(/"/g, '""')}"`);
        } else {
          rows.push(`${newKey},"${value}"`);
        }
      }

      return rows;
    };

    csvRows.push(...flattenObject(data));
    return csvRows.join('\n');
  }

  private async convertToExcel(data: any): Promise<Buffer> {
    // 这里需要使用exceljs或类似的库
    // 简化实现，返回空Buffer
    return Buffer.from('Excel export not implemented yet');
  }
}

export default AnalyticsController;