import { Request, Response, NextFunction } from 'express';
import { cacheService, CACHE_STRATEGIES, distributedLock } from '../config/redis';
import { logger } from '../utils/logger';
import { performance } from 'perf_hooks';

// 缓存配置接口
interface CacheConfig {
  strategy: any; // CacheStrategy类型
  keyGenerator: (req: Request) => Record<string, any>;
  ttl?: number;
  condition?: (req: Request, res: Response) => boolean;
  invalidateOn?: string[];
  lockResource?: (req: Request) => string;
  lockTtl?: number;
}

// 缓存结果接口
interface CacheResult {
  hit: boolean;
  data?: any;
  key?: string;
  ttl?: number;
}

// 生成请求指纹的函数
const generateRequestFingerprint = (req: Request): string => {
  const method = req.method;
  const url = req.originalUrl || req.url;
  const query = JSON.stringify(req.query);
  const user = req.user?.id || 'anonymous';

  return `${method}:${url}:${query}:${user}`;
};

// 响应缓存中间件
export const responseCache = (config: CacheConfig) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    const startTime = performance.now();

    try {
      // 检查缓存条件
      if (config.condition && !config.condition(req, res)) {
        return next();
      }

      // 只缓存GET请求
      if (req.method !== 'GET') {
        return next();
      }

      const params = config.keyGenerator(req);
      const cacheKey = cacheService['generateKey'](config.strategy, params);

      // 尝试从缓存获取数据
      const cachedData = await cacheService.get(config.strategy, params);

      if (cachedData !== null) {
        const endTime = performance.now();

        // 设置缓存头
        res.set({
          'X-Cache': 'HIT',
          'X-Cache-Key': cacheKey,
          'X-Response-Time': `${(endTime - startTime).toFixed(2)}ms`
        });

        logger.debug(`Cache hit: ${req.method} ${req.originalUrl} (${endTime - startTime}ms)`);
        return res.json(cachedData);
      }

      // 检查是否需要分布式锁（防止缓存击穿）
      let lockValue: string | null = null;
      if (config.lockResource) {
        const lockResource = config.lockResource(req);
        lockValue = await distributedLock.acquire(lockResource, config.lockTtl || 10);

        // 获取锁后再次尝试从缓存读取（可能其他请求已经更新了缓存）
        if (lockValue) {
          const retryCachedData = await cacheService.get(config.strategy, params);
          if (retryCachedData !== null) {
            await distributedLock.release(lockResource, lockValue);
            const endTime = performance.now();

            res.set({
              'X-Cache': 'HIT-RETRY',
              'X-Cache-Key': cacheKey,
              'X-Response-Time': `${(endTime - startTime).toFixed(2)}ms`
            });

            return res.json(retryCachedData);
          }
        }
      }

      // 拦截响应数据
      const originalJson = res.json;
      let responseData: any;

      res.json = function(data: any) {
        responseData = data;
        return originalJson.call(this, data);
      };

      // 继续处理请求
      res.on('finish', async () => {
        try {
          const endTime = performance.now();

          // 只有成功响应才缓存
          if (res.statusCode === 200 && responseData) {
            const ttl = config.ttl || config.strategy.ttl;
            await cacheService.set(config.strategy, params, responseData, ttl);

            logger.debug(`Cache set: ${cacheKey} (TTL: ${ttl}s, ${(endTime - startTime).toFixed(2)}ms)`);
          }

          // 设置响应头
          res.set({
            'X-Cache': 'MISS',
            'X-Cache-Key': cacheKey,
            'X-Response-Time': `${(endTime - startTime).toFixed(2)}ms`
          });

        } catch (error) {
          logger.error('Error in cache middleware finish handler:', error);
        } finally {
          // 释放分布式锁
          if (lockValue && config.lockResource) {
            const lockResource = config.lockResource(req);
            await distributedLock.release(lockResource, lockValue);
          }
        }
      });

      next();

    } catch (error) {
      logger.error('Cache middleware error:', error);
      next();
    }
  };
};

// 预定义的缓存配置
export const CACHE_CONFIGS = {
  // 用户列表缓存
  USER_LIST: {
    strategy: CACHE_STRATEGIES.COURSE_LIST, // 复用课程列表的配置
    keyGenerator: (req: Request) => ({
      page: parseInt(req.query.page as string) || 1,
      filters: JSON.stringify(req.query)
    }),
    ttl: 600, // 10分钟
    condition: (req: Request) => req.method === 'GET'
  } as CacheConfig,

  // 课程列表缓存
  COURSE_LIST: {
    strategy: CACHE_STRATEGIES.COURSE_LIST,
    keyGenerator: (req: Request) => ({
      page: parseInt(req.query.page as string) || 1,
      filters: JSON.stringify({
        category: req.query.category,
        difficulty: req.query.difficulty,
        search: req.query.search
      })
    }),
    ttl: 1800, // 30分钟
    condition: (req: Request) => req.method === 'GET'
  } as CacheConfig,

  // 课程详情缓存
  COURSE_DETAIL: {
    strategy: CACHE_STRATEGIES.COURSE_DETAIL,
    keyGenerator: (req: Request) => ({
      id: req.params.id
    }),
    ttl: 3600, // 1小时
    condition: (req: Request) => req.method === 'GET',
    invalidateOn: ['course:update', 'course:delete'],
    lockResource: (req: Request) => `course_detail:${req.params.id}`,
    lockTtl: 30
  } as CacheConfig,

  // 课程模块缓存
  COURSE_MODULES: {
    strategy: CACHE_STRATEGIES.COURSE_MODULES,
    keyGenerator: (req: Request) => ({
      id: req.params.courseId
    }),
    ttl: 3600, // 1小时
    condition: (req: Request) => req.method === 'GET',
    invalidateOn: ['course:update', 'module:update', 'module:delete']
  } as CacheConfig,

  // 学习进度缓存
  LEARNING_PROGRESS: {
    strategy: CACHE_STRATEGIES.LEARNING_PROGRESS,
    keyGenerator: (req: Request) => ({
      id: (req.user as any)?.id,
      courseId: req.params.courseId
    }),
    ttl: 300, // 5分钟
    condition: (req: Request) => req.method === 'GET' && req.user
  } as CacheConfig,

  // 测验问题缓存
  QUIZ_QUESTIONS: {
    strategy: CACHE_STRATEGIES.QUIZ_QUESTIONS,
    keyGenerator: (req: Request) => ({
      id: req.params.quizId
    }),
    ttl: 7200, // 2小时
    condition: (req: Request) => req.method === 'GET',
    invalidateOn: ['quiz:update', 'quiz:delete']
  } as CacheConfig,

  // 测验结果缓存
  QUIZ_RESULTS: {
    strategy: CACHE_STRATEGIES.QUIZ_RESULTS,
    keyGenerator: (req: Request) => ({
      id: req.params.quizId,
      userId: (req.user as any)?.id
    }),
    ttl: 1800, // 30分钟
    condition: (req: Request) => req.method === 'GET' && req.user
  } as CacheConfig,

  // 仪表板统计缓存
  DASHBOARD_STATS: {
    strategy: CACHE_STRATEGIES.DASHBOARD_STATS,
    keyGenerator: (req: Request) => ({
      id: (req.user as any)?.id
    }),
    ttl: 300, // 5分钟
    condition: (req: Request) => req.method === 'GET' && req.user,
    invalidateOn: ['progress:update', 'quiz:complete', 'enrollment:update']
  } as CacheConfig,

  // 题库搜索缓存
  QUESTION_BANK_SEARCH: {
    strategy: {
      ttl: 600, // 10分钟
      key: 'questionbank:search:{query}',
      tags: ['questionbank', 'search'],
      serialize: true
    },
    keyGenerator: (req: Request) => ({
      query: JSON.stringify(req.query)
    }),
    ttl: 600,
    condition: (req: Request) => req.method === 'GET'
  } as CacheConfig
};

// 缓存失效中间件
export const invalidateCache = (tags: string[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    const originalSend = res.send;

    res.send = function(data: any) {
      // 只在成功响应时失效缓存
      if (res.statusCode >= 200 && res.statusCode < 300) {
        setImmediate(async () => {
          try {
            for (const tag of tags) {
              await cacheService.invalidateTag(tag);
              logger.debug(`Cache invalidated for tag: ${tag}`);
            }
          } catch (error) {
            logger.error('Failed to invalidate cache:', error);
          }
        });
      }

      return originalSend.call(this, data);
    };

    next();
  };
};

// 缓存预热中间件
export const warmupCache = (configs: Array<{ config: CacheConfig; params: Record<string, any> }>) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    // 异步预热缓存，不阻塞响应
    setImmediate(async () => {
      try {
        for (const { config, params } of configs) {
          // 检查缓存是否存在
          const exists = await cacheService.exists(config.strategy, params);
          if (!exists) {
            // 这里应该触发实际的数据获取逻辑
            // 实际实现中可能需要调用相应的service方法
            logger.debug(`Cache warmup needed for: ${JSON.stringify(params)}`);
          }
        }
      } catch (error) {
        logger.error('Cache warmup error:', error);
      }
    });

    next();
  };
};

// 缓存统计中间件
export const cacheStats = (req: Request, res: Response, next: NextFunction) => {
  const startTime = performance.now();

  res.on('finish', async () => {
    try {
      const endTime = performance.now();
      const responseTime = endTime - startTime;

      // 记录缓存统计
      const cacheHeader = res.get('X-Cache');
      const cacheKey = res.get('X-Cache-Key');

      if (cacheHeader) {
        logger.info('Cache Stats', {
          method: req.method,
          url: req.originalUrl,
          cacheStatus: cacheHeader,
          cacheKey,
          responseTime: `${responseTime.toFixed(2)}ms`,
          statusCode: res.statusCode,
          userId: (req.user as any)?.id
        });
      }
    } catch (error) {
      logger.error('Cache stats error:', error);
    }
  });

  next();
};

// API限流缓存中间件
export const rateLimitCache = (windowMs: number, maxRequests: number) => {
  const strategy = {
    ttl: Math.ceil(windowMs / 1000),
    key: 'ratelimit:{identifier}',
    tags: ['ratelimit'],
    serialize: false
  };

  return async (req: Request, res: Response, next: NextFunction) => {
    const identifier = req.ip || req.get('X-Forwarded-For') || 'unknown';

    try {
      const current = await cacheService.incr(strategy, { identifier }, 1);
      const ttl = await cacheService.ttl(strategy, { identifier });

      // 设置限流头
      res.set({
        'X-RateLimit-Limit': maxRequests.toString(),
        'X-RateLimit-Remaining': Math.max(0, maxRequests - current).toString(),
        'X-RateLimit-Reset': ttl > 0 ? (Date.now() + ttl * 1000).toString() : '0'
      });

      if (current > maxRequests) {
        return res.status(429).json({
          error: 'Too many requests',
          message: `Rate limit exceeded. Try again in ${ttl} seconds.`
        });
      }

      next();
    } catch (error) {
      logger.error('Rate limit cache error:', error);
      next(); // 缓存错误时不限流
    }
  };
};

// 缓存健康检查
export const cacheHealthCheck = async (req: Request, res: Response) => {
  try {
    const startTime = performance.now();

    // 测试Redis连接
    const pingResult = await cacheService['redis'].ping();
    const endTime = performance.now();

    // 获取缓存统计
    const info = await cacheService['redis'].info('memory');
    const keyCount = await cacheService['redis'].dbsize();

    const health = {
      status: pingResult === 'PONG' ? 'healthy' : 'unhealthy',
      redis: {
        connected: pingResult === 'PONG',
        responseTime: `${(endTime - startTime).toFixed(2)}ms`,
        totalKeys: keyCount,
        memoryInfo: info
      },
      timestamp: new Date()
    };

    const statusCode = health.status === 'healthy' ? 200 : 503;
    res.status(statusCode).json(health);

  } catch (error) {
    logger.error('Cache health check failed:', error);
    res.status(503).json({
      status: 'unhealthy',
      error: error instanceof Error ? error.message : 'Unknown error',
      timestamp: new Date()
    });
  }
};

// 缓存清理API
export const clearCache = async (req: Request, res: Response) => {
  try {
    const { tags, pattern } = req.body;

    if (tags && Array.isArray(tags)) {
      let clearedCount = 0;
      for (const tag of tags) {
        clearedCount += await cacheService.invalidateTag(tag);
      }

      res.json({
        success: true,
        message: `Cleared ${clearedCount} cache entries`,
        clearedCount,
        tags
      });
    } else {
      // 清除所有缓存
      await cacheService['redis'].flushdb();
      res.json({
        success: true,
        message: 'All cache cleared'
      });
    }
  } catch (error) {
    logger.error('Failed to clear cache:', error);
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};