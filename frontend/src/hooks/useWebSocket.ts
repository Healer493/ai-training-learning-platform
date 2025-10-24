import { useEffect, useRef, useState, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';

interface UseWebSocketOptions {
  autoConnect?: boolean;
  reconnectAttempts?: number;
  reconnectDelay?: number;
}

interface WebSocketState {
  isConnected: boolean;
  isConnecting: boolean;
  error?: string;
  lastMessage?: any;
  connectionCount: number;
}

export const useWebSocket = (options: UseWebSocketOptions = {}) => {
  const {
    autoConnect = true,
    reconnectAttempts = 5,
    reconnectDelay = 1000,
  } = options;

  const [state, setState] = useState<WebSocketState>({
    isConnected: false,
    isConnecting: false,
    connectionCount: 0,
  });

  const socketRef = useRef<Socket | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectAttemptsRef = useRef(0);

  const connect = useCallback(() => {
    if (socketRef.current?.connected) {
      return;
    }

    setState(prev => ({ ...prev, isConnecting: true, error: undefined }));

    try {
      const token = localStorage.getItem('token');
      if (!token) {
        setState(prev => ({
          ...prev,
          isConnecting: false,
          error: 'No authentication token available',
        }));
        return;
      }

      const socket = io(process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:3001', {
        auth: {
          token,
        },
        transports: ['websocket', 'polling'],
        timeout: 10000,
        reconnection: false, // We'll handle reconnection manually
      });

      socketRef.current = socket;

      socket.on('connect', () => {
        console.log('WebSocket connected');
        setState(prev => ({
          ...prev,
          isConnected: true,
          isConnecting: false,
          error: undefined,
          connectionCount: prev.connectionCount + 1,
        }));
        reconnectAttemptsRef.current = 0;
      });

      socket.on('disconnect', (reason) => {
        console.log('WebSocket disconnected:', reason);
        setState(prev => ({
          ...prev,
          isConnected: false,
          isConnecting: false,
        }));

        // Attempt to reconnect if not manually disconnected
        if (reason !== 'io client disconnect' && reconnectAttemptsRef.current < reconnectAttempts) {
          scheduleReconnect();
        }
      });

      socket.on('connect_error', (error) => {
        console.error('WebSocket connection error:', error);
        setState(prev => ({
          ...prev,
          isConnecting: false,
          error: error.message,
        }));

        if (reconnectAttemptsRef.current < reconnectAttempts) {
          scheduleReconnect();
        }
      });

      socket.on('connected', (data) => {
        console.log('WebSocket connection acknowledged:', data);
      });

      socket.on('ping', () => {
        socket.emit('pong');
      });

      socket.on('error', (error) => {
        console.error('WebSocket error:', error);
        setState(prev => ({
          ...prev,
          error: error.message || 'Unknown WebSocket error',
        }));
      });

    } catch (error) {
      console.error('Failed to create WebSocket connection:', error);
      setState(prev => ({
        ...prev,
        isConnecting: false,
        error: error instanceof Error ? error.message : 'Failed to create connection',
      }));

      if (reconnectAttemptsRef.current < reconnectAttempts) {
        scheduleReconnect();
      }
    }
  }, [reconnectAttempts, reconnectDelay]);

  const scheduleReconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }

    reconnectAttemptsRef.current++;
    const delay = reconnectDelay * Math.pow(2, reconnectAttemptsRef.current - 1); // Exponential backoff

    console.log(`Scheduling reconnect attempt ${reconnectAttemptsRef.current} in ${delay}ms`);

    reconnectTimeoutRef.current = setTimeout(() => {
      connect();
    }, delay);
  }, [connect, reconnectDelay]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }

    setState(prev => ({
      ...prev,
      isConnected: false,
      isConnecting: false,
    }));

    reconnectAttemptsRef.current = 0;
  }, []);

  const send = useCallback((event: string, data?: any) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit(event, data);
      return true;
    }
    return false;
  }, []);

  const subscribe = useCallback((event: string, callback: (data: any) => void) => {
    if (socketRef.current) {
      socketRef.current.on(event, callback);

      // Return unsubscribe function
      return () => {
        if (socketRef.current) {
          socketRef.current.off(event, callback);
        }
      };
    }
    return () => {};
  }, []);

  const subscribeOnce = useCallback((event: string, callback: (data: any) => void) => {
    if (socketRef.current) {
      socketRef.current.once(event, callback);
    }
  }, []);

  // Auto-connect on mount
  useEffect(() => {
    if (autoConnect) {
      connect();
    }

    return () => {
      disconnect();
    };
  }, [autoConnect, connect, disconnect]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
    };
  }, []);

  return {
    socket: socketRef.current,
    isConnected: state.isConnected,
    isConnecting: state.isConnecting,
    error: state.error,
    lastMessage: state.lastMessage,
    connectionCount: state.connectionCount,
    connect,
    disconnect,
    send,
    subscribe,
    subscribeOnce,
  };
};

// Helper hook for file upload progress
export const useFileUploadProgress = (taskId?: string) => {
  const { socket, isConnected, subscribe, subscribeOnce } = useWebSocket();
  const [progress, setProgress] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!socket || !isConnected || !taskId) {
      return;
    }

    // Subscribe to progress updates
    const unsubscribeProgress = subscribe('upload_progress', (data) => {
      if (data.taskId === taskId) {
        setProgress(data);
        setError(null);
      }
    });

    const unsubscribeError = subscribe('upload_error', (data) => {
      if (data.taskId === taskId) {
        setError(data.error);
      }
    });

    const unsubscribeControlResult = subscribe('upload_control_result', (data) => {
      if (data.taskId === taskId) {
        console.log('Upload control result:', data);
      }
    });

    // Subscribe to the specific task
    socket.emit('subscribe_upload_progress', taskId);

    return () => {
      unsubscribeProgress();
      unsubscribeError();
      unsubscribeControlResult();

      // Unsubscribe from the specific task
      if (socket && isConnected) {
        socket.emit('unsubscribe_upload_progress', taskId);
      }
    };
  }, [socket, isConnected, taskId, subscribe]);

  const controlUpload = useCallback((action: 'pause' | 'resume' | 'cancel') => {
    if (socket && isConnected && taskId) {
      socket.emit('control_upload', { taskId, action });
    }
  }, [socket, isConnected, taskId]);

  const requestProgress = useCallback(() => {
    if (socket && isConnected && taskId) {
      socket.emit('request_upload_progress', taskId);
    }
  }, [socket, isConnected, taskId]);

  return {
    progress,
    error,
    controlUpload,
    requestProgress,
  };
};

// Helper hook for video processing progress
export const useVideoProcessingProgress = (taskId?: string) => {
  const { socket, isConnected, subscribe } = useWebSocket();
  const [progress, setProgress] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!socket || !isConnected || !taskId) {
      return;
    }

    const unsubscribeProgress = subscribe('video_progress', (data) => {
      if (data.taskId === taskId) {
        setProgress(data);
        setError(null);
      }
    });

    const unsubscribeError = subscribe('video_error', (data) => {
      if (data.taskId === taskId) {
        setError(data.error);
      }
    });

    const unsubscribeControlResult = subscribe('video_control_result', (data) => {
      if (data.taskId === taskId) {
        console.log('Video control result:', data);
      }
    });

    // Subscribe to the specific task
    socket.emit('subscribe_video_progress', taskId);

    return () => {
      unsubscribeProgress();
      unsubscribeError();
      unsubscribeControlResult();

      // Unsubscribe from the specific task
      if (socket && isConnected) {
        socket.emit('unsubscribe_video_progress', taskId);
      }
    };
  }, [socket, isConnected, taskId, subscribe]);

  const controlProcessing = useCallback((action: 'cancel') => {
    if (socket && isConnected && taskId) {
      socket.emit('control_video_processing', { taskId, action });
    }
  }, [socket, isConnected, taskId]);

  const requestProgress = useCallback(() => {
    if (socket && isConnected && taskId) {
      socket.emit('request_video_progress', taskId);
    }
  }, [socket, isConnected, taskId]);

  return {
    progress,
    error,
    controlProcessing,
    requestProgress,
  };
};