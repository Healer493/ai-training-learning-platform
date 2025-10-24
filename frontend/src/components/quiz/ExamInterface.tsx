'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Quiz, QuizQuestion, QuizAttempt, ExamState, QuestionType } from '@/types/quiz';
import { Clock, AlertTriangle, Expand, Minimize, Send, ChevronLeft, ChevronRight } from 'lucide-react';
import { quizApi } from '@/lib/api';

interface ExamInterfaceProps {
  quiz: Quiz;
  attempt: QuizAttempt;
  onSubmit: (answers: Record<string, string | string[]>) => void;
  onWarning: (warning: any) => void;
}

export const ExamInterface: React.FC<ExamInterfaceProps> = ({
  quiz,
  attempt,
  onSubmit,
  onWarning,
}) => {
  const [examState, setExamState] = useState<ExamState>({
    attempt,
    currentQuestionIndex: 0,
    answers: {},
    timeRemaining: (quiz.timeLimitMinutes || 60) * 60, // 转换为秒
    isFullscreen: false,
    isPaused: false,
    warnings: [],
  });

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConfirmDialog, setShowConfirmDialog] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  const examContainerRef = useRef<HTMLDivElement>(null);
  const warningTimeoutRef = useRef<NodeJS.Timeout>();
  const autoSaveTimeoutRef = useRef<NodeJS.Timeout>();

  // 初始化全屏模式
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isFullscreen = !!document.fullscreenElement;
      setExamState(prev => ({ ...prev, isFullscreen }));

      if (!isFullscreen && examState.timeRemaining > 0) {
        // 记录退出全屏事件
        onWarning({
          type: 'FULLSCREEN_EXIT',
          message: '退出全屏模式',
          severity: 'warning',
        });
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden && examState.timeRemaining > 0) {
        onWarning({
          type: 'WINDOW_BLUR',
          message: '切换到其他标签页',
          severity: 'warning',
        });
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
      onWarning({
        type: 'RIGHT_CLICK',
        message: '禁用右键菜单',
        severity: 'warning',
      });
    };

    const handleCopy = (e: ClipboardEvent) => {
      e.preventDefault();
      onWarning({
        type: 'COPY_ATTEMPT',
        message: '尝试复制内容',
        severity: 'warning',
      });
    };

    const handlePaste = (e: ClipboardEvent) => {
      e.preventDefault();
      onWarning({
        type: 'PASTE_ATTEMPT',
        message: '尝试粘贴内容',
        severity: 'warning',
      });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      // 禁用常见快捷键
      if (
        (e.ctrlKey || e.metaKey) &&
        (e.key === 'c' || e.key === 'v' || e.key === 'x' ||
         e.key === 'a' || e.key === 's' || e.key === 'f')
      ) {
        e.preventDefault();
        onWarning({
          type: 'KEYBOARD_SHORTCUT',
          message: '尝试使用快捷键',
          severity: 'warning',
        });
      }

      // 禁用F5刷新
      if (e.key === 'F5') {
        e.preventDefault();
      }

      // 禁用退格键（除非在输入框中）
      if (e.key === 'Backspace' && !['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        e.preventDefault();
      }
    };

    // 添加事件监听器
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopy);
    document.addEventListener('paste', handlePaste);
    document.addEventListener('keydown', handleKeyDown);

    // 进入全屏模式
    if (examContainerRef.current && !document.fullscreenElement) {
      examContainerRef.current.requestFullscreen().catch(err => {
        console.warn('无法进入全屏模式:', err);
      });
    }

    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopy);
      document.removeEventListener('paste', handlePaste);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // 倒计时逻辑
  useEffect(() => {
    if (examState.timeRemaining <= 0) {
      handleSubmit();
      return;
    }

    const timer = setInterval(() => {
      setExamState(prev => {
        const newTimeRemaining = prev.timeRemaining - 1;

        // 时间警告
        if (newTimeRemaining === 300) { // 5分钟警告
          onWarning({
            type: 'TIME_WARNING',
            message: '剩余时间不足5分钟',
            severity: 'warning',
          });
        } else if (newTimeRemaining === 60) { // 1分钟警告
          onWarning({
            type: 'TIME_WARNING',
            message: '剩余时间不足1分钟',
            severity: 'error',
          });
        }

        if (newTimeRemaining <= 0) {
          handleSubmit();
        }

        return { ...prev, timeRemaining: newTimeRemaining };
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [examState.timeRemaining]);

  // 自动保存
  const saveProgress = useCallback(async () => {
    try {
      await quizApi.saveProgress(attempt.id, examState.answers);
      setHasUnsavedChanges(false);
    } catch (error) {
      console.error('保存进度失败:', error);
    }
  }, [attempt.id, examState.answers]);

  // 自动保存逻辑
  useEffect(() => {
    if (hasUnsavedChanges) {
      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
      }

      autoSaveTimeoutRef.current = setTimeout(() => {
        saveProgress();
      }, 30000); // 30秒后自动保存
    }

    return () => {
      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
      }
    };
  }, [hasUnsavedChanges, saveProgress]);

  // 格式化时间显示
  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  // 获取当前题目
  const currentQuestion = attempt.questions?.[examState.currentQuestionIndex];

  // 切换题目
  const goToQuestion = (index: number) => {
    if (index >= 0 && index < (attempt.questions?.length || 0)) {
      setExamState(prev => ({ ...prev, currentQuestionIndex: index }));
    }
  };

  // 上一题
  const previousQuestion = () => {
    goToQuestion(examState.currentQuestionIndex - 1);
  };

  // 下一题
  const nextQuestion = () => {
    goToQuestion(examState.currentQuestionIndex + 1);
  };

  // 处理答案变更
  const handleAnswerChange = (questionId: string, answer: string | string[]) => {
    setExamState(prev => ({
      ...prev,
      answers: {
        ...prev.answers,
        [questionId]: answer,
      },
    }));
    setHasUnsavedChanges(true);
  };

  // 提交考试
  const handleSubmit = async () => {
    if (isSubmitting) return;

    setIsSubmitting(true);
    setShowConfirmDialog(false);

    try {
      // 保存最后的状态
      await saveProgress();

      // 提交答案
      onSubmit(examState.answers);

      // 记录提交事件
      await quizApi.logMonitoringEvent(attempt.id, {
        eventType: 'EXAM_END',
        eventDescription: '学生提交考试',
        eventData: {
          endTime: new Date().toISOString(),
          timeTaken: (quiz.timeLimitMinutes || 60) * 60 - examState.timeRemaining,
        },
      });

      // 退出全屏
      if (document.fullscreenElement) {
        document.exitFullscreen();
      }
    } catch (error) {
      console.error('提交失败:', error);
      setIsSubmitting(false);
    }
  };

  // 切换全屏
  const toggleFullscreen = async () => {
    if (!document.fullscreenElement) {
      await examContainerRef.current?.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  };

  // 渲染题目
  const renderQuestion = (question: QuizQuestion) => {
    const currentAnswer = examState.answers[question.id];

    switch (question.questionType) {
      case QuestionType.SINGLE_CHOICE:
        return (
          <SingleChoiceQuestion
            question={question}
            value={currentAnswer as string}
            onChange={(answer) => handleAnswerChange(question.id, answer)}
          />
        );

      case QuestionType.MULTIPLE_CHOICE:
        return (
          <MultipleChoiceQuestion
            question={question}
            value={currentAnswer as string[] || []}
            onChange={(answer) => handleAnswerChange(question.id, answer)}
          />
        );

      case QuestionType.TRUE_FALSE:
        return (
          <TrueFalseQuestion
            question={question}
            value={currentAnswer as string}
            onChange={(answer) => handleAnswerChange(question.id, answer)}
          />
        );

      case QuestionType.FILL_BLANK:
        return (
          <FillBlankQuestion
            question={question}
            value={currentAnswer as string}
            onChange={(answer) => handleAnswerChange(question.id, answer)}
          />
        );

      case QuestionType.SHORT_ANSWER:
        return (
          <ShortAnswerQuestion
            question={question}
            value={currentAnswer as string}
            onChange={(answer) => handleAnswerChange(question.id, answer)}
          />
        );

      case QuestionType.PROGRAMMING:
        return (
          <ProgrammingQuestion
            question={question}
            value={currentAnswer as string}
            onChange={(answer) => handleAnswerChange(question.id, answer)}
          />
        );

      default:
        return <div>不支持的题目类型</div>;
    }
  };

  if (!currentQuestion) {
    return <div>加载中...</div>;
  }

  return (
    <div ref={examContainerRef} className="min-h-screen bg-gray-50">
      {/* 考试头部 */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-4">
              <h1 className="text-xl font-semibold text-gray-900">{quiz.title}</h1>
              <span className="text-sm text-gray-500">
                第 {examState.currentQuestionIndex + 1} / {attempt.questions?.length} 题
              </span>
            </div>

            <div className="flex items-center space-x-4">
              {/* 时间显示 */}
              <div className={`flex items-center space-x-2 px-3 py-1 rounded-md ${
                examState.timeRemaining < 60 ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-800'
              }`}>
                <Clock className="w-4 h-4" />
                <span className="font-mono font-medium">
                  {formatTime(examState.timeRemaining)}
                </span>
              </div>

              {/* 全屏切换 */}
              <Button
                variant="outline"
                size="sm"
                onClick={toggleFullscreen}
                className="flex items-center space-x-1"
              >
                {examState.isFullscreen ? (
                  <Minimize className="w-4 h-4" />
                ) : (
                  <Expand className="w-4 h-4" />
                )}
                <span>{examState.isFullscreen ? '退出全屏' : '全屏'}</span>
              </Button>

              {/* 提交按钮 */}
              <Button
                onClick={() => setShowConfirmDialog(true)}
                disabled={isSubmitting}
                className="flex items-center space-x-1"
              >
                <Send className="w-4 h-4" />
                <span>{isSubmitting ? '提交中...' : '提交考试'}</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* 警告信息 */}
      {examState.warnings.length > 0 && (
        <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4">
          <div className="flex">
            <AlertTriangle className="h-5 w-5 text-yellow-400" />
            <div className="ml-3">
              <p className="text-sm text-yellow-700">
                请注意：系统检测到异常行为，可能影响考试成绩。
              </p>
            </div>
          </div>
        </div>
      )}

      {/* 主要内容区域 */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* 题目导航 */}
          <div className="lg:col-span-1">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">题目导航</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-5 gap-2">
                  {attempt.questions?.map((question, index) => {
                    const isAnswered = examState.answers[question.id];
                    const isCurrent = index === examState.currentQuestionIndex;

                    return (
                      <button
                        key={question.id}
                        onClick={() => goToQuestion(index)}
                        className={`p-2 text-xs font-medium rounded-md transition-colors ${
                          isCurrent
                            ? 'bg-blue-600 text-white'
                            : isAnswered
                            ? 'bg-green-100 text-green-800 hover:bg-green-200'
                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                        }`}
                      >
                        {index + 1}
                      </button>
                    );
                  })}
                </div>

                {/* 进度统计 */}
                <div className="mt-4 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>已答题</span>
                    <span className="font-medium">
                      {Object.keys(examState.answers).length} / {attempt.questions?.length}
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                      style={{
                        width: `${(Object.keys(examState.answers).length / (attempt.questions?.length || 1)) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 题目内容 */}
          <div className="lg:col-span-3">
            <Card>
              <CardHeader>
                <div className="flex justify-between items-start">
                  <CardTitle className="text-lg">
                    第 {examState.currentQuestionIndex + 1} 题
                  </CardTitle>
                  <div className="flex items-center space-x-2 text-sm text-gray-500">
                    <span>难度: {currentQuestion.difficultyLevel}</span>
                    <span>分值: {currentQuestion.points}分</span>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {/* 题目内容 */}
                <div className="mb-6">
                  <div className="prose max-w-none">
                    <p className="text-gray-900 whitespace-pre-wrap">
                      {currentQuestion.questionText}
                    </p>
                  </div>

                  {/* 题目媒体 */}
                  {currentQuestion.hasMedia && currentQuestion.mediaUrl && (
                    <div className="mt-4">
                      {currentQuestion.mediaType?.startsWith('image/') ? (
                        <img
                          src={currentQuestion.mediaUrl}
                          alt="题目图片"
                          className="max-w-full h-auto rounded-lg"
                        />
                      ) : (
                        <div className="bg-gray-100 rounded-lg p-4 text-center">
                          <span className="text-gray-500">媒体文件</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 答题区域 */}
                <div className="min-h-[200px]">
                  {renderQuestion(currentQuestion)}
                </div>

                {/* 导航按钮 */}
                <div className="flex justify-between items-center mt-6 pt-6 border-t">
                  <Button
                    variant="outline"
                    onClick={previousQuestion}
                    disabled={examState.currentQuestionIndex === 0}
                  >
                    <ChevronLeft className="w-4 h-4 mr-1" />
                    上一题
                  </Button>

                  <div className="text-sm text-gray-500">
                    {hasUnsavedChanges && (
                      <span className="text-orange-600">有未保存的更改</span>
                    )}
                  </div>

                  <Button
                    variant="outline"
                    onClick={nextQuestion}
                    disabled={examState.currentQuestionIndex === (attempt.questions?.length || 0) - 1}
                  >
                    下一题
                    <ChevronRight className="w-4 h-4 ml-1" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* 提交确认对话框 */}
      {showConfirmDialog && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <Card className="max-w-md w-full mx-4">
            <CardHeader>
              <CardTitle>确认提交</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-gray-600 mb-4">
                您确定要提交考试吗？提交后将无法修改答案。
              </p>

              <div className="space-y-2 mb-4">
                <p className="text-sm text-gray-500">
                  已答题: {Object.keys(examState.answers).length} / {attempt.questions?.length}
                </p>
                <p className="text-sm text-gray-500">
                  剩余时间: {formatTime(examState.timeRemaining)}
                </p>
              </div>

              <div className="flex space-x-3">
                <Button
                  variant="outline"
                  onClick={() => setShowConfirmDialog(false)}
                  className="flex-1"
                >
                  继续答题
                </Button>
                <Button
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                  className="flex-1"
                >
                  {isSubmitting ? '提交中...' : '确认提交'}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
};

// 题目组件将在下面定义
const SingleChoiceQuestion: React.FC<{
  question: QuizQuestion;
  value?: string;
  onChange: (answer: string) => void;
}> = ({ question, value, onChange }) => {
  return (
    <div className="space-y-3">
      {question.answers?.map((answer) => (
        <label
          key={answer.id}
          className="flex items-start space-x-3 p-3 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors"
        >
          <input
            type="radio"
            name={question.id}
            value={answer.id}
            checked={value === answer.id}
            onChange={(e) => onChange(e.target.value)}
            className="mt-1"
          />
          <span className="text-gray-900">{answer.answerText}</span>
        </label>
      ))}
    </div>
  );
};

const MultipleChoiceQuestion: React.FC<{
  question: QuizQuestion;
  value: string[];
  onChange: (answer: string[]) => void;
}> = ({ question, value, onChange }) => {
  const handleChange = (answerId: string, checked: boolean) => {
    if (checked) {
      onChange([...value, answerId]);
    } else {
      onChange(value.filter(id => id !== answerId));
    }
  };

  return (
    <div className="space-y-3">
      {question.answers?.map((answer) => (
        <label
          key={answer.id}
          className="flex items-start space-x-3 p-3 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors"
        >
          <input
            type="checkbox"
            value={answer.id}
            checked={value.includes(answer.id)}
            onChange={(e) => handleChange(answer.id, e.target.checked)}
            className="mt-1"
          />
          <span className="text-gray-900">{answer.answerText}</span>
        </label>
      ))}
    </div>
  );
};

const TrueFalseQuestion: React.FC<{
  question: QuizQuestion;
  value?: string;
  onChange: (answer: string) => void;
}> = ({ question, value, onChange }) => {
  return (
    <div className="space-y-3">
      {['true', 'false'].map((option) => (
        <label
          key={option}
          className="flex items-center space-x-3 p-3 border rounded-lg cursor-pointer hover:bg-gray-50 transition-colors"
        >
          <input
            type="radio"
            name={question.id}
            value={option}
            checked={value === option}
            onChange={(e) => onChange(e.target.value)}
          />
          <span className="text-gray-900">
            {option === 'true' ? '正确' : '错误'}
          </span>
        </label>
      ))}
    </div>
  );
};

const FillBlankQuestion: React.FC<{
  question: QuizQuestion;
  value?: string;
  onChange: (answer: string) => void;
}> = ({ question, value, onChange }) => {
  return (
    <div>
      <input
        type="text"
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder="请填入答案"
        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
      />
    </div>
  );
};

const ShortAnswerQuestion: React.FC<{
  question: QuizQuestion;
  value?: string;
  onChange: (answer: string) => void;
}> = ({ question, value, onChange }) => {
  return (
    <div>
      <textarea
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder="请输入答案"
        rows={4}
        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
      />
    </div>
  );
};

const ProgrammingQuestion: React.FC<{
  question: QuizQuestion;
  value?: string;
  onChange: (answer: string) => void;
}> = ({ question, value, onChange }) => {
  return (
    <div>
      {question.templateCode && (
        <div className="mb-4">
          <p className="text-sm text-gray-600 mb-2">模板代码:</p>
          <pre className="bg-gray-100 p-3 rounded-md text-sm overflow-x-auto">
            <code>{question.templateCode}</code>
          </pre>
        </div>
      )}

      <textarea
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder="请在此处编写代码..."
        rows={12}
        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent font-mono text-sm resize-none"
        spellCheck={false}
      />
    </div>
  );
};