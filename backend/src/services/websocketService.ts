import { Server as SocketIOServer } from 'socket.io';
import { Server as HTTPServer } from 'http';
import jwt from 'jsonwebtoken';
import winston from 'winston';
import { fileUploadService } from './fileUploadService';
import { videoProcessingService } from './videoProcessingService';

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'logs/websocket.log' }),
    new winston.transports.Console({ format: winston.format.simple() })
  ]
});

export interface AuthenticatedSocket extends Socket {
  userId?: number;
  organizationId?: number;
}

export class WebSocketService {
  private io: SocketIOServer;
  private connectedUsers: Map<number, Set<string>> = new Map();

  constructor(server: HTTPServer) {
    this.io = new SocketIOServer(server, {
      cors: {
        origin: process.env.FRONTEND_URL || "http://localhost:3000",
        methods: ["GET", "POST"],
        credentials: true
      },
      transports: ['websocket', 'polling']
    });

    this.setupMiddleware();
    this.setupEventHandlers();
  }

  /**
   * 设置中间件
   */
  private setupMiddleware(): void {
    // JWT 认证中间件
    this.io.use(async (socket: any, next) => {
      try {
        const token = socket.handshake.auth.token || socket.handshake.headers.authorization?.replace('Bearer ', '');

        if (!token) {
          return next(new Error('Authentication error: No token provided'));
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key') as any;

        socket.userId = decoded.userId;
        socket.organizationId = decoded.organizationId;

        next();
      } catch (error) {
        logger.warn('WebSocket authentication failed', { error: error.message });
        next(new Error('Authentication error: Invalid token'));
      }
    });
  }

  /**
   * 设置事件处理器
   */
  private setupEventHandlers(): void {
    this.io.on('connection', (socket: AuthenticatedSocket) => {
      const userId = socket.userId!;
      const socketId = socket.id;

      logger.info('User connected via WebSocket', { userId, socketId });

      // 添加到连接用户列表
      if (!this.connectedUsers.has(userId)) {
        this.connectedUsers.set(userId, new Set());
      }
      this.connectedUsers.get(userId)!.add(socketId);

      // 加入用户专属房间
      socket.join(`user:${userId}`);

      // 如果有组织ID，也加入组织房间
      if (socket.organizationId) {
        socket.join(`org:${socket.organizationId}`);
      }

      // 处理订阅上传进度
      socket.on('subscribe_upload_progress', (taskId: string) => {
        socket.join(`upload:${taskId}`);
        logger.debug('User subscribed to upload progress', { userId, taskId });
      });

      // 处理取消订阅上传进度
      socket.on('unsubscribe_upload_progress', (taskId: string) => {
        socket.leave(`upload:${taskId}`);
        logger.debug('User unsubscribed from upload progress', { userId, taskId });
      });

      // 处理订阅视频处理进度
      socket.on('subscribe_video_progress', (taskId: string) => {
        socket.join(`video:${taskId}`);
        logger.debug('User subscribed to video processing progress', { userId, taskId });
      });

      // 处理取消订阅视频处理进度
      socket.on('unsubscribe_video_progress', (taskId: string) => {
        socket.leave(`video:${taskId}`);
        logger.debug('User unsubscribed from video processing progress', { userId, taskId });
      });

      // 处理上传控制命令
      socket.on('control_upload', async (data: { taskId: string; action: 'pause' | 'resume' | 'cancel' }) => {
        try {
          const { taskId, action } = data;

          // 验证用户是否有权限控制此上传
          const uploadProgress = fileUploadService.getUploadProgress(taskId);
          if (!uploadProgress) {
            socket.emit('upload_error', { taskId, error: 'Upload task not found' });
            return;
          }

          switch (action) {
            case 'pause':
              await fileUploadService.pauseUpload(taskId);
              socket.emit('upload_control_result', { taskId, action, result: 'success' });
              break;
            case 'resume':
              await fileUploadService.resumeUpload(taskId);
              socket.emit('upload_control_result', { taskId, action, result: 'success' });
              break;
            case 'cancel':
              await fileUploadService.cancelUpload(taskId);
              socket.emit('upload_control_result', { taskId, action, result: 'success' });
              break;
            default:
              socket.emit('upload_error', { taskId, error: 'Invalid action' });
          }

        } catch (error) {
          logger.error('Upload control failed', { taskId: data.taskId, action: data.action, error: error.message });
          socket.emit('upload_error', { taskId: data.taskId, error: error.message });
        }
      });

      // 处理视频处理控制命令
      socket.on('control_video_processing', async (data: { taskId: string; action: 'cancel' }) => {
        try {
          const { taskId, action } = data;

          if (action === 'cancel') {
            await videoProcessingService.cancelProcessing(taskId);
            socket.emit('video_control_result', { taskId, action, result: 'success' });
          } else {
            socket.emit('video_error', { taskId, error: 'Invalid action' });
          }

        } catch (error) {
          logger.error('Video processing control failed', { taskId: data.taskId, action: data.action, error: error.message });
          socket.emit('video_error', { taskId: data.taskId, error: error.message });
        }
      });

      // 处理请求上传进度
      socket.on('request_upload_progress', async (taskId: string) => {
        try {
          const progress = fileUploadService.getUploadProgress(taskId);
          if (progress) {
            socket.emit('upload_progress', progress);
          } else {
            socket.emit('upload_error', { taskId, error: 'Upload task not found' });
          }
        } catch (error) {
          logger.error('Failed to get upload progress', { taskId, error: error.message });
          socket.emit('upload_error', { taskId, error: error.message });
        }
      });

      // 处理请求视频处理进度
      socket.on('request_video_progress', async (taskId: string) => {
        try {
          const progress = videoProcessingService.getProcessingProgress(taskId);
          if (progress) {
            socket.emit('video_progress', progress);
          } else {
            socket.emit('video_error', { taskId, error: 'Video processing task not found' });
          }
        } catch (error) {
          logger.error('Failed to get video processing progress', { taskId, error: error.message });
          socket.emit('video_error', { taskId, error: error.message });
        }
      });

      // 处理心跳
      socket.on('ping', () => {
        socket.emit('pong');
      });

      // 处理断开连接
      socket.on('disconnect', (reason) => {
        logger.info('User disconnected from WebSocket', { userId, socketId, reason });

        // 从连接用户列表中移除
        const userSockets = this.connectedUsers.get(userId);
        if (userSockets) {
          userSockets.delete(socketId);
          if (userSockets.size === 0) {
            this.connectedUsers.delete(userId);
          }
        }
      });

      // 发送连接确认
      socket.emit('connected', { userId, timestamp: new Date().toISOString() });
    });

    // 监听上传进度事件
    fileUploadService.on('progress', (progress: any) => {
      this.io.to(`upload:${progress.taskId}`).emit('upload_progress', progress);
    });

    // 监听视频处理进度事件
    videoProcessingService.on('progress', (progress: any) => {
      this.io.to(`video:${progress.taskId}`).emit('video_progress', progress);
    });
  }

  /**
   * 向特定用户发送消息
   */
  sendToUser(userId: number, event: string, data: any): void {
    this.io.to(`user:${userId}`).emit(event, data);
  }

  /**
   * 向特定组织发送消息
   */
  sendToOrganization(organizationId: number, event: string, data: any): void {
    this.io.to(`org:${organizationId}`).emit(event, data);
  }

  /**
   * 向特定上传任务的所有订阅者发送消息
   */
  sendToUploadSubscribers(taskId: string, event: string, data: any): void {
    this.io.to(`upload:${taskId}`).emit(event, data);
  }

  /**
   * 向特定视频处理任务的所有订阅者发送消息
   */
  sendToVideoSubscribers(taskId: string, event: string, data: any): void {
    this.io.to(`video:${taskId}`).emit(event, data);
  }

  /**
   * 向所有连接的用户发送广播消息
   */
  broadcast(event: string, data: any): void {
    this.io.emit(event, data);
  }

  /**
   * 获取在线用户数量
   */
  getOnlineUserCount(): number {
    return this.connectedUsers.size;
  }

  /**
   * 获取特定用户的连接数
   */
  getUserConnectionCount(userId: number): number {
    return this.connectedUsers.get(userId)?.size || 0;
  }

  /**
   * 获取在线用户列表
   */
  getOnlineUsers(): number[] {
    return Array.from(this.connectedUsers.keys());
  }

  /**
   * 检查用户是否在线
   */
  isUserOnline(userId: number): boolean {
    return this.connectedUsers.has(userId);
  }

  /**
   * 强制断开特定用户的所有连接
   */
  disconnectUser(userId: number): void {
    const userSockets = this.connectedUsers.get(userId);
    if (userSockets) {
      userSockets.forEach(socketId => {
        const socket = this.io.sockets.sockets.get(socketId);
        if (socket) {
          socket.disconnect(true);
        }
      });
    }
  }

  /**
   * 获取服务器统计信息
   */
  getStats(): {
    totalConnections: number;
    onlineUsers: number;
    totalSockets: number;
  } {
    return {
      totalConnections: this.io.engine.clientsCount,
      onlineUsers: this.connectedUsers.size,
      totalSockets: this.io.sockets.sockets.size
    };
  }

  /**
   * 关闭 WebSocket 服务
   */
  close(): void {
    this.io.close();
    logger.info('WebSocket service closed');
  }
}

export let websocketService: WebSocketService;

/**
 * 初始化 WebSocket 服务
 */
export const initializeWebSocket = (server: HTTPServer): WebSocketService => {
  websocketService = new WebSocketService(server);
  logger.info('WebSocket service initialized');
  return websocketService;
};