import React, { useState } from 'react';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Area,
  AreaChart
} from 'recharts';
import {
  TrendingUp,
  Users,
  DollarSign,
  Clock,
  BookOpen,
  Star,
  Eye,
  Calendar,
  Download,
  Award,
  BarChart3,
  PieChart as PieChartIcon,
  Activity,
  Target,
  Filter,
  ChevronDown
} from 'lucide-react';
import { Course, CourseStats, InstructorDashboard, StudentDashboard } from '@/types/course';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/utils';

interface CourseAnalyticsProps {
  course?: Course;
  stats?: CourseStats;
  instructorDashboard?: InstructorDashboard;
  studentDashboard?: StudentDashboard;
  mode?: 'instructor' | 'admin' | 'student';
  timeRange?: '7d' | '30d' | '90d' | '1y';
  onTimeRangeChange?: (range: '7d' | '30d' | '90d' | '1y') => void;
  className?: string;
}

export const CourseAnalytics: React.FC<CourseAnalyticsProps> = ({
  course,
  stats,
  instructorDashboard,
  studentDashboard,
  mode = 'instructor',
  timeRange = '30d',
  onTimeRangeChange,
  className,
}) => {
  const [selectedChart, setSelectedChart] = useState<'overview' | 'revenue' | 'engagement' | 'completion'>('overview');

  const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899'];

  const formatNumber = (num: number) => {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + 'M';
    }
    if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
  };

  const formatCurrency = (amount: number) => {
    return '¥' + amount.toLocaleString();
  };

  const formatPercent = (value: number) => {
    return value.toFixed(1) + '%';
  };

  const getTimeRangeLabel = () => {
    const labels = {
      '7d': '7天',
      '30d': '30天',
      '90d': '90天',
      '1y': '1年'
    };
    return labels[timeRange];
  };

  const renderInstructorOverview = () => {
    if (!instructorDashboard) return null;

    const { stats, revenueChart, popularCourses } = instructorDashboard;

    return (
      <div className="space-y-6">
        {/* 关键指标卡片 */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-100 rounded-lg">
                <BookOpen className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">总课程数</p>
                <p className="text-2xl font-bold text-gray-900">{stats.totalCourses}</p>
                <p className="text-xs text-green-600">已发布 {stats.publishedCourses}</p>
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-green-100 rounded-lg">
                <Users className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">总学生数</p>
                <p className="text-2xl font-bold text-gray-900">{formatNumber(stats.totalStudents)}</p>
                <p className="text-xs text-blue-600">活跃增长中</p>
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-yellow-100 rounded-lg">
                <DollarSign className="w-6 h-6 text-yellow-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">总收入</p>
                <p className="text-2xl font-bold text-gray-900">{formatCurrency(stats.totalRevenue)}</p>
                <p className="text-xs text-green-600">持续增长</p>
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-purple-100 rounded-lg">
                <Star className="w-6 h-6 text-purple-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">平均评分</p>
                <p className="text-2xl font-bold text-gray-900">{stats.averageRating.toFixed(1)}</p>
                <p className="text-xs text-purple-600">口碑优秀</p>
              </div>
            </div>
          </Card>
        </div>

        {/* 收入趋势图表 */}
        <Card className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-semibold text-gray-900">收入趋势</h3>
            <div className="flex items-center gap-2">
              <Button
                variant={timeRange === '7d' ? 'default' : 'outline'}
                size="sm"
                onClick={() => onTimeRangeChange?.('7d')}
              >
                7天
              </Button>
              <Button
                variant={timeRange === '30d' ? 'default' : 'outline'}
                size="sm"
                onClick={() => onTimeRangeChange?.('30d')}
              >
                30天
              </Button>
              <Button
                variant={timeRange === '90d' ? 'default' : 'outline'}
                size="sm"
                onClick={() => onTimeRangeChange?.('90d')}
              >
                90天
              </Button>
              <Button
                variant={timeRange === '1y' ? 'default' : 'outline'}
                size="sm"
                onClick={() => onTimeRangeChange?.('1y')}
              >
                1年
              </Button>
            </div>
          </div>

          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={revenueChart}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip
                formatter={(value: any, name: string) => [
                  name === 'revenue' ? formatCurrency(value) : value,
                  name === 'revenue' ? '收入' : '报名数'
                ]}
              />
              <Legend />
              <Area
                type="monotone"
                dataKey="revenue"
                stroke="#3B82F6"
                fill="#3B82F6"
                fillOpacity={0.3}
                name="收入"
              />
              <Line
                type="monotone"
                dataKey="enrollments"
                stroke="#10B981"
                strokeWidth={2}
                name="报名数"
              />
            </AreaChart>
          </ResponsiveContainer>
        </Card>

        {/* 热门课程 */}
        <Card className="p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-6">热门课程</h3>
          <div className="space-y-4">
            {popularCourses.map((course, index) => (
              <div key={course.id} className="flex items-center gap-4 p-4 bg-gray-50 rounded-lg">
                <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                  <span className="text-sm font-medium text-blue-600">#{index + 1}</span>
                </div>
                <div className="flex-1">
                  <h4 className="font-medium text-gray-900">{course.title}</h4>
                  <div className="flex items-center gap-4 mt-1 text-sm text-gray-500">
                    <span>{course.totalStudents} 学生</span>
                    <span>{course.rating.toFixed(1)} 评分</span>
                    <span>¥{course.price}</span>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-medium text-gray-900">
                    ¥{(course.totalStudents * course.price).toLocaleString()}
                  </p>
                  <p className="text-xs text-gray-500">预计收入</p>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  };

  const renderStudentAnalytics = () => {
    if (!studentDashboard) return null;

    const { enrolledCourses, inProgressCourses, completedCourses, learningStats, achievements } = studentDashboard;

    const learningData = [
      { name: '已完成', value: completedCourses.length, color: '#10B981' },
      { name: '学习中', value: inProgressCourses.length, color: '#3B82F6' },
      { name: '未开始', value: enrolledCourses.length - inProgressCourses.length - completedCourses.length, color: '#F59E0B' },
    ];

    const weeklyData = [
      { day: '周一', hours: 2.5 },
      { day: '周二', hours: 1.8 },
      { day: '周三', hours: 3.2 },
      { day: '周四', hours: 0 },
      { day: '周五', hours: 1.5 },
      { day: '周六', hours: 4.1 },
      { day: '周日', hours: 3.8 },
    ];

    return (
      <div className="space-y-6">
        {/* 学习统计卡片 */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-100 rounded-lg">
                <Clock className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">总学习时长</p>
                <p className="text-2xl font-bold text-gray-900">{learningStats.totalHours}h</p>
                <p className="text-xs text-green-600">本周增加 2.5h</p>
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-green-100 rounded-lg">
                <BookOpen className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">完成课时</p>
                <p className="text-2xl font-bold text-gray-900">{learningStats.completedLessons}</p>
                <p className="text-xs text-blue-600">持续学习中</p>
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-yellow-100 rounded-lg">
                <Award className="w-6 h-6 text-yellow-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">获得证书</p>
                <p className="text-2xl font-bold text-gray-900">{learningStats.certificates}</p>
                <p className="text-xs text-purple-600">成就解锁</p>
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-purple-100 rounded-lg">
                <Activity className="w-6 h-6 text-purple-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">连续学习</p>
                <p className="text-2xl font-bold text-gray-900">{learningStats.streak}天</p>
                <p className="text-xs text-orange-600">保持记录</p>
              </div>
            </div>
          </Card>
        </div>

        {/* 学习分布和周统计 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-6">课程状态分布</h3>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={learningData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={(entry) => `${entry.name}: ${entry.value}`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {learningData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </Card>

          <Card className="p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-6">本周学习时长</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={weeklyData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="day" />
                <YAxis />
                <Tooltip formatter={(value: any) => [`${value}小时`, '学习时长']} />
                <Bar dataKey="hours" fill="#3B82F6" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>

        {/* 成就徽章 */}
        <Card className="p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-6">我的成就</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {achievements.map((achievement, index) => (
              <div key={achievement.id} className="text-center">
                <div className="w-16 h-16 mx-auto mb-2 bg-gradient-to-br from-yellow-400 to-orange-500 rounded-full flex items-center justify-center">
                  <span className="text-2xl">{achievement.icon}</span>
                </div>
                <p className="text-sm font-medium text-gray-900">{achievement.name}</p>
                <p className="text-xs text-gray-500 mt-1">
                  {format(new Date(achievement.earnedAt), 'MM/dd')}
                </p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  };

  const renderCourseAnalytics = () => {
    if (!course || !stats) return null;

    const enrollmentData = [
      { month: '1月', enrollments: 120 },
      { month: '2月', enrollments: 145 },
      { month: '3月', enrollments: 189 },
      { month: '4月', enrollments: 167 },
      { month: '5月', enrollments: 201 },
      { month: '6月', enrollments: 234 },
    ];

    const completionData = [
      { stage: '已报名', count: course.totalStudents, color: '#3B82F6' },
      { stage: '学习中', count: Math.floor(course.totalStudents * 0.7), color: '#F59E0B' },
      { stage: '已完成', count: Math.floor(course.totalStudents * 0.4), color: '#10B981' },
    ];

    const ratingData = [
      { rating: '5星', count: 150 },
      { rating: '4星', count: 89 },
      { rating: '3星', count: 34 },
      { rating: '2星', count: 12 },
      { rating: '1星', count: 5 },
    ];

    return (
      <div className="space-y-6">
        {/* 课程关键指标 */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-blue-100 rounded-lg">
                <Users className="w-6 h-6 text-blue-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">总学生数</p>
                <p className="text-2xl font-bold text-gray-900">{formatNumber(course.totalStudents)}</p>
                <p className="text-xs text-green-600">+12% 本月</p>
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-green-100 rounded-lg">
                <Target className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">完成率</p>
                <p className="text-2xl font-bold text-gray-900">{formatPercent(stats.completionRate)}</p>
                <p className="text-xs text-blue-600">高于平均水平</p>
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-yellow-100 rounded-lg">
                <Star className="w-6 h-6 text-yellow-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">平均评分</p>
                <p className="text-2xl font-bold text-gray-900">{course.rating.toFixed(1)}</p>
                <p className="text-xs text-purple-600">{course.reviewCount} 条评价</p>
              </div>
            </div>
          </Card>

          <Card className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 bg-purple-100 rounded-lg">
                <DollarSign className="w-6 h-6 text-purple-600" />
              </div>
              <div>
                <p className="text-sm text-gray-600">预计收入</p>
                <p className="text-2xl font-bold text-gray-900">
                  {formatCurrency(course.totalStudents * course.price)}
                </p>
                <p className="text-xs text-green-600">持续增长</p>
              </div>
            </div>
          </Card>
        </div>

        {/* 图表选择标签 */}
        <div className="flex space-x-1 bg-gray-100 p-1 rounded-lg">
          {[
            { id: 'overview', label: '报名趋势', icon: TrendingUp },
            { id: 'completion', label: '完成情况', icon: Target },
            { id: 'engagement', label: '学员参与', icon: Activity },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setSelectedChart(tab.id as any)}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors",
                selectedChart === tab.id
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-600 hover:text-gray-900"
              )}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* 图表内容 */}
        <Card className="p-6">
          {selectedChart === 'overview' && (
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-6">报名趋势</h3>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={enrollmentData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip formatter={(value: any) => [`${value}人`, '报名数']} />
                  <Line
                    type="monotone"
                    dataKey="enrollments"
                    stroke="#3B82F6"
                    strokeWidth={2}
                    dot={{ fill: '#3B82F6' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {selectedChart === 'completion' && (
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-6">学习完成情况</h3>
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie
                    data={completionData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={(entry) => `${entry.stage}: ${entry.count}人`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="count"
                  >
                    {completionData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}

          {selectedChart === 'engagement' && (
            <div>
              <h3 className="text-lg font-semibold text-gray-900 mb-6">评分分布</h3>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={ratingData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="rating" />
                  <YAxis />
                  <Tooltip formatter={(value: any) => [`${value}人`, '评价数']} />
                  <Bar dataKey="count" fill="#F59E0B" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>
    );
  };

  return (
    <div className={cn("space-y-6", className)}>
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-900">
          {mode === 'student' ? '学习分析' :
           mode === 'admin' ? '课程分析' : '教学数据'}
        </h2>

        {onTimeRangeChange && (
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-gray-500" />
            <Select
              value={timeRange}
              onChange={onTimeRangeChange}
              options={[
                { value: '7d', label: '7天' },
                { value: '30d', label: '30天' },
                { value: '90d', label: '90天' },
                { value: '1y', label: '1年' },
              ]}
            />
          </div>
        )}
      </div>

      {mode === 'student' && renderStudentAnalytics()}
      {mode === 'instructor' && renderInstructorOverview()}
      {mode === 'admin' && renderCourseAnalytics()}
    </div>
  );
};