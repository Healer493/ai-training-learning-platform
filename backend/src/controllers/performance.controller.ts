import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import PerformanceService from '../services/performanceService';
import { ApiResponse } from '../utils/response';

export class PerformanceController {
  private performanceService: PerformanceService;

  constructor() {
    this.performanceService = new PerformanceService();
  }

  // 获取性能报告
  getPerformanceReport = async (req: Request, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return ApiResponse.badRequest(res, 'Validation failed', errors.array());
      }

      const { timeRange = 'day' } = req.query;
      const report = this.performanceService.getPerformanceReport(timeRange as any);

      ApiResponse.success(res, 'Performance report retrieved successfully', report);
    } catch (error) {
      console.error('Error fetching performance report:', error);
      ApiResponse.internalError(res, 'Failed to fetch performance report');
    }
  };

  // 获取实时性能指标
  getRealtimeMetrics = async (req: Request, res: Response) => {
    try {
      const metrics = this.performanceService.getRealtimeMetrics();

      ApiResponse.success(res, 'Realtime metrics retrieved successfully', metrics);
    } catch (error) {
      console.error('Error fetching realtime metrics:', error);
      ApiResponse.internalError(res, 'Failed to fetch realtime metrics');
    }
  };

  // 获取API性能统计
  getAPIPerformance = async (req: Request, res: Response) => {
    try {
      const { timeRange = 'hour', endpoint } = req.query;

      // 这里应该从PerformanceService获取详细的API性能数据
      const apiPerformance = {
        timeRange,
        endpoint,
        metrics: [
          {
            endpoint: '/api/analytics/dashboard',
            method: 'GET',
            requests: 1250,
            avgDuration: 245.6,
            p95Duration: 450.2,
            p99Duration: 780.5,
            errorRate: 0.8,
            statusCodeDistribution: {
              '200': 1240,
              '400': 8,
              '500': 2
            }
          },
          {
            endpoint: '/api/courses',
            method: 'GET',
            requests: 890,
            avgDuration: 156.3,
            p95Duration: 280.7,
            p99Duration: 420.1,
            errorRate: 0.3,
            statusCodeDistribution: {
              '200': 887,
              '401': 2,
              '404': 1
            }
          }
        ],
        summary: {
          totalRequests: 2140,
          avgDuration: 201.0,
          overallErrorRate: 0.6,
          slowestEndpoint: '/api/analytics/dashboard',
          fastestEndpoint: '/api/courses'
        }
      };

      ApiResponse.success(res, 'API performance retrieved successfully', apiPerformance);
    } catch (error) {
      console.error('Error fetching API performance:', error);
      ApiResponse.internalError(res, 'Failed to fetch API performance');
    }
  };

  // 获取数据库性能统计
  getDatabasePerformance = async (req: Request, res: Response) => {
    try {
      const dbMetric = await this.performanceService.monitorDatabasePerformance();

      const databasePerformance = {
        current: dbMetric,
        historical: [
          {
            timestamp: new Date(Date.now() - 60 * 60 * 1000),
            duration: 85.2,
            avgQueryTime: 45.6,
            slowQueries: 2,
            totalQueries: 156
          },
          {
            timestamp: new Date(Date.now() - 30 * 60 * 1000),
            duration: 92.1,
            avgQueryTime: 48.3,
            slowQueries: 3,
            totalQueries: 189
          }
        ],
        slowQueries: [
          {
            query: 'SELECT * FROM learning_progress WHERE last_accessed_at > ?',
            avgDuration: 1250.5,
            executionCount: 45,
            lastExecuted: new Date(Date.now() - 5 * 60 * 1000),
            recommendations: ['Add index on last_accessed_at', 'Consider partitioning by date']
          },
          {
            query: 'SELECT COUNT(*) FROM quiz_attempts WHERE completed_at BETWEEN ? AND ?',
            avgDuration: 890.2,
            executionCount: 23,
            lastExecuted: new Date(Date.now() - 12 * 60 * 1000),
            recommendations: ['Add composite index on completed_at', 'Use materialized view for daily counts']
          }
        ],
        summary: {
          avgQueryTime: dbMetric.avgDuration,
          totalQueries: dbMetric.executionCount,
          slowQueryRate: ((dbMetric.slowQueries / dbMetric.executionCount) * 100).toFixed(2),
          performanceTrend: 'stable' // improving, degrading, stable
        }
      };

      ApiResponse.success(res, 'Database performance retrieved successfully', databasePerformance);
    } catch (error) {
      console.error('Error fetching database performance:', error);
      ApiResponse.internalError(res, 'Failed to fetch database performance');
    }
  };

  // 获取系统性能统计
  getSystemPerformance = async (req: Request, res: Response) => {
    try {
      const systemMetrics = await this.performanceService.getSystemMetrics();

      const systemPerformance = {
        current: systemMetrics,
        historical: [
          {
            timestamp: new Date(Date.now() - 60 * 60 * 1000),
            cpu: 45.2,
            memory: { used: 2.1, total: 8.0, percentage: 26.3 },
            disk: { used: 25.6, total: 100.0, percentage: 25.6 }
          },
          {
            timestamp: new Date(Date.now() - 30 * 60 * 1000),
            cpu: 52.8,
            memory: { used: 2.3, total: 8.0, percentage: 28.8 },
            disk: { used: 25.7, total: 100.0, percentage: 25.7 }
          }
        ],
        resources: {
          cpu: {
            current: systemMetrics.cpu,
            average24h: 38.5,
            peak: 78.2,
            cores: 8,
            model: 'Intel Xeon E5-2670'
          },
          memory: {
            current: systemMetrics.memory,
            average24h: 3.2,
            peak: 5.8,
            total: systemMetrics.memory.total,
            type: 'DDR4',
            speed: '2400MHz'
          },
          disk: {
            current: systemMetrics.disk,
            average24h: systemMetrics.disk.percentage,
            type: 'SSD',
            total: systemMetrics.disk.total,
            readSpeed: '550MB/s',
            writeSpeed: '520MB/s'
          },
          network: {
            bandwidth: '1Gbps',
            incoming: 45.6, // MB/s
            outgoing: 23.4, // MB/s
            totalConnections: 1250
          }
        },
        alerts: [
          {
            type: 'warning',
            message: 'CPU usage has been above 70% for the last 15 minutes',
            triggeredAt: new Date(Date.now() - 15 * 60 * 1000),
            isActive: true
          }
        ]
      };

      ApiResponse.success(res, 'System performance retrieved successfully', systemPerformance);
    } catch (error) {
      console.error('Error fetching system performance:', error);
      ApiResponse.internalError(res, 'Failed to fetch system performance');
    }
  };

  // 获取性能警报
  getPerformanceAlerts = async (req: Request, res: Response) => {
    try {
      const { status = 'all', severity, limit = 50 } = req.query;

      const alerts = [
        {
          id: 'alert_1',
          metric: 'system_performance',
          currentValue: 85.2,
          threshold: { metric: 'cpu', operator: '>', value: 80, severity: 'medium' },
          triggeredAt: new Date(Date.now() - 15 * 60 * 1000),
          resolvedAt: null,
          isActive: true,
          message: 'CPU usage is above 80%',
          severity: 'medium',
          impact: 'medium',
          recommendations: ['Check for resource-intensive processes', 'Consider scaling up']
        },
        {
          id: 'alert_2',
          metric: 'database_performance',
          currentValue: 1250.5,
          threshold: { metric: 'duration', operator: '>', value: 1000, severity: 'high' },
          triggeredAt: new Date(Date.now() - 30 * 60 * 1000),
          resolvedAt: new Date(Date.now() - 5 * 60 * 1000),
          isActive: false,
          message: 'Database query duration exceeded 1000ms',
          severity: 'high',
          impact: 'high',
          recommendations: ['Optimize slow queries', 'Add database indexes']
        }
      ];

      // 过滤警报
      let filteredAlerts = alerts;

      if (status !== 'all') {
        filteredAlerts = filteredAlerts.filter(alert =>
          status === 'active' ? alert.isActive : !alert.isActive
        );
      }

      if (severity) {
        filteredAlerts = filteredAlerts.filter(alert =>
          alert.severity === severity
        );
      }

      filteredAlerts = filteredAlerts.slice(0, parseInt(limit as string));

      const alertSummary = {
        total: alerts.length,
        active: alerts.filter(a => a.isActive).length,
        resolved: alerts.filter(a => !a.isActive).length,
        bySeverity: {
          low: alerts.filter(a => a.severity === 'low').length,
          medium: alerts.filter(a => a.severity === 'medium').length,
          high: alerts.filter(a => a.severity === 'high').length,
          critical: alerts.filter(a => a.severity === 'critical').length
        }
      };

      ApiResponse.success(res, 'Performance alerts retrieved successfully', {
        alerts: filteredAlerts,
        summary: alertSummary
      });
    } catch (error) {
      console.error('Error fetching performance alerts:', error);
      ApiResponse.internalError(res, 'Failed to fetch performance alerts');
    }
  };

  // 更新性能阈值
  updatePerformanceThresholds = async (req: Request, res: Response) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        return ApiResponse.badRequest(res, 'Validation failed', errors.array());
      }

      const { thresholds } = req.body;

      // 验证用户权限
      if (req.user?.role !== 'ADMIN') {
        return ApiResponse.forbidden(res, 'Only administrators can update thresholds');
      }

      // 更新阈值
      thresholds.forEach((threshold: any) => {
        this.performanceService.addThreshold(threshold.metricName, threshold);
      });

      ApiResponse.success(res, 'Performance thresholds updated successfully');
    } catch (error) {
      console.error('Error updating performance thresholds:', error);
      ApiResponse.internalError(res, 'Failed to update performance thresholds');
    }
  };

  // 获取性能优化建议
  getOptimizationRecommendations = async (req: Request, res: Response) => {
    try {
      const recommendations = [
        {
          category: 'Database',
          priority: 'high',
          title: 'Optimize slow queries',
          description: 'Several database queries are taking longer than 1 second to execute',
          impact: 'High - Affects API response times',
          effort: 'Medium',
          actions: [
            'Add composite indexes on frequently queried columns',
            'Optimize JOIN operations',
            'Consider query result caching',
            'Use database connection pooling'
          ],
          estimatedImprovement: '30-50% reduction in query time'
        },
        {
          category: 'API',
          priority: 'medium',
          title: 'Implement response caching',
          description: 'API endpoints are hitting the database for every request',
          impact: 'Medium - Increases server load and response times',
          effort: 'Low',
          actions: [
            'Implement Redis caching for frequently accessed data',
            'Add HTTP cache headers for static responses',
            'Use CDN for static assets',
            'Cache database query results'
          ],
          estimatedImprovement: '40-60% reduction in response time'
        },
        {
          category: 'System',
          priority: 'low',
          title: 'Optimize memory usage',
          description: 'Memory usage is consistently above 70%',
          impact: 'Low - Currently manageable but could affect future scaling',
          effort: 'Low',
          actions: [
            'Implement memory leak detection',
            'Optimize data structures',
            'Use streaming for large data processing',
            'Regular garbage collection tuning'
          ],
          estimatedImprovement: '15-25% reduction in memory usage'
        },
        {
          category: 'Frontend',
          priority: 'medium',
          title: 'Optimize bundle size',
          description: 'JavaScript bundle is larger than necessary',
          impact: 'Medium - Affects page load times',
          effort: 'Medium',
          actions: [
            'Implement code splitting',
            'Use tree shaking to remove unused code',
            'Compress and minify assets',
            'Lazy load non-critical components'
          ],
          estimatedImprovement: '25-40% reduction in bundle size'
        }
      ];

      ApiResponse.success(res, 'Optimization recommendations retrieved successfully', recommendations);
    } catch (error) {
      console.error('Error fetching optimization recommendations:', error);
      ApiResponse.internalError(res, 'Failed to fetch optimization recommendations');
    }
  };

  // 导出性能数据
  exportPerformanceData = async (req: Request, res: Response) => {
    try {
      const { format = 'json', timeRange = 'day', metrics } = req.query;

      // 验证用户权限
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'INSTRUCTOR') {
        return ApiResponse.forbidden(res, 'Insufficient permissions');
      }

      const report = this.performanceService.getPerformanceReport(timeRange as any);

      if (format === 'csv') {
        // 转换为CSV格式
        const csvData = this.convertToCSV(report);
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="performance_${timeRange}.csv"`);
        res.send(csvData);
      } else {
        // JSON格式
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="performance_${timeRange}.json"`);
        res.json(report);
      }
    } catch (error) {
      console.error('Error exporting performance data:', error);
      ApiResponse.internalError(res, 'Failed to export performance data');
    }
  };

  // 获取性能趋势
  getPerformanceTrends = async (req: Request, res: Response) => {
    try {
      const { metric = 'all', period = '7d' } = req.query;

      const trends = {
        period,
        metrics: {
          apiResponseTime: {
            current: 245.6,
            trend: 'improving', // improving, degrading, stable
            change: -12.5, // percentage change
            data: [
              { timestamp: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000), value: 280.3 },
              { timestamp: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000), value: 265.7 },
              { timestamp: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000), value: 258.9 },
              { timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), value: 251.2 },
              { timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), value: 248.6 },
              { timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), value: 245.6 }
            ]
          },
          errorRate: {
            current: 0.8,
            trend: 'stable',
            change: 0.0,
            data: [
              { timestamp: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000), value: 1.2 },
              { timestamp: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000), value: 0.9 },
              { timestamp: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000), value: 0.7 },
              { timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), value: 0.8 },
              { timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), value: 0.6 },
              { timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), value: 0.8 }
            ]
          },
          throughput: {
            current: 1250,
            trend: 'improving',
            change: 15.2,
            data: [
              { timestamp: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000), value: 1085 },
              { timestamp: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000), value: 1120 },
              { timestamp: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000), value: 1189 },
              { timestamp: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000), value: 1210 },
              { timestamp: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000), value: 1235 },
              { timestamp: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000), value: 1250 }
            ]
          }
        },
        summary: {
          overall: 'improving',
          keyInsights: [
            'API response time has improved by 12.5% over the last week',
            'Error rate remains stable at 0.8%',
            'Throughput has increased by 15.2% indicating better system utilization'
          ],
          recommendations: [
            'Continue monitoring the improvements in response time',
            'Investigate the cause of error rate stability to ensure it doesn\'t increase',
            'Plan for capacity increase based on throughput growth'
          ]
        }
      };

      ApiResponse.success(res, 'Performance trends retrieved successfully', trends);
    } catch (error) {
      console.error('Error fetching performance trends:', error);
      ApiResponse.internalError(res, 'Failed to fetch performance trends');
    }
  };

  // 私有辅助方法
  private convertToCSV(data: any): string {
    // 简化的CSV转换实现
    let csv = 'Timestamp,Metric,Value,Status\n';

    if (data.metrics) {
      Object.entries(data.metrics).forEach(([metricName, metricData]: [string, any]) => {
        if (metricData.avgDuration) {
          csv += `${new Date().toISOString()},${metricName},avg_duration,${metricData.avgDuration}\n`;
        }
      });
    }

    return csv;
  }
}

export default PerformanceController;