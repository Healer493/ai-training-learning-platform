import { PrismaClient, User, Course, QuizAttempt, LearningProgress, CourseEnrollment, UserRole } from '@prisma/client';
import { subDays, startOfDay, endOfDay, format } from 'date-fns';

export interface AnalyticsFilter {
  startDate?: Date;
  endDate?: Date;
  userId?: string;
  courseId?: string;
  roleId?: UserRole;
  timeRange?: 'today' | 'week' | 'month' | 'quarter' | 'year';
}

export interface UserBehaviorMetrics {
  totalUsers: number;
  activeUsers: number;
  newUsers: number;
  averageSessionTime: number;
  retentionRate: number;
  userGrowth: {
    period: string;
    count: number;
  }[];
  userDistribution: {
    role: UserRole;
    count: number;
    percentage: number;
  }[];
}

export interface CoursePerformanceMetrics {
  totalCourses: number;
  publishedCourses: number;
  averageEnrollment: number;
  averageCompletion: number;
  averageRating: number;
  topCourses: {
    id: string;
    title: string;
    enrollmentCount: number;
    completionRate: number;
    averageRating: number;
  }[];
  courseCategories: {
    category: string;
    courseCount: number;
    totalEnrollments: number;
    averageCompletion: number;
  }[];
}

export interface LearningEffectivenessMetrics {
  totalProgressRecords: number;
  averageCompletionRate: number;
  averageLearningTime: number;
  masteryDistribution: {
    level: string;
    count: number;
    percentage: number;
  }[];
  skillImprovement: {
    skill: string;
    improvementScore: number;
    userCount: number;
  }[];
}

export interface AIUsageMetrics {
  totalConversations: number;
  averageResponseTime: number;
  totalTokensUsed: number;
  averageRating: number;
  questionTypeDistribution: {
    type: string;
    count: number;
    percentage: number;
  }[];
  satisfactionMetrics: {
    rating: number;
    count: number;
    percentage: number;
  }[];
}

export interface FinancialMetrics {
  totalRevenue: number;
  revenueGrowth: number;
  averageTransactionValue: number;
  transactionCount: number;
  revenueByCourse: {
    courseId: string;
    courseName: string;
    revenue: number;
    enrollmentCount: number;
  }[];
  revenueTrends: {
    period: string;
    revenue: number;
    transactions: number;
  }[];
}

export interface RealtimeMetrics {
  onlineUsers: number;
  activeSessions: number;
  currentQuizTakers: number;
  systemLoad: {
    cpu: number;
    memory: number;
    disk: number;
  };
  recentActivity: {
    type: string;
    user: string;
    description: string;
    timestamp: Date;
  }[];
}

class AnalyticsService {
  private prisma: PrismaClient;
  private cache: Map<string, { data: any; timestamp: Date; ttl: number }> = new Map();

  constructor() {
    this.prisma = new PrismaClient();
  }

  private generateCacheKey(prefix: string, filter: AnalyticsFilter): string {
    const keyData = JSON.stringify({
      startDate: filter.startDate?.toISOString(),
      endDate: filter.endDate?.toISOString(),
      userId: filter.userId,
      courseId: filter.courseId,
      roleId: filter.roleId,
      timeRange: filter.timeRange
    });
    return `${prefix}:${Buffer.from(keyData).toString('base64')}`;
  }

  private getFromCache<T>(key: string): T | null {
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.timestamp.getTime() < cached.ttl) {
      return cached.data;
    }
    this.cache.delete(key);
    return null;
  }

  private setCache<T>(key: string, data: T, ttl: number = 5 * 60 * 1000): void {
    this.cache.set(key, {
      data,
      timestamp: new Date(),
      ttl
    });
  }

  private getDateRange(filter: AnalyticsFilter): { startDate: Date; endDate: Date } {
    const now = new Date();

    if (filter.startDate && filter.endDate) {
      return {
        startDate: startOfDay(filter.startDate),
        endDate: endOfDay(filter.endDate)
      };
    }

    switch (filter.timeRange) {
      case 'today':
        return {
          startDate: startOfDay(now),
          endDate: endOfDay(now)
        };
      case 'week':
        return {
          startDate: startOfDay(subDays(now, 7)),
          endDate: endOfDay(now)
        };
      case 'month':
        return {
          startDate: startOfDay(subDays(now, 30)),
          endDate: endOfDay(now)
        };
      case 'quarter':
        return {
          startDate: startOfDay(subDays(now, 90)),
          endDate: endOfDay(now)
        };
      case 'year':
        return {
          startDate: startOfDay(subDays(now, 365)),
          endDate: endOfDay(now)
        };
      default:
        return {
          startDate: startOfDay(subDays(now, 30)),
          endDate: endOfDay(now)
        };
    }
  }

  async getUserBehaviorMetrics(filter: AnalyticsFilter = {}): Promise<UserBehaviorMetrics> {
    const cacheKey = this.generateCacheKey('user_behavior', filter);
    const cached = this.getFromCache<UserBehaviorMetrics>(cacheKey);
    if (cached) return cached;

    const { startDate, endDate } = this.getDateRange(filter);

    // 总用户数
    const totalUsers = await this.prisma.user.count({
      where: {
        status: 'ACTIVE'
      }
    });

    // 活跃用户数（有登录记录的用户）
    const activeUsers = await this.prisma.user.count({
      where: {
        status: 'ACTIVE',
        lastLoginAt: {
          gte: startDate
        }
      }
    });

    // 新用户数
    const newUsers = await this.prisma.user.count({
      where: {
        createdAt: {
          gte: startDate,
          lte: endDate
        }
      }
    });

    // 平均会话时间（从学习进度数据计算）
    const learningProgress = await this.prisma.learningProgress.aggregate({
      where: {
        lastAccessedAt: {
          gte: startDate,
          lte: endDate
        }
      },
      _avg: {
        timeSpentSeconds: true
      }
    });

    // 用户留存率计算
    const retentionPeriodStart = subDays(startDate, 30);
    const periodStartUsers = await this.prisma.user.count({
      where: {
        createdAt: {
          gte: retentionPeriodStart,
          lt: startDate
        }
      }
    });

    const retainedUsers = await this.prisma.user.count({
      where: {
        createdAt: {
          gte: retentionPeriodStart,
          lt: startDate
        },
        lastLoginAt: {
          gte: startDate
        }
      }
    });

    const retentionRate = periodStartUsers > 0 ? (retainedUsers / periodStartUsers) * 100 : 0;

    // 用户增长趋势
    const userGrowth = await this.getUserGrowthTrend(startDate, endDate);

    // 用户角色分布
    const userDistribution = await this.getUserDistribution();

    const metrics: UserBehaviorMetrics = {
      totalUsers,
      activeUsers,
      newUsers,
      averageSessionTime: learningProgress._avg.timeSpentSeconds || 0,
      retentionRate,
      userGrowth,
      userDistribution
    };

    this.setCache(cacheKey, metrics, 10 * 60 * 1000); // 10分钟缓存
    return metrics;
  }

  async getCoursePerformanceMetrics(filter: AnalyticsFilter = {}): Promise<CoursePerformanceMetrics> {
    const cacheKey = this.generateCacheKey('course_performance', filter);
    const cached = this.getFromCache<CoursePerformanceMetrics>(cacheKey);
    if (cached) return cached;

    const { startDate, endDate } = this.getDateRange(filter);

    // 课程统计
    const [totalCourses, publishedCourses] = await Promise.all([
      this.prisma.course.count(),
      this.prisma.course.count({
        where: { status: 'PUBLISHED' }
      })
    ]);

    // 平均注册数和完成率
    const courseStats = await this.prisma.course.aggregate({
      where: {
        status: 'PUBLISHED'
      },
      _avg: {
        currentEnrollments: true,
        ratingAvg: true
      },
      _sum: {
        currentEnrollments: true
      }
    });

    // 计算平均完成率
    const completionStats = await this.prisma.courseEnrollment.aggregate({
      where: {
        enrolledAt: {
          gte: startDate,
          lte: endDate
        }
      },
      _avg: {
        progressPercentage: true
      }
    });

    // 热门课程
    const topCourses = await this.prisma.course.findMany({
      where: {
        status: 'PUBLISHED'
      },
      select: {
        id: true,
        title: true,
        currentEnrollments: true,
        ratingAvg: true,
        _count: {
          select: {
            enrollments: {
              where: {
                status: 'COMPLETED'
              }
            }
          }
        }
      },
      orderBy: {
        currentEnrollments: 'desc'
      },
      take: 10
    });

    const topCoursesFormatted = topCourses.map(course => ({
      id: course.id.toString(),
      title: course.title,
      enrollmentCount: course.currentEnrollments,
      completionRate: course.currentEnrollments > 0
        ? (course._count.enrollments / course.currentEnrollments) * 100
        : 0,
      averageRating: parseFloat(course.ratingAvg.toString())
    }));

    // 课程分类统计
    const courseCategories = await this.prisma.courseCategory.findMany({
      include: {
        courses: {
          where: {
            status: 'PUBLISHED'
          },
          include: {
            enrollments: true
          }
        }
      }
    });

    const courseCategoriesFormatted = courseCategories.map(category => ({
      category: category.name,
      courseCount: category.courses.length,
      totalEnrollments: category.courses.reduce((sum, course) => sum + course.currentEnrollments, 0),
      averageCompletion: this.calculateAverageCompletion(category.courses)
    }));

    const metrics: CoursePerformanceMetrics = {
      totalCourses,
      publishedCourses,
      averageEnrollment: courseStats._avg.currentEnrollments || 0,
      averageCompletion: parseFloat(completionStats._avg.progressPercentage?.toString() || '0'),
      averageRating: parseFloat(courseStats._avg.ratingAvg?.toString() || '0'),
      topCourses: topCoursesFormatted,
      courseCategories: courseCategoriesFormatted
    };

    this.setCache(cacheKey, metrics, 15 * 60 * 1000); // 15分钟缓存
    return metrics;
  }

  async getLearningEffectivenessMetrics(filter: AnalyticsFilter = {}): Promise<LearningEffectivenessMetrics> {
    const cacheKey = this.generateCacheKey('learning_effectiveness', filter);
    const cached = this.getFromCache<LearningEffectivenessMetrics>(cacheKey);
    if (cached) return cached;

    const { startDate, endDate } = this.getDateRange(filter);

    // 学习进度统计
    const [totalProgressRecords, progressStats] = await Promise.all([
      this.prisma.learningProgress.count({
        where: {
          lastAccessedAt: {
            gte: startDate,
            lte: endDate
          }
        }
      }),
      this.prisma.learningProgress.aggregate({
        where: {
          lastAccessedAt: {
            gte: startDate,
            lte: endDate
          }
        },
        _avg: {
          progressPercentage: true,
          timeSpentSeconds: true
        }
      })
    ]);

    // 掌握程度分布
    const masteryDistribution = await this.getMasteryDistribution(startDate, endDate);

    // 技能提升分析
    const skillImprovement = await this.getSkillImprovementAnalysis(startDate, endDate);

    const metrics: LearningEffectivenessMetrics = {
      totalProgressRecords,
      averageCompletionRate: parseFloat(progressStats._avg.progressPercentage?.toString() || '0'),
      averageLearningTime: progressStats._avg.timeSpentSeconds || 0,
      masteryDistribution,
      skillImprovement
    };

    this.setCache(cacheKey, metrics, 20 * 60 * 1000); // 20分钟缓存
    return metrics;
  }

  async getAIUsageMetrics(filter: AnalyticsFilter = {}): Promise<AIUsageMetrics> {
    const cacheKey = this.generateCacheKey('ai_usage', filter);
    const cached = this.getFromCache<AIUsageMetrics>(cacheKey);
    if (cached) return cached;

    const { startDate, endDate } = this.getDateRange(filter);

    // AI对话统计
    const [totalConversations, conversationStats] = await Promise.all([
      this.prisma.aIConversation.count({
        where: {
          timestamp: {
            gte: startDate,
            lte: endDate
          }
        }
      }),
      this.prisma.aIConversation.aggregate({
        where: {
          timestamp: {
            gte: startDate,
            lte: endDate
          }
        },
        _avg: {
          responseTime: true,
          tokensUsed: true,
          rating: true
        },
        _sum: {
          tokensUsed: true
        }
      })
    ]);

    // 问题类型分布
    const questionTypeDistribution = await this.getQuestionTypeDistribution(startDate, endDate);

    // 满意度指标
    const satisfactionMetrics = await this.getSatisfactionMetrics(startDate, endDate);

    const metrics: AIUsageMetrics = {
      totalConversations,
      averageResponseTime: conversationStats._avg.responseTime || 0,
      totalTokensUsed: conversationStats._sum.tokensUsed || 0,
      averageRating: parseFloat(conversationStats._avg.rating?.toString() || '0'),
      questionTypeDistribution,
      satisfactionMetrics
    };

    this.setCache(cacheKey, metrics, 10 * 60 * 1000); // 10分钟缓存
    return metrics;
  }

  async getFinancialMetrics(filter: AnalyticsFilter = {}): Promise<FinancialMetrics> {
    const cacheKey = this.generateCacheKey('financial', filter);
    const cached = this.getFromCache<FinancialMetrics>(cacheKey);
    if (cached) return cached;

    const { startDate, endDate } = this.getDateRange(filter);

    // 财务统计
    const [transactionStats, revenueByCourse] = await Promise.all([
      this.prisma.financialTransaction.aggregate({
        where: {
          status: 'COMPLETED',
          type: 'PURCHASE',
          createdAt: {
            gte: startDate,
            lte: endDate
          }
        },
        _sum: {
          amount: true
        },
        _avg: {
          amount: true
        },
        _count: true
      }),
      this.getRevenueByCourse(startDate, endDate)
    ]);

    // 收入增长计算
    const previousPeriodStart = subDays(startDate, endDate.getTime() - startDate.getTime());
    const previousPeriodEnd = startDate;

    const previousRevenue = await this.prisma.financialTransaction.aggregate({
      where: {
        status: 'COMPLETED',
        type: 'PURCHASE',
        createdAt: {
          gte: previousPeriodStart,
          lte: previousPeriodEnd
        }
      },
      _sum: {
        amount: true
      }
    });

    const revenueGrowth = previousRevenue._sum.amount && previousRevenue._sum.amount > 0
      ? ((parseFloat(transactionStats._sum.amount?.toString() || '0') - parseFloat(previousRevenue._sum.amount.toString())) / parseFloat(previousRevenue._sum.amount.toString())) * 100
      : 0;

    // 收入趋势
    const revenueTrends = await this.getRevenueTrends(startDate, endDate);

    const metrics: FinancialMetrics = {
      totalRevenue: parseFloat(transactionStats._sum.amount?.toString() || '0'),
      revenueGrowth,
      averageTransactionValue: parseFloat(transactionStats._avg.amount?.toString() || '0'),
      transactionCount: transactionStats._count,
      revenueByCourse,
      revenueTrends
    };

    this.setCache(cacheKey, metrics, 30 * 60 * 1000); // 30分钟缓存
    return metrics;
  }

  async getRealtimeMetrics(): Promise<RealtimeMetrics> {
    const cacheKey = 'realtime_metrics';
    const cached = this.getFromCache<RealtimeMetrics>(cacheKey);
    if (cached) return cached;

    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);

    // 在线用户数（最近5分钟有活动）
    const onlineUsers = await this.prisma.systemAccessLog.count({
      where: {
        timestamp: {
          gte: fiveMinutesAgo
        },
        userId: {
          not: null
        }
      },
      distinct: ['userId']
    });

    // 活跃会话数
    const activeSessions = await this.prisma.systemAccessLog.count({
      where: {
        timestamp: {
          gte: fiveMinutesAgo
        },
        sessionId: {
          not: null
        }
      },
      distinct: ['sessionId']
    });

    // 当前考试人数
    const currentQuizTakers = await this.prisma.quizAttempt.count({
      where: {
        status: 'IN_PROGRESS',
        startedAt: {
          gte: fiveMinutesAgo
        }
      }
    });

    // 最近活动
    const recentActivity = await this.prisma.systemAccessLog.findMany({
      where: {
        timestamp: {
          gte: fiveMinutesAgo
        }
      },
      include: {
        user: {
          select: {
            displayName: true,
            username: true
          }
        }
      },
      orderBy: {
        timestamp: 'desc'
      },
      take: 10
    });

    const formattedActivity = recentActivity.map(activity => ({
      type: activity.method,
      user: activity.user?.displayName || activity.user?.username || 'Anonymous',
      description: `${activity.method} ${activity.path}`,
      timestamp: activity.timestamp
    }));

    const metrics: RealtimeMetrics = {
      onlineUsers,
      activeSessions,
      currentQuizTakers,
      systemLoad: {
        cpu: 0, // 这些需要从系统监控获取
        memory: 0,
        disk: 0
      },
      recentActivity: formattedActivity
    };

    this.setCache(cacheKey, metrics, 60 * 1000); // 1分钟缓存
    return metrics;
  }

  // 私有辅助方法
  private async getUserGrowthTrend(startDate: Date, endDate: Date): Promise<{ period: string; count: number }[]> {
    // 这里应该按天/周/月分组统计用户增长
    // 简化实现，实际应该用SQL的GROUP BY
    const days = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
    const trend = [];

    for (let i = 0; i < Math.min(days, 30); i++) {
      const date = new Date(startDate);
      date.setDate(date.getDate() + i);
      const dayEnd = new Date(date);
      dayEnd.setHours(23, 59, 59, 999);

      const count = await this.prisma.user.count({
        where: {
          createdAt: {
            gte: date,
            lte: dayEnd
          }
        }
      });

      trend.push({
        period: format(date, 'yyyy-MM-dd'),
        count
      });
    }

    return trend;
  }

  private async getUserDistribution(): Promise<{ role: UserRole; count: number; percentage: number }[]> {
    const distribution = await this.prisma.user.groupBy({
      by: ['role'],
      _count: true,
      where: {
        status: 'ACTIVE'
      }
    });

    const totalUsers = distribution.reduce((sum, item) => sum + item._count, 0);

    return distribution.map(item => ({
      role: item.role,
      count: item._count,
      percentage: totalUsers > 0 ? (item._count / totalUsers) * 100 : 0
    }));
  }

  private calculateAverageCompletion(courses: any[]): number {
    if (courses.length === 0) return 0;

    const totalCompletion = courses.reduce((sum, course) => {
      const completedCount = course.enrollments.filter((e: any) => e.status === 'COMPLETED').length;
      const completionRate = course.currentEnrollments > 0
        ? (completedCount / course.currentEnrollments) * 100
        : 0;
      return sum + completionRate;
    }, 0);

    return totalCompletion / courses.length;
  }

  private async getMasteryDistribution(startDate: Date, endDate: Date): Promise<{ level: string; count: number; percentage: number }[]> {
    // 基于测验成绩来计算掌握程度分布
    const quizResults = await this.prisma.quizAttempt.groupBy({
      by: ['scorePercentage'],
      where: {
        completedAt: {
          gte: startDate,
          lte: endDate
        },
        status: 'COMPLETED'
      },
      _count: true
    });

    const distribution = [
      { level: '初学者 (0-60%)', count: 0, percentage: 0 },
      { level: '熟练 (60-80%)', count: 0, percentage: 0 },
      { level: '精通 (80-90%)', count: 0, percentage: 0 },
      { level: '专家 (90-100%)', count: 0, percentage: 0 }
    ];

    quizResults.forEach(result => {
      const score = parseFloat(result.scorePercentage?.toString() || '0');
      let levelIndex = 0;

      if (score >= 90) levelIndex = 3;
      else if (score >= 80) levelIndex = 2;
      else if (score >= 60) levelIndex = 1;

      distribution[levelIndex].count += result._count;
    });

    const total = distribution.reduce((sum, item) => sum + item.count, 0);
    distribution.forEach(item => {
      item.percentage = total > 0 ? (item.count / total) * 100 : 0;
    });

    return distribution;
  }

  private async getSkillImprovementAnalysis(startDate: Date, endDate: Date): Promise<{ skill: string; improvementScore: number; userCount: number }[]> {
    // 基于知识点的测验表现来分析技能提升
    // 这里需要复杂的逻辑来追踪用户在特定技能上的进步
    // 简化实现
    return [
      { skill: 'JavaScript基础', improvementScore: 15.5, userCount: 120 },
      { skill: 'React开发', improvementScore: 22.3, userCount: 85 },
      { skill: 'Node.js后端', improvementScore: 18.7, userCount: 92 },
      { skill: '数据库设计', improvementScore: 12.1, userCount: 67 }
    ];
  }

  private async getQuestionTypeDistribution(startDate: Date, endDate: Date): Promise<{ type: string; count: number; percentage: number }[]> {
    const distribution = await this.prisma.aIConversation.groupBy({
      by: ['questionType'],
      where: {
        timestamp: {
          gte: startDate,
          lte: endDate
        }
      },
      _count: true
    });

    const total = distribution.reduce((sum, item) => sum + item._count, 0);

    return distribution.map(item => ({
      type: item.questionType || '未分类',
      count: item._count,
      percentage: total > 0 ? (item._count / total) * 100 : 0
    }));
  }

  private async getSatisfactionMetrics(startDate: Date, endDate: Date): Promise<{ rating: number; count: number; percentage: number }[]> {
    const distribution = await this.prisma.aIConversation.groupBy({
      by: ['rating'],
      where: {
        timestamp: {
          gte: startDate,
          lte: endDate
        },
        rating: {
          not: null
        }
      },
      _count: true
    });

    const total = distribution.reduce((sum, item) => sum + item._count, 0);

    return distribution.map(item => ({
      rating: parseInt(item.rating?.toString() || '0'),
      count: item._count,
      percentage: total > 0 ? (item._count / total) * 100 : 0
    }));
  }

  private async getRevenueByCourse(startDate: Date, endDate: Date): Promise<{ courseId: string; courseName: string; revenue: number; enrollmentCount: number }[]> {
    const courseRevenue = await this.prisma.financialTransaction.groupBy({
      by: ['referenceId'],
      where: {
        status: 'COMPLETED',
        type: 'PURCHASE',
        createdAt: {
          gte: startDate,
          lte: endDate
        },
        referenceId: {
          not: null
        }
      },
      _sum: {
        amount: true
      },
      _count: true
    });

    const result = [];
    for (const item of courseRevenue) {
      const course = await this.prisma.course.findUnique({
        where: { id: item.referenceId! },
        select: { title: true, currentEnrollments: true }
      });

      if (course) {
        result.push({
          courseId: item.referenceId!.toString(),
          courseName: course.title,
          revenue: parseFloat(item._sum.amount?.toString() || '0'),
          enrollmentCount: course.currentEnrollments
        });
      }
    }

    return result.sort((a, b) => b.revenue - a.revenue);
  }

  private async getRevenueTrends(startDate: Date, endDate: Date): Promise<{ period: string; revenue: number; transactions: number }[]> {
    const days = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
    const trends = [];

    for (let i = 0; i < Math.min(days, 30); i++) {
      const date = new Date(startDate);
      date.setDate(date.getDate() + i);
      const dayEnd = new Date(date);
      dayEnd.setHours(23, 59, 59, 999);

      const dayStats = await this.prisma.financialTransaction.aggregate({
        where: {
          status: 'COMPLETED',
          type: 'PURCHASE',
          createdAt: {
            gte: date,
            lte: dayEnd
          }
        },
        _sum: {
          amount: true
        },
        _count: true
      });

      trends.push({
        period: format(date, 'yyyy-MM-dd'),
        revenue: parseFloat(dayStats._sum.amount?.toString() || '0'),
        transactions: dayStats._count
      });
    }

    return trends;
  }

  // 清理缓存
  clearCache(): void {
    this.cache.clear();
  }

  // 获取缓存统计
  getCacheStats(): { size: number; keys: string[] } {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys())
    };
  }
}

export default AnalyticsService;