import { PrismaClient } from '@prisma/client';
import { getCacheService } from './cache.service';
import logger from '../utils/logger';

interface MonitoringMetrics {
  // Performance metrics
  responseTime: number;
  throughput: number;
  errorRate: number;
  cacheHitRate: number;

  // Usage metrics
  activeUsers: number;
  requestsPerMinute: number;
  tokenUsage: number;
  voiceInteractions: number;

  // Resource metrics
  memoryUsage: number;
  cpuUsage: number;
  diskUsage: number;

  // AI model metrics
  modelResponseTime: number;
  modelAccuracy: number;
  modelAvailability: number;
}

interface Alert {
  id: string;
  type: 'performance' | 'usage' | 'resource' | 'model';
  severity: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  metric: string;
  value: number;
  threshold: number;
  createdAt: Date;
  resolved: boolean;
  resolvedAt?: Date;
}

interface HealthCheck {
  service: string;
  status: 'healthy' | 'degraded' | 'unhealthy';
  responseTime: number;
  lastCheck: Date;
  details?: any;
}

export class MonitoringService {
  private prisma: PrismaClient;
  private cacheService: ReturnType<typeof getCacheService>;
  private metrics: Map<string, number[]> = new Map();
  private alerts: Alert[] = [];
  private healthChecks: Map<string, HealthCheck> = new Map();

  constructor() {
    this.prisma = new PrismaClient();
    this.cacheService = getCacheService();
    this.initializeMetrics();
    this.startMonitoring();
  }

  /**
   * Initialize metrics collection
   */
  private initializeMetrics(): void {
    const metricKeys = [
      'response_time',
      'error_count',
      'cache_hits',
      'cache_misses',
      'active_users',
      'token_usage',
      'voice_interactions',
      'model_requests',
      'model_response_time',
    ];

    metricKeys.forEach(key => {
      this.metrics.set(key, []);
    });
  }

  /**
   * Start monitoring background tasks
   */
  private startMonitoring(): void {
    // Collect metrics every minute
    setInterval(() => {
      this.collectMetrics();
    }, 60000);

    // Check health every 30 seconds
    setInterval(() => {
      this.performHealthChecks();
    }, 30000);

    // Evaluate alerts every minute
    setInterval(() => {
      this.evaluateAlerts();
    }, 60000);

    // Cleanup old metrics every hour
    setInterval(() => {
      this.cleanupOldMetrics();
    }, 3600000);
  }

  /**
   * Record metric value
   */
  recordMetric(name: string, value: number): void {
    if (!this.metrics.has(name)) {
      this.metrics.set(name, []);
    }

    const values = this.metrics.get(name)!;
    values.push({ value, timestamp: Date.now() } as any);

    // Keep only last 1000 values
    if (values.length > 1000) {
      values.splice(0, values.length - 1000);
    }
  }

  /**
   * Get metric values
   */
  getMetric(name: string, duration: number = 3600000): Array<{ value: number; timestamp: number }> {
    const values = this.metrics.get(name) || [];
    const cutoff = Date.now() - duration;

    return values.filter(item => item.timestamp >= cutoff);
  }

  /**
   * Calculate metric statistics
   */
  getMetricStats(name: string, duration: number = 3600000): {
    count: number;
    min: number;
    max: number;
    avg: number;
    p50: number;
    p95: number;
    p99: number;
  } | null {
    const values = this.getMetric(name, duration).map(item => item.value);

    if (values.length === 0) return null;

    const sorted = [...values].sort((a, b) => a - b);
    const sum = values.reduce((acc, val) => acc + val, 0);

    return {
      count: values.length,
      min: sorted[0],
      max: sorted[sorted.length - 1],
      avg: sum / values.length,
      p50: sorted[Math.floor(sorted.length * 0.5)],
      p95: sorted[Math.floor(sorted.length * 0.95)],
      p99: sorted[Math.floor(sorted.length * 0.99)],
    };
  }

  /**
   * Collect system metrics
   */
  private async collectMetrics(): Promise<void> {
    try {
      // Cache metrics
      const cacheStats = await this.cacheService.getStats();
      this.recordMetric('cache_hits', cacheStats.hits);
      this.recordMetric('cache_misses', cacheStats.misses);
      this.recordMetric('cache_memory', cacheStats.memoryUsage);

      // Database metrics
      const dbStats = await this.getDatabaseStats();
      this.recordMetric('db_connections', dbStats.connections);
      this.recordMetric('db_query_time', dbStats.avgQueryTime);

      // AI model metrics
      const modelStats = await this.getModelStats();
      this.recordMetric('model_requests', modelStats.requests);
      this.recordMetric('model_response_time', modelStats.avgResponseTime);
      this.recordMetric('model_tokens', modelStats.tokenUsage);

      // User activity metrics
      const userStats = await this.getUserStats();
      this.recordMetric('active_users', userStats.activeUsers);
      this.recordMetric('new_conversations', userStats.newConversations);
      this.recordMetric('voice_interactions', userStats.voiceInteractions);

      logger.debug('Metrics collected successfully');
    } catch (error) {
      logger.error('Error collecting metrics:', error);
    }
  }

  /**
   * Get database statistics
   */
  private async getDatabaseStats(): Promise<{
    connections: number;
    avgQueryTime: number;
  }> {
    try {
      // This would typically use database-specific queries
      // For now, return mock data
      return {
        connections: 10,
        avgQueryTime: 50,
      };
    } catch (error) {
      logger.error('Error getting database stats:', error);
      return { connections: 0, avgQueryTime: 0 };
    }
  }

  /**
   * Get AI model statistics
   */
  private async getModelStats(): Promise<{
    requests: number;
    avgResponseTime: number;
    tokenUsage: number;
  }> {
    try {
      const now = new Date();
      const oneHourAgo = new Date(now.getTime() - 3600000);

      const [
        conversationCount,
        analyticsData,
      ] = await Promise.all([
        this.prisma.aIMessage.count({
          where: {
            createdAt: { gte: oneHourAgo },
          },
        }),
        this.prisma.aILearningAnalytics.aggregate({
          where: {
            date: { gte: oneHourAgo },
          },
          _sum: {
            questionsAsked: true,
          },
        }),
      ]);

      return {
        requests: conversationCount,
        avgResponseTime: 1500, // Mock: would be calculated from actual response times
        tokenUsage: conversationCount * 150, // Estimate: 150 tokens per message
      };
    } catch (error) {
      logger.error('Error getting model stats:', error);
      return { requests: 0, avgResponseTime: 0, tokenUsage: 0 };
    }
  }

  /**
   * Get user activity statistics
   */
  private async getUserStats(): Promise<{
    activeUsers: number;
    newConversations: number;
    voiceInteractions: number;
  }> {
    try {
      const now = new Date();
      const oneHourAgo = new Date(now.getTime() - 3600000);

      const [
        activeUsers,
        newConversations,
        voiceInteractions,
      ] = await Promise.all([
        this.prisma.aIConversation.count({
          where: {
            lastMessageAt: { gte: oneHourAgo },
          },
        }),
        this.prisma.aIConversation.count({
          where: {
            createdAt: { gte: oneHourAgo },
          },
        }),
        this.prisma.aIVoiceInteraction.count({
          where: {
            createdAt: { gte: oneHourAgo },
          },
        }),
      ]);

      return {
        activeUsers,
        newConversations,
        voiceInteractions,
      };
    } catch (error) {
      logger.error('Error getting user stats:', error);
      return { activeUsers: 0, newConversations: 0, voiceInteractions: 0 };
    }
  }

  /**
   * Perform health checks
   */
  private async performHealthChecks(): Promise<void> {
    const services = [
      { name: 'database', check: this.checkDatabaseHealth.bind(this) },
      { name: 'cache', check: this.checkCacheHealth.bind(this) },
      { name: 'ai_model', check: this.checkAIModelHealth.bind(this) },
    ];

    for (const service of services) {
      try {
        const health = await service.check();
        this.healthChecks.set(service.name, {
          ...health,
          service: service.name,
          lastCheck: new Date(),
        });
      } catch (error) {
        logger.error(`Health check failed for ${service.name}:`, error);
        this.healthChecks.set(service.name, {
          service: service.name,
          status: 'unhealthy',
          responseTime: 0,
          lastCheck: new Date(),
        });
      }
    }
  }

  /**
   * Check database health
   */
  private async checkDatabaseHealth(): Promise<Omit<HealthCheck, 'service' | 'lastCheck'>> {
    const start = Date.now();

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      const responseTime = Date.now() - start;

      return {
        status: 'healthy',
        responseTime,
        details: { connected: true },
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        responseTime: Date.now() - start,
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      };
    }
  }

  /**
   * Check cache health
   */
  private async checkCacheHealth(): Promise<Omit<HealthCheck, 'service' | 'lastCheck'>> {
    const start = Date.now();

    try {
      const health = await this.cacheService.healthCheck();
      return {
        status: health.status === 'healthy' ? 'healthy' : 'unhealthy',
        responseTime: health.latency || 0,
        details: health,
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        responseTime: Date.now() - start,
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      };
    }
  }

  /**
   * Check AI model health
   */
  private async checkAIModelHealth(): Promise<Omit<HealthCheck, 'service' | 'lastCheck'>> {
    const start = Date.now();

    try {
      // Simple health check - would typically call the AI API
      const modelStats = this.getMetricStats('model_response_time', 300000); // Last 5 minutes

      if (!modelStats || modelStats.count === 0) {
        return {
          status: 'degraded',
          responseTime: Date.now() - start,
          details: { message: 'No recent model requests' },
        };
      }

      const status = modelStats.avg < 5000 ? 'healthy' : modelStats.avg < 10000 ? 'degraded' : 'unhealthy';

      return {
        status,
        responseTime: modelStats.avg,
        details: modelStats,
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        responseTime: Date.now() - start,
        details: { error: error instanceof Error ? error.message : 'Unknown error' },
      };
    }
  }

  /**
   * Evaluate alert conditions
   */
  private evaluateAlerts(): void {
    const alertRules = [
      {
        name: 'high_response_time',
        metric: 'model_response_time',
        threshold: 5000,
        operator: '>',
        severity: 'high' as const,
        type: 'performance' as const,
        title: 'AI Model Response Time High',
        description: 'AI model response time is exceeding 5 seconds',
      },
      {
        name: 'low_cache_hit_rate',
        metric: 'cache_hits',
        threshold: 10,
        operator: '<',
        severity: 'medium' as const,
        type: 'performance' as const,
        title: 'Low Cache Hit Rate',
        description: 'Cache hit rate is below 10%',
      },
      {
        name: 'high_error_rate',
        metric: 'error_count',
        threshold: 10,
        operator: '>',
        severity: 'critical' as const,
        type: 'performance' as const,
        title: 'High Error Rate',
        description: 'Error rate is above 10%',
      },
      {
        name: 'ai_model_down',
        metric: 'model_requests',
        threshold: 1,
        operator: '<',
        severity: 'critical' as const,
        type: 'model' as const,
        title: 'AI Model Unavailable',
        description: 'No AI model requests in the last hour',
      },
    ];

    for (const rule of alertRules) {
      const stats = this.getMetricStats(rule.metric, 300000); // Last 5 minutes

      if (!stats) continue;

      let shouldAlert = false;
      let value = 0;

      switch (rule.operator) {
        case '>':
          shouldAlert = stats.avg > rule.threshold;
          value = stats.avg;
          break;
        case '<':
          shouldAlert = stats.avg < rule.threshold;
          value = stats.avg;
          break;
      }

      if (shouldAlert) {
        this.createAlert({
          type: rule.type,
          severity: rule.severity,
          title: rule.title,
          description: rule.description,
          metric: rule.metric,
          value,
          threshold: rule.threshold,
        });
      }
    }
  }

  /**
   * Create alert
   */
  private createAlert(alertData: Omit<Alert, 'id' | 'createdAt' | 'resolved'>): void {
    // Check if similar alert already exists and is not resolved
    const existingAlert = this.alerts.find(
      alert => alert.metric === alertData.metric && !alert.resolved
    );

    if (existingAlert) return;

    const alert: Alert = {
      id: `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      createdAt: new Date(),
      resolved: false,
      ...alertData,
    };

    this.alerts.push(alert);
    logger.warn('Alert created:', alert);

    // In production, you would send notifications here
    // await this.sendNotification(alert);
  }

  /**
   * Get current monitoring metrics
   */
  async getCurrentMetrics(): Promise<MonitoringMetrics> {
    try {
      const [
        responseTimeStats,
        cacheStats,
        modelStats,
        userStats,
      ] = await Promise.all([
        Promise.resolve(this.getMetricStats('model_response_time')),
        this.cacheService.getStats(),
        Promise.resolve(this.getModelStats()),
        Promise.resolve(this.getUserStats()),
      ]);

      return {
        responseTime: responseTimeStats?.avg || 0,
        throughput: modelStats.requests,
        errorRate: 0, // Would be calculated from error metrics
        cacheHitRate: cacheStats.hitRate,
        activeUsers: userStats.activeUsers,
        requestsPerMinute: modelStats.requests,
        tokenUsage: modelStats.tokenUsage,
        voiceInteractions: userStats.voiceInteractions,
        memoryUsage: cacheStats.memoryUsage,
        cpuUsage: 0, // Would be collected from system metrics
        diskUsage: 0, // Would be collected from system metrics
        modelResponseTime: modelStats.avgResponseTime,
        modelAccuracy: 0, // Would be calculated from user feedback
        modelAvailability: 100, // Would be calculated from uptime
      };
    } catch (error) {
      logger.error('Error getting current metrics:', error);
      throw error;
    }
  }

  /**
   * Get health status
   */
  getHealthStatus(): Record<string, HealthCheck> {
    const healthStatus: Record<string, HealthCheck> = {};

    this.healthChecks.forEach((health, service) => {
      healthStatus[service] = health;
    });

    return healthStatus;
  }

  /**
   * Get active alerts
   */
  getActiveAlerts(): Alert[] {
    return this.alerts.filter(alert => !alert.resolved);
  }

  /**
   * Resolve alert
   */
  resolveAlert(alertId: string): boolean {
    const alert = this.alerts.find(a => a.id === alertId);

    if (alert) {
      alert.resolved = true;
      alert.resolvedAt = new Date();
      logger.info('Alert resolved:', alertId);
      return true;
    }

    return false;
  }

  /**
   * Cleanup old metrics
   */
  private cleanupOldMetrics(): void {
    const cutoff = Date.now() - (24 * 60 * 60 * 1000); // 24 hours

    this.metrics.forEach((values, key) => {
      const filtered = values.filter(item => item.timestamp >= cutoff);
      this.metrics.set(key, filtered);
    });

    // Clean up old resolved alerts
    this.alerts = this.alerts.filter(alert => {
      if (!alert.resolved) return true;
      const cutoffDate = new Date(Date.now() - (7 * 24 * 60 * 60 * 1000)); // 7 days
      return !alert.resolvedAt || alert.resolvedAt > cutoffDate;
    });
  }

  /**
   * Get monitoring dashboard data
   */
  async getDashboardData(): Promise<{
    metrics: MonitoringMetrics;
    health: Record<string, HealthCheck>;
    alerts: Alert[];
    trends: {
      responseTime: Array<{ time: string; value: number }>;
      throughput: Array<{ time: string; value: number }>;
      users: Array<{ time: string; value: number }>;
    };
  }> {
    const [metrics, health, alerts] = await Promise.all([
      this.getCurrentMetrics(),
      Promise.resolve(this.getHealthStatus()),
      Promise.resolve(this.getActiveAlerts()),
    ]);

    // Generate trend data
    const now = Date.now();
    const trends = {
      responseTime: this.generateTrendData('model_response_time', now),
      throughput: this.generateTrendData('model_requests', now),
      users: this.generateTrendData('active_users', now),
    };

    return {
      metrics,
      health,
      alerts,
      trends,
    };
  }

  /**
   * Generate trend data for charts
   */
  private generateTrendData(metric: string, now: number): Array<{ time: string; value: number }> {
    const values = this.getMetric(metric, 3600000); // Last hour
    const points: Array<{ time: string; value: number }> = [];

    // Group data into 5-minute intervals
    const interval = 5 * 60 * 1000;
    const groups = new Map<number, number[]>();

    values.forEach(item => {
      const timeSlot = Math.floor(item.timestamp / interval) * interval;
      if (!groups.has(timeSlot)) {
        groups.set(timeSlot, []);
      }
      groups.get(timeSlot)!.push(item.value);
    });

    // Generate points from grouped data
    groups.forEach((values, timestamp) => {
      const avg = values.reduce((sum, val) => sum + val, 0) / values.length;
      points.push({
        time: new Date(timestamp).toISOString(),
        value: Math.round(avg * 100) / 100,
      });
    });

    return points.sort((a, b) => a.time.localeCompare(b.time));
  }
}

// Singleton instance
let monitoringService: MonitoringService | null = null;

export function getMonitoringService(): MonitoringService {
  if (!monitoringService) {
    monitoringService = new MonitoringService();
  }
  return monitoringService;
}