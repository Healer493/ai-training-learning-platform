import { PrismaClient } from '@prisma/client';
import { EventEmitter } from 'events';
import WebSocket from 'ws';
import { createServer } from 'http';

export interface RealtimeEventData {
  type: string;
  data: any;
  timestamp: Date;
  userId?: string;
  sessionId?: string;
}

export interface SystemMetrics {
  onlineUsers: number;
  activeSessions: number;
  currentQuizTakers: number;
  systemLoad: {
    cpu: number;
    memory: number;
    disk: number;
  };
  recentActivity: Array<{
    type: string;
    user: string;
    description: string;
    timestamp: Date;
  }>;
}

export interface WebSocketClient {
  id: string;
  userId?: string;
  role?: string;
  ws: WebSocket;
  subscriptions: string[];
  lastPing: Date;
}

class RealtimeService extends EventEmitter {
  private prisma: PrismaClient;
  private wss: WebSocket.Server;
  private clients: Map<string, WebSocketClient> = new Map();
  private metrics: SystemMetrics;
  private metricsInterval: NodeJS.Timeout | null = null;
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor(server?: any) {
    super();
    this.prisma = new PrismaClient();
    this.metrics = this.initializeMetrics();

    // 初始化WebSocket服务器
    if (server) {
      this.wss = new WebSocket.Server({ server });
      this.setupWebSocketServer();
    } else {
      // 如果没有传入server，创建一个新的
      const httpServer = createServer();
      this.wss = new WebSocket.Server({ server: httpServer });
      this.setupWebSocketServer();
      // 监听3001端口用于WebSocket连接
      httpServer.listen(3001, () => {
        console.log('WebSocket server listening on port 3001');
      });
    }

    // 启动指标收集
    this.startMetricsCollection();
    this.startCleanupProcess();
  }

  private initializeMetrics(): SystemMetrics {
    return {
      onlineUsers: 0,
      activeSessions: 0,
      currentQuizTakers: 0,
      systemLoad: {
        cpu: 0,
        memory: 0,
        disk: 0
      },
      recentActivity: []
    };
  }

  private setupWebSocketServer(): void {
    this.wss.on('connection', (ws: WebSocket, req) => {
      const clientId = this.generateClientId();
      const client: WebSocketClient = {
        id: clientId,
        ws,
        subscriptions: [],
        lastPing: new Date()
      };

      this.clients.set(clientId, client);

      // 解析URL参数获取用户信息
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const userId = url.searchParams.get('userId');
      const role = url.searchParams.get('role');

      if (userId) {
        client.userId = userId;
      }
      if (role) {
        client.role = role;
      }

      console.log(`Client connected: ${clientId} (User: ${userId || 'anonymous'})`);

      // 发送欢迎消息和当前指标
      this.sendToClient(client, {
        type: 'welcome',
        data: {
          clientId,
          metrics: this.metrics
        },
        timestamp: new Date()
      });

      // 设置消息处理
      ws.on('message', (message) => {
        this.handleClientMessage(client, message);
      });

      // 处理关闭事件
      ws.on('close', () => {
        this.handleClientDisconnect(client);
      });

      // 处理错误
      ws.on('error', (error) => {
        console.error(`WebSocket error for client ${clientId}:`, error);
        this.handleClientDisconnect(client);
      });

      // 设置心跳检测
      ws.on('pong', () => {
        client.lastPing = new Date();
      });
    });
  }

  private generateClientId(): string {
    return Math.random().toString(36).substr(2, 9);
  }

  private handleClientMessage(client: WebSocketClient, message: WebSocket.Data): void {
    try {
      const data = JSON.parse(message.toString());

      switch (data.type) {
        case 'subscribe':
          this.handleSubscription(client, data.channels || []);
          break;
        case 'unsubscribe':
          this.handleUnsubscription(client, data.channels || []);
          break;
        case 'ping':
          this.sendToClient(client, {
            type: 'pong',
            data: { timestamp: new Date() },
            timestamp: new Date()
          });
          break;
        case 'request_metrics':
          this.sendToClient(client, {
            type: 'metrics_update',
            data: this.metrics,
            timestamp: new Date()
          });
          break;
        default:
          console.log(`Unknown message type: ${data.type}`);
      }
    } catch (error) {
      console.error('Error handling client message:', error);
    }
  }

  private handleSubscription(client: WebSocketClient, channels: string[]): void {
    channels.forEach(channel => {
      if (!client.subscriptions.includes(channel)) {
        client.subscriptions.push(channel);
      }
    });

    this.sendToClient(client, {
      type: 'subscription_confirmed',
      data: { channels: client.subscriptions },
      timestamp: new Date()
    });

    console.log(`Client ${client.id} subscribed to: ${client.subscriptions.join(', ')}`);
  }

  private handleUnsubscription(client: WebSocketClient, channels: string[]): void {
    client.subscriptions = client.subscriptions.filter(sub => !channels.includes(sub));

    this.sendToClient(client, {
      type: 'unsubscription_confirmed',
      data: { channels: client.subscriptions },
      timestamp: new Date()
    });
  }

  private handleClientDisconnect(client: WebSocketClient): void {
    this.clients.delete(client.id);
    console.log(`Client disconnected: ${client.id}`);
  }

  private sendToClient(client: WebSocketClient, data: RealtimeEventData): void {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(JSON.stringify(data));
    }
  }

  private broadcast(data: RealtimeEventData, channel?: string): void {
    this.clients.forEach(client => {
      // 如果指定了频道，只发送给订阅了该频道的客户端
      if (channel && !client.subscriptions.includes(channel)) {
        return;
      }

      this.sendToClient(client, data);
    });
  }

  private async startMetricsCollection(): void {
    // 每30秒更新一次指标
    this.metricsInterval = setInterval(async () => {
      await this.updateMetrics();
    }, 30000);

    // 立即执行一次
    this.updateMetrics();
  }

  private async updateMetrics(): Promise<void> {
    try {
      const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);

      // 更新在线用户数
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

      // 更新活跃会话数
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

      // 更新当前考试人数
      const currentQuizTakers = await this.prisma.quizAttempt.count({
        where: {
          status: 'IN_PROGRESS',
          startedAt: {
            gte: fiveMinutesAgo
          }
        }
      });

      // 获取最近活动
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

      // 获取系统负载指标
      const systemLoad = await this.getSystemLoad();

      // 更新指标
      const oldMetrics = { ...this.metrics };
      this.metrics = {
        onlineUsers,
        activeSessions,
        currentQuizTakers,
        systemLoad,
        recentActivity: formattedActivity
      };

      // 检查是否有显著变化，如果有则广播更新
      const hasSignificantChange =
        Math.abs(oldMetrics.onlineUsers - onlineUsers) > 5 ||
        Math.abs(oldMetrics.activeSessions - activeSessions) > 5 ||
        Math.abs(oldMetrics.currentQuizTakers - currentQuizTakers) > 2;

      if (hasSignificantChange) {
        this.broadcast({
          type: 'metrics_update',
          data: this.metrics,
          timestamp: new Date()
        }, 'metrics');
      }

      // 发送系统事件
      this.emit('metrics_updated', this.metrics);

    } catch (error) {
      console.error('Error updating metrics:', error);
    }
  }

  private async getSystemLoad(): Promise<{ cpu: number; memory: number; disk: number }> {
    try {
      // 这里应该使用系统监控库如systeminformation
      // 简化实现，返回模拟数据
      return {
        cpu: Math.random() * 100,
        memory: Math.random() * 100,
        disk: Math.random() * 100
      };
    } catch (error) {
      console.error('Error getting system load:', error);
      return {
        cpu: 0,
        memory: 0,
        disk: 0
      };
    }
  }

  private startCleanupProcess(): void {
    // 每分钟清理断开的客户端
    this.cleanupInterval = setInterval(() => {
      this.cleanupDisconnectedClients();
    }, 60000);
  }

  private cleanupDisconnectedClients(): void {
    const now = new Date();
    const disconnectedClients: string[] = [];

    this.clients.forEach((client, id) => {
      // 如果客户端超过5分钟没有响应，或者连接已断开
      if (client.ws.readyState !== WebSocket.OPEN ||
          (now.getTime() - client.lastPing.getTime() > 5 * 60 * 1000)) {
        disconnectedClients.push(id);
      }
    });

    disconnectedClients.forEach(id => {
      const client = this.clients.get(id);
      if (client) {
        try {
          client.ws.terminate();
        } catch (error) {
          // 忽略终止错误
        }
        this.clients.delete(id);
      }
    });

    if (disconnectedClients.length > 0) {
      console.log(`Cleaned up ${disconnectedClients.length} disconnected clients`);
    }
  }

  // 公共方法

  // 发送实时事件
  sendEvent(eventType: string, data: any, channel?: string): void {
    const eventData: RealtimeEventData = {
      type: eventType,
      data,
      timestamp: new Date()
    };

    this.broadcast(eventData, channel);
  }

  // 发送用户特定事件
  sendUserEvent(userId: string, eventType: string, data: any): void {
    const eventData: RealtimeEventData = {
      type: eventType,
      data,
      timestamp: new Date(),
      userId
    };

    this.clients.forEach(client => {
      if (client.userId === userId) {
        this.sendToClient(client, eventData);
      }
    });
  }

  // 获取当前指标
  getCurrentMetrics(): SystemMetrics {
    return { ...this.metrics };
  }

  // 获取连接统计
  getConnectionStats(): {
    totalClients: number;
    authenticatedClients: number;
    subscriptions: { [key: string]: number };
  } {
    const stats = {
      totalClients: this.clients.size,
      authenticatedClients: 0,
      subscriptions: {} as { [key: string]: number }
    };

    this.clients.forEach(client => {
      if (client.userId) {
        stats.authenticatedClients++;
      }

      client.subscriptions.forEach(sub => {
        stats.subscriptions[sub] = (stats.subscriptions[sub] || 0) + 1;
      });
    });

    return stats;
  }

  // 停止服务
  stop(): void {
    if (this.metricsInterval) {
      clearInterval(this.metricsInterval);
    }

    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }

    this.clients.forEach(client => {
      try {
        client.ws.close();
      } catch (error) {
        // 忽略关闭错误
      }
    });

    this.clients.clear();

    if (this.wss) {
      this.wss.close();
    }
  }
}

export default RealtimeService;