import { Request, Response, NextFunction } from 'express';
import { performance, PerformanceObserver } from 'perf_hooks';
import { PrismaClient } from '@prisma/client';
import { EventEmitter } from 'events';

interface PerformanceMetric {
  name: string;
  duration: number;
  timestamp: Date;
  metadata?: any;
}

interface APIPerformanceMetric extends PerformanceMetric {
  method: string;
  url: string;
  statusCode: number;
  userAgent?: string;
  ip?: string;
  userId?: string;
}

interface DatabasePerformanceMetric extends PerformanceMetric {
  query: string;
  parameters?: any;
  executionCount: number;
  avgDuration: number;
  slowQueries: number;
}

interface SystemPerformanceMetric extends PerformanceMetric {
  cpu: number;
  memory: {
    used: number;
    total: number;
    percentage: number;
  };
  disk: {
    used: number;
    total: number;
    percentage: number;
  };
  network?: {
    bytesIn: number;
    bytesOut: number;
  };
}

interface AlertThreshold {
  metric: string;
  operator: '>' | '<' | '=' | '>=' | '<=';
  value: number;
  duration?: number; // 持续时间（毫秒）
  severity: 'low' | 'medium' | 'high' | 'critical';
}

interface PerformanceAlert {
  id: string;
  metric: string;
  currentValue: number;
  threshold: AlertThreshold;
  triggeredAt: Date;
  resolvedAt?: Date;
  isActive: boolean;
  message: string;
}

class PerformanceService extends EventEmitter {
  private prisma: PrismaClient;
  private metrics: Map<string, PerformanceMetric[]> = new Map();
  private alerts: Map<string, PerformanceAlert> = new Map();
  private thresholds: Map<string, AlertThreshold[]> = new Map();
  private observers: PerformanceObserver[] = [];
  private isMonitoring: boolean = false;

  constructor() {
    super();
    this.prisma = new PrismaClient();
    this.setupDefaultThresholds();
  }

  // 开始性能监控
  startMonitoring(): void {
    if (this.isMonitoring) return;

    this.isMonitoring = true;
    console.log('Performance monitoring started');

    // 设置性能观察器
    this.setupPerformanceObservers();

    // 定期收集系统指标
    this.startSystemMetricsCollection();

    // 定期清理过期数据
    this.startDataCleanup();

    // 定期检查阈值
    this.startThresholdMonitoring();
  }

  // 停止性能监控
  stopMonitoring(): void {
    if (!this.isMonitoring) return;

    this.isMonitoring = false;
    console.log('Performance monitoring stopped');

    // 停止所有观察器
    this.observers.forEach(observer => observer.disconnect());
    this.observers = [];
  }

  // API性能监控中间件
  apiPerformanceMiddleware = (req: Request, res: Response, next: NextFunction) => {
    const startTime = performance.now();
    const userAgent = req.get('User-Agent');
    const ip = req.ip || req.connection.remoteAddress;

    // 记录请求开始
    const metricName = `api_${req.method}_${req.route?.path || req.path}`;

    res.on('finish', () => {
      const endTime = performance.now();
      const duration = endTime - startTime;

      const metric: APIPerformanceMetric = {
        name: metricName,
        duration,
        timestamp: new Date(),
        method: req.method,
        url: req.path,
        statusCode: res.statusCode,
        userAgent,
        ip,
        userId: req.user?.id
      };

      this.recordMetric(metric);

      // 检查慢查询
      if (duration > 1000) {
        console.warn(`Slow API request: ${req.method} ${req.path} - ${duration.toFixed(2)}ms`);
        this.emit('slow-api-request', metric);
      }

      // 记录到数据库（异步）
      this.logAPIToDatabase(metric);
    });

    next();
  };

  // 数据库性能监控
  async monitorDatabasePerformance(): Promise<DatabasePerformanceMetric> {
    const startTime = performance.now();

    try {
      // 执行测试查询来检查数据库性能
      const result = await this.prisma.$queryRaw`SELECT 1 as test`;
      const duration = performance.now() - startTime;

      // 获取数据库统计信息
      const stats = await this.getDatabaseStats();

      const metric: DatabasePerformanceMetric = {
        name: 'database_performance',
        duration,
        timestamp: new Date(),
        query: 'health_check',
        executionCount: stats.totalQueries || 0,
        avgDuration: stats.avgQueryTime || 0,
        slowQueries: stats.slowQueries || 0
      };

      this.recordMetric(metric);
      return metric;
    } catch (error) {
      const duration = performance.now() - startTime;
      console.error('Database performance check failed:', error);

      const metric: DatabasePerformanceMetric = {
        name: 'database_performance',
        duration,
        timestamp: new Date(),
        query: 'health_check',
        executionCount: 0,
        avgDuration: 0,
        slowQueries: 1 // 标记为慢查询
      };

      this.recordMetric(metric);
      this.emit('database-error', error);
      return metric;
    }
  }

  // 系统性能监控
  async getSystemMetrics(): Promise<SystemPerformanceMetric> {
    const startTime = performance.now();

    try {
      const [cpuUsage, memoryUsage, diskUsage] = await Promise.all([
        this.getCPUUsage(),
        this.getMemoryUsage(),
        this.getDiskUsage()
      ]);

      const duration = performance.now() - startTime;

      const metric: SystemPerformanceMetric = {
        name: 'system_performance',
        duration,
        timestamp: new Date(),
        cpu: cpuUsage,
        memory: memoryUsage,
        disk: diskUsage
      };

      this.recordMetric(metric);
      return metric;
    } catch (error) {
      console.error('Failed to get system metrics:', error);
      throw error;
    }
  }

  // 记录性能指标
  private recordMetric(metric: PerformanceMetric): void {
    const metrics = this.metrics.get(metric.name) || [];
    metrics.push(metric);

    // 保持最近1000个指标
    if (metrics.length > 1000) {
      metrics.splice(0, metrics.length - 1000);
    }

    this.metrics.set(metric.name, metrics);
    this.emit('metric-recorded', metric);

    // 检查阈值
    this.checkThresholds(metric);
  }

  // 设置性能观察器
  private setupPerformanceObservers(): void {
    // 观察函数性能
    const functionObserver = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      entries.forEach((entry) => {
        const metric: PerformanceMetric = {
          name: `function_${entry.name}`,
          duration: entry.duration,
          timestamp: new Date(),
          metadata: {
            entryType: entry.entryType,
            startTime: entry.startTime
          }
        };
        this.recordMetric(metric);
      });
    });

    functionObserver.observe({ entryTypes: ['function', 'measure'] });
    this.observers.push(functionObserver);
  }

  // 开始系统指标收集
  private startSystemMetricsCollection(): void {
    const interval = setInterval(async () => {
      if (!this.isMonitoring) {
        clearInterval(interval);
        return;
      }

      try {
        await this.getSystemMetrics();
      } catch (error) {
        console.error('Failed to collect system metrics:', error);
      }
    }, 30000); // 每30秒收集一次
  }

  // 开始数据清理
  private startDataCleanup(): void {
    const interval = setInterval(() => {
      if (!this.isMonitoring) {
        clearInterval(interval);
        return;
      }

      this.cleanupOldData();
    }, 60 * 60 * 1000); // 每小时清理一次
  }

  // 开始阈值监控
  private startThresholdMonitoring(): void {
    const interval = setInterval(() => {
      if (!this.isMonitoring) {
        clearInterval(interval);
        return;
      }

      this.checkAllThresholds();
    }, 60000); // 每分钟检查一次
  }

  // 清理过期数据
  private cleanupOldData(): void {
    const cutoffTime = Date.now() - (24 * 60 * 60 * 1000); // 24小时前

    for (const [metricName, metrics] of this.metrics.entries()) {
      const filteredMetrics = metrics.filter(metric =>
        metric.timestamp.getTime() > cutoffTime
      );
      this.metrics.set(metricName, filteredMetrics);
    }

    // 清理已解决的警报
    for (const [alertId, alert] of this.alerts.entries()) {
      if (alert.resolvedAt && Date.now() - alert.resolvedAt.getTime() > 24 * 60 * 60 * 1000) {
        this.alerts.delete(alertId);
      }
    }
  }

  // 设置默认阈值
  private setupDefaultThresholds(): void {
    // API响应时间阈值
    this.addThreshold('api_performance', {
      metric: 'duration',
      operator: '>',
      value: 2000, // 2秒
      severity: 'medium'
    });

    this.addThreshold('api_performance', {
      metric: 'duration',
      operator: '>',
      value: 5000, // 5秒
      severity: 'high'
    });

    // 数据库性能阈值
    this.addThreshold('database_performance', {
      metric: 'duration',
      operator: '>',
      value: 1000, // 1秒
      severity: 'medium'
    });

    this.addThreshold('database_performance', {
      metric: 'slowQueries',
      operator: '>',
      value: 10,
      severity: 'high'
    });

    // 系统性能阈值
    this.addThreshold('system_performance', {
      metric: 'cpu',
      operator: '>',
      value: 80, // 80%
      severity: 'medium'
    });

    this.addThreshold('system_performance', {
      metric: 'cpu',
      operator: '>',
      value: 95, // 95%
      severity: 'high'
    });

    this.addThreshold('system_performance', {
      metric: 'memory.percentage',
      operator: '>',
      value: 85, // 85%
      severity: 'medium'
    });

    this.addThreshold('system_performance', {
      metric: 'disk.percentage',
      operator: '>',
      value: 90, // 90%
      severity: 'high'
    });
  }

  // 添加阈值
  addThreshold(metricName: string, threshold: AlertThreshold): void {
    const thresholds = this.thresholds.get(metricName) || [];
    thresholds.push(threshold);
    this.thresholds.set(metricName, thresholds);
  }

  // 检查单个指标的阈值
  private checkThresholds(metric: PerformanceMetric): void {
    const thresholds = this.thresholds.get(metric.name) || [];

    for (const threshold of thresholds) {
      const value = this.extractMetricValue(metric, threshold.metric);
      if (value !== null && this.compareValues(value, threshold.operator, threshold.value)) {
        this.triggerAlert(metric, threshold);
      } else {
        this.resolveAlert(metric, threshold);
      }
    }
  }

  // 检查所有阈值
  private checkAllThresholds(): void {
    for (const [metricName, metrics] of this.metrics.entries()) {
      if (metrics.length === 0) continue;

      const latestMetric = metrics[metrics.length - 1];
      this.checkThresholds(latestMetric);
    }
  }

  // 触发警报
  private triggerAlert(metric: PerformanceMetric, threshold: AlertThreshold): void {
    const alertId = `${metric.name}_${threshold.metric}`;
    const existingAlert = this.alerts.get(alertId);

    if (existingAlert && existingAlert.isActive) {
      return; // 警报已经激活
    }

    const alert: PerformanceAlert = {
      id: alertId,
      metric: metric.name,
      currentValue: this.extractMetricValue(metric, threshold.metric) || 0,
      threshold,
      triggeredAt: new Date(),
      isActive: true,
      message: this.generateAlertMessage(metric, threshold)
    };

    this.alerts.set(alertId, alert);
    this.emit('performance-alert', alert);

    console.warn(`Performance alert triggered: ${alert.message}`);

    // 根据严重程度执行不同的操作
    this.handleAlertBySeverity(alert);
  }

  // 解决警报
  private resolveAlert(metric: PerformanceMetric, threshold: AlertThreshold): void {
    const alertId = `${metric.name}_${threshold.metric}`;
    const existingAlert = this.alerts.get(alertId);

    if (existingAlert && existingAlert.isActive) {
      existingAlert.resolvedAt = new Date();
      existingAlert.isActive = false;

      this.emit('performance-alert-resolved', existingAlert);
      console.info(`Performance alert resolved: ${existingAlert.message}`);
    }
  }

  // 生成警报消息
  private generateAlertMessage(metric: PerformanceMetric, threshold: AlertThreshold): string {
    const value = this.extractMetricValue(metric, threshold.metric);
    return `Performance alert: ${metric.name} ${threshold.metric} is ${value} ${threshold.operator} ${threshold.value}`;
  }

  // 根据严重程度处理警报
  private handleAlertBySeverity(alert: PerformanceAlert): void {
    switch (alert.threshold.severity) {
      case 'critical':
        // 立即通知管理员
        this.sendCriticalNotification(alert);
        break;
      case 'high':
        // 发送邮件通知
        this.sendEmailNotification(alert);
        break;
      case 'medium':
        // 记录日志
        console.warn(`Medium severity alert: ${alert.message}`);
        break;
      case 'low':
        // 仅记录
        console.info(`Low severity alert: ${alert.message}`);
        break;
    }
  }

  // 发送关键通知
  private sendCriticalNotification(alert: PerformanceAlert): void {
    // 这里可以集成短信、推送等实时通知
    console.error(`CRITICAL ALERT: ${alert.message}`);
  }

  // 发送邮件通知
  private sendEmailNotification(alert: PerformanceAlert): void {
    // 这里可以集成邮件服务
    console.warn(`Email alert: ${alert.message}`);
  }

  // 提取指标值
  private extractMetricValue(metric: PerformanceMetric, path: string): number | null {
    const keys = path.split('.');
    let value: any = metric;

    for (const key of keys) {
      if (value && typeof value === 'object' && key in value) {
        value = value[key];
      } else {
        return null;
      }
    }

    return typeof value === 'number' ? value : null;
  }

  // 比较值
  private compareValues(actual: number, operator: string, expected: number): boolean {
    switch (operator) {
      case '>': return actual > expected;
      case '<': return actual < expected;
      case '=': return actual === expected;
      case '>=': return actual >= expected;
      case '<=': return actual <= expected;
      default: return false;
    }
  }

  // 获取性能报告
  getPerformanceReport(timeRange: 'hour' | 'day' | 'week' = 'day'): any {
    const now = new Date();
    const startTime = new Date();

    switch (timeRange) {
      case 'hour':
        startTime.setHours(now.getHours() - 1);
        break;
      case 'day':
        startTime.setDate(now.getDate() - 1);
        break;
      case 'week':
        startTime.setDate(now.getDate() - 7);
        break;
    }

    const report: any = {
      timeRange,
      startTime,
      endTime: now,
      metrics: {},
      alerts: [],
      summary: {
        totalMetrics: 0,
        activeAlerts: 0,
        resolvedAlerts: 0
      }
    };

    // 收集指标数据
    for (const [metricName, metrics] of this.metrics.entries()) {
      const filteredMetrics = metrics.filter(metric =>
        metric.timestamp >= startTime && metric.timestamp <= now
      );

      if (filteredMetrics.length > 0) {
        const durations = filteredMetrics.map(m => m.duration);
        report.metrics[metricName] = {
          count: filteredMetrics.length,
          avgDuration: durations.reduce((a, b) => a + b, 0) / durations.length,
          minDuration: Math.min(...durations),
          maxDuration: Math.max(...durations),
          p95Duration: this.calculatePercentile(durations, 95),
          p99Duration: this.calculatePercentile(durations, 99)
        };

        report.summary.totalMetrics += filteredMetrics.length;
      }
    }

    // 收集警报数据
    for (const alert of this.alerts.values()) {
      if (alert.triggeredAt >= startTime && alert.triggeredAt <= now) {
        report.alerts.push({
          ...alert,
          duration: alert.resolvedAt
            ? alert.resolvedAt.getTime() - alert.triggeredAt.getTime()
            : Date.now() - alert.triggeredAt.getTime()
        });

        if (alert.isActive) {
          report.summary.activeAlerts++;
        } else {
          report.summary.resolvedAlerts++;
        }
      }
    }

    return report;
  }

  // 计算百分位数
  private calculatePercentile(values: number[], percentile: number): number {
    const sorted = [...values].sort((a, b) => a - b);
    const index = Math.ceil((percentile / 100) * sorted.length) - 1;
    return sorted[Math.max(0, index)];
  }

  // 辅助方法
  private async getCPUUsage(): Promise<number> {
    // 简化实现，实际应该使用系统监控库
    return Math.random() * 100;
  }

  private async getMemoryUsage(): Promise<{ used: number; total: number; percentage: number }> {
    const total = 8 * 1024 * 1024 * 1024; // 8GB
    const used = total * (0.3 + Math.random() * 0.4); // 30-70%
    return {
      used,
      total,
      percentage: (used / total) * 100
    };
  }

  private async getDiskUsage(): Promise<{ used: number; total: number; percentage: number }> {
    const total = 100 * 1024 * 1024 * 1024; // 100GB
    const used = total * (0.2 + Math.random() * 0.3); // 20-50%
    return {
      used,
      total,
      percentage: (used / total) * 100
    };
  }

  private async getDatabaseStats(): Promise<any> {
    // 简化实现
    return {
      totalQueries: Math.floor(Math.random() * 1000),
      avgQueryTime: Math.random() * 100,
      slowQueries: Math.floor(Math.random() * 10)
    };
  }

  private async logAPIToDatabase(metric: APIPerformanceMetric): Promise<void> {
    // 异步记录到数据库
    setImmediate(async () => {
      try {
        // 这里应该记录到性能日志表
        console.log('API metric logged:', metric.name, metric.duration);
      } catch (error) {
        console.error('Failed to log API metric to database:', error);
      }
    });
  }

  // 获取实时指标
  getRealtimeMetrics(): any {
    const now = Date.now();
    const lastMinute = now - 60 * 1000;

    const realtime: any = {
      timestamp: new Date(),
      requests: {
        total: 0,
        avgDuration: 0,
        errorRate: 0
      },
      database: {
        avgDuration: 0,
        slowQueries: 0
      },
      system: {
        cpu: 0,
        memory: 0,
        disk: 0
      },
      activeAlerts: 0
    };

    // 计算最近1分钟的指标
    for (const [metricName, metrics] of this.metrics.entries()) {
      const recentMetrics = metrics.filter(m => m.timestamp.getTime() > lastMinute);

      if (recentMetrics.length > 0) {
        if (metricName.startsWith('api_')) {
          realtime.requests.total += recentMetrics.length;
          const durations = recentMetrics.map(m => m.duration);
          realtime.requests.avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;

          // 计算错误率
          const errorMetrics = recentMetrics.filter(m =>
            (m as APIPerformanceMetric).statusCode >= 400
          );
          realtime.requests.errorRate = (errorMetrics.length / recentMetrics.length) * 100;
        } else if (metricName === 'database_performance') {
          const durations = recentMetrics.map(m => m.duration);
          realtime.database.avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
          realtime.database.slowQueries = recentMetrics.reduce((sum, m) =>
            sum + ((m as DatabasePerformanceMetric).slowQueries || 0), 0
          );
        } else if (metricName === 'system_performance') {
          const latest = recentMetrics[recentMetrics.length - 1] as SystemPerformanceMetric;
          realtime.system.cpu = latest.cpu;
          realtime.system.memory = latest.memory.percentage;
          realtime.system.disk = latest.disk.percentage;
        }
      }
    }

    // 统计活跃警报
    realtime.activeAlerts = Array.from(this.alerts.values()).filter(alert => alert.isActive).length;

    return realtime;
  }
}

export default PerformanceService;