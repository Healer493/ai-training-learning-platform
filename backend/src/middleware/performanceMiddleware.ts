import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';
import { performance } from 'perf_hooks';
import { distributedLock } from '../config/redis';

// 性能监控数据接口
interface PerformanceData {
  requestId: string;
  method: string;
  url: string;
  userAgent: string;
  ip: string;
  userId?: string;
  startTime: number;
  endTime?: number;
  duration?: number;
  memoryUsage?: NodeJS.MemoryUsage;
  cpuUsage?: NodeJS.CpuUsage;
  responseSize?: number;
  statusCode?: number;
  cacheHit?: boolean;
  databaseQueries?: number;
  errors?: string[];
}

// 慢查询配置
interface SlowQueryConfig {
  enabled: boolean;
  threshold: number; // 毫秒
  includeBody: boolean;
  includeHeaders: boolean;
  maxBodySize: number;
}

// 请求限流配置
interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  skipSuccessfulRequests: boolean;
  skipFailedRequests: boolean;
  keyGenerator: (req: Request) => string;
  onLimitReached: (req: Request, res: Response) => void;
}

// 性能中间件配置
interface PerformanceConfig {
  enabled: boolean;
  slowQuery: SlowQueryConfig;
  rateLimit: RateLimitConfig;
  enableMetrics: boolean;
  enableProfiling: boolean;
  sampleRate: number; // 0-1 之间的采样率
  maxConcurrentRequests: number;
  enableCompression: boolean;
  compressionThreshold: number;
}

// 默认配置
const DEFAULT_CONFIG: PerformanceConfig = {
  enabled: process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'development',
  slowQuery: {
    enabled: true,
    threshold: 1000, // 1秒
    includeBody: false,
    includeHeaders: false,
    maxBodySize: 1024
  },
  rateLimit: {
    windowMs: 60 * 1000, // 1分钟
    maxRequests: 100,
    skipSuccessfulRequests: false,
    skipFailedRequests: false,
    keyGenerator: (req) => req.ip || 'unknown',
    onLimitReached: (req, res) => {
      logger.warn('Rate limit reached', {
        ip: req.ip,
        url: req.url,
        userAgent: req.get('User-Agent')
      });
    }
  },
  enableMetrics: true,
  enableProfiling: process.env.NODE_ENV === 'development',
  sampleRate: 1.0, // 100%采样
  maxConcurrentRequests: 1000,
  enableCompression: true,
  compressionThreshold: 1024
};

// 性能指标收集器
class PerformanceCollector {
  private static instance: PerformanceCollector;
  private metrics: Map<string, PerformanceData[]> = new Map();
  private config: PerformanceConfig;

  private constructor(config: PerformanceConfig) {
    this.config = config;
  }

  public static getInstance(config?: PerformanceConfig): PerformanceCollector {
    if (!PerformanceCollector.instance) {
      PerformanceCollector.instance = new PerformanceCollector(config || DEFAULT_CONFIG);
    }
    return PerformanceCollector.instance;
  }

  public addMetric(metric: PerformanceData): void {
    const key = `${metric.method}:${metric.url}`;
    if (!this.metrics.has(key)) {
      this.metrics.set(key, []);
    }

    const metrics = this.metrics.get(key)!;
    metrics.push(metric);

    // 保持最近1000条记录
    if (metrics.length > 1000) {
      metrics.shift();
    }
  }

  public getMetrics(url?: string): PerformanceData[] {
    if (url) {
      const key = url.includes(':') ? url : `GET:${url}`;
      return this.metrics.get(key) || [];
    }

    const allMetrics: PerformanceData[] = [];
    for (const metrics of this.metrics.values()) {
      allMetrics.push(...metrics);
    }
    return allMetrics;
  }

  public getStatistics(url?: string): any {
    const metrics = this.getMetrics(url);
    if (metrics.length === 0) return null;

    const durations = metrics.map(m => m.duration || 0);
    const memoryUsages = metrics.map(m => m.memoryUsage?.heapUsed || 0);

    return {
      count: metrics.length,
      avgDuration: durations.reduce((a, b) => a + b, 0) / durations.length,
      minDuration: Math.min(...durations),
      maxDuration: Math.max(...durations),
      p95Duration: this.percentile(durations, 0.95),
      p99Duration: this.percentile(durations, 0.99),
      avgMemoryUsage: memoryUsages.reduce((a, b) => a + b, 0) / memoryUsages.length,
      errorRate: metrics.filter(m => m.statusCode && m.statusCode >= 400).length / metrics.length,
      cacheHitRate: metrics.filter(m => m.cacheHit).length / metrics.length
    };
  }

  private percentile(arr: number[], p: number): number {
    const sorted = arr.slice().sort((a, b) => a - b);
    const index = Math.ceil(sorted.length * p) - 1;
    return sorted[index];
  }

  public clearMetrics(): void {
    this.metrics.clear();
  }
}

// 生成请求ID
const generateRequestId = (): string => {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
};

// 计算响应大小
const calculateResponseSize = (res: Response): number => {
  const contentLength = res.get('Content-Length');
  if (contentLength) {
    return parseInt(contentLength, 10);
  }

  // 如果没有Content-Length头，估算响应大小
  const data = (res as any)._data;
  if (typeof data === 'string') {
    return Buffer.byteLength(data, 'utf8');
  } else if (Buffer.isBuffer(data)) {
    return data.length;
  }
  return 0;
};

// 性能监控中间件
export const performanceMonitor = (config: Partial<PerformanceConfig> = {}) => {
  const finalConfig = { ...DEFAULT_CONFIG, ...config };
  const collector = PerformanceCollector.getInstance(finalConfig);

  return (req: Request, res: Response, next: NextFunction) => {
    if (!finalConfig.enabled) {
      return next();
    }

    // 采样检查
    if (Math.random() > finalConfig.sampleRate) {
      return next();
    }

    const requestId = generateRequestId();
    const startTime = performance.now();

    // 记录初始状态
    const initialMemory = process.memoryUsage();
    const initialCpu = process.cpuUsage();

    // 存储性能数据
    const performanceData: PerformanceData = {
      requestId,
      method: req.method,
      url: req.originalUrl || req.url,
      userAgent: req.get('User-Agent') || 'unknown',
      ip: req.ip || req.connection.remoteAddress || 'unknown',
      userId: (req.user as any)?.id,
      startTime,
      memoryUsage: initialMemory,
      cpuUsage: initialCpu
    };

    // 将性能数据附加到请求对象
    (req as any).performanceData = performanceData;

    // 监听响应完成
    res.on('finish', () => {
      const endTime = performance.now();
      const duration = endTime - startTime;

      // 更新性能数据
      performanceData.endTime = endTime;
      performanceData.duration = duration;
      performanceData.responseSize = calculateResponseSize(res);
      performanceData.statusCode = res.statusCode;

      // 计算资源使用差异
      const finalMemory = process.memoryUsage();
      const finalCpu = process.cpuUsage(initialCpu);

      performanceData.memoryUsage = {
        rss: finalMemory.rss - initialMemory.rss,
        heapUsed: finalMemory.heapUsed - initialMemory.heapUsed,
        heapTotal: finalMemory.heapTotal - initialMemory.heapTotal,
        external: finalMemory.external - initialMemory.external,
        arrayBuffers: finalMemory.arrayBuffers - initialMemory.arrayBuffers
      };

      performanceData.cpuUsage = finalCpu;

      // 检查是否为慢请求
      if (duration > finalConfig.slowQuery.threshold) {
        this.logSlowRequest(req, performanceData, finalConfig.slowQuery);
      }

      // 记录指标
      if (finalConfig.enableMetrics) {
        collector.addMetric(performanceData);
      }

      // 记录性能日志
      this.logPerformance(performanceData);
    });

    // 设置响应头
    res.set('X-Request-ID', requestId);
    res.set('X-Response-Time', `${duration}ms`);

    next();
  };

  private logSlowRequest(req: Request, data: PerformanceData, config: SlowQueryConfig): void {
    const logData: any = {
      requestId: data.requestId,
      method: data.method,
      url: data.url,
      duration: data.duration,
      statusCode: data.statusCode,
      userAgent: data.userAgent,
      ip: data.ip,
      timestamp: new Date().toISOString()
    };

    if (config.includeHeaders) {
      logData.headers = req.headers;
    }

    if (config.includeBody && req.body) {
      const bodyString = JSON.stringify(req.body);
      if (bodyString.length <= config.maxBodySize) {
        logData.body = req.body;
      } else {
        logData.body = '[Body too large to log]';
      }
    }

    logger.warn('Slow request detected', logData);
  }

  private logPerformance(data: PerformanceData): void {
    const logLevel = data.duration! > 2000 ? 'warn' : 'info';

    logger[logLevel]('Request completed', {
      requestId: data.requestId,
      method: data.method,
      url: data.url,
      duration: data.duration,
      statusCode: data.statusCode,
      memoryUsed: data.memoryUsage?.heapUsed,
      cacheHit: data.cacheHit
    });
  }
};

// 数据库查询监控中间件
export const databaseQueryMonitor = () => {
  return (req: Request, res: Response, next: NextFunction) => {
    const performanceData = (req as any).performanceData;
    if (!performanceData) {
      return next();
    }

    let queryCount = 0;

    // 拦截Prisma查询
    const originalExecute = (req as any).prisma?.$queryRawUnsafe;
    if (originalExecute) {
      (req as any).prisma.$queryRawUnsafe = function (...args: any[]) {
        queryCount++;
        return originalExecute.apply(this, args);
      };
    }

    res.on('finish', () => {
      performanceData.databaseQueries = queryCount;
    });

    next();
  };
};

// 并发限制中间件
export const concurrencyLimiter = (maxConcurrent: number = 100) => {
  let currentRequests = 0;
  const queue: Array<{ resolve: Function; reject: Function; req: Request; res: Response; next: NextFunction }> = [];

  return (req: Request, res: Response, next: NextFunction) => {
    if (currentRequests < maxConcurrent) {
      currentRequests++;

      res.on('finish', () => {
        currentRequests--;
        processQueue();
      });

      next();
    } else {
      // 加入队列
      queue.push({ resolve: next, reject: () => {}, req, res, next });

      // 设置超时
      setTimeout(() => {
        const index = queue.findIndex(item => item.req === req);
        if (index !== -1) {
          queue.splice(index, 1);
          res.status(503).json({
            error: 'Service temporarily unavailable',
            message: 'Server is overloaded, please try again later'
          });
        }
      }, 30000); // 30秒超时
    }
  };

  function processQueue() {
    if (queue.length > 0 && currentRequests < maxConcurrent) {
      const nextRequest = queue.shift()!;
      currentRequests++;

      nextRequest.res.on('finish', () => {
        currentRequests--;
        processQueue();
      });

      nextRequest.resolve();
    }
  }
};

// 响应压缩中间件
export const smartCompression = () => {
  return (req: Request, res: Response, next: NextFunction) => {
    const acceptEncoding = req.get('Accept-Encoding') || '';

    // 检查客户端是否支持压缩
    const supportsGzip = acceptEncoding.includes('gzip');
    const supportsDeflate = acceptEncoding.includes('deflate');
    const supportsBrotli = acceptEncoding.includes('br');

    if (!supportsGzip && !supportsDeflate && !supportsBrotli) {
      return next();
    }

    // 拦截响应数据
    const originalSend = res.send;
    let responseData: any;

    res.send = function(data: any) {
      responseData = data;
      return originalSend.call(this, data);
    };

    res.on('finish', () => {
      if (responseData && typeof responseData === 'string') {
        const size = Buffer.byteLength(responseData, 'utf8');

        // 只对大于1KB的响应进行压缩
        if (size > 1024) {
          // 选择最佳压缩算法
          if (supportsBrotli) {
            res.set('Content-Encoding', 'br');
          } else if (supportsGzip) {
            res.set('Content-Encoding', 'gzip');
          } else {
            res.set('Content-Encoding', 'deflate');
          }
        }
      }
    });

    next();
  };
};

// 请求去重中间件（防止重复请求）
export const requestDeduplicator = (windowMs: number = 1000) => {
  const recentRequests = new Map<string, number>();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.method}:${req.url}:${JSON.stringify(req.body)}`;
    const now = Date.now();

    if (recentRequests.has(key)) {
      const lastRequestTime = recentRequests.get(key)!;
      if (now - lastRequestTime < windowMs) {
        return res.status(429).json({
          error: 'Duplicate request',
          message: 'Please wait before making the same request again'
        });
      }
    }

    recentRequests.set(key, now);

    // 清理过期记录
    setTimeout(() => {
      recentRequests.delete(key);
    }, windowMs * 2);

    next();
  };
};

// API响应时间优化中间件
export const responseTimeOptimizer = () => {
  return (req: Request, res: Response, next: NextFunction) => {
    const startTime = Date.now();

    // 设置合理的超时时间
    req.setTimeout(30000, () => {
      if (!res.headersSent) {
        res.status(408).json({
          error: 'Request timeout',
          message: 'The request took too long to process'
        });
      }
    });

    // 监听响应
    res.on('finish', () => {
      const duration = Date.now() - startTime;

      // 记录快速和慢速响应
      if (duration < 100) {
        logger.debug('Fast response', {
          method: req.method,
          url: req.url,
          duration: `${duration}ms`
        });
      } else if (duration > 5000) {
        logger.warn('Very slow response', {
          method: req.method,
          url: req.url,
          duration: `${duration}ms`
        });
      }
    });

    next();
  };
};

// 资源使用监控中间件
export const resourceMonitor = () => {
  return (req: Request, res: Response, next: NextFunction) => {
    const initialMemory = process.memoryUsage();
    const initialCpuUsage = process.cpuUsage();

    res.on('finish', () => {
      const finalMemory = process.memoryUsage();
      const finalCpuUsage = process.cpuUsage(initialCpuUsage);

      const memoryDiff = {
        rss: finalMemory.rss - initialMemory.rss,
        heapUsed: finalMemory.heapUsed - initialMemory.heapUsed,
        heapTotal: finalMemory.heapTotal - initialMemory.heapTotal
      };

      // 记录异常的资源使用
      if (memoryDiff.heapUsed > 50 * 1024 * 1024) { // 50MB
        logger.warn('High memory usage detected', {
          method: req.method,
          url: req.url,
          memoryDiff,
          finalMemory
        });
      }

      if (finalCpuUsage.user > 1000000) { // 1秒
        logger.warn('High CPU usage detected', {
          method: req.method,
          url: req.url,
          cpuUsage: finalCpuUsage
        });
      }
    });

    next();
  };
};

// 获取性能统计的API处理器
export const getPerformanceStats = async (req: Request, res: Response) => {
  try {
    const { url } = req.query;
    const collector = PerformanceCollector.getInstance();

    const stats = collector.getStatistics(url as string);
    const metrics = collector.getMetrics(url as string);

    res.json({
      success: true,
      data: {
        statistics: stats,
        recentMetrics: metrics.slice(-100), // 最近100条记录
        serverInfo: {
          uptime: process.uptime(),
          memoryUsage: process.memoryUsage(),
          cpuUsage: process.cpuUsage(),
          platform: process.platform,
          nodeVersion: process.version
        }
      }
    });
  } catch (error) {
    logger.error('Failed to get performance stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve performance statistics'
    });
  }
};

// 清理性能数据的API处理器
export const clearPerformanceStats = async (req: Request, res: Response) => {
  try {
    const collector = PerformanceCollector.getInstance();
    collector.clearMetrics();

    res.json({
      success: true,
      message: 'Performance statistics cleared successfully'
    });
  } catch (error) {
    logger.error('Failed to clear performance stats:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to clear performance statistics'
    });
  }
};

export default {
  performanceMonitor,
  databaseQueryMonitor,
  concurrencyLimiter,
  smartCompression,
  requestDeduplicator,
  responseTimeOptimizer,
  resourceMonitor,
  getPerformanceStats,
  clearPerformanceStats
};