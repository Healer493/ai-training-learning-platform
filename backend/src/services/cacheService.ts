import { cacheService, CACHE_STRATEGIES, CacheStrategy } from '../config/redis';
import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

export class CacheManager {
  private prisma: PrismaClient;

  constructor() {
    this.prisma = new PrismaClient();
  }

  // =====================================================
  // 用户相关缓存操作
  // =====================================================

  // 缓存用户信息
  public async cacheUserInfo(userId: bigint, userInfo: any): Promise<void> {
    try {
      await cacheService.set(
        CACHE_STRATEGIES.USER_INFO,
        { id: userId },
        userInfo
      );

      // 同时缓存用户权限
      const permissions = await this.getUserPermissions(userId);
      await cacheService.set(
        CACHE_STRATEGIES.USER_PERMISSIONS,
        { id: userId },
        permissions
      );
    } catch (error) {
      logger.error(`Failed to cache user info for user ${userId}:`, error);
    }
  }

  // 获取缓存的用户信息
  public async getCachedUserInfo(userId: bigint): Promise<any | null> {
    try {
      return await cacheService.get(
        CACHE_STRATEGIES.USER_INFO,
        { id: userId }
      );
    } catch (error) {
      logger.error(`Failed to get cached user info for user ${userId}:`, error);
      return null;
    }
  }

  // 获取用户权限
  private async getUserPermissions(userId: bigint): Promise<string[]> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { role: true }
      });

      if (!user) return [];

      // 根据角色返回权限
      const rolePermissions = {
        ADMIN: [
          'user:read', 'user:write', 'user:delete',
          'course:read', 'course:write', 'course:delete',
          'quiz:read', 'quiz:write', 'quiz:delete',
          'system:admin'
        ],
        INSTRUCTOR: [
          'course:read', 'course:write',
          'quiz:read', 'quiz:write',
          'student:read'
        ],
        STUDENT: [
          'course:read', 'quiz:read',
          'progress:read', 'progress:write'
        ]
      };

      return rolePermissions[user.role] || [];
    } catch (error) {
      logger.error(`Failed to get user permissions for user ${userId}:`, error);
      return [];
    }
  }

  // 获取缓存的用户权限
  public async getCachedUserPermissions(userId: bigint): Promise<string[]> {
    try {
      const permissions = await cacheService.get<string[]>(
        CACHE_STRATEGIES.USER_PERMISSIONS,
        { id: userId }
      );
      return permissions || [];
    } catch (error) {
      logger.error(`Failed to get cached user permissions for user ${userId}:`, error);
      return [];
    }
  }

  // 清除用户相关缓存
  public async invalidateUserCache(userId: bigint): Promise<void> {
    try {
      await cacheService.del(CACHE_STRATEGIES.USER_INFO, { id: userId });
      await cacheService.del(CACHE_STRATEGIES.USER_PERMISSIONS, { id: userId });
      await cacheService.del(CACHE_STRATEGIES.DASHBOARD_STATS, { id: userId });
      await cacheService.invalidateTag(`user:${userId}`);
    } catch (error) {
      logger.error(`Failed to invalidate user cache for user ${userId}:`, error);
    }
  }

  // =====================================================
  // 课程相关缓存操作
  // =====================================================

  // 缓存课程列表
  public async cacheCourseList(
    page: number,
    filters: any,
    courses: any[]
  ): Promise<void> {
    try {
      const filtersStr = JSON.stringify(filters);
      await cacheService.set(
        CACHE_STRATEGIES.COURSE_LIST,
        { page, filters: filtersStr },
        courses
      );
    } catch (error) {
      logger.error(`Failed to cache course list (page ${page}):`, error);
    }
  }

  // 获取缓存的课程列表
  public async getCachedCourseList(page: number, filters: any): Promise<any[] | null> {
    try {
      const filtersStr = JSON.stringify(filters);
      return await cacheService.get(
        CACHE_STRATEGIES.COURSE_LIST,
        { page, filters: filtersStr }
      );
    } catch (error) {
      logger.error(`Failed to get cached course list (page ${page}):`, error);
      return null;
    }
  }

  // 缓存课程详情
  public async cacheCourseDetail(courseId: bigint, courseDetail: any): Promise<void> {
    try {
      await cacheService.set(
        CACHE_STRATEGIES.COURSE_DETAIL,
        { id: courseId },
        courseDetail
      );
    } catch (error) {
      logger.error(`Failed to cache course detail for course ${courseId}:`, error);
    }
  }

  // 获取缓存的课程详情
  public async getCachedCourseDetail(courseId: bigint): Promise<any | null> {
    try {
      return await cacheService.get(
        CACHE_STRATEGIES.COURSE_DETAIL,
        { id: courseId }
      );
    } catch (error) {
      logger.error(`Failed to get cached course detail for course ${courseId}:`, error);
      return null;
    }
  }

  // 缓存课程模块
  public async cacheCourseModules(courseId: bigint, modules: any[]): Promise<void> {
    try {
      await cacheService.set(
        CACHE_STRATEGIES.COURSE_MODULES,
        { id: courseId },
        modules
      );
    } catch (error) {
      logger.error(`Failed to cache course modules for course ${courseId}:`, error);
    }
  }

  // 获取缓存的课程模块
  public async getCachedCourseModules(courseId: bigint): Promise<any[] | null> {
    try {
      return await cacheService.get(
        CACHE_STRATEGIES.COURSE_MODULES,
        { id: courseId }
      );
    } catch (error) {
      logger.error(`Failed to get cached course modules for course ${courseId}:`, error);
      return null;
    }
  }

  // 清除课程相关缓存
  public async invalidateCourseCache(courseId: bigint): Promise<void> {
    try {
      await cacheService.del(CACHE_STRATEGIES.COURSE_DETAIL, { id: courseId });
      await cacheService.del(CACHE_STRATEGIES.COURSE_MODULES, { id: courseId });
      await cacheService.del(CACHE_STRATEGIES.COURSE_STATS, { id: courseId });
      await cacheService.invalidateTag(`course:${courseId}`);
      // 清除课程列表缓存
      await cacheService.invalidateTag('course:list');
    } catch (error) {
      logger.error(`Failed to invalidate course cache for course ${courseId}:`, error);
    }
  }

  // =====================================================
  // 学习进度缓存操作
  // =====================================================

  // 缓存学习进度
  public async cacheLearningProgress(
    userId: bigint,
    courseId: bigint,
    progress: any
  ): Promise<void> {
    try {
      await cacheService.set(
        CACHE_STRATEGIES.LEARNING_PROGRESS,
        { id: userId, courseId },
        progress
      );

      // 更新仪表板统计
      await this.updateDashboardStats(userId);
    } catch (error) {
      logger.error(`Failed to cache learning progress for user ${userId}, course ${courseId}:`, error);
    }
  }

  // 获取缓存的学习进度
  public async getCachedLearningProgress(
    userId: bigint,
    courseId: bigint
  ): Promise<any | null> {
    try {
      return await cacheService.get(
        CACHE_STRATEGIES.LEARNING_PROGRESS,
        { id: userId, courseId }
      );
    } catch (error) {
      logger.error(`Failed to get cached learning progress for user ${userId}, course ${courseId}:`, error);
      return null;
    }
  }

  // 批量更新学习进度缓存
  public async batchUpdateLearningProgress(
    userId: bigint,
    progressUpdates: Array<{ courseId: bigint; progress: any }>
  ): Promise<void> {
    try {
      const operations = progressUpdates.map(({ courseId, progress }) =>
        cacheService.set(
          CACHE_STRATEGIES.LEARNING_PROGRESS,
          { id: userId, courseId },
          progress
        )
      );

      await Promise.all(operations);
      await this.updateDashboardStats(userId);
    } catch (error) {
      logger.error(`Failed to batch update learning progress for user ${userId}:`, error);
    }
  }

  // =====================================================
  // 测验相关缓存操作
  // =====================================================

  // 缓存测验题目
  public async cacheQuizQuestions(quizId: bigint, questions: any[]): Promise<void> {
    try {
      await cacheService.set(
        CACHE_STRATEGIES.QUIZ_QUESTIONS,
        { id: quizId },
        questions
      );
    } catch (error) {
      logger.error(`Failed to cache quiz questions for quiz ${quizId}:`, error);
    }
  }

  // 获取缓存的测验题目
  public async getCachedQuizQuestions(quizId: bigint): Promise<any[] | null> {
    try {
      return await cacheService.get(
        CACHE_STRATEGIES.QUIZ_QUESTIONS,
        { id: quizId }
      );
    } catch (error) {
      logger.error(`Failed to get cached quiz questions for quiz ${quizId}:`, error);
      return null;
    }
  }

  // 缓存测验结果
  public async cacheQuizResults(
    quizId: bigint,
    userId: bigint,
    results: any
  ): Promise<void> {
    try {
      await cacheService.set(
        CACHE_STRATEGIES.QUIZ_RESULTS,
        { id: quizId, userId },
        results
      );

      // 更新用户仪表板
      await this.updateDashboardStats(userId);
    } catch (error) {
      logger.error(`Failed to cache quiz results for quiz ${quizId}, user ${userId}:`, error);
    }
  }

  // 获取缓存的测验结果
  public async getCachedQuizResults(
    quizId: bigint,
    userId: bigint
  ): Promise<any | null> {
    try {
      return await cacheService.get(
        CACHE_STRATEGIES.QUIZ_RESULTS,
        { id: quizId, userId }
      );
    } catch (error) {
      logger.error(`Failed to get cached quiz results for quiz ${quizId}, user ${userId}:`, error);
      return null;
    }
  }

  // =====================================================
  // 统计数据缓存操作
  // =====================================================

  // 更新仪表板统计
  public async updateDashboardStats(userId: bigint): Promise<void> {
    try {
      const stats = await this.calculateDashboardStats(userId);
      await cacheService.set(
        CACHE_STRATEGIES.DASHBOARD_STATS,
        { id: userId },
        stats
      );
    } catch (error) {
      logger.error(`Failed to update dashboard stats for user ${userId}:`, error);
    }
  }

  // 计算仪表板统计
  private async calculateDashboardStats(userId: bigint): Promise<any> {
    try {
      const [
        enrolledCourses,
        completedCourses,
        totalLearningTime,
        averageScore,
        recentActivity
      ] = await Promise.all([
        // 已注册课程数
        this.prisma.courseEnrollment.count({
          where: { userId }
        }),
        // 已完成课程数
        this.prisma.courseEnrollment.count({
          where: { userId, status: 'COMPLETED' }
        }),
        // 总学习时间
        this.prisma.learningProgress.aggregate({
          where: { userId },
          _sum: { timeSpentSeconds: true }
        }),
        // 平均分数
        this.prisma.quizAttempt.aggregate({
          where: {
            userId,
            status: 'COMPLETED',
            scorePercentage: { not: null }
          },
          _avg: { scorePercentage: true }
        }),
        // 最近活动
        this.prisma.learningProgress.findMany({
          where: { userId },
          orderBy: { lastAccessedAt: 'desc' },
          take: 5,
          include: {
            course: { select: { title: true } },
            module: { select: { title: true } }
          }
        })
      ]);

      return {
        enrolledCourses,
        completedCourses,
        totalLearningTime: totalLearningTime._sum.timeSpentSeconds || 0,
        averageScore: averageScore._avg.scorePercentage || 0,
        recentActivity,
        lastUpdated: new Date()
      };
    } catch (error) {
      logger.error(`Failed to calculate dashboard stats for user ${userId}:`, error);
      return {
        enrolledCourses: 0,
        completedCourses: 0,
        totalLearningTime: 0,
        averageScore: 0,
        recentActivity: [],
        lastUpdated: new Date()
      };
    }
  }

  // 获取缓存的仪表板统计
  public async getCachedDashboardStats(userId: bigint): Promise<any | null> {
    try {
      return await cacheService.get(
        CACHE_STRATEGIES.DASHBOARD_STATS,
        { id: userId }
      );
    } catch (error) {
      logger.error(`Failed to get cached dashboard stats for user ${userId}:`, error);
      return null;
    }
  }

  // 更新课程统计
  public async updateCourseStats(courseId: bigint): Promise<void> {
    try {
      const stats = await this.calculateCourseStats(courseId);
      await cacheService.set(
        CACHE_STRATEGIES.COURSE_STATS,
        { id: courseId },
        stats
      );
    } catch (error) {
      logger.error(`Failed to update course stats for course ${courseId}:`, error);
    }
  }

  // 计算课程统计
  private async calculateCourseStats(courseId: bigint): Promise<any> {
    try {
      const [
        enrollmentsCount,
        completedCount,
        averageProgress,
        averageScore,
        recentEnrollments
      ] = await Promise.all([
        // 注册人数
        this.prisma.courseEnrollment.count({
          where: { courseId }
        }),
        // 完成人数
        this.prisma.courseEnrollment.count({
          where: { courseId, status: 'COMPLETED' }
        }),
        // 平均进度
        this.prisma.courseEnrollment.aggregate({
          where: { courseId },
          _avg: { progressPercentage: true }
        }),
        // 平均分数
        this.prisma.quizAttempt.aggregate({
          where: {
            quiz: { courseId },
            status: 'COMPLETED',
            scorePercentage: { not: null }
          },
          _avg: { scorePercentage: true }
        }),
        // 最近注册
        this.prisma.courseEnrollment.findMany({
          where: { courseId },
          orderBy: { enrolledAt: 'desc' },
          take: 10,
          include: {
            user: { select: { username: true, displayName: true } }
          }
        })
      ]);

      return {
        enrollmentsCount,
        completedCount,
        completionRate: enrollmentsCount > 0 ? (completedCount / enrollmentsCount) * 100 : 0,
        averageProgress: averageProgress._avg.progressPercentage || 0,
        averageScore: averageScore._avg.scorePercentage || 0,
        recentEnrollments,
        lastUpdated: new Date()
      };
    } catch (error) {
      logger.error(`Failed to calculate course stats for course ${courseId}:`, error);
      return {
        enrollmentsCount: 0,
        completedCount: 0,
        completionRate: 0,
        averageProgress: 0,
        averageScore: 0,
        recentEnrollments: [],
        lastUpdated: new Date()
      };
    }
  }

  // =====================================================
  // AI服务相关缓存操作
  // =====================================================

  // 缓存AI响应
  public async cacheAIResponse(promptHash: string, response: any): Promise<void> {
    try {
      await cacheService.set(
        CACHE_STRATEGIES.AI_RESPONSE,
        { hash: promptHash },
        response
      );
    } catch (error) {
      logger.error(`Failed to cache AI response for hash ${promptHash}:`, error);
    }
  }

  // 获取缓存的AI响应
  public async getCachedAIResponse(promptHash: string): Promise<any | null> {
    try {
      return await cacheService.get(
        CACHE_STRATEGIES.AI_RESPONSE,
        { hash: promptHash }
      );
    } catch (error) {
      logger.error(`Failed to get cached AI response for hash ${promptHash}:`, error);
      return null;
    }
  }

  // 缓存闪卡数据
  public async cacheFlashcards(topic: string, flashcards: any[]): Promise<void> {
    try {
      await cacheService.set(
        CACHE_STRATEGIES.FLASHCARDS,
        { topic },
        flashcards
      );
    } catch (error) {
      logger.error(`Failed to cache flashcards for topic ${topic}:`, error);
    }
  }

  // 获取缓存的闪卡数据
  public async getCachedFlashcards(topic: string): Promise<any[] | null> {
    try {
      return await cacheService.get(
        CACHE_STRATEGIES.FLASHCARDS,
        { topic }
      );
    } catch (error) {
      logger.error(`Failed to get cached flashcards for topic ${topic}:`, error);
      return null;
    }
  }

  // =====================================================
  // 缓存管理操作
  // =====================================================

  // 清除所有缓存
  public async flushAllCache(): Promise<void> {
    try {
      await cacheService.invalidateTag('user');
      await cacheService.invalidateTag('course');
      await cacheService.invalidateTag('quiz');
      await cacheService.invalidateTag('stats');
      await cacheService.invalidateTag('ai');
      logger.info('All cache invalidated');
    } catch (error) {
      logger.error('Failed to flush all cache:', error);
    }
  }

  // 清除过期缓存
  public async cleanupExpiredCache(): Promise<void> {
    try {
      // Redis会自动清除过期的键，这里主要记录日志
      logger.info('Expired cache cleanup completed');
    } catch (error) {
      logger.error('Failed to cleanup expired cache:', error);
    }
  }

  // 获取缓存统计信息
  public async getCacheStats(): Promise<any> {
    try {
      const redis = cacheService['redis'];
      const info = await redis.info('memory');
      const keyCount = await redis.dbsize();

      return {
        totalKeys: keyCount,
        memoryInfo: this.parseRedisInfo(info),
        timestamp: new Date()
      };
    } catch (error) {
      logger.error('Failed to get cache stats:', error);
      return null;
    }
  }

  private parseRedisInfo(info: string): Record<string, any> {
    const lines = info.split('\r\n');
    const result: Record<string, any> = {};

    for (const line of lines) {
      if (line && !line.startsWith('#')) {
        const [key, value] = line.split(':');
        if (key && value) {
          result[key] = isNaN(Number(value)) ? value : Number(value);
        }
      }
    }

    return result;
  }
}

// 导出单例实例
export const cacheManager = new CacheManager();