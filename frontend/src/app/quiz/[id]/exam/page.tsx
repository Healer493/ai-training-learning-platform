'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Quiz, QuizAttempt } from '@/types/quiz';
import { ExamInterface } from '@/components/quiz/ExamInterface';
import { quizApi } from '@/lib/api';
import { useAuth } from '@/hooks/useProtectedRoute';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { AlertTriangle, Clock, BookOpen } from 'lucide-react';

export default function ExamPage() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useParams();
  const quizId = params.id as string;

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [attempt, setAttempt] = useState<QuizAttempt | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [examStarted, setExamStarted] = useState(false);
  const [warnings, setWarnings] = useState<any[]>([]);

  useEffect(() => {
    if (!user || !quizId) return;

    loadQuiz();
  }, [user, quizId]);

  const loadQuiz = async () => {
    try {
      setLoading(true);
      setError(null);

      // 获取测验信息
      const quizData = await quizApi.getQuizById(quizId);

      if (quizData.status !== 'PUBLISHED') {
        setError('该测验尚未发布');
        return;
      }

      // 检查是否有访问权限
      if (quizData.courseId) {
        // 检查是否注册了相关课程
        // 这里可以添加权限检查逻辑
      }

      setQuiz(quizData);
    } catch (err) {
      console.error('加载测验失败:', err);
      setError(err instanceof Error ? err.message : '加载测验失败');
    } finally {
      setLoading(false);
    }
  };

  const startExam = async () => {
    if (!quiz) return;

    try {
      setLoading(true);

      // 开始考试
      const attemptData = await quizApi.startQuiz(quiz.id);
      setAttempt(attemptData);
      setExamStarted(true);

      // 记录考试开始事件
      await quizApi.logMonitoringEvent(attemptData.id, {
        eventType: 'EXAM_START',
        eventDescription: '学生开始考试',
        eventData: {
          startTime: attemptData.startedAt,
          timeLimit: attemptData.quiz?.timeLimitMinutes,
        },
      });
    } catch (err) {
      console.error('开始考试失败:', err);
      setError(err instanceof Error ? err.message : '开始考试失败');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (answers: Record<string, string | string[]>) => {
    if (!quiz || !attempt) return;

    try {
      setLoading(true);

      // 提交答案
      const result = await quizApi.submitQuiz(quiz.id, {
        answers: Object.entries(answers).map(([questionId, answer]) => ({
          questionId,
          answerText: Array.isArray(answer) ? answer.join(',') : answer,
        })),
      });

      // 跳转到结果页面
      router.push(`/quiz/${quizId}/results/${attempt.id}`);
    } catch (err) {
      console.error('提交考试失败:', err);
      setError(err instanceof Error ? err.message : '提交考试失败');
      setLoading(false);
    }
  };

  const handleWarning = (warning: any) => {
    setWarnings(prev => [...prev, { ...warning, timestamp: new Date() }]);

    // 记录警告到服务器
    if (attempt) {
      quizApi.logMonitoringEvent(attempt.id, warning).catch(console.error);
    }
  };

  // 显示加载状态
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">正在加载...</p>
        </div>
      </div>
    );
  }

  // 显示错误状态
  if (error) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Card className="max-w-md w-full mx-4">
          <CardContent className="pt-6">
            <div className="text-center">
              <AlertTriangle className="h-12 w-12 text-red-500 mx-auto mb-4" />
              <h2 className="text-lg font-semibold text-gray-900 mb-2">出现错误</h2>
              <p className="text-gray-600 mb-4">{error}</p>
              <Button onClick={() => router.back()}>返回</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // 考试界面
  if (examStarted && attempt) {
    return (
      <ExamInterface
        quiz={quiz!}
        attempt={attempt}
        onSubmit={handleSubmit}
        onWarning={handleWarning}
      />
    );
  }

  // 考试前确认页面
  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl text-center">{quiz?.title}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* 考试信息 */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-blue-50 p-4 rounded-lg">
                <div className="flex items-center space-x-2 text-blue-600 mb-2">
                  <BookOpen className="h-5 w-5" />
                  <span className="font-medium">题目数量</span>
                </div>
                <p className="text-2xl font-bold text-blue-900">
                  {quiz?.questions?.length || 0} 题
                </p>
              </div>

              <div className="bg-green-50 p-4 rounded-lg">
                <div className="flex items-center space-x-2 text-green-600 mb-2">
                  <Clock className="h-5 w-5" />
                  <span className="font-medium">考试时长</span>
                </div>
                <p className="text-2xl font-bold text-green-900">
                  {quiz?.timeLimitMinutes || 60} 分钟
                </p>
              </div>

              <div className="bg-orange-50 p-4 rounded-lg">
                <div className="flex items-center space-x-2 text-orange-600 mb-2">
                  <AlertTriangle className="h-5 w-5" />
                  <span className="font-medium">及格分数</span>
                </div>
                <p className="text-2xl font-bold text-orange-900">
                  {quiz?.passingScore || 60} 分
                </p>
              </div>
            </div>

            {/* 考试说明 */}
            <div className="bg-gray-50 p-6 rounded-lg">
              <h3 className="text-lg font-semibold mb-4">考试说明</h3>
              <ul className="space-y-2 text-gray-600">
                <li className="flex items-start">
                  <span className="text-blue-500 mr-2">•</span>
                  考试开始后将自动进入全屏模式，请勿退出全屏
                </li>
                <li className="flex items-start">
                  <span className="text-blue-500 mr-2">•</span>
                  禁止复制、粘贴、右键菜单等操作
                </li>
                <li className="flex items-start">
                  <span className="text-blue-500 mr-2">•</span>
                  系统会自动保存您的答题进度
                </li>
                <li className="flex items-start">
                  <span className="text-blue-500 mr-2">•</span>
                  倒计时结束后将自动提交试卷
                </li>
                <li className="flex items-start">
                  <span className="text-blue-500 mr-2">•</span>
                  异常行为将被记录并可能影响考试成绩
                </li>
              </ul>
            </div>

            {/* 历史尝试记录 */}
            {quiz?._count?.attempts > 0 && (
              <div className="bg-yellow-50 p-4 rounded-lg">
                <h4 className="font-medium text-yellow-800 mb-2">历史记录</h4>
                <p className="text-yellow-700 text-sm">
                  您已经尝试了 {quiz._count.attempts} 次，剩余尝试次数：{Math.max(0, quiz.maxAttempts - quiz._count.attempts)} 次
                </p>
              </div>
            )}

            {/* 操作按钮 */}
            <div className="flex justify-center space-x-4 pt-6">
              <Button variant="outline" onClick={() => router.back()}>
                返回
              </Button>
              <Button
                onClick={startExam}
                disabled={loading || (quiz && quiz._count?.attempts >= quiz.maxAttempts)}
                className="px-8"
              >
                {loading ? '准备中...' : '开始考试'}
              </Button>
            </div>

            {/* 注意事项 */}
            <div className="text-center text-sm text-gray-500 pt-4 border-t">
              <p>请确保您的网络连接稳定，建议使用 Chrome 浏览器</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}