import { PrismaClient, MonitoringEventType, LogSeverity } from '@prisma/client';
import { logger } from '@/utils/logger';

export interface CreateMonitoringLogDto {
  attemptId: bigint;
  eventType: MonitoringEventType;
  eventDescription?: string;
  eventData?: any;
  ipAddress?: string;
  userAgent?: string;
  severity?: LogSeverity;
}

export interface MonitoringEventQueryDto {
  attemptId?: bigint;
  eventType?: MonitoringEventType;
  severity?: LogSeverity;
  startTime?: Date;
  endTime?: Date;
  page?: number;
  limit?: number;
}

export class QuizMonitoringService {
  constructor(private prisma: PrismaClient) {}

  /**
   * 记录监控事件
   */
  async logEvent(data: CreateMonitoringLogDto) {
    try {
      const log = await this.prisma.examMonitoringLog.create({
        data: {
          attemptId: data.attemptId,
          eventType: data.eventType,
          eventDescription: data.eventDescription,
          eventData: data.eventData || {},
          ipAddress: data.ipAddress,
          userAgent: data.userAgent,
          severity: data.severity || LogSeverity.INFO,
        },
      });

      // 根据事件类型和严重程度进行不同的处理
      await this.handleMonitoringEvent(log);

      return log;
    } catch (error) {
      logger.error('Error logging monitoring event', { error, data });
      throw error;
    }
  }

  /**
   * 获取监控日志
   */
  async getMonitoringLogs(attemptId: bigint, query?: Omit<MonitoringEventQueryDto, 'attemptId'>) {
    try {
      const {
        eventType,
        severity,
        startTime,
        endTime,
        page = 1,
        limit = 100,
      } = query || {};

      const skip = (page - 1) * limit;
      const where: any = { attemptId };

      if (eventType) {
        where.eventType = eventType;
      }

      if (severity) {
        where.severity = severity;
      }

      if (startTime) {
        where.timestamp = { gte: startTime };
      }

      if (endTime) {
        where.timestamp = { ...where.timestamp, lte: endTime };
      }

      const [logs, total] = await Promise.all([
        this.prisma.examMonitoringLog.findMany({
          where,
          skip,
          take: limit,
          orderBy: { timestamp: 'desc' },
        }),
        this.prisma.examMonitoringLog.count({ where }),
      ]);

      return {
        logs,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    } catch (error) {
      logger.error('Error getting monitoring logs', { error, attemptId, query });
      throw error;
    }
  }

  /**
   * 获取可疑活动报告
   */
  async getSuspiciousActivityReport(attemptId: bigint) {
    try {
      const suspiciousEvents = await this.prisma.examMonitoringLog.findMany({
        where: {
          attemptId,
          severity: {
            in: [LogSeverity.WARNING, LogSeverity.CRITICAL],
          },
        },
        orderBy: { timestamp: 'asc' },
      });

      // 分析可疑活动模式
      const analysis = this.analyzeSuspiciousActivity(suspiciousEvents);

      return {
        attemptId,
        suspiciousEvents,
        analysis,
        riskLevel: this.calculateRiskLevel(suspiciousEvents),
        recommendations: this.generateRecommendations(analysis),
      };
    } catch (error) {
      logger.error('Error getting suspicious activity report', { error, attemptId });
      throw error;
    }
  }

  /**
   * 批量记录监控事件
   */
  async batchLogEvents(events: CreateMonitoringLogDto[]) {
    try {
      const logs = await this.prisma.$transaction(
        events.map(event =>
          this.prisma.examMonitoringLog.create({
            data: event,
          })
        )
      );

      // 处理每个事件
      for (const log of logs) {
        await this.handleMonitoringEvent(log);
      }

      return logs;
    } catch (error) {
      logger.error('Error batch logging monitoring events', { error, eventCount: events.length });
      throw error;
    }
  }

  /**
   * 处理监控事件
   */
  private async handleMonitoringEvent(log: any) {
    try {
      switch (log.eventType) {
        case MonitoringEventType.TAB_SWITCH:
        case MonitoringEventType.WINDOW_BLUR:
          await this.handleTabSwitchEvent(log);
          break;

        case MonitoringEventType.COPY_ATTEMPT:
        case MonitoringEventType.PASTE_ATTEMPT:
          await this.handleCopyPasteEvent(log);
          break;

        case MonitoringEventType.RIGHT_CLICK:
        case MonitoringEventType.KEYBOARD_SHORTCUT:
          await this.handleSuspiciousActionEvent(log);
          break;

        case MonitoringEventType.FULLSCREEN_EXIT:
          await this.handleFullscreenExitEvent(log);
          break;

        case MonitoringEventType.TIME_WARNING:
          await this.handleTimeWarningEvent(log);
          break;

        case MonitoringEventType.AUTO_SUBMIT:
          await this.handleAutoSubmitEvent(log);
          break;

        case MonitoringEventType.NETWORK_DISCONNECT:
        case MonitoringEventType.RECONNECT:
          await this.handleNetworkEvent(log);
          break;

        default:
          break;
      }
    } catch (error) {
      logger.error('Error handling monitoring event', { error, log });
    }
  }

  /**
   * 处理切换标签页事件
   */
  private async handleTabSwitchEvent(log: any) {
    // 检查短时间内是否频繁切换
    const recentSwitches = await this.prisma.examMonitoringLog.count({
      where: {
        attemptId: log.attemptId,
        eventType: MonitoringEventType.TAB_SWITCH,
        timestamp: {
          gte: new Date(log.timestamp.getTime() - 5 * 60 * 1000), // 5分钟内
        },
      },
    });

    if (recentSwitches > 5) {
      // 记录为可疑活动
      await this.logEvent({
        attemptId: log.attemptId,
        eventType: MonitoringEventType.SUSPICIOUS_ACTIVITY,
        eventDescription: 'Frequent tab switching detected',
        eventData: {
          switchCount: recentSwitches,
          timeWindow: '5 minutes',
        },
        severity: LogSeverity.WARNING,
      });
    }
  }

  /**
   * 处理复制粘贴事件
   */
  private async handleCopyPasteEvent(log: any) {
    // 检查是否有异常的复制粘贴行为
    const recentCopyPaste = await this.prisma.examMonitoringLog.findMany({
      where: {
        attemptId: log.attemptId,
        eventType: {
          in: [MonitoringEventType.COPY_ATTEMPT, MonitoringEventType.PASTE_ATTEMPT],
        },
        timestamp: {
          gte: new Date(log.timestamp.getTime() - 2 * 60 * 1000), // 2分钟内
        },
      },
      orderBy: { timestamp: 'desc' },
    });

    if (recentCopyPaste.length > 10) {
      await this.logEvent({
        attemptId: log.attemptId,
        eventType: MonitoringEventType.SUSPICIOUS_ACTIVITY,
        eventDescription: 'Excessive copy/paste activity detected',
        eventData: {
          eventCount: recentCopyPaste.length,
          timeWindow: '2 minutes',
        },
        severity: LogSeverity.WARNING,
      });
    }
  }

  /**
   * 处理可疑操作事件
   */
  private async handleSuspiciousActionEvent(log: any) {
    // 检查是否有多个可疑操作
    const recentSuspiciousActions = await this.prisma.examMonitoringLog.count({
      where: {
        attemptId: log.attemptId,
        eventType: {
          in: [MonitoringEventType.RIGHT_CLICK, MonitoringEventType.KEYBOARD_SHORTCUT],
        },
        timestamp: {
          gte: new Date(log.timestamp.getTime() - 10 * 60 * 1000), // 10分钟内
        },
      },
    });

    if (recentSuspiciousActions > 3) {
      await this.logEvent({
        attemptId: log.attemptId,
        eventType: MonitoringEventType.SUSPICIOUS_ACTIVITY,
        eventDescription: 'Multiple suspicious actions detected',
        eventData: {
          actionCount: recentSuspiciousActions,
          timeWindow: '10 minutes',
        },
        severity: LogSeverity.WARNING,
      });
    }
  }

  /**
   * 处理退出全屏事件
   */
  private async handleFullscreenExitEvent(log: any) {
    // 记录退出全屏的次数
    const exitCount = await this.prisma.examMonitoringLog.count({
      where: {
        attemptId: log.attemptId,
        eventType: MonitoringEventType.FULLSCREEN_EXIT,
      },
    });

    if (exitCount > 3) {
      await this.logEvent({
        attemptId: log.attemptId,
        eventType: MonitoringEventType.SUSPICIOUS_ACTIVITY,
        eventDescription: 'Multiple fullscreen exits detected',
        eventData: {
          exitCount,
        },
        severity: LogSeverity.WARNING,
      });
    }
  }

  /**
   * 处理时间警告事件
   */
  private async handleTimeWarningEvent(log: any) {
    // 时间警告不需要特殊处理，只是记录
    logger.info('Time warning triggered', { attemptId: log.attemptId, eventData: log.eventData });
  }

  /**
   * 处理自动提交事件
   */
  private async handleAutoSubmitEvent(log: any) {
    // 自动提交通常是因为时间耗尽，记录为警告
    logger.info('Auto submit triggered', { attemptId: log.attemptId, reason: log.eventData?.reason });
  }

  /**
   * 处理网络事件
   */
  private async handleNetworkEvent(log: any) {
    if (log.eventType === MonitoringEventType.NETWORK_DISCONNECT) {
      // 检查网络断开的时间长度
      const recentReconnect = await this.prisma.examMonitoringLog.findFirst({
        where: {
          attemptId: log.attemptId,
          eventType: MonitoringEventType.RECONNECT,
          timestamp: {
            gte: log.timestamp,
          },
        },
        orderBy: { timestamp: 'asc' },
      });

      if (recentReconnect) {
        const disconnectDuration = recentReconnect.timestamp.getTime() - log.timestamp.getTime();

        if (disconnectDuration > 5 * 60 * 1000) { // 超过5分钟
          await this.logEvent({
            attemptId: log.attemptId,
            eventType: MonitoringEventType.SUSPICIOUS_ACTIVITY,
            eventDescription: 'Long network disconnection detected',
            eventData: {
              disconnectDuration: Math.round(disconnectDuration / 1000), // 秒
            },
            severity: LogSeverity.WARNING,
          });
        }
      }
    }
  }

  /**
   * 分析可疑活动
   */
  private analyzeSuspiciousActivity(events: any[]) {
    const analysis = {
      totalEvents: events.length,
      eventTypes: {} as Record<string, number>,
      severityDistribution: {
        warning: 0,
        critical: 0,
      },
      timePatterns: {
        clusteredEvents: 0,
        spreadOutEvents: 0,
      },
      riskFactors: [] as string[],
    };

    // 统计事件类型
    events.forEach(event => {
      analysis.eventTypes[event.eventType] = (analysis.eventTypes[event.eventType] || 0) + 1;

      if (event.severity === LogSeverity.WARNING) {
        analysis.severityDistribution.warning++;
      } else if (event.severity === LogSeverity.CRITICAL) {
        analysis.severityDistribution.critical++;
      }
    });

    // 分析时间模式
    if (events.length > 1) {
      const timeIntervals = [];
      for (let i = 1; i < events.length; i++) {
        const interval = events[i].timestamp.getTime() - events[i - 1].timestamp.getTime();
        timeIntervals.push(interval);
      }

      const avgInterval = timeIntervals.reduce((sum, interval) => sum + interval, 0) / timeIntervals.length;

      if (avgInterval < 60000) { // 平均间隔小于1分钟
        analysis.timePatterns.clusteredEvents++;
      } else {
        analysis.timePatterns.spreadOutEvents++;
      }
    }

    // 识别风险因素
    if (analysis.severityDistribution.critical > 0) {
      analysis.riskFactors.push('Critical severity events detected');
    }

    if (analysis.severityDistribution.warning > 5) {
      analysis.riskFactors.push('High frequency of warning events');
    }

    if (analysis.timePatterns.clusteredEvents > 0) {
      analysis.riskFactors.push('Clustered suspicious activity');
    }

    const suspiciousTypes = Object.keys(analysis.eventTypes).filter(type =>
      type.includes('SUSPICIOUS') || type.includes('COPY') || type.includes('PASTE')
    );

    if (suspiciousTypes.length > 2) {
      analysis.riskFactors.push('Multiple types of suspicious behavior');
    }

    return analysis;
  }

  /**
   * 计算风险等级
   */
  private calculateRiskLevel(events: any[]): 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' {
    const criticalCount = events.filter(e => e.severity === LogSeverity.CRITICAL).length;
    const warningCount = events.filter(e => e.severity === LogSeverity.WARNING).length;

    if (criticalCount > 0) {
      return 'CRITICAL';
    }

    if (warningCount > 10) {
      return 'HIGH';
    }

    if (warningCount > 5) {
      return 'MEDIUM';
    }

    return 'LOW';
  }

  /**
   * 生成建议
   */
  private generateRecommendations(analysis: any): string[] {
    const recommendations: string[] = [];

    if (analysis.riskFactors.includes('Critical severity events detected')) {
      recommendations.push('Review attempt immediately for potential cheating');
    }

    if (analysis.riskFactors.includes('High frequency of warning events')) {
      recommendations.push('Consider requiring manual review of this attempt');
    }

    if (analysis.riskFactors.includes('Clustered suspicious activity')) {
      recommendations.push('Investigate the time period with clustered activity');
    }

    if (analysis.riskFactors.includes('Multiple types of suspicious behavior')) {
      recommendations.push('Flag this attempt for detailed human review');
    }

    if (recommendations.length === 0) {
      recommendations.push('Monitor for any additional suspicious behavior');
    }

    return recommendations;
  }

  /**
   * 获取考试监控统计
   */
  async getMonitoringStatistics(attemptId: bigint) {
    try {
      const [
        totalEvents,
        eventsByType,
        eventsBySeverity,
        firstEvent,
        lastEvent,
        suspiciousEvents,
      ] = await Promise.all([
        this.prisma.examMonitoringLog.count({
          where: { attemptId },
        }),
        this.prisma.examMonitoringLog.groupBy({
          by: ['eventType'],
          where: { attemptId },
          _count: true,
        }),
        this.prisma.examMonitoringLog.groupBy({
          by: ['severity'],
          where: { attemptId },
          _count: true,
        }),
        this.prisma.examMonitoringLog.findFirst({
          where: { attemptId },
          orderBy: { timestamp: 'asc' },
        }),
        this.prisma.examMonitoringLog.findFirst({
          where: { attemptId },
          orderBy: { timestamp: 'desc' },
        }),
        this.prisma.examMonitoringLog.findMany({
          where: {
            attemptId,
            severity: {
              in: [LogSeverity.WARNING, LogSeverity.CRITICAL],
            },
          },
          orderBy: { timestamp: 'desc' },
          take: 10,
        }),
      ]);

      const duration = firstEvent && lastEvent
        ? lastEvent.timestamp.getTime() - firstEvent.timestamp.getTime()
        : 0;

      return {
        totalEvents,
        eventsByType,
        eventsBySeverity,
        duration,
        suspiciousEventCount: suspiciousEvents.length,
        recentSuspiciousEvents: suspiciousEvents,
      };
    } catch (error) {
      logger.error('Error getting monitoring statistics', { error, attemptId });
      throw error;
    }
  }
}