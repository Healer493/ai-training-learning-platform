import Redis from 'ioredis';
import logger from '../utils/logger';

interface CacheOptions {
  ttl?: number; // Time to live in seconds
  tags?: string[]; // Cache tags for invalidation
  compress?: boolean; // Whether to compress large values
}

interface CacheStats {
  hits: number;
  misses: number;
  sets: number;
  deletes: number;
  hitRate: number;
  memoryUsage: number;
  keyCount: number;
}

export class CacheService {
  private redis: Redis;
  private stats = {
    hits: 0,
    misses: 0,
    sets: 0,
    deletes: 0,
  };

  constructor(redisUrl?: string) {
    this.redis = new Redis(redisUrl || process.env.REDIS_URL || 'redis://localhost:6379');

    // Handle Redis errors
    this.redis.on('error', (error) => {
      logger.error('Redis connection error:', error);
    });

    this.redis.on('connect', () => {
      logger.info('Connected to Redis');
    });
  }

  /**
   * Get value from cache
   */
  async get<T>(key: string): Promise<T | null> {
    try {
      const value = await this.redis.get(key);

      if (value === null) {
        this.stats.misses++;
        return null;
      }

      this.stats.hits++;

      // Deserialize JSON if needed
      try {
        return JSON.parse(value) as T;
      } catch {
        return value as T;
      }
    } catch (error) {
      logger.error('Cache get error:', error);
      this.stats.misses++;
      return null;
    }
  }

  /**
   * Set value in cache
   */
  async set<T>(key: string, value: T, options: CacheOptions = {}): Promise<boolean> {
    try {
      const { ttl = 3600, tags = [] } = options;

      // Serialize value
      let serializedValue: string;
      try {
        serializedValue = JSON.stringify(value);
      } catch {
        serializedValue = String(value);
      }

      // Set value with TTL
      const result = await this.redis.setex(key, ttl, serializedValue);

      // Add to tag sets if tags are provided
      if (tags.length > 0) {
        const tagOperations = tags.map(tag =>
          this.redis.sadd(`tag:${tag}`, key)
        );
        await Promise.all(tagOperations);

        // Set TTL for tag keys
        for (const tag of tags) {
          await this.redis.expire(`tag:${tag}`, ttl);
        }
      }

      this.stats.sets++;
      return result === 'OK';
    } catch (error) {
      logger.error('Cache set error:', error);
      return false;
    }
  }

  /**
   * Delete value from cache
   */
  async del(key: string): Promise<boolean> {
    try {
      const result = await this.redis.del(key);
      this.stats.deletes++;
      return result > 0;
    } catch (error) {
      logger.error('Cache delete error:', error);
      return false;
    }
  }

  /**
   * Delete multiple keys by tags
   */
  async delByTags(tags: string[]): Promise<number> {
    try {
      if (tags.length === 0) return 0;

      // Get all keys for the specified tags
      const tagKeys = tags.map(tag => `tag:${tag}`);
      const keySets = await Promise.all(
        tagKeys.map(tagKey => this.redis.smembers(tagKey))
      );

      // Flatten and deduplicate keys
      const allKeys = [...new Set(keySets.flat())];

      if (allKeys.length === 0) return 0;

      // Delete all keys
      const deletedCount = await this.redis.del(...allKeys);

      // Delete tag sets
      await this.redis.del(...tagKeys);

      this.stats.deletes += deletedCount;
      return deletedCount;
    } catch (error) {
      logger.error('Cache delete by tags error:', error);
      return 0;
    }
  }

  /**
   * Check if key exists
   */
  async exists(key: string): Promise<boolean> {
    try {
      const result = await this.redis.exists(key);
      return result > 0;
    } catch (error) {
      logger.error('Cache exists error:', error);
      return false;
    }
  }

  /**
   * Get multiple values
   */
  async mget<T>(keys: string[]): Promise<(T | null)[]> {
    try {
      const values = await this.redis.mget(...keys);

      return values.map(value => {
        if (value === null) {
          this.stats.misses++;
          return null;
        }

        this.stats.hits++;

        try {
          return JSON.parse(value) as T;
        } catch {
          return value as T;
        }
      });
    } catch (error) {
      logger.error('Cache mget error:', error);
      return keys.map(() => null);
    }
  }

  /**
   * Set multiple values
   */
  async mset<T>(keyValuePairs: Array<[string, T]>, options: CacheOptions = {}): Promise<boolean> {
    try {
      const { ttl = 3600, tags = [] } = options;

      // Prepare pipeline
      const pipeline = this.redis.pipeline();

      // Set all key-value pairs
      for (const [key, value] of keyValuePairs) {
        let serializedValue: string;
        try {
          serializedValue = JSON.stringify(value);
        } catch {
          serializedValue = String(value);
        }

        pipeline.setex(key, ttl, serializedValue);
      }

      // Add to tag sets if tags are provided
      if (tags.length > 0) {
        const allKeys = keyValuePairs.map(([key]) => key);
        for (const tag of tags) {
          pipeline.sadd(`tag:${tag}`, ...allKeys);
          pipeline.expire(`tag:${tag}`, ttl);
        }
      }

      const results = await pipeline.exec();

      this.stats.sets += keyValuePairs.length;

      return results?.every(([err]) => !err) || false;
    } catch (error) {
      logger.error('Cache mset error:', error);
      return false;
    }
  }

  /**
   * Atomic increment
   */
  async incr(key: string, amount: number = 1): Promise<number> {
    try {
      const result = await this.redis.incrby(key, amount);
      return result;
    } catch (error) {
      logger.error('Cache incr error:', error);
      return 0;
    }
  }

  /**
   * Get cache statistics
   */
  async getStats(): Promise<CacheStats> {
    try {
      const info = await this.redis.info('memory');
      const dbsize = await this.redis.dbsize();

      // Parse memory usage
      const memoryMatch = info.match(/used_memory:(\d+)/);
      const memoryUsage = memoryMatch ? parseInt(memoryMatch[1]) : 0;

      const totalRequests = this.stats.hits + this.stats.misses;
      const hitRate = totalRequests > 0 ? (this.stats.hits / totalRequests) * 100 : 0;

      return {
        ...this.stats,
        hitRate: Math.round(hitRate * 100) / 100,
        memoryUsage,
        keyCount: dbsize,
      };
    } catch (error) {
      logger.error('Cache stats error:', error);
      return {
        hits: 0,
        misses: 0,
        sets: 0,
        deletes: 0,
        hitRate: 0,
        memoryUsage: 0,
        keyCount: 0,
      };
    }
  }

  /**
   * Reset statistics
   */
  resetStats(): void {
    this.stats = {
      hits: 0,
      misses: 0,
      sets: 0,
      deletes: 0,
    };
  }

  /**
   * Cache wrapper for expensive functions
   */
  async memoize<T>(
    key: string,
    fn: () => Promise<T>,
    options: CacheOptions = {}
  ): Promise<T> {
    // Try to get from cache first
    const cached = await this.get<T>(key);
    if (cached !== null) {
      return cached;
    }

    // Execute function and cache result
    const result = await fn();
    await this.set(key, result, options);

    return result;
  }

  /**
   * Rate limiting
   */
  async rateLimit(
    identifier: string,
    limit: number,
    window: number
  ): Promise<{ allowed: boolean; remaining: number; resetTime: number }> {
    try {
      const key = `rate_limit:${identifier}`;
      const current = await this.redis.incr(key);

      if (current === 1) {
        await this.redis.expire(key, window);
      }

      const remaining = Math.max(0, limit - current);
      const allowed = current <= limit;
      const ttl = await this.redis.ttl(key);
      const resetTime = Date.now() + (ttl * 1000);

      return { allowed, remaining, resetTime };
    } catch (error) {
      logger.error('Rate limit error:', error);
      // Fail open - allow request if Redis is down
      return { allowed: true, remaining: limit - 1, resetTime: Date.now() + (window * 1000) };
    }
  }

  /**
   * Lock mechanism for preventing duplicate work
   */
  async acquireLock(
    key: string,
    ttl: number = 30
  ): Promise<string | null> {
    try {
      const lockKey = `lock:${key}`;
      const lockValue = `${Date.now()}-${Math.random()}`;

      const result = await this.redis.set(lockKey, lockValue, 'PX', ttl * 1000, 'NX');
      return result === 'OK' ? lockValue : null;
    } catch (error) {
      logger.error('Lock acquire error:', error);
      return null;
    }
  }

  /**
   * Release lock
   */
  async releaseLock(key: string, lockValue: string): Promise<boolean> {
    try {
      const lockKey = `lock:${key}`;

      // Lua script for atomic lock release
      const script = `
        if redis.call("get", KEYS[1]) == ARGV[1] then
          return redis.call("del", KEYS[1])
        else
          return 0
        end
      `;

      const result = await this.redis.eval(script, 1, lockKey, lockValue);
      return result === 1;
    } catch (error) {
      logger.error('Lock release error:', error);
      return false;
    }
  }

  /**
   * Close Redis connection
   */
  async disconnect(): Promise<void> {
    try {
      await this.redis.quit();
      logger.info('Redis connection closed');
    } catch (error) {
      logger.error('Error closing Redis connection:', error);
    }
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<{ status: 'healthy' | 'unhealthy'; latency?: number }> {
    try {
      const start = Date.now();
      await this.redis.ping();
      const latency = Date.now() - start;

      return { status: 'healthy', latency };
    } catch (error) {
      logger.error('Cache health check failed:', error);
      return { status: 'unhealthy' };
    }
  }

  /**
   * Cache warming
   */
  async warmCache(warmupData: Array<[string, any, CacheOptions?]>): Promise<void> {
    try {
      logger.info(`Warming cache with ${warmupData.length} items`);

      const batchSize = 100;
      for (let i = 0; i < warmupData.length; i += batchSize) {
        const batch = warmupData.slice(i, i + batchSize);
        await this.mset(batch);
      }

      logger.info('Cache warming completed');
    } catch (error) {
      logger.error('Cache warming failed:', error);
    }
  }

  /**
   * Cache invalidation by pattern
   */
  async invalidateByPattern(pattern: string): Promise<number> {
    try {
      const keys = await this.redis.keys(pattern);

      if (keys.length === 0) return 0;

      const result = await this.redis.del(...keys);
      this.stats.deletes += result;

      return result;
    } catch (error) {
      logger.error('Cache invalidation error:', error);
      return 0;
    }
  }
}

// Singleton instance
let cacheService: CacheService | null = null;

export function getCacheService(): CacheService {
  if (!cacheService) {
    cacheService = new CacheService();
  }
  return cacheService;
}