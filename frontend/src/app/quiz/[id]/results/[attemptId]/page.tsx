'use client';

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Quiz, QuizResult, QuizAttempt, QuestionType } from '@/types/quiz';
import { quizApi } from '@/lib/api';
import { useAuth } from '@/hooks/useProtectedRoute';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import {
  CheckCircle,
  XCircle,
  Clock,
  Target,
  BookOpen,
  TrendingUp,
  Download,
  Share,
  Award,
  RefreshCw
} from 'lucide-react';

export default function QuizResultsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const params = useParams();
  const quizId = params.id as string;
  const attemptId = params.attemptId as string;

  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAnswers, setShowAnswers] = useState(false);
  const [shareableLink, setShareableLink] = useState<string>('');

  useEffect(() => {
    if (!user || !quizId || !attemptId) return;

    loadResults();
  }, [user, quizId, attemptId]);

  const loadResults = async () => {
    try {
      setLoading(true);
      setError(null);

      // 获取测验结果
      const resultsData = await quizApi.getQuizResults(quizId, attemptId);
      setResult(resultsData);

      // 获取测验信息
      const quizData = await quizApi.getQuizById(quizId);
      setQuiz(quizData);

      // 生成分享链接
      setShareableLink(`${window.location.origin}/quiz/${quizId}/results/${attemptId}`);
    } catch (err) {
      console.error('加载结果失败:', err);
      setError(err instanceof Error ? err.message : '加载结果失败');
    } finally {
      setLoading(false);
    }
  };

  const downloadResults = async () => {
    if (!result) return;

    try {
      const dataStr = JSON.stringify(result, null, 2);
      const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);

      const exportFileDefaultName = `quiz-results-${quizId}-${attemptId}.json`;

      const linkElement = document.createElement('a');
      linkElement.setAttribute('href', dataUri);
      linkElement.setAttribute('download', exportFileDefaultName);
      linkElement.click();
    } catch (err) {
      console.error('下载失败:', err);
    }
  };

  const shareResults = async () => {
    if (!shareableLink) return;

    try {
      await navigator.clipboard.writeText(shareableLink);
      alert('分享链接已复制到剪贴板');
    } catch (err) {
      console.error('复制失败:', err);
    }
  };

  const retryQuiz = () => {
    router.push(`/quiz/${quizId}/exam`);
  };

  const goToQuizList = () => {
    router.push('/quiz');
  };

  // 格式化时间
  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}分${remainingSeconds}秒`;
  };

  // 获取题目类型名称
  const getQuestionTypeName = (type: QuestionType) => {
    const typeNames = {
      [QuestionType.SINGLE_CHOICE]: '单选题',
      [QuestionType.MULTIPLE_CHOICE]: '多选题',
      [QuestionType.TRUE_FALSE]: '判断题',
      [QuestionType.FILL_BLANK]: '填空题',
      [QuestionType.SHORT_ANSWER]: '简答题',
      [QuestionType.ESSAY]: '论述题',
      [QuestionType.PROGRAMMING]: '编程题',
      [QuestionType.MATCHING]: '匹配题',
      [QuestionType.DRAG_DROP]: '拖拽题',
    };
    return typeNames[type] || '未知类型';
  };

  // 显示加载状态
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">正在加载结果...</p>
        </div>
      </div>
    );
  }

  // 显示错误状态
  if (error || !result || !quiz) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <Card className="max-w-md w-full mx-4">
          <CardContent className="pt-6">
            <div className="text-center">
              <XCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
              <h2 className="text-lg font-semibold text-gray-900 mb-2">加载失败</h2>
              <p className="text-gray-600 mb-4">{error || '无法加载考试结果'}</p>
              <Button onClick={() => router.back()}>返回</Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { attempt, gradedAnswers, summary } = result;
  const passed = quiz.passingScore ? summary.scorePercentage >= quiz.passingScore : false;

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* 结果概览 */}
        <Card className="mb-8">
          <CardHeader>
            <div className="text-center">
              <div className="mb-4">
                {passed ? (
                  <div className="inline-flex items-center justify-center w-16 h-16 bg-green-100 rounded-full">
                    <CheckCircle className="h-8 w-8 text-green-600" />
                  </div>
                ) : (
                  <div className="inline-flex items-center justify-center w-16 h-16 bg-red-100 rounded-full">
                    <XCircle className="h-8 w-8 text-red-600" />
                  </div>
                )}
              </div>
              <CardTitle className="text-2xl mb-2">
                {passed ? '恭喜通过！' : '未通过考试'}
              </CardTitle>
              <p className="text-gray-600">{quiz.title}</p>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
              {/* 得分 */}
              <div className="text-center">
                <div className={`text-3xl font-bold mb-2 ${passed ? 'text-green-600' : 'text-red-600'}`}>
                  {summary.scorePercentage.toFixed(1)}%
                </div>
                <p className="text-gray-600">得分率</p>
                <p className="text-sm text-gray-500">
                  {summary.earnedPoints} / {summary.totalPoints} 分
                </p>
              </div>

              {/* 正确率 */}
              <div className="text-center">
                <div className="text-3xl font-bold mb-2 text-blue-600">
                  {((summary.correctAnswers / summary.totalQuestions) * 100).toFixed(1)}%
                </div>
                <p className="text-gray-600">正确率</p>
                <p className="text-sm text-gray-500">
                  {summary.correctAnswers} / {summary.totalQuestions} 题
                </p>
              </div>

              {/* 用时 */}
              <div className="text-center">
                <div className="text-3xl font-bold mb-2 text-orange-600">
                  {formatTime(summary.timeTaken)}
                </div>
                <p className="text-gray-600">用时</p>
                <p className="text-sm text-gray-500">
                  限制 {quiz.timeLimitMinutes || 60} 分钟
                </p>
              </div>

              {/* 排名 */}
              <div className="text-center">
                <div className="text-3xl font-bold mb-2 text-purple-600">
                  #{attempt.attemptNumber}
                </div>
                <p className="text-gray-600">尝试次数</p>
                <p className="text-sm text-gray-500">
                  最高 {summary.bestScore} 分
                </p>
              </div>
            </div>

            {/* 进度条 */}
            <div className="mt-6">
              <div className="flex justify-between text-sm text-gray-600 mb-2">
                <span>成绩进度</span>
                <span>{summary.scorePercentage.toFixed(1)}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-3">
                <div
                  className={`h-3 rounded-full transition-all duration-500 ${
                    passed ? 'bg-green-600' : 'bg-red-600'
                  }`}
                  style={{ width: `${summary.scorePercentage}%` }}
                />
              </div>
              {quiz.passingScore && (
                <div className="flex justify-between text-xs text-gray-500 mt-1">
                  <span>及格线: {quiz.passingScore}%</span>
                  <span>{passed ? '已通过' : '未通过'}</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* 操作按钮 */}
        <div className="flex flex-wrap justify-center gap-4 mb-8">
          <Button
            variant="outline"
            onClick={() => setShowAnswers(!showAnswers)}
            className="flex items-center space-x-2"
          >
            <BookOpen className="w-4 h-4" />
            <span>{showAnswers ? '隐藏' : '查看'}答案解析</span>
          </Button>

          <Button
            variant="outline"
            onClick={downloadResults}
            className="flex items-center space-x-2"
          >
            <Download className="w-4 h-4" />
            <span>下载结果</span>
          </Button>

          <Button
            variant="outline"
            onClick={shareResults}
            className="flex items-center space-x-2"
          >
            <Share className="w-4 h-4" />
            <span>分享结果</span>
          </Button>

          {attempt.attemptNumber < quiz.maxAttempts && !passed && (
            <Button
              onClick={retryQuiz}
              className="flex items-center space-x-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>重新考试</span>
            </Button>
          )}

          <Button
            variant="outline"
            onClick={goToQuizList}
            className="flex items-center space-x-2"
          >
            <TrendingUp className="w-4 h-4" />
            <span>更多考试</span>
          </Button>
        </div>

        {/* 答案详情 */}
        {showAnswers && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center space-x-2">
                <BookOpen className="w-5 h-5" />
                <span>答案解析</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                {gradedAnswers.map((answer, index) => (
                  <div key={answer.id} className="border rounded-lg p-4">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <div className="flex items-center space-x-2 mb-2">
                          <span className="font-medium">第 {index + 1} 题</span>
                          <span className="text-sm text-gray-500">
                            {getQuestionTypeName(answer.question?.questionType || QuestionType.SINGLE_CHOICE)}
                          </span>
                          <span className="text-sm text-gray-500">
                            {answer.question?.points} 分
                          </span>
                        </div>
                        <p className="text-gray-900 whitespace-pre-wrap">
                          {answer.question?.questionText}
                        </p>
                      </div>
                      <div className="ml-4">
                        {answer.isCorrect ? (
                          <div className="flex items-center space-x-1 text-green-600">
                            <CheckCircle className="w-5 h-5" />
                            <span className="font-medium">正确</span>
                          </div>
                        ) : (
                          <div className="flex items-center space-x-1 text-red-600">
                            <XCircle className="w-5 h-5" />
                            <span className="font-medium">错误</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 答案对比 */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-3">
                      <div>
                        <p className="text-sm font-medium text-gray-700 mb-1">您的答案:</p>
                        <div className={`p-2 rounded text-sm ${
                          answer.isCorrect ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'
                        }`}>
                          {answer.answerText || answer.answer?.answerText || '未作答'}
                        </div>
                      </div>
                      <div>
                        <p className="text-sm font-medium text-gray-700 mb-1">正确答案:</p>
                        <div className="p-2 bg-blue-50 text-blue-800 rounded text-sm">
                          {answer.question?.explanation ||
                           (answer.question?.answers?.filter(a => a.isCorrect).map(a => a.answerText).join(', ') ||
                            '暂无解析')}
                        </div>
                      </div>
                    </div>

                    {/* 解析 */}
                    {answer.question?.explanation && (
                      <div className="bg-gray-50 p-3 rounded text-sm">
                        <p className="font-medium text-gray-700 mb-1">解析:</p>
                        <p className="text-gray-600">{answer.question.explanation}</p>
                      </div>
                    )}

                    {/* 得分 */}
                    <div className="flex items-center justify-between mt-3 pt-3 border-t text-sm">
                      <span className="text-gray-500">
                        得分: {answer.pointsEarned} / {answer.question?.points} 分
                      </span>
                      <span className="text-gray-500">
                        用时: {answer.timeTakenSeconds ? formatTime(answer.timeTakenSeconds) : '未记录'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}