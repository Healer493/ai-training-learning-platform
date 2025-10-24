import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { format } from 'date-fns';
import {
  Users,
  BookOpen,
  TrendingUp,
  DollarSign,
  Activity,
  Clock,
  AlertCircle,
  Download,
  RefreshCw,
  Calendar,
  Filter
} from 'lucide-react';
import { toast } from 'react-hot-toast';

import { AnalyticsChart, MetricCard, DataTable } from '@/components/analytics/Charts';
import { useAnalytics } from '@/hooks/useAnalytics';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Select';
import { Card } from '@/components/ui/Card';

interface DashboardData {
  summary: {
    totalUsers: number;
    activeUsers: number;
    totalCourses: number;
    publishedCourses: number;
    totalRevenue: number;
    onlineUsers: number;
  };
  userBehavior: any;
  coursePerformance: any;
  learningEffectiveness: any;
  aiUsage: any;
  financial: any;
  realtime: any;
  lastUpdated: Date;
}

const Dashboard: React.FC = () => {
  const router = useRouter();
  const [timeRange, setTimeRange] = useState('month');
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);

  const {
    getDashboardData,
    getRealtimeMetrics,
    exportData,
    isLoading
  } = useAnalytics();

  useEffect(() => {
    loadDashboardData();
  }, [timeRange]);

  useEffect(() => {
    if (!autoRefresh) return;

    const interval = setInterval(() => {
      loadDashboardData(true); // 静默刷新
    }, 30000); // 30秒自动刷新

    return () => clearInterval(interval);
  }, [autoRefresh, timeRange]);

  const loadDashboardData = async (silent = false) => {
    try {
      if (!silent) setLoading(true);

      const data = await getDashboardData({ timeRange });
      setDashboardData(data);
    } catch (error) {
      console.error('Failed to load dashboard data:', error);
      toast.error('加载仪表板数据失败');
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async (type: string, format: string) => {
    try {
      const result = await exportData({
        type,
        format,
        filter: { timeRange }
      });

      if (result.success) {
        toast.success(`${type} 数据导出成功`);
      }
    } catch (error) {
      toast.error('数据导出失败');
    }
  };

  const metricCards = [
    {
      title: '总用户数',
      value: dashboardData?.summary?.totalUsers || 0,
      change: {
        value: 12.5,
        trend: 'up' as const,
        period: '上月'
      },
      icon: Users,
      color: 'blue' as const,
      description: '平台注册用户总数'
    },
    {
      title: '活跃用户',
      value: dashboardData?.summary?.activeUsers || 0,
      change: {
        value: 8.2,
        trend: 'up' as const,
        period: '上周'
      },
      icon: Activity,
      color: 'green' as const,
      description: '30天内活跃用户'
    },
    {
      title: '课程总数',
      value: dashboardData?.summary?.totalCourses || 0,
      change: {
        value: 5.1,
        trend: 'up' as const,
        period: '上月'
      },
      icon: BookOpen,
      color: 'purple' as const,
      description: '平台上所有课程'
    },
    {
      title: '总收入',
      value: `¥${((dashboardData?.summary?.totalRevenue || 0) / 1000).toFixed(1)}K`,
      change: {
        value: 15.8,
        trend: 'up' as const,
        period: '上月'
      },
      icon: DollarSign,
      color: 'emerald' as const,
      description: '平台总收入'
    }
  ];

  const recentActivityColumns = [
    {
      key: 'user',
      title: '用户',
      render: (value: string) => (
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-gray-200 rounded-full flex items-center justify-center">
            <Users className="w-4 h-4 text-gray-500" />
          </div>
          <span className="text-sm font-medium">{value}</span>
        </div>
      )
    },
    {
      key: 'type',
      title: '活动类型',
      render: (value: string) => (
        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
          {value}
        </span>
      )
    },
    {
      key: 'description',
      title: '描述',
      render: (value: string) => (
        <span className="text-sm text-gray-600">{value}</span>
      )
    },
    {
      key: 'timestamp',
      title: '时间',
      render: (value: Date) => (
        <span className="text-sm text-gray-500">
          {format(new Date(value), 'HH:mm:ss')}
        </span>
      )
    }
  ];

  if (loading && !dashboardData) {
    return (
      <div className="min-h-screen bg-gray-50 p-6">
        <div className="max-w-7xl mx-auto">
          <div className="animate-pulse">
            <div className="h-8 bg-gray-200 rounded w-64 mb-8"></div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="h-32 bg-gray-200 rounded-lg"></div>
              ))}
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="h-80 bg-gray-200 rounded-lg"></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* 页面头部 */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">数据分析仪表板</h1>
              <p className="text-gray-600 mt-1">
                实时监控和分析平台学习数据
                {dashboardData?.lastUpdated && (
                  <span className="ml-2 text-xs">
                    (更新时间: {format(new Date(dashboardData.lastUpdated), 'HH:mm:ss')})
                  </span>
                )}
              </p>
            </div>

            <div className="flex items-center gap-4">
              {/* 时间范围选择 */}
              <Select
                value={timeRange}
                onChange={(value) => setTimeRange(value)}
                options={[
                  { value: 'today', label: '今天' },
                  { value: 'week', label: '本周' },
                  { value: 'month', label: '本月' },
                  { value: 'quarter', label: '本季度' },
                  { value: 'year', label: '本年' }
                ]}
                className="w-32"
              />

              {/* 自动刷新开关 */}
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="autoRefresh"
                  checked={autoRefresh}
                  onChange={(e) => setAutoRefresh(e.target.checked)}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor="autoRefresh" className="text-sm text-gray-600">
                  自动刷新
                </label>
              </div>

              {/* 刷新按钮 */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => loadDashboardData()}
                disabled={isLoading}
                className="flex items-center gap-2"
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                刷新
              </Button>

              {/* 导出菜单 */}
              <div className="relative group">
                <Button variant="outline" size="sm" className="flex items-center gap-2">
                  <Download className="w-4 h-4" />
                  导出
                </Button>
                <div className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10">
                  <div className="py-1">
                    <button
                      onClick={() => handleExport('userBehavior', 'excel')}
                      className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                    >
                      用户行为数据
                    </button>
                    <button
                      onClick={() => handleExport('coursePerformance', 'excel')}
                      className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                    >
                      课程表现数据
                    </button>
                    <button
                      onClick={() => handleExport('financial', 'excel')}
                      className="block w-full text-left px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                    >
                      财务数据
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto p-6">
        {/* 指标卡片 */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          {metricCards.map((card, index) => (
            <MetricCard
              key={index}
              {...card}
              loading={loading}
              onClick={() => {
                // 跳转到详细分析页面
                router.push(`/admin/analytics/${card.title === '总用户数' ? 'users' : 'courses'}`);
              }}
            />
          ))}
        </div>

        {/* 图表区域 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
          {/* 用户增长趋势 */}
          <AnalyticsChart
            type="line"
            title="用户增长趋势"
            subtitle="最近30天用户注册情况"
            data={dashboardData?.userBehavior?.userGrowth || []}
            xAxisKey="period"
            dataKey="count"
            height={300}
            curved
          />

          {/* 课程完成率分布 */}
          <AnalyticsChart
            type="pie"
            title="课程分类分布"
            subtitle="各分类课程数量统计"
            data={dashboardData?.coursePerformance?.courseCategories?.map((cat: any) => ({
              name: cat.category,
              value: cat.courseCount
            })) || []}
            height={300}
          />

          {/* 学习进度统计 */}
          <AnalyticsChart
            type="bar"
            title="学习进度分布"
            subtitle="用户学习进度统计"
            data={dashboardData?.learningEffectiveness?.masteryDistribution?.map((dist: any) => ({
              name: dist.level,
              value: dist.count
            })) || []}
            height={300}
          />

          {/* AI助手使用统计 */}
          <AnalyticsChart
            type="area"
            title="AI助手使用趋势"
            subtitle="最近7天AI对话统计"
            data={dashboardData?.aiUsage?.satisfactionMetrics?.map((metric: any) => ({
              name: `${metric.rating}星`,
              value: metric.count
            })) || []}
            height={300}
            curved
          />
        </div>

        {/* 实时监控和最近活动 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 实时监控 */}
          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">实时监控</h3>
              <Activity className="w-5 h-5 text-green-500 animate-pulse" />
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">在线用户</span>
                <span className="text-lg font-semibold text-gray-900">
                  {dashboardData?.realtime?.onlineUsers || 0}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">活跃会话</span>
                <span className="text-lg font-semibold text-gray-900">
                  {dashboardData?.realtime?.activeSessions || 0}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">当前考试人数</span>
                <span className="text-lg font-semibold text-gray-900">
                  {dashboardData?.realtime?.currentQuizTakers || 0}
                </span>
              </div>

              {/* 系统负载 */}
              <div className="pt-4 border-t border-gray-200">
                <h4 className="text-sm font-medium text-gray-900 mb-3">系统负载</h4>
                <div className="space-y-2">
                  <div>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="text-gray-600">CPU</span>
                      <span className="text-gray-900">
                        {dashboardData?.realtime?.systemLoad?.cpu.toFixed(1) || 0}%
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-blue-600 h-2 rounded-full"
                        style={{ width: `${dashboardData?.realtime?.systemLoad?.cpu || 0}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="text-gray-600">内存</span>
                      <span className="text-gray-900">
                        {dashboardData?.realtime?.systemLoad?.memory.toFixed(1) || 0}%
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-green-600 h-2 rounded-full"
                        style={{ width: `${dashboardData?.realtime?.systemLoad?.memory || 0}%` }}
                      />
                    </div>
                  </div>
                  <div>
                    <div className="flex items-center justify-between text-sm mb-1">
                      <span className="text-gray-600">磁盘</span>
                      <span className="text-gray-900">
                        {dashboardData?.realtime?.systemLoad?.disk.toFixed(1) || 0}%
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-2">
                      <div
                        className="bg-yellow-600 h-2 rounded-full"
                        style={{ width: `${dashboardData?.realtime?.systemLoad?.disk || 0}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </Card>

          {/* 最近活动 */}
          <Card className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">最近活动</h3>
              <Clock className="w-5 h-5 text-gray-400" />
            </div>

            <DataTable
              data={dashboardData?.realtime?.recentActivity || []}
              columns={recentActivityColumns}
              loading={loading}
              searchable={false}
              sortable={false}
              paginated={false}
              className="border-0 shadow-none"
            />
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;