'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';
import {
  TrendingUp,
  TrendingDown,
  Clock,
  Target,
  BookOpen,
  Brain,
  MessageCircle,
  Volume2,
  Star,
  Calendar,
  Award,
  AlertTriangle,
  CheckCircle,
} from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar, PieChart, Pie, Cell } from 'recharts';
import { cn } from '@/lib/utils';

interface LearningDashboardProps {
  userId?: string;
  className?: string;
}

interface LearningMetrics {
  totalStudyTime: number;
  averageSessionLength: number;
  studyFrequency: number;
  conceptsReviewed: number;
  questionsAsked: number;
  documentsAnalyzed: number;
  flashcardsReviewed: number;
  averageAccuracy: number;
  retentionRate: number;
  learningVelocity: number;
  masteryLevel: number;
  studyConsistency: number;
  engagementScore: number;
  motivationLevel: number;
}

interface LearningInsight {
  type: 'strength' | 'weakness' | 'opportunity' | 'recommendation';
  title: string;
  description: string;
  confidence: number;
  impact: 'low' | 'medium' | 'high';
  actionable: boolean;
  suggestions: string[];
  timeframe: string;
}

interface LearningPath {
  id: string;
  title: string;
  description: string;
  estimatedDuration: number;
  difficulty: string;
  progress: number;
  nextSteps: string[];
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8'];

export function LearningDashboard({ userId, className }: LearningDashboardProps) {
  const [metrics, setMetrics] = useState<LearningMetrics | null>(null);
  const [insights, setInsights] = useState<LearningInsight[]>([]);
  const [learningPaths, setLearningPaths] = useState<LearningPath[]>([]);
  const [progressData, setProgressData] = useState<any[]>([]);
  const [categoryData, setCategoryData] = useState<any[]>([]);
  const [engagementData, setEngagementData] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, [userId]);

  const loadDashboardData = async () => {
    try {
      // Load learning report
      const endDate = new Date();
      const startDate = new Date();
      startDate.setDate(endDate.getDate() - 30); // Last 30 days

      const response = await fetch('/api/ai/learning-report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          startDate: startDate.toISOString(),
          endDate: endDate.toISOString(),
          type: 'monthly',
        }),
      });

      if (response.ok) {
        const data = await response.json();
        setMetrics(data.data.metrics);
        setInsights(data.data.insights);
        setLearningPaths(data.data.learningPaths);
        setProgressData(data.data.trends.progressOverTime);
        setCategoryData(
          Object.entries(data.data.trends.performanceByCategory).map(([category, value]) => ({
            name: category,
            value: value as number,
          }))
        );
        setEngagementData(data.data.trends.engagementPattern);
      }
    } catch (error) {
      console.error('Failed to load dashboard data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const getInsightIcon = (type: string) => {
    switch (type) {
      case 'strength':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'weakness':
        return <AlertTriangle className="h-4 w-4 text-red-500" />;
      case 'opportunity':
        return <Star className="h-4 w-4 text-yellow-500" />;
      case 'recommendation':
        return <TrendingUp className="h-4 w-4 text-blue-500" />;
      default:
        return <Brain className="h-4 w-4 text-gray-500" />;
    }
  };

  const getImpactColor = (impact: string) => {
    switch (impact) {
      case 'high':
        return 'bg-red-100 text-red-800 border-red-200';
      case 'medium':
        return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'low':
        return 'bg-green-100 text-green-800 border-green-200';
      default:
        return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const formatMinutes = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!metrics) {
    return (
      <div className="text-center text-muted-foreground py-8">
        <Brain className="h-12 w-12 mx-auto mb-4 opacity-50" />
        <p>暂无学习数据</p>
      </div>
    );
  }

  return (
    <div className={cn('space-y-6', className)}>
      {/* Key Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">总学习时间</p>
                <p className="text-2xl font-bold">{formatMinutes(metrics.totalStudyTime)}</p>
              </div>
              <Clock className="h-8 w-8 text-blue-500" />
            </div>
            <div className="mt-2">
              <Progress value={Math.min(100, (metrics.totalStudyTime / 1800) * 100)} className="h-2" />
              <p className="text-xs text-muted-foreground mt-1">
                目标: 30小时
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">知识掌握度</p>
                <p className="text-2xl font-bold">{metrics.masteryLevel}%</p>
              </div>
              <Target className="h-8 w-8 text-green-500" />
            </div>
            <div className="mt-2">
              <Progress value={metrics.masteryLevel} className="h-2" />
              <p className="text-xs text-muted-foreground mt-1">
                学习进度
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">知识保留率</p>
                <p className="text-2xl font-bold">{Math.round(metrics.retentionRate * 100)}%</p>
              </div>
              <Brain className="h-8 w-8 text-purple-500" />
            </div>
            <div className="mt-2">
              <Progress value={metrics.retentionRate * 100} className="h-2" />
              <p className="text-xs text-muted-foreground mt-1">
                记忆保持效果
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">学习参与度</p>
                <p className="text-2xl font-bold">{metrics.engagementScore}%</p>
              </div>
              <BookOpen className="h-8 w-8 text-orange-500" />
            </div>
            <div className="mt-2">
              <Progress value={metrics.engagementScore} className="h-2" />
              <p className="text-xs text-muted-foreground mt-1">
                活跃程度
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts and Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Progress Chart */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>学习进度趋势</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={progressData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tickFormatter={(value) => new Date(value).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })}
                />
                <YAxis />
                <Tooltip
                  labelFormatter={(value) => new Date(value).toLocaleDateString('zh-CN')}
                />
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke="#8884d8"
                  strokeWidth={2}
                  dot={{ fill: '#8884d8' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Learning Insights */}
        <Card>
          <CardHeader>
            <CardTitle>学习洞察</CardTitle>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-80">
              <div className="space-y-3">
                {insights.slice(0, 5).map((insight, index) => (
                  <div key={index} className="p-3 border rounded-lg">
                    <div className="flex items-start gap-2">
                      {getInsightIcon(insight.type)}
                      <div className="flex-1 min-w-0">
                        <h4 className="text-sm font-medium leading-none mb-1">
                          {insight.title}
                        </h4>
                        <p className="text-xs text-muted-foreground mb-2">
                          {insight.description}
                        </p>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="outline"
                            className={cn('text-xs', getImpactColor(insight.impact))}
                          >
                            {insight.impact}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            置信度: {insight.confidence}%
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      </div>

      {/* Category Performance and Engagement */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category Performance */}
        <Card>
          <CardHeader>
            <CardTitle>分类表现</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={categoryData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="value" fill="#8884d8" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Engagement Pattern */}
        <Card>
          <CardHeader>
            <CardTitle>学习模式</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">平均会话时长</span>
                <span className="font-medium">{formatMinutes(metrics.averageSessionLength)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">学习频率</span>
                <span className="font-medium">{metrics.studyFrequency} 天/周</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">学习速度</span>
                <span className="font-medium">{metrics.learningVelocity} 概念/周</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">学习一致性</span>
                <div className="flex items-center gap-2">
                  <Progress value={metrics.studyConsistency} className="w-20 h-2" />
                  <span className="font-medium text-sm">{metrics.studyConsistency}%</span>
                </div>
              </div>
            </div>

            <div className="mt-6">
              <h4 className="text-sm font-medium mb-3">内容分布</h4>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={[
                      { name: '对话', value: metrics.questionsAsked },
                      { name: '闪卡', value: metrics.flashcardsReviewed },
                      { name: '文档', value: metrics.documentsAnalyzed },
                      { name: '概念', value: metrics.conceptsReviewed },
                    ].filter(item => item.value > 0)}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="value"
                  >
                    {categoryData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Learning Paths */}
      <Card>
        <CardHeader>
          <CardTitle>推荐学习路径</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {learningPaths.map((path) => (
              <div key={path.id} className="border rounded-lg p-4">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="font-medium">{path.title}</h3>
                  <Badge variant="secondary">{path.difficulty}</Badge>
                </div>
                <p className="text-sm text-muted-foreground mb-3">
                  {path.description}
                </p>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>预计时长</span>
                    <span>{path.estimatedDuration} 天</span>
                  </div>
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span>进度</span>
                      <span>{path.progress}%</span>
                    </div>
                    <Progress value={path.progress} className="h-2" />
                  </div>
                </div>
                <Button className="w-full mt-3" size="sm">
                  开始学习
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}