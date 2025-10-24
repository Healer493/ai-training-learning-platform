'use client';

import React, { useState, useEffect } from 'react';
import { ChatInterface } from '@/components/ai/ChatInterface';
import { LearningDashboard } from '@/components/ai/LearningDashboard';
import { FlashcardLearning } from '@/components/ai/FlashcardLearning';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import {
  Brain,
  MessageCircle,
  BookOpen,
  TrendingUp,
  Volume2,
  Sparkles,
  Target,
  Clock,
  Award,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export default function AIPage() {
  const [activeTab, setActiveTab] = useState('chat');
  const [conversationId, setConversationId] = useState<string | undefined>();
  const [quickStats, setQuickStats] = useState({
    totalMessages: 0,
    studyTime: 0,
    flashcardsDue: 0,
    accuracy: 0,
  });

  useEffect(() => {
    loadQuickStats();
  }, []);

  const loadQuickStats = async () => {
    try {
      const response = await fetch('/api/ai/stats');
      if (response.ok) {
        const data = await response.json();
        setQuickStats({
          totalMessages: data.data.conversations.totalMessages,
          studyTime: data.data.flashcards.totalReviews * 2, // Estimate
          flashcardsDue: data.data.flashcards.dueToday,
          accuracy: data.data.flashcards.averageAccuracy,
        });
      }
    } catch (error) {
      console.error('Failed to load quick stats:', error);
    }
  };

  const features = [
    {
      id: 'chat',
      title: 'AI对话助手',
      description: '智能问答，课程内容辅导',
      icon: MessageCircle,
      color: 'text-blue-500',
      bgColor: 'bg-blue-50',
    },
    {
      id: 'dashboard',
      title: '学习分析',
      description: '进度跟踪，个性化建议',
      icon: TrendingUp,
      color: 'text-green-500',
      bgColor: 'bg-green-50',
    },
    {
      id: 'flashcards',
      title: '智能闪卡',
      description: '间隔重复，高效记忆',
      icon: BookOpen,
      color: 'text-purple-500',
      bgColor: 'bg-purple-50',
    },
  ];

  return (
    <div className="container mx-auto py-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">AI学习助手</h1>
          <p className="text-muted-foreground">
            智能化的学习体验，助您高效掌握知识
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="flex items-center gap-1">
            <Sparkles className="h-3 w-3" />
            Beta
          </Badge>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">总对话数</p>
                <p className="text-2xl font-bold">{quickStats.totalMessages}</p>
              </div>
              <MessageCircle className="h-8 w-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">学习时长</p>
                <p className="text-2xl font-bold">{Math.round(quickStats.studyTime / 60)}h</p>
              </div>
              <Clock className="h-8 w-8 text-orange-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">待复习闪卡</p>
                <p className="text-2xl font-bold">{quickStats.flashcardsDue}</p>
              </div>
              <BookOpen className="h-8 w-8 text-purple-500" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">平均准确率</p>
                <p className="text-2xl font-bold">{quickStats.accuracy}%</p>
              </div>
              <Target className="h-8 w-8 text-green-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Content */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-3">
          {features.map((feature) => (
            <TabsTrigger
              key={feature.id}
              value={feature.id}
              className="flex items-center gap-2"
            >
              <feature.icon className="h-4 w-4" />
              {feature.title}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="chat" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Main Chat Interface */}
            <div className="lg:col-span-3">
              <ChatInterface
                conversationId={conversationId}
                onConversationChange={setConversationId}
                className="h-[600px]"
              />
            </div>

            {/* Sidebar */}
            <div className="space-y-4">
              {/* Quick Actions */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">快速操作</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Button
                    variant="outline"
                    className="w-full justify-start"
                    onClick={() => setActiveTab('flashcards')}
                  >
                    <BookOpen className="h-4 w-4 mr-2" />
                    复习闪卡 ({quickStats.flashcardsDue})
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full justify-start"
                    onClick={() => setActiveTab('dashboard')}
                  >
                    <TrendingUp className="h-4 w-4 mr-2" />
                    查看学习报告
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full justify-start"
                  >
                    <Volume2 className="h-4 w-4 mr-2" />
                    语音设置
                  </Button>
                </CardContent>
              </Card>

              {/* Recent Topics */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">最近话题</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <div className="p-2 rounded bg-muted text-sm">
                      机器学习基础概念
                    </div>
                    <div className="p-2 rounded bg-muted text-sm">
                      Python编程语法
                    </div>
                    <div className="p-2 rounded bg-muted text-sm">
                      数据结构算法
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* AI Capabilities */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">AI能力</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2 text-sm">
                      <Zap className="h-3 w-3 text-yellow-500" />
                      <span>智能问答</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <Brain className="h-3 w-3 text-blue-500" />
                      <span>内容总结</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <BookOpen className="h-3 w-3 text-purple-500" />
                      <span>生成闪卡</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <Target className="h-3 w-3 text-green-500" />
                      <span>学习推荐</span>
                    </div>
                    <div className="flex items-center gap-2 text-sm">
                      <Volume2 className="h-3 w-3 text-orange-500" />
                      <span>语音交互</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="dashboard" className="space-y-6">
          <LearningDashboard />
        </TabsContent>

        <TabsContent value="flashcards" className="space-y-6">
          <FlashcardLearning />
        </TabsContent>
      </Tabs>
    </div>
  );
}