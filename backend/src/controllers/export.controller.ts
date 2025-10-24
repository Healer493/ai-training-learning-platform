import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import ExportService, { ExportConfig, ShareConfig } from '../services/exportService';
import { ApiResponse } from '../utils/response';

export class ExportController {
  private exportService: ExportService;

  constructor() {
    this.exportService = new ExportService();
  }

  // 导出数据
  exportData = async (req: Request, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return ApiResponse.badRequest(res, 'Validation failed', errors.array());
      }

      const userId = req.user?.id;
      if (!userId) {
        return ApiResponse.unauthorized(res, 'User not authenticated');
      }

      const exportConfig: ExportConfig = req.body;
      const result = await this.exportService.exportData(exportConfig, userId);

      ApiResponse.success(res, 'Data exported successfully', result);
    } catch (error) {
      console.error('Export error:', error);
      ApiResponse.internalError(res, 'Failed to export data');
    }
  };

  // 分享导出文件
  shareExport = async (req: Request, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return ApiResponse.badRequest(res, 'Validation failed', errors.array());
      }

      const { exportId } = req.params;
      const userId = req.user?.id;
      const shareConfig: ShareConfig = req.body;

      if (!userId) {
        return ApiResponse.unauthorized(res, 'User not authenticated');
      }

      const result = await this.exportService.shareExport(exportId, shareConfig, userId);

      ApiResponse.success(res, 'Export shared successfully', result);
    } catch (error) {
      console.error('Share export error:', error);
      ApiResponse.internalError(res, 'Failed to share export');
    }
  };

  // 获取分享的文件
  getSharedFile = async (req: Request, res: Response) => {
    try {
      const { shareId } = req.params;
      const { password } = req.query;

      const { data, fileName } = await this.exportService.getSharedFile(shareId, password as string);

      // 设置响应头
      res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
      res.setHeader('Content-Type', 'application/octet-stream');

      res.send(data);
    } catch (error) {
      console.error('Get shared file error:', error);
      if (error instanceof Error) {
        if (error.message.includes('not found')) {
          return ApiResponse.notFound(res, error.message);
        }
        if (error.message.includes('expired')) {
          return ApiResponse.badRequest(res, error.message);
        }
        if (error.message.includes('password')) {
          return ApiResponse.unauthorized(res, error.message);
        }
      }
      ApiResponse.internalError(res, 'Failed to get shared file');
    }
  };

  // 获取导出历史
  getExportHistory = async (req: Request, res: Response) => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return ApiResponse.unauthorized(res, 'User not authenticated');
      }

      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const { type, format, status } = req.query;

      const result = await this.exportService.getExportHistory(userId, page, limit);

      ApiResponse.success(res, 'Export history retrieved successfully', result);
    } catch (error) {
      console.error('Get export history error:', error);
      ApiResponse.internalError(res, 'Failed to get export history');
    }
  };

  // 删除导出文件
  deleteExport = async (req: Request, res: Response) => {
    try {
      const { exportId } = req.params;
      const userId = req.user?.id;

      if (!userId) {
        return ApiResponse.unauthorized(res, 'User not authenticated');
      }

      await this.exportService.deleteExport(exportId, userId);

      ApiResponse.success(res, 'Export deleted successfully');
    } catch (error) {
      console.error('Delete export error:', error);
      if (error instanceof Error && error.message.includes('not found')) {
        return ApiResponse.notFound(res, error.message);
      }
      ApiResponse.internalError(res, 'Failed to delete export');
    }
  };

  // 下载导出文件
  downloadExport = async (req: Request, res: Response) => {
    try {
      const { exportId } = req.params;
      const userId = req.user?.id;

      if (!userId) {
        return ApiResponse.unauthorized(res, 'User not authenticated');
      }

      // 这里应该通过ExportService获取文件
      // 简化实现
      const filePath = `exports/${exportId}.xlsx`;

      res.setHeader('Content-Disposition', `attachment; filename="${exportId}.xlsx"`);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

      // 实际应该读取文件并发送
      // res.sendFile(filePath);

      ApiResponse.success(res, 'Download link generated', { downloadUrl: filePath });
    } catch (error) {
      console.error('Download export error:', error);
      ApiResponse.internalError(res, 'Failed to download export');
    }
  };

  // 获取导出模板
  getExportTemplates = async (req: Request, res: Response) => {
    try {
      const templates = [
        {
          id: 'user_behavior_basic',
          name: '用户行为基础报告',
          description: '包含用户增长、活跃度等基础指标',
          type: 'user_behavior',
          supportedFormats: ['excel', 'csv', 'pdf'],
          defaultFilters: {
            timeRange: 'month',
            includeCharts: true,
            includeRawData: false
          }
        },
        {
          id: 'user_behavior_detailed',
          name: '用户行为详细报告',
          description: '包含完整的用户行为数据和原始数据',
          type: 'user_behavior',
          supportedFormats: ['excel', 'csv'],
          defaultFilters: {
            timeRange: 'month',
            includeCharts: true,
            includeRawData: true
          }
        },
        {
          id: 'course_performance_summary',
          name: '课程表现汇总',
          description: '课程注册、完成率、评分等关键指标',
          type: 'course_performance',
          supportedFormats: ['excel', 'csv', 'pdf'],
          defaultFilters: {
            timeRange: 'month',
            includeCharts: true,
            includeRawData: false
          }
        },
        {
          id: 'learning_progress_report',
          name: '学习进度报告',
          description: '学习效果、掌握程度、技能提升分析',
          type: 'learning_effectiveness',
          supportedFormats: ['excel', 'pdf'],
          defaultFilters: {
            timeRange: 'month',
            includeCharts: true,
            includeRawData: false
          }
        },
        {
          id: 'financial_analysis',
          name: '财务分析报告',
          description: '收入、交易、课程收益等财务数据',
          type: 'financial',
          supportedFormats: ['excel', 'csv', 'pdf'],
          defaultFilters: {
            timeRange: 'month',
            includeCharts: true,
            includeRawData: false
          }
        },
        {
          id: 'ai_usage_statistics',
          name: 'AI使用统计',
          description: 'AI助手使用情况、问题类型、满意度分析',
          type: 'ai_usage',
          supportedFormats: ['excel', 'csv'],
          defaultFilters: {
            timeRange: 'month',
            includeCharts: true,
            includeRawData: false
          }
        },
        {
          id: 'comprehensive_dashboard',
          name: '综合数据报告',
          description: '包含所有模块的完整数据分析报告',
          type: 'dashboard',
          supportedFormats: ['excel', 'pdf'],
          defaultFilters: {
            timeRange: 'month',
            includeCharts: true,
            includeRawData: false
          }
        }
      ];

      ApiResponse.success(res, 'Export templates retrieved successfully', templates);
    } catch (error) {
      console.error('Get export templates error:', error);
      ApiResponse.internalError(res, 'Failed to get export templates');
    }
  };

  // 预览导出数据
  previewExport = async (req: Request, res: Response) => {
    try {
      const exportConfig: ExportConfig = req.body;
      const userId = req.user?.id;

      if (!userId) {
        return ApiResponse.unauthorized(res, 'User not authenticated');
      }

      // 生成预览数据（限制数据量）
      const previewConfig = {
        ...exportConfig,
        filters: {
          ...exportConfig.filters,
          // 限制预览的数据范围
          timeRange: 'week' // 预览只显示一周数据
        }
      };

      // 这里应该调用ExportService的预览方法
      // const previewData = await this.exportService.previewExport(previewConfig, userId);

      // 模拟预览数据
      const previewData = {
        summary: {
          type: exportConfig.type,
          format: exportConfig.format,
          estimatedRecords: 1250,
          estimatedSize: this.estimateFileSize(exportConfig),
          dateRange: this.getDateRangePreview(exportConfig.filters)
        },
        sampleData: {
          headers: this.getSampleHeaders(exportConfig.type),
          rows: this.getSampleRows(exportConfig.type, 5) // 返回5行示例数据
        },
        includedSections: this.getIncludedSections(exportConfig.type)
      };

      ApiResponse.success(res, 'Export preview generated successfully', previewData);
    } catch (error) {
      console.error('Preview export error:', error);
      ApiResponse.internalError(res, 'Failed to preview export');
    }
  };

  // 批量导出
  batchExport = async (req: Request, res: Response) => {
    try {
      const { exports } = req.body; // exports: ExportConfig[]
      const userId = req.user?.id;

      if (!userId) {
        return ApiResponse.unauthorized(res, 'User not authenticated');
      }

      if (!Array.isArray(exports) || exports.length === 0) {
        return ApiResponse.badRequest(res, 'Exports array is required');
      }

      if (exports.length > 10) {
        return ApiResponse.badRequest(res, 'Maximum 10 exports allowed per batch');
      }

      const results = await Promise.allSettled(
        exports.map(config => this.exportService.exportData(config, userId))
      );

      const successful = results.filter(r => r.status === 'fulfilled') as PromiseFulfilledResult<any>[];
      const failed = results.filter(r => r.status === 'rejected') as PromiseRejectedResult[];

      ApiResponse.success(res, 'Batch export completed', {
        total: exports.length,
        successful: successful.length,
        failed: failed.length,
        results: successful.map(r => r.value),
        errors: failed.map(r => r.reason.message)
      });
    } catch (error) {
      console.error('Batch export error:', error);
      ApiResponse.internalError(res, 'Failed to perform batch export');
    }
  };

  // 获取导出统计
  getExportStats = async (req: Request, res: Response) => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        return ApiResponse.unauthorized(res, 'User not authenticated');
      }

      // 这里应该从数据库获取统计数据
      // 简化实现，返回模拟数据
      const stats = {
        totalExports: 156,
        totalSize: '2.3GB',
        exportsThisMonth: 23,
        exportsByType: {
          user_behavior: 45,
          course_performance: 38,
          learning_effectiveness: 28,
          ai_usage: 22,
          financial: 15,
          dashboard: 8
        },
        exportsByFormat: {
          excel: 89,
          csv: 34,
          pdf: 28,
          json: 5
        },
        recentExports: [
          {
            id: 'export_1',
            name: 'user_behavior_20240115.xlsx',
            type: 'user_behavior',
            size: '2.1MB',
            createdAt: '2024-01-15T10:30:00Z'
          },
          {
            id: 'export_2',
            name: 'course_performance_20240114.xlsx',
            type: 'course_performance',
            size: '1.8MB',
            createdAt: '2024-01-14T15:45:00Z'
          }
        ]
      };

      ApiResponse.success(res, 'Export statistics retrieved successfully', stats);
    } catch (error) {
      console.error('Get export stats error:', error);
      ApiResponse.internalError(res, 'Failed to get export statistics');
    }
  };

  // 私有辅助方法

  private estimateFileSize(config: ExportConfig): string {
    // 简化的文件大小估算
    const baseSizes = {
      user_behavior: 500,
      course_performance: 800,
      learning_effectiveness: 600,
      ai_usage: 300,
      financial: 400,
      dashboard: 2000
    };

    const formatMultipliers = {
      excel: 1,
      csv: 0.8,
      pdf: 0.6,
      json: 1.2
    };

    const baseSize = baseSizes[config.type] || 500;
    const multiplier = formatMultipliers[config.format] || 1;

    let estimatedSize = baseSize * multiplier;

    if (config.filters.includeRawData) {
      estimatedSize *= 3;
    }

    if (config.filters.includeCharts) {
      estimatedSize *= 1.2;
    }

    return `${estimatedSize.toFixed(0)}KB`;
  }

  private getDateRangePreview(filters: any): string {
    if (filters.timeRange) {
      const timeRangeMap = {
        'today': '今天',
        'week': '本周',
        'month': '本月',
        'quarter': '本季度',
        'year': '本年'
      };
      return timeRangeMap[filters.timeRange] || '自定义';
    }

    if (filters.startDate && filters.endDate) {
      return `${filters.startDate} 至 ${filters.endDate}`;
    }

    return '全部时间';
  }

  private getSampleHeaders(type: string): string[] {
    const headers = {
      user_behavior: ['日期', '活跃用户', '新增用户', '会话时长', '留存率'],
      course_performance: ['课程名称', '注册人数', '完成率', '平均评分', '学习时长'],
      learning_effectiveness: ['用户', '课程', '进度', '完成时间', '掌握程度'],
      ai_usage: ['日期', '对话数量', '平均响应时间', '用户满意度', 'Token使用量'],
      financial: ['日期', '收入', '交易数量', '平均金额', '课程'],
      dashboard: ['指标', '数值', '变化率', '趋势']
    };

    return headers[type] || ['数据', '值'];
  }

  private getSampleRows(type: string, count: number): any[][] {
    const sampleData = {
      user_behavior: [
        ['2024-01-15', 1250, 45, 1800, 85.2],
        ['2024-01-14', 1230, 38, 1750, 84.8],
        ['2024-01-13', 1210, 42, 1820, 85.5],
        ['2024-01-12', 1195, 35, 1690, 83.9],
        ['2024-01-11', 1180, 40, 1780, 84.6]
      ],
      course_performance: [
        ['JavaScript基础', 450, 78.5, 4.6, 3600],
        ['React开发', 320, 72.3, 4.8, 4200],
        ['Node.js后端', 280, 68.9, 4.5, 3800],
        ['数据库设计', 195, 81.2, 4.7, 2900],
        ['前端框架', 410, 75.8, 4.4, 3400]
      ],
      learning_effectiveness: [
        ['张三', 'JavaScript基础', 100, '2024-01-15', '精通'],
        ['李四', 'React开发', 85, null, '熟练'],
        ['王五', 'Node.js后端', 92, '2024-01-14', '精通'],
        ['赵六', '数据库设计', 78, null, '学习中'],
        ['钱七', '前端框架', 100, '2024-01-13', '精通']
      ],
      ai_usage: [
        ['2024-01-15', 156, 1200, 4.6, 15420],
        ['2024-01-14', 142, 1150, 4.5, 14890],
        ['2024-01-13', 168, 1250, 4.7, 16230],
        ['2024-01-12', 135, 1180, 4.4, 14560],
        ['2024-01-11', 151, 1220, 4.6, 15780]
      ],
      financial: [
        ['2024-01-15', 15680, 23, 682, 'JavaScript基础'],
        ['2024-01-14', 12450, 18, 692, 'React开发'],
        ['2024-01-13', 18920, 31, 610, '全栈开发'],
        ['2024-01-12', 9870, 12, 823, '数据库设计'],
        ['2024-01-11', 16780, 25, 671, '前端框架']
      ],
      dashboard: [
        ['总用户数', 12580, '+12.5%', '上升'],
        ['活跃用户', 3420, '+8.2%', '上升'],
        ['课程完成率', 76.8, '+2.1%', '上升'],
        ['总收入', 456780, '+15.8%', '上升'],
        ['AI满意度', 4.6, '+0.2', '稳定']
      ]
    };

    return sampleData[type] || [['示例数据', '示例值']];
  }

  private getIncludedSections(type: string): string[] {
    const sections = {
      user_behavior: ['用户增长趋势', '活跃度分析', '用户角色分布', '留存率统计'],
      course_performance: ['课程概览', '热门课程排行', '分类统计', '完成率分析'],
      learning_effectiveness: ['学习进度', '掌握程度分布', '技能提升', '知识点分析'],
      ai_usage: ['使用统计', '问题类型分布', '满意度分析', '响应时间'],
      financial: ['收入概览', '交易统计', '课程收益', '趋势分析'],
      dashboard: ['用户行为', '课程表现', '学习效果', 'AI使用', '财务数据']
    };

    return sections[type] || ['数据分析'];
  }
}

export default ExportController;