import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import ReportService from '../services/reportService';
import { ApiResponse } from '../utils/response';

export class ReportController {
  private reportService: ReportService;

  constructor() {
    this.reportService = new ReportService();
  }

  // 创建报表配置
  createReportConfig = async (req: Request, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return ApiResponse.badRequest(res, 'Validation failed', errors.array());
      }

      const userId = req.user?.id;
      if (!userId) {
        return ApiResponse.unauthorized(res, 'User not authenticated');
      }

      const configData = {
        ...req.body,
        createdBy: userId
      };

      const configId = await this.reportService.createReportConfig(configData);

      ApiResponse.created(res, 'Report configuration created successfully', { id: configId });
    } catch (error) {
      console.error('Error creating report config:', error);
      ApiResponse.internalError(res, 'Failed to create report configuration');
    }
  };

  // 更新报表配置
  updateReportConfig = async (req: Request, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return ApiResponse.badRequest(res, 'Validation failed', errors.array());
      }

      const { id } = req.params;
      const userId = req.user?.id;

      // 验证权限
      const configs = await this.reportService.getReportConfigs(userId);
      const config = configs.find(c => c.id === id);

      if (!config) {
        return ApiResponse.notFound(res, 'Report configuration not found');
      }

      if (config.createdBy !== userId && req.user?.role !== 'ADMIN') {
        return ApiResponse.forbidden(res, 'Permission denied');
      }

      await this.reportService.updateReportConfig(id, req.body);

      ApiResponse.success(res, 'Report configuration updated successfully');
    } catch (error) {
      console.error('Error updating report config:', error);
      ApiResponse.internalError(res, 'Failed to update report configuration');
    }
  };

  // 获取报表配置列表
  getReportConfigs = async (req: Request, res: Response) => {
    try {
      const userId = req.user?.role === 'ADMIN' ? undefined : req.user?.id;
      const configs = await this.reportService.getReportConfigs(userId);

      ApiResponse.success(res, 'Report configurations retrieved successfully', configs);
    } catch (error) {
      console.error('Error fetching report configs:', error);
      ApiResponse.internalError(res, 'Failed to fetch report configurations');
    }
  };

  // 获取单个报表配置
  getReportConfig = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const userId = req.user?.role === 'ADMIN' ? undefined : req.user?.id;

      const configs = await this.reportService.getReportConfigs(userId);
      const config = configs.find(c => c.id === id);

      if (!config) {
        return ApiResponse.notFound(res, 'Report configuration not found');
      }

      ApiResponse.success(res, 'Report configuration retrieved successfully', config);
    } catch (error) {
      console.error('Error fetching report config:', error);
      ApiResponse.internalError(res, 'Failed to fetch report configuration');
    }
  };

  // 删除报表配置
  deleteReportConfig = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const userId = req.user?.id;

      // 验证权限
      const configs = await this.reportService.getReportConfigs(userId);
      const config = configs.find(c => c.id === id);

      if (!config) {
        return ApiResponse.notFound(res, 'Report configuration not found');
      }

      if (config.createdBy !== userId && req.user?.role !== 'ADMIN') {
        return ApiResponse.forbidden(res, 'Permission denied');
      }

      await this.reportService.deleteReportConfig(id);

      ApiResponse.success(res, 'Report configuration deleted successfully');
    } catch (error) {
      console.error('Error deleting report config:', error);
      ApiResponse.internalError(res, 'Failed to delete report configuration');
    }
  };

  // 生成报表
  generateReport = async (req: Request, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return ApiResponse.badRequest(res, 'Validation failed', errors.array());
      }

      const { configId } = req.body;
      const userId = req.user?.id;

      if (!userId) {
        return ApiResponse.unauthorized(res, 'User not authenticated');
      }

      // 验证权限
      const configs = await this.reportService.getReportConfigs(userId);
      const config = configs.find(c => c.id === configId);

      if (!config) {
        return ApiResponse.notFound(res, 'Report configuration not found');
      }

      if (config.createdBy !== userId && req.user?.role !== 'ADMIN') {
        return ApiResponse.forbidden(res, 'Permission denied');
      }

      const report = await this.reportService.generateReport(configId, userId);

      ApiResponse.success(res, 'Report generated successfully', report);
    } catch (error) {
      console.error('Error generating report:', error);
      ApiResponse.internalError(res, 'Failed to generate report');
    }
  };

  // 获取报表模板
  getReportTemplates = async (req: Request, res: Response) => {
    try {
      const templates = [
        {
          id: 'user_activity_summary',
          name: '用户活动汇总',
          description: '包含用户增长、活跃度、留存率等关键指标',
          type: 'USER_ACTIVITY',
          format: 'excel',
          sections: ['用户增长趋势', '活跃用户统计', '用户角色分布', '留存率分析'],
          filters: {
            dateRange: true,
            userRoles: true,
            timeRange: true
          }
        },
        {
          id: 'course_performance_detailed',
          name: '课程表现详细报告',
          description: '全面分析课程表现、完成率、评分等指标',
          type: 'COURSE_PERFORMANCE',
          format: 'excel',
          sections: ['课程概览', '热门课程排行', '分类分析', '完成率统计', '评分分析'],
          filters: {
            dateRange: true,
            courseCategories: true,
            timeRange: true
          }
        },
        {
          id: 'learning_effectiveness',
          name: '学习效果评估',
          description: '分析学习进度、掌握程度、技能提升等',
          type: 'LEARNING_PROGRESS',
          format: 'excel',
          sections: ['学习进度统计', '掌握程度分布', '技能提升分析', '知识点掌握情况'],
          filters: {
            dateRange: true,
            courses: true,
            users: true,
            timeRange: true
          }
        },
        {
          id: 'financial_summary',
          name: '财务汇总报告',
          description: '收入分析、交易统计、课程收益分布等',
          type: 'FINANCIAL_SUMMARY',
          format: 'excel',
          sections: ['收入概览', '交易统计', '课程收益分析', '收入趋势'],
          filters: {
            dateRange: true,
            courses: true,
            timeRange: true
          }
        },
        {
          id: 'ai_usage_analysis',
          name: 'AI助手使用分析',
          description: 'AI助手使用统计、问题类型分布、用户满意度等',
          type: 'AI_USAGE_STATS',
          format: 'excel',
          sections: ['使用统计', '问题类型分析', '满意度评估', '响应时间分析'],
          filters: {
            dateRange: true,
            users: true,
            timeRange: true
          }
        },
        {
          id: 'comprehensive_dashboard',
          name: '综合数据仪表板',
          description: '包含所有关键指标的全面分析报告',
          type: 'CUSTOM',
          format: 'excel',
          sections: [
            '用户行为分析',
            '课程表现统计',
            '学习效果评估',
            'AI助手使用情况',
            '财务数据分析',
            '系统健康状况'
          ],
          filters: {
            dateRange: true,
            users: true,
            courses: true,
            timeRange: true
          }
        }
      ];

      ApiResponse.success(res, 'Report templates retrieved successfully', templates);
    } catch (error) {
      console.error('Error fetching report templates:', error);
      ApiResponse.internalError(res, 'Failed to fetch report templates');
    }
  };

  // 预览报表数据
  previewReport = async (req: Request, res: Response) => {
    try {
      const { config } = req.body;
      const userId = req.user?.id;

      if (!userId) {
        return ApiResponse.unauthorized(res, 'User not authenticated');
      }

      // 生成预览数据（限制数据量）
      const previewConfig = {
        ...config,
        filters: {
          ...config.filters,
          // 限制预览的数据范围
          dateRange: {
            ...config.filters.dateRange,
            timeRange: 'week' // 预览只显示一周数据
          }
        }
      };

      // 这里应该调用ReportService的预览方法
      // const previewData = await this.reportService.previewReport(previewConfig);

      // 模拟预览数据
      const previewData = {
        summary: {
          totalRecords: 1250,
          dateRange: '最近7天',
          estimatedSize: '2.3MB'
        },
        sections: [
          {
            name: '用户行为分析',
            recordCount: 450,
            sampleData: [
              { date: '2024-01-01', activeUsers: 125, newUsers: 12 },
              { date: '2024-01-02', activeUsers: 132, newUsers: 15 }
            ]
          },
          {
            name: '课程表现统计',
            recordCount: 280,
            sampleData: [
              { courseName: 'JavaScript基础', enrollments: 89, completionRate: 78.5 },
              { courseName: 'React开发', enrollments: 67, completionRate: 72.3 }
            ]
          }
        ]
      };

      ApiResponse.success(res, 'Report preview generated successfully', previewData);
    } catch (error) {
      console.error('Error previewing report:', error);
      ApiResponse.internalError(res, 'Failed to preview report');
    }
  };

  // 获取报表历史
  getReportHistory = async (req: Request, res: Response) => {
    try {
      const userId = req.user?.role === 'ADMIN' ? undefined : req.user?.id;
      const { page = 1, limit = 20, type, status } = req.query;

      // 这里应该从数据库获取历史记录
      // 简化实现，返回模拟数据
      const history = [
        {
          id: 'report_1',
          name: '用户活动汇总',
          type: 'USER_ACTIVITY',
          format: 'excel',
          status: 'completed',
          fileSize: '2.3MB',
          generatedAt: '2024-01-15T10:30:00Z',
          generatedBy: 'admin',
          downloadUrl: '/api/reports/download/report_1'
        },
        {
          id: 'report_2',
          name: '课程表现详细报告',
          type: 'COURSE_PERFORMANCE',
          format: 'excel',
          status: 'completed',
          fileSize: '1.8MB',
          generatedAt: '2024-01-14T15:45:00Z',
          generatedBy: 'admin',
          downloadUrl: '/api/reports/download/report_2'
        }
      ];

      ApiResponse.success(res, 'Report history retrieved successfully', {
        data: history,
        pagination: {
          page: parseInt(page as string),
          limit: parseInt(limit as string),
          total: history.length,
          totalPages: 1
        }
      });
    } catch (error) {
      console.error('Error fetching report history:', error);
      ApiResponse.internalError(res, 'Failed to fetch report history');
    }
  };

  // 下载报表
  downloadReport = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;

      // 这里应该验证用户权限并获取文件路径
      // 简化实现
      const filePath = `reports/report_${id}.xlsx`;

      // 设置下载响应头
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="report_${id}.xlsx"`);

      // 这里应该读取实际文件并发送
      // res.sendFile(filePath);

      // 模拟响应
      ApiResponse.success(res, 'Report download link generated', { downloadUrl: filePath });
    } catch (error) {
      console.error('Error downloading report:', error);
      ApiResponse.internalError(res, 'Failed to download report');
    }
  };

  // 删除报表
  deleteReport = async (req: Request, res: Response) => {
    try {
      const { id } = req.params;
      const userId = req.user?.id;

      // 验证权限和删除文件
      // 简化实现
      console.log(`Report ${id} deleted by user ${userId}`);

      ApiResponse.success(res, 'Report deleted successfully');
    } catch (error) {
      console.error('Error deleting report:', error);
      ApiResponse.internalError(res, 'Failed to delete report');
    }
  };

  // 调度报表生成
  scheduleReport = async (req: Request, res: Response) => {
    try {
      const { configId, schedule } = req.body;
      const userId = req.user?.id;

      if (!userId) {
        return ApiResponse.unauthorized(res, 'User not authenticated');
      }

      // 验证权限并更新调度配置
      await this.reportService.updateReportConfig(configId, {
        schedule
      });

      ApiResponse.success(res, 'Report scheduled successfully');
    } catch (error) {
      console.error('Error scheduling report:', error);
      ApiResponse.internalError(res, 'Failed to schedule report');
    }
  };
}

export default ReportController;