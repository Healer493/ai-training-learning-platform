import Redis from 'ioredis';
import { logger } from '../utils/logger';

// Redis配置接口
interface RedisConfig {
  host: string;
  port: number;
  password?: string;
  db: number;
  retryDelayOnFailover: number;
  maxRetriesPerRequest: number;
  lazyConnect: boolean;
  keepAlive: number;
  family: number;
  keyPrefix: string;
}

// 缓存策略配置
interface CacheStrategy {
  ttl: number; // 生存时间（秒）
  key: string; // 缓存键模板
  tags?: string[]; // 缓存标签
  serialize?: boolean; // 是否序列化
  compress?: boolean; // 是否压缩
}

// 预定义的缓存策略
export const CACHE_STRATEGIES = {
  // 用户相关缓存
  USER_INFO: {
    ttl: 3600, // 1小时
    key: 'user:{id}',
    tags: ['user'],
    serialize: true
  },
  USER_PERMISSIONS: {
    ttl: 1800, // 30分钟
    key: 'user:{id}:permissions',
    tags: ['user', 'permissions'],
    serialize: true
  },

  // 课程相关缓存
  COURSE_LIST: {
    ttl: 1800, // 30分钟
    key: 'courses:list:{page}:{filters}',
    tags: ['course', 'list'],
    serialize: true
  },
  COURSE_DETAIL: {
    ttl: 3600, // 1小时
    key: 'course:{id}',
    tags: ['course'],
    serialize: true
  },
  COURSE_MODULES: {
    ttl: 3600, // 1小时
    key: 'course:{id}:modules',
    tags: ['course', 'modules'],
    serialize: true
  },

  // 学习进度缓存
  LEARNING_PROGRESS: {
    ttl: 600, // 10分钟
    key: 'progress:user:{id}:course:{courseId}',
    tags: ['progress', 'user'],
    serialize: true
  },

  // 测验相关缓存
  QUIZ_QUESTIONS: {
    ttl: 7200, // 2小时
    key: 'quiz:{id}:questions',
    tags: ['quiz', 'questions'],
    serialize: true
  },
  QUIZ_RESULTS: {
    ttl: 3600, // 1小时
    key: 'quiz:{id}:results:user:{userId}',
    tags: ['quiz', 'results', 'user'],
    serialize: true
  },

  // 统计数据缓存
  DASHBOARD_STATS: {
    ttl: 300, // 5分钟
    key: 'stats:dashboard:user:{id}',
    tags: ['stats', 'dashboard', 'user'],
    serialize: true
  },
  COURSE_STATS: {
    ttl: 600, // 10分钟
    key: 'stats:course:{id}',
    tags: ['stats', 'course'],
    serialize: true
  },

  // AI服务结果缓存
  AI_RESPONSE: {
    ttl: 86400, // 24小时
    key: 'ai:response:{hash}',
    tags: ['ai', 'response'],
    serialize: true
  },
  FLASHCARDS: {
    ttl: 1800, // 30分钟
    key: 'ai:flashcards:{topic}',
    tags: ['ai', 'flashcards'],
    serialize: true
  },

  // 系统配置缓存
  SYSTEM_CONFIG: {
    ttl: 7200, // 2小时
    key: 'config:{key}',
    tags: ['config'],
    serialize: true
  },

  // 会话缓存
  SESSION: {
    ttl: 14400, // 4小时
    key: 'session:{sessionId}',
    tags: ['session'],
    serialize: true
  },

  // 文件元数据缓存
  FILE_METADATA: {
    ttl: 3600, // 1小时
    key: 'file:{fileId}:metadata',
    tags: ['file'],
    serialize: true
  }
} as const;

// Redis连接管理类
class RedisManager {
  private static instance: RedisManager;
  private clients: Map<string, Redis.Redis> = new Map();
  private config: RedisConfig;

  private constructor() {
    this.config = {
      host: process.env.REDIS_HOST || 'localhost',
      port: parseInt(process.env.REDIS_PORT || '6379'),
      password: process.env.REDIS_PASSWORD,
      db: parseInt(process.env.REDIS_DB || '0'),
      retryDelayOnFailover: 100,
      maxRetriesPerRequest: 3,
      lazyConnect: true,
      keepAlive: 30000,
      family: 4,
      keyPrefix: 'ai_platform:'
    };

    this.initializeClients();
  }

  public static getInstance(): RedisManager {
    if (!RedisManager.instance) {
      RedisManager.instance = new RedisManager();
    }
    return RedisManager.instance;
  }

  private initializeClients(): void {
    // 主客户端
    const mainClient = new Redis({
      ...this.config,
      name: 'main',
      // 启用集群模式
      enableOfflineQueue: false,
      // 连接事件监听
      reconnectOnError: (err) => {
        const targetError = 'READONLY';
        return err.message.includes(targetError);
      }
    });

    // 事件监听
    mainClient.on('connect', () => {
      logger.info('Redis main client connected');
    });

    mainClient.on('error', (err) => {
      logger.error('Redis main client error:', err);
    });

    mainClient.on('close', () => {
      logger.warn('Redis main client connection closed');
    });

    mainClient.on('reconnecting', () => {
      logger.info('Redis main client reconnecting...');
    });

    this.clients.set('main', mainClient);

    // 缓存专用客户端（配置更激进的缓存策略）
    const cacheClient = new Redis({
      ...this.config,
      name: 'cache',
      db: 1, // 使用不同的数据库
      maxRetriesPerRequest: 1, // 更少的重试次数
      lazyConnect: true
    });

    cacheClient.on('connect', () => {
      logger.info('Redis cache client connected');
    });

    this.clients.set('cache', cacheClient);

    // 会话专用客户端
    const sessionClient = new Redis({
      ...this.config,
      name: 'session',
      db: 2, // 会话专用数据库
      lazyConnect: true
    });

    sessionClient.on('connect', () => {
      logger.info('Redis session client connected');
    });

    this.clients.set('session', sessionClient);
  }

  public getClient(clientName: string = 'main'): Redis.Redis {
    const client = this.clients.get(clientName);
    if (!client) {
      throw new Error(`Redis client '${clientName}' not found`);
    }
    return client;
  }

  public async ping(): Promise<boolean> {
    try {
      const client = this.getClient();
      const result = await client.ping();
      return result === 'PONG';
    } catch (error) {
      logger.error('Redis ping failed:', error);
      return false;
    }
  }

  public async disconnect(): Promise<void> {
    const disconnectPromises = Array.from(this.clients.values()).map(client => client.disconnect());
    await Promise.all(disconnectPromises);
    this.clients.clear();
  }

  public async flushdb(db?: number): Promise<void> {
    try {
      const client = db !== undefined ?
        new Redis({ ...this.config, db }) :
        this.getClient();

      await client.flushdb();
      logger.info(`Redis database ${db || 'default'} flushed`);
    } catch (error) {
      logger.error('Failed to flush Redis database:', error);
      throw error;
    }
  }

  // 获取Redis信息
  public async getInfo(): Promise<any> {
    try {
      const client = this.getClient();
      const info = await client.info('memory');
      const stats = await client.info('stats');

      return {
        memory: this.parseRedisInfo(info),
        stats: this.parseRedisInfo(stats),
        uptime: await client.uptime(),
        connectedClients: await client.client('info').then(() => client.info('clients'))
      };
    } catch (error) {
      logger.error('Failed to get Redis info:', error);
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

// 缓存服务类
export class CacheService {
  private redis: Redis.Redis;
  private prefix: string;

  constructor(clientName: string = 'cache') {
    this.redis = RedisManager.getInstance().getClient(clientName);
    this.prefix = 'cache:';
  }

  // 生成缓存键
  private generateKey(strategy: CacheStrategy, params: Record<string, any>): string {
    let key = strategy.key;

    // 替换参数
    for (const [param, value] of Object.entries(params)) {
      key = key.replace(`{${param}}`, String(value));
    }

    return this.prefix + key;
  }

  // 序列化数据
  private serialize(data: any): string {
    return JSON.stringify(data);
  }

  // 反序列化数据
  private deserialize(data: string): any {
    try {
      return JSON.parse(data);
    } catch (error) {
      logger.error('Failed to deserialize cache data:', error);
      return data;
    }
  }

  // 设置缓存
  public async set<T>(
    strategy: CacheStrategy,
    params: Record<string, any>,
    data: T,
    customTtl?: number
  ): Promise<boolean> {
    try {
      const key = this.generateKey(strategy, params);
      const value = strategy.serialize ? this.serialize(data) : String(data);
      const ttl = customTtl || strategy.ttl;

      const result = await this.redis.setex(key, ttl, value);

      // 添加标签
      if (strategy.tags && strategy.tags.length > 0) {
        for (const tag of strategy.tags) {
          await this.redis.sadd(`tag:${tag}`, key);
          await this.redis.expire(`tag:${tag}`, ttl);
        }
      }

      logger.debug(`Cache set: ${key} (TTL: ${ttl}s)`);
      return result === 'OK';
    } catch (error) {
      logger.error('Failed to set cache:', error);
      return false;
    }
  }

  // 获取缓存
  public async get<T>(
    strategy: CacheStrategy,
    params: Record<string, any>
  ): Promise<T | null> {
    try {
      const key = this.generateKey(strategy, params);
      const value = await this.redis.get(key);

      if (value === null) {
        logger.debug(`Cache miss: ${key}`);
        return null;
      }

      const result = strategy.serialize ? this.deserialize(value) : value;
      logger.debug(`Cache hit: ${key}`);
      return result as T;
    } catch (error) {
      logger.error('Failed to get cache:', error);
      return null;
    }
  }

  // 删除缓存
  public async del(
    strategy: CacheStrategy,
    params: Record<string, any>
  ): Promise<boolean> {
    try {
      const key = this.generateKey(strategy, params);
      const result = await this.redis.del(key);

      // 删除标签关联
      if (strategy.tags && strategy.tags.length > 0) {
        for (const tag of strategy.tags) {
          await this.redis.srem(`tag:${tag}`, key);
        }
      }

      logger.debug(`Cache deleted: ${key}`);
      return result > 0;
    } catch (error) {
      logger.error('Failed to delete cache:', error);
      return false;
    }
  }

  // 按标签删除缓存
  public async invalidateTag(tag: string): Promise<number> {
    try {
      const tagKey = `tag:${tag}`;
      const keys = await this.redis.smembers(tagKey);

      if (keys.length > 0) {
        await this.redis.del(...keys);
      }

      await this.redis.del(tagKey);
      logger.info(`Invalidated ${keys.length} cache entries for tag: ${tag}`);
      return keys.length;
    } catch (error) {
      logger.error(`Failed to invalidate tag ${tag}:`, error);
      return 0;
    }
  }

  // 批量删除
  public async delMultiple(
    strategies: Array<{ strategy: CacheStrategy; params: Record<string, any> }>
  ): Promise<number> {
    try {
      const keys = strategies.map(({ strategy, params }) =>
        this.generateKey(strategy, params)
      );

      const result = await this.redis.del(...keys);
      logger.debug(`Batch deleted ${result} cache entries`);
      return result;
    } catch (error) {
      logger.error('Failed to delete multiple cache entries:', error);
      return 0;
    }
  }

  // 检查缓存是否存在
  public async exists(
    strategy: CacheStrategy,
    params: Record<string, any>
  ): Promise<boolean> {
    try {
      const key = this.generateKey(strategy, params);
      const result = await this.redis.exists(key);
      return result === 1;
    } catch (error) {
      logger.error('Failed to check cache existence:', error);
      return false;
    }
  }

  // 设置过期时间
  public async expire(
    strategy: CacheStrategy,
    params: Record<string, any>,
    ttl: number
  ): Promise<boolean> {
    try {
      const key = this.generateKey(strategy, params);
      const result = await this.redis.expire(key, ttl);
      return result === 1;
    } catch (error) {
      logger.error('Failed to set cache expiration:', error);
      return false;
    }
  }

  // 获取剩余过期时间
  public async ttl(
    strategy: CacheStrategy,
    params: Record<string, any>
  ): Promise<number> {
    try {
      const key = this.generateKey(strategy, params);
      return await this.redis.ttl(key);
    } catch (error) {
      logger.error('Failed to get cache TTL:', error);
      return -1;
    }
  }

  // 原子递增操作
  public async incr(
    strategy: CacheStrategy,
    params: Record<string, any>,
    amount: number = 1
  ): Promise<number> {
    try {
      const key = this.generateKey(strategy, params);
      const result = amount === 1 ?
        await this.redis.incr(key) :
        await this.redis.incrby(key, amount);

      // 设置过期时间
      if (strategy.ttl > 0) {
        await this.redis.expire(key, strategy.ttl);
      }

      return result;
    } catch (error) {
      logger.error('Failed to increment cache value:', error);
      throw error;
    }
  }

  // 缓存装饰器
  public memoize<T extends any[], R>(
    strategy: CacheStrategy,
    keyGenerator: (...args: T) => Record<string, any>
  ) {
    return (target: any, propertyName: string, descriptor: PropertyDescriptor) => {
      const method = descriptor.value;

      descriptor.value = async function (...args: T): Promise<R> {
        const params = keyGenerator(...args);
        const cache = new CacheService();

        // 尝试从缓存获取
        const cached = await cache.get<R>(strategy, params);
        if (cached !== null) {
          return cached;
        }

        // 执行原方法
        const result = await method.apply(this, args);

        // 存入缓存
        await cache.set(strategy, params, result);

        return result;
      };

      return descriptor;
    };
  }
}

// 分布式锁服务
export class DistributedLockService {
  private redis: Redis.Redis;
  private prefix: string = 'lock:';

  constructor() {
    this.redis = RedisManager.getInstance().getClient();
  }

  // 获取锁
  public async acquire(
    resource: string,
    ttl: number = 30,
    retryDelay: number = 100,
    maxRetries: number = 10
  ): Promise<string | null> {
    const lockKey = this.prefix + resource;
    const lockValue = this.generateLockValue();

    for (let i = 0; i < maxRetries; i++) {
      try {
        const result = await this.redis.set(
          lockKey,
          lockValue,
          'PX', ttl * 1000,
          'NX'
        );

        if (result === 'OK') {
          logger.debug(`Lock acquired: ${resource} (${lockValue})`);
          return lockValue;
        }

        // 等待重试
        if (i < maxRetries - 1) {
          await this.delay(retryDelay);
        }
      } catch (error) {
        logger.error(`Failed to acquire lock ${resource}:`, error);
      }
    }

    logger.warn(`Failed to acquire lock after ${maxRetries} attempts: ${resource}`);
    return null;
  }

  // 释放锁
  public async release(resource: string, lockValue: string): Promise<boolean> {
    const lockKey = this.prefix + resource;

    try {
      // Lua脚本确保原子性
      const luaScript = `
        if redis.call("get", KEYS[1]) == ARGV[1] then
          return redis.call("del", KEYS[1])
        else
          return 0
        end
      `;

      const result = await this.redis.eval(luaScript, 1, lockKey, lockValue);
      const released = result === 1;

      if (released) {
        logger.debug(`Lock released: ${resource} (${lockValue})`);
      } else {
        logger.warn(`Failed to release lock (not owned): ${resource}`);
      }

      return released;
    } catch (error) {
      logger.error(`Failed to release lock ${resource}:`, error);
      return false;
    }
  }

  // 延长锁的过期时间
  public async extend(
    resource: string,
    lockValue: string,
    ttl: number
  ): Promise<boolean> {
    const lockKey = this.prefix + resource;

    try {
      const luaScript = `
        if redis.call("get", KEYS[1]) == ARGV[1] then
          return redis.call("pexpire", KEYS[1], ARGV[2])
        else
          return 0
        end
      `;

      const result = await this.redis.eval(luaScript, 1, lockKey, lockValue, ttl * 1000);
      return result === 1;
    } catch (error) {
      logger.error(`Failed to extend lock ${resource}:`, error);
      return false;
    }
  }

  private generateLockValue(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 导出单例实例
export const redisManager = RedisManager.getInstance();
export const cacheService = new CacheService();
export const distributedLock = new DistributedLockService();

// 导出类型定义
export type { CacheStrategy, RedisConfig };