import { logger } from '../utils/logger';
import { distributedLock } from '../config/redis';
import { EventEmitter } from 'events';

// 队列任务接口
interface QueueTask {
  id: string;
  type: string;
  data: any;
  priority: number;
  attempts: number;
  maxAttempts: number;
  delay: number;
  createdAt: Date;
  scheduledAt?: Date;
  processedAt?: Date;
  completedAt?: Date;
  failedAt?: Date;
  error?: string;
  result?: any;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'delayed';
  timeout: number;
  metadata?: Record<string, any>;
}

// 队列统计信息
interface QueueStats {
  pending: number;
  processing: number;
  completed: number;
  failed: number;
  delayed: number;
  total: number;
  processingRate: number; // 每秒处理数量
  errorRate: number; // 错误率
  avgProcessingTime: number; // 平均处理时间
}

// 任务处理器接口
type TaskHandler = (task: QueueTask) => Promise<any>;

// 队列配置
interface QueueConfig {
  name: string;
  maxConcurrency: number;
  maxRetries: number;
  defaultTimeout: number;
  retryDelay: number;
  removeOnComplete: number;
  removeOnFail: number;
  lockDuration: number;
  stalledInterval: number;
  maxStalledCount: number;
}

// 默认配置
const DEFAULT_CONFIG: QueueConfig = {
  name: 'default',
  maxConcurrency: 5,
  maxRetries: 3,
  defaultTimeout: 30000, // 30秒
  retryDelay: 5000, // 5秒
  removeOnComplete: 100, // 保留最近100个完成的任务
  removeOnFail: 50, // 保留最近50个失败的任务
  lockDuration: 30000, // 30秒
  stalledInterval: 30000, // 30秒检查一次
  maxStalledCount: 1
};

// 异步队列服务类
export class AsyncQueueService extends EventEmitter {
  private config: QueueConfig;
  private tasks: Map<string, QueueTask> = new Map();
  private handlers: Map<string, TaskHandler> = new Map();
  private processing: Set<string> = new Set();
  private running = false;
  private intervalId?: NodeJS.Timeout;
  private stats: QueueStats;
  private lastStatsUpdate = Date.now();
  private completedCount = 0;
  private failedCount = 0;
  private totalProcessingTime = 0;

  constructor(config: Partial<QueueConfig> = {}) {
    super();
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.stats = this.initializeStats();
  }

  private initializeStats(): QueueStats {
    return {
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0,
      delayed: 0,
      total: 0,
      processingRate: 0,
      errorRate: 0,
      avgProcessingTime: 0
    };
  }

  // 注册任务处理器
  public registerHandler(taskType: string, handler: TaskHandler): void {
    this.handlers.set(taskType, handler);
    logger.info(`Task handler registered for type: ${taskType}`);
  }

  // 添加任务到队列
  public async addTask(
    type: string,
    data: any,
    options: {
      priority?: number;
      delay?: number;
      timeout?: number;
      maxAttempts?: number;
      metadata?: Record<string, any>;
    } = {}
  ): Promise<string> {
    const taskId = this.generateTaskId();

    const task: QueueTask = {
      id: taskId,
      type,
      data,
      priority: options.priority || 0,
      attempts: 0,
      maxAttempts: options.maxAttempts || this.config.maxRetries,
      delay: options.delay || 0,
      createdAt: new Date(),
      scheduledAt: options.delay ? new Date(Date.now() + options.delay) : new Date(),
      timeout: options.timeout || this.config.defaultTimeout,
      status: options.delay > 0 ? 'delayed' : 'pending',
      metadata: options.metadata
    };

    this.tasks.set(taskId, task);
    this.updateStats();

    logger.debug(`Task added to queue: ${taskId} (${type})`);
    this.emit('taskAdded', task);

    return taskId;
  }

  // 获取任务
  public getTask(taskId: string): QueueTask | undefined {
    return this.tasks.get(taskId);
  }

  // 获取队列中的任务
  public getTasks(status?: QueueTask['status']): QueueTask[] {
    const tasks = Array.from(this.tasks.values());

    if (status) {
      return tasks.filter(task => task.status === status);
    }

    return tasks;
  }

  // 启动队列处理
  public async start(): Promise<void> {
    if (this.running) {
      logger.warn('Queue is already running');
      return;
    }

    this.running = true;
    logger.info(`Queue ${this.config.name} started`);

    // 启动处理循环
    this.intervalId = setInterval(() => {
      this.processQueue();
    }, 1000); // 每秒检查一次

    // 启动停滞任务检查
    setInterval(() => {
      this.checkStalledTasks();
    }, this.config.stalledInterval);

    this.emit('started');
  }

  // 停止队列处理
  public async stop(): Promise<void> {
    if (!this.running) {
      return;
    }

    this.running = false;

    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = undefined;
    }

    logger.info(`Queue ${this.config.name} stopped`);
    this.emit('stopped');
  }

  // 处理队列中的任务
  private async processQueue(): Promise<void> {
    if (!this.running) {
      return;
    }

    // 检查是否达到并发限制
    if (this.processing.size >= this.config.maxConcurrency) {
      return;
    }

    // 获取待处理的任务
    const nextTask = this.getNextTask();
    if (!nextTask) {
      return;
    }

    // 处理任务
    this.processTask(nextTask);
  }

  // 获取下一个要处理的任务
  private getNextTask(): QueueTask | null {
    const now = new Date();

    // 获取所有待处理的任务
    const pendingTasks = Array.from(this.tasks.values()).filter(task => {
      if (task.status !== 'pending' && task.status !== 'delayed') {
        return false;
      }

      if (task.status === 'delayed' && task.scheduledAt) {
        return task.scheduledAt <= now;
      }

      return true;
    });

    if (pendingTasks.length === 0) {
      return null;
    }

    // 按优先级和创建时间排序
    pendingTasks.sort((a, b) => {
      if (a.priority !== b.priority) {
        return b.priority - a.priority; // 高优先级优先
      }
      return a.createdAt.getTime() - b.createdAt.getTime(); // 早创建的优先
    });

    return pendingTasks[0];
  }

  // 处理单个任务
  private async processTask(task: QueueTask): Promise<void> {
    const handler = this.handlers.get(task.type);
    if (!handler) {
      logger.error(`No handler found for task type: ${task.type}`);
      task.status = 'failed';
      task.error = 'No handler found';
      task.failedAt = new Date();
      this.emit('taskFailed', task);
      return;
    }

    // 更新任务状态
    task.status = 'processing';
    task.processedAt = new Date();
    this.processing.add(task.id);
    this.updateStats();

    const startTime = Date.now();

    try {
      // 获取分布式锁
      const lockKey = `queue:${this.config.name}:task:${task.id}`;
      const lockValue = await distributedLock.acquire(lockKey, this.config.lockDuration);

      if (!lockValue) {
        // 无法获取锁，可能被其他实例处理
        logger.warn(`Failed to acquire lock for task: ${task.id}`);
        return;
      }

      try {
        logger.debug(`Processing task: ${task.id} (${task.type})`);
        this.emit('taskStarted', task);

        // 执行任务处理器
        const result = await Promise.race([
          handler(task),
          this.createTimeoutPromise(task.timeout)
        ]);

        // 任务完成
        task.status = 'completed';
        task.result = result;
        task.completedAt = new Date();

        const processingTime = Date.now() - startTime;
        this.totalProcessingTime += processingTime;
        this.completedCount++;

        logger.debug(`Task completed: ${task.id} (${processingTime}ms)`);
        this.emit('taskCompleted', task);

      } finally {
        // 释放分布式锁
        await distributedLock.release(lockKey, lockValue);
      }

    } catch (error) {
      const processingTime = Date.now() - startTime;
      task.attempts++;

      logger.error(`Task failed: ${task.id} (${task.type})`, {
        error: error instanceof Error ? error.message : error,
        attempts: task.attempts,
        processingTime
      });

      if (task.attempts < task.maxAttempts) {
        // 重试任务
        task.status = 'pending';
        task.scheduledAt = new Date(Date.now() + this.config.retryDelay);
        task.error = error instanceof Error ? error.message : String(error);

        logger.info(`Task scheduled for retry: ${task.id} (attempt ${task.attempts}/${task.maxAttempts})`);
        this.emit('taskRetry', task);

      } else {
        // 任务失败
        task.status = 'failed';
        task.error = error instanceof Error ? error.message : String(error);
        task.failedAt = new Date();
        this.failedCount++;

        logger.error(`Task failed permanently: ${task.id}`);
        this.emit('taskFailed', task);
      }

    } finally {
      this.processing.delete(task.id);
      this.updateStats();
      this.cleanupOldTasks();
    }
  }

  // 创建超时Promise
  private createTimeoutPromise(timeout: number): Promise<never> {
    return new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error(`Task timeout after ${timeout}ms`));
      }, timeout);
    });
  }

  // 检查停滞的任务
  private async checkStalledTasks(): Promise<void> {
    const now = Date.now();
    const stalledTasks: QueueTask[] = [];

    for (const [taskId, task] of this.tasks) {
      if (task.status === 'processing' && task.processedAt) {
        const processingTime = now - task.processedAt.getTime();

        if (processingTime > this.config.lockDuration) {
          stalledTasks.push(task);
        }
      }
    }

    for (const task of stalledTasks) {
      logger.warn(`Stalled task detected: ${task.id}`);

      // 重置任务状态
      task.status = 'pending';
      task.processedAt = undefined;
      this.processing.delete(task.id);

      this.emit('taskStalled', task);
    }

    if (stalledTasks.length > 0) {
      this.updateStats();
    }
  }

  // 清理旧任务
  private cleanupOldTasks(): void {
    const now = Date.now();
    const tasksToRemove: string[] = [];

    for (const [taskId, task] of this.tasks) {
      if (task.status === 'completed' && task.completedAt) {
        const timeSinceCompletion = now - task.completedAt.getTime();
        if (timeSinceCompletion > this.config.removeOnComplete * 24 * 60 * 60 * 1000) {
          tasksToRemove.push(taskId);
        }
      } else if (task.status === 'failed' && task.failedAt) {
        const timeSinceFailure = now - task.failedAt.getTime();
        if (timeSinceFailure > this.config.removeOnFail * 24 * 60 * 60 * 1000) {
          tasksToRemove.push(taskId);
        }
      }
    }

    for (const taskId of tasksToRemove) {
      this.tasks.delete(taskId);
      logger.debug(`Old task removed: ${taskId}`);
    }

    if (tasksToRemove.length > 0) {
      this.updateStats();
    }
  }

  // 更新统计信息
  private updateStats(): void {
    const now = Date.now();
    const timeDiff = (now - this.lastStatsUpdate) / 1000; // 秒

    this.stats.pending = 0;
    this.stats.processing = this.processing.size;
    this.stats.completed = 0;
    this.stats.failed = 0;
    this.stats.delayed = 0;
    this.stats.total = this.tasks.size;

    for (const task of this.tasks.values()) {
      switch (task.status) {
        case 'pending':
          this.stats.pending++;
          break;
        case 'processing':
          // 已在processing.size中计算
          break;
        case 'completed':
          this.stats.completed++;
          break;
        case 'failed':
          this.stats.failed++;
          break;
        case 'delayed':
          this.stats.delayed++;
          break;
      }
    }

    // 计算处理率和错误率
    if (timeDiff > 0) {
      this.stats.processingRate = this.completedCount / timeDiff;
      this.stats.errorRate = this.failedCount / Math.max(1, this.completedCount + this.failedCount);
    }

    this.stats.avgProcessingTime = this.completedCount > 0 ?
      this.totalProcessingTime / this.completedCount : 0;

    this.lastStatsUpdate = now;
  }

  // 获取队列统计信息
  public getStats(): QueueStats {
    this.updateStats();
    return { ...this.stats };
  }

  // 生成任务ID
  private generateTaskId(): string {
    return `${this.config.name}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // 清空队列
  public clear(): void {
    this.tasks.clear();
    this.processing.clear();
    this.completedCount = 0;
    this.failedCount = 0;
    this.totalProcessingTime = 0;
    this.updateStats();
    logger.info(`Queue ${this.config.name} cleared`);
    this.emit('cleared');
  }

  // 暂停队列
  public pause(): void {
    this.running = false;
    logger.info(`Queue ${this.config.name} paused`);
    this.emit('paused');
  }

  // 恢复队列
  public resume(): void {
    this.start();
  }

  // 获取队列详细信息
  public getQueueInfo(): any {
    return {
      name: this.config.name,
      running: this.running,
      config: this.config,
      stats: this.getStats(),
      handlers: Array.from(this.handlers.keys()),
      timestamp: new Date()
    };
  }
}

// 预定义的队列类型
export const QUEUE_TYPES = {
  EMAIL: 'email',
  FILE_PROCESSING: 'file_processing',
  AI_PROCESSING: 'ai_processing',
  DATA_EXPORT: 'data_export',
  NOTIFICATION: 'notification',
  CLEANUP: 'cleanup',
  REPORT_GENERATION: 'report_generation'
} as const;

// 队列管理器
class QueueManager {
  private static instance: QueueManager;
  private queues: Map<string, AsyncQueueService> = new Map();

  private constructor() {}

  public static getInstance(): QueueManager {
    if (!QueueManager.instance) {
      QueueManager.instance = new QueueManager();
    }
    return QueueManager.instance;
  }

  public createQueue(name: string, config: Partial<QueueConfig> = {}): AsyncQueueService {
    if (this.queues.has(name)) {
      return this.queues.get(name)!;
    }

    const queue = new AsyncQueueService({ ...config, name });
    this.queues.set(name, queue);
    return queue;
  }

  public getQueue(name: string): AsyncQueueService | undefined {
    return this.queues.get(name);
  }

  public getAllQueues(): AsyncQueueService[] {
    return Array.from(this.queues.values());
  }

  public async startAll(): Promise<void> {
    const promises = Array.from(this.queues.values()).map(queue => queue.start());
    await Promise.all(promises);
  }

  public async stopAll(): Promise<void> {
    const promises = Array.from(this.queues.values()).map(queue => queue.stop());
    await Promise.all(promises);
  }
}

// 导出单例实例
export const queueManager = QueueManager.getInstance();

// 便捷函数
export const createQueue = (name: string, config?: Partial<QueueConfig>) => {
  return queueManager.createQueue(name, config);
};

export const getQueue = (name: string) => {
  return queueManager.getQueue(name);
};