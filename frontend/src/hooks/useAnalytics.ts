import { useState, useEffect, useCallback } from 'react';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import { toast } from 'react-hot-toast';
import axios from 'axios';

// API 基础配置
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

export interface AnalyticsFilter {
  startDate?: Date;
  endDate?: Date;
  userId?: string;
  courseId?: string;
  roleId?: string;
  timeRange?: 'today' | 'week' | 'month' | 'quarter' | 'year';
}

export interface UserBehaviorMetrics {
  totalUsers: number;
  activeUsers: number;
  newUsers: number;
  averageSessionTime: number;
  retentionRate: number;
  userGrowth: Array<{ period: string; count: number }>;
  userDistribution: Array<{ role: string; count: number; percentage: number }>;
}

export interface CoursePerformanceMetrics {
  totalCourses: number;
  publishedCourses: number;
  averageEnrollment: number;
  averageCompletion: number;
  averageRating: number;
  topCourses: Array<{
    id: string;
    title: string;
    enrollmentCount: number;
    completionRate: number;
    averageRating: number;
  }>;
  courseCategories: Array<{
    category: string;
    courseCount: number;
    totalEnrollments: number;
    averageCompletion: number;
  }>;
}

export interface LearningEffectivenessMetrics {
  totalProgressRecords: number;
  averageCompletionRate: number;
  averageLearningTime: number;
  masteryDistribution: Array<{
    level: string;
    count: number;
    percentage: number;
  }>;
  skillImprovement: Array<{
    skill: string;
    improvementScore: number;
    userCount: number;
  }>;
}

export interface AIUsageMetrics {
  totalConversations: number;
  averageResponseTime: number;
  totalTokensUsed: number;
  averageRating: number;
  questionTypeDistribution: Array<{
    type: string;
    count: number;
    percentage: number;
  }>;
  satisfactionMetrics: Array<{
    rating: number;
    count: number;
    percentage: number;
  }>;
}

export interface FinancialMetrics {
  totalRevenue: number;
  revenueGrowth: number;
  averageTransactionValue: number;
  transactionCount: number;
  revenueByCourse: Array<{
    courseId: string;
    courseName: string;
    revenue: number;
    enrollmentCount: number;
  }>;
  revenueTrends: Array<{
    period: string;
    revenue: number;
    transactions: number;
  }>;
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
  recentActivity: Array<{
    type: string;
    user: string;
    description: string;
    timestamp: Date;
  }>;
}

export interface DashboardData {
  summary: {
    totalUsers: number;
    activeUsers: number;
    totalCourses: number;
    publishedCourses: number;
    totalRevenue: number;
    onlineUsers: number;
  };
  userBehavior: UserBehaviorMetrics;
  coursePerformance: CoursePerformanceMetrics;
  learningEffectiveness: LearningEffectivenessMetrics;
  aiUsage: AIUsageMetrics;
  financial: FinancialMetrics;
  realtime: RealtimeMetrics;
  lastUpdated: Date;
}

// API 客户端
const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

// 请求拦截器
apiClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('auth_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// 响应拦截器
apiClient.interceptors.response.use(
  (response) => {
    return response.data;
  },
  (error) => {
    if (error.response?.status === 401) {
      // 清除认证信息并跳转到登录页
      localStorage.removeItem('auth_token');
      window.location.href = '/login';
    }

    const message = error.response?.data?.message || '请求失败';
    toast.error(message);
    return Promise.reject(error);
  }
);

// 自定义 Hook
export const useAnalytics = () => {
  const queryClient = useQueryClient();

  // 用户行为分析
  const useUserBehaviorMetrics = (filter: AnalyticsFilter = {}) => {
    return useQuery(
      ['userBehaviorMetrics', filter],
      async () => {
        const params = new URLSearchParams();
        if (filter.startDate) params.append('startDate', filter.startDate.toISOString());
        if (filter.endDate) params.append('endDate', filter.endDate.toISOString());
        if (filter.userId) params.append('userId', filter.userId);
        if (filter.roleId) params.append('roleId', filter.roleId);
        if (filter.timeRange) params.append('timeRange', filter.timeRange);

        const response = await apiClient.get(`/analytics/users/behavior?${params}`);
        return response.data;
      },
      {
        staleTime: 10 * 60 * 1000, // 10分钟缓存
        refetchInterval: 5 * 60 * 1000, // 5分钟自动刷新
      }
    );
  };

  // 课程表现分析
  const useCoursePerformanceMetrics = (filter: AnalyticsFilter = {}) => {
    return useQuery(
      ['coursePerformanceMetrics', filter],
      async () => {
        const params = new URLSearchParams();
        if (filter.startDate) params.append('startDate', filter.startDate.toISOString());
        if (filter.endDate) params.append('endDate', filter.endDate.toISOString());
        if (filter.courseId) params.append('courseId', filter.courseId);
        if (filter.timeRange) params.append('timeRange', filter.timeRange);

        const response = await apiClient.get(`/analytics/courses/performance?${params}`);
        return response.data;
      },
      {
        staleTime: 15 * 60 * 1000, // 15分钟缓存
      }
    );
  };

  // 学习效果评估
  const useLearningEffectivenessMetrics = (filter: AnalyticsFilter = {}) => {
    return useQuery(
      ['learningEffectivenessMetrics', filter],
      async () => {
        const params = new URLSearchParams();
        if (filter.startDate) params.append('startDate', filter.startDate.toISOString());
        if (filter.endDate) params.append('endDate', filter.endDate.toISOString());
        if (filter.userId) params.append('userId', filter.userId);
        if (filter.courseId) params.append('courseId', filter.courseId);
        if (filter.timeRange) params.append('timeRange', filter.timeRange);

        const response = await apiClient.get(`/analytics/learning/effectiveness?${params}`);
        return response.data;
      },
      {
        staleTime: 20 * 60 * 1000, // 20分钟缓存
      }
    );
  };

  // AI助手使用统计
  const useAIUsageMetrics = (filter: AnalyticsFilter = {}) => {
    return useQuery(
      ['aiUsageMetrics', filter],
      async () => {
        const params = new URLSearchParams();
        if (filter.startDate) params.append('startDate', filter.startDate.toISOString());
        if (filter.endDate) params.append('endDate', filter.endDate.toISOString());
        if (filter.userId) params.append('userId', filter.userId);
        if (filter.timeRange) params.append('timeRange', filter.timeRange);

        const response = await apiClient.get(`/analytics/ai/usage?${params}`);
        return response.data;
      },
      {
        staleTime: 10 * 60 * 1000, // 10分钟缓存
      }
    );
  };

  // 财务指标分析
  const useFinancialMetrics = (filter: AnalyticsFilter = {}) => {
    return useQuery(
      ['financialMetrics', filter],
      async () => {
        const params = new URLSearchParams();
        if (filter.startDate) params.append('startDate', filter.startDate.toISOString());
        if (filter.endDate) params.append('endDate', filter.endDate.toISOString());
        if (filter.courseId) params.append('courseId', filter.courseId);
        if (filter.timeRange) params.append('timeRange', filter.timeRange);

        const response = await apiClient.get(`/analytics/financial/metrics?${params}`);
        return response.data;
      },
      {
        staleTime: 30 * 60 * 1000, // 30分钟缓存
      }
    );
  };

  // 实时指标（SSE）
  const useRealtimeMetrics = () => {
    const [data, setData] = useState<RealtimeMetrics | null>(null);
    const [isConnected, setIsConnected] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
      const eventSource = new EventSource(`${API_BASE_URL}/analytics/realtime/metrics`, {
        withCredentials: true
      });

      eventSource.onopen = () => {
        setIsConnected(true);
        setError(null);
      };

      eventSource.onmessage = (event) => {
        try {
          const newData = JSON.parse(event.data);
          setData(newData);
        } catch (err) {
          console.error('Error parsing SSE data:', err);
        }
      };

      eventSource.onerror = () => {
        setIsConnected(false);
        setError('连接失败');
        eventSource.close();
      };

      return () => {
        eventSource.close();
      };
    }, []);

    return { data, isConnected, error };
  };

  // 仪表板数据
  const getDashboardData = useCallback(async (filter: AnalyticsFilter = {}): Promise<DashboardData> => {
    const params = new URLSearchParams();
    if (filter.startDate) params.append('startDate', filter.startDate.toISOString());
    if (filter.endDate) params.append('endDate', filter.endDate.toISOString());
    if (filter.timeRange) params.append('timeRange', filter.timeRange);

    const response = await apiClient.get(`/analytics/dashboard?${params}`);
    return response.data;
  }, []);

  // 数据导出
  const exportDataMutation = useMutation(
    async (params: {
      type: string;
      format: string;
      filter: AnalyticsFilter;
    }) => {
      const response = await apiClient.post('/analytics/export', params, {
        responseType: 'blob'
      });

      // 创建下载链接
      const url = window.URL.createObjectURL(new Blob([response]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `${params.type}_${params.format}.${params.format}`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);

      return response;
    },
    {
      onSuccess: () => {
        toast.success('数据导出成功');
      },
      onError: (error: any) => {
        toast.error(error.response?.data?.message || '导出失败');
      }
    }
  );

  // 缓存管理
  const clearCacheMutation = useMutation(
    async () => {
      const response = await apiClient.post('/analytics/cache/clear');
      return response.data;
    },
    {
      onSuccess: () => {
        // 清除所有相关查询缓存
        queryClient.invalidateQueries(['userBehaviorMetrics']);
        queryClient.invalidateQueries(['coursePerformanceMetrics']);
        queryClient.invalidateQueries(['learningEffectivenessMetrics']);
        queryClient.invalidateQueries(['aiUsageMetrics']);
        queryClient.invalidateQueries(['financialMetrics']);
        toast.success('缓存已清除');
      },
      onError: (error: any) => {
        toast.error(error.response?.data?.message || '清除缓存失败');
      }
    }
  );

  const getCacheStats = useCallback(async () => {
    const response = await apiClient.get('/analytics/cache/stats');
    return response.data;
  }, []);

  return {
    // 查询 hooks
    useUserBehaviorMetrics,
    useCoursePerformanceMetrics,
    useLearningEffectivenessMetrics,
    useAIUsageMetrics,
    useFinancialMetrics,
    useRealtimeMetrics,

    // 直接方法
    getDashboardData,

    // 变更操作
    exportData: exportDataMutation.mutateAsync,
    clearCache: clearCacheMutation.mutateAsync,
    getCacheStats,

    // 加载状态
    isLoading: {
      export: exportDataMutation.isLoading,
      clearCache: clearCacheMutation.isLoading
    }
  };
};

export default useAnalytics;