import React, { useState } from 'react';
import {
  Clock,
  CheckCircle,
  PlayCircle,
  BookOpen,
  Target,
  Calendar,
  Award,
  BarChart3,
  TrendingUp,
  Users,
  Star
} from 'lucide-react';
import { Course, Enrollment, LessonProgress, Chapter } from '@/types/course';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/utils';

interface CourseProgressProps {
  course: Course;
  enrollment: Enrollment;
  lessonProgresses: LessonProgress[];
  onContinueLearning?: (lessonId: string) => void;
  onRetakeQuiz?: (lessonId: string) => void;
  className?: string;
}

export const CourseProgress: React.FC<CourseProgressProps> = {
  course,
  enrollment,
  lessonProgresses,
  onContinueLearning,
  onRetakeQuiz,
  className,
}) => {
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(new Set());

  const toggleChapterExpand = (chapterId: string) => {
    setExpandedChapters(prev => {
      const newSet = new Set(prev);
      if (newSet.has(chapterId)) {
        newSet.delete(chapterId);
      } else {
        newSet.add(chapterId);
      }
      return newSet;
    });
  };

  const getChapterProgress = (chapter: Chapter) => {
    if (!chapter.lessons || chapter.lessons.length === 0) return 0;

    const completedLessons = chapter.lessons.filter(lesson =>
      lessonProgresses.some(progress =>
        progress.lessonId === lesson.id && progress.isCompleted
      )
    ).length;

    return Math.round((completedLessons / chapter.lessons.length) * 100);
  };

  const getNextLesson = () => {
    for (const chapter of course.chapters || []) {
      for (const lesson of chapter.lessons || []) {
        const progress = lessonProgresses.find(p => p.lessonId === lesson.id);
        if (!progress || !progress.isCompleted) {
          return { chapter, lesson };
        }
      }
    }
    return null;
  };

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}h ${mins}m`;
    }
    return `${mins}m`;
  };

  const formatWatchTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (hours > 0) {
      return `${hours}小时${minutes}分钟`;
    }
    return `${minutes}分钟`;
  };

  const nextLesson = getNextLesson();
  const completedLessons = lessonProgresses.filter(p => p.isCompleted).length;
  const totalLessons = course.totalLessons;
  const totalWatchTime = lessonProgresses.reduce((total, progress) => total + progress.watchTime, 0);

  return (
    <div className={cn("space-y-6", className)}>
      {/* 总体进度概览 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-6">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-blue-100 rounded-lg">
              <Target className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">学习进度</p>
              <p className="text-2xl font-bold text-gray-900">{enrollment.progress}%</p>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-green-100 rounded-lg">
              <CheckCircle className="w-6 h-6 text-green-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">已完成课时</p>
              <p className="text-2xl font-bold text-gray-900">
                {completedLessons}/{totalLessons}
              </p>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-purple-100 rounded-lg">
              <Clock className="w-6 h-6 text-purple-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">学习时长</p>
              <p className="text-2xl font-bold text-gray-900">
                {formatWatchTime(totalWatchTime)}
              </p>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-3">
            <div className="p-3 bg-yellow-100 rounded-lg">
              <Calendar className="w-6 h-6 text-yellow-600" />
            </div>
            <div>
              <p className="text-sm text-gray-600">开始学习</p>
              <p className="text-lg font-bold text-gray-900">
                {new Date(enrollment.enrolledAt).toLocaleDateString()}
              </p>
            </div>
          </div>
        </Card>
      </div>

      {/* 继续学习卡片 */}
      {nextLesson && (
        <Card className="bg-gradient-to-r from-blue-500 to-blue-600 text-white">
          <div className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xl font-semibold mb-2">继续学习</h3>
                <p className="text-blue-100 mb-4">
                  第{course.chapters?.findIndex(c => c.id === nextLesson.chapter.id)! + 1}章 - {nextLesson.chapter.title}
                </p>
                <p className="text-lg font-medium">{nextLesson.lesson.title}</p>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="text-sm text-blue-100">时长</p>
                  <p className="font-medium">{formatDuration(nextLesson.lesson.duration)}</p>
                </div>
                <Button
                  onClick={() => onContinueLearning?.(nextLesson.lesson.id)}
                  className="bg-white text-blue-600 hover:bg-blue-50"
                >
                  <PlayCircle className="w-5 h-5 mr-2" />
                  继续学习
                </Button>
              </div>
            </div>
          </div>
        </Card>
      )}

      {/* 章节进度详情 */}
      <Card className="p-6">
        <h3 className="text-xl font-semibold text-gray-900 mb-6">学习进度详情</h3>

        <div className="space-y-4">
          {course.chapters?.map((chapter, chapterIndex) => {
            const chapterProgress = getChapterProgress(chapter);
            const isExpanded = expandedChapters.has(chapter.id);

            return (
              <div key={chapter.id} className="border border-gray-200 rounded-lg overflow-hidden">
                <div
                  className="p-4 bg-gray-50 cursor-pointer hover:bg-gray-100 transition-colors"
                  onClick={() => toggleChapterExpand(chapter.id)}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                          <span className="text-sm font-medium text-blue-600">
                            {chapterIndex + 1}
                          </span>
                        </div>
                        <div>
                          <h4 className="font-medium text-gray-900">{chapter.title}</h4>
                          <div className="flex items-center gap-4 mt-1 text-sm text-gray-500">
                            <span>{chapter.lessons?.length || 0} 个课时</span>
                            <span>{formatDuration(chapter.lessons?.reduce((total, lesson) => total + lesson.duration, 0) || 0)}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-sm font-medium text-gray-900">{chapterProgress}%</p>
                        <p className="text-xs text-gray-500">完成</p>
                      </div>
                      <div className="w-24 bg-gray-200 rounded-full h-2">
                        <div
                          className={cn(
                            "h-2 rounded-full transition-all",
                            chapterProgress === 100 ? "bg-green-500" : "bg-blue-500"
                          )}
                          style={{ width: `${chapterProgress}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="p-4 bg-white">
                    <div className="space-y-2">
                      {chapter.lessons?.map((lesson, lessonIndex) => {
                        const progress = lessonProgresses.find(p => p.lessonId === lesson.id);
                        const isCompleted = progress?.isCompleted || false;
                        const watchTime = progress?.watchTime || 0;
                        const lastPosition = progress?.lastPosition || 0;

                        return (
                          <div
                            key={lesson.id}
                            className={cn(
                              "flex items-center justify-between p-3 rounded-lg border",
                              isCompleted
                                ? "border-green-200 bg-green-50"
                                : "border-gray-200 bg-gray-50"
                            )}
                          >
                            <div className="flex items-center gap-3">
                              <div className="flex items-center gap-3">
                                <div className={cn(
                                  "w-8 h-8 rounded-full flex items-center justify-center",
                                  isCompleted
                                    ? "bg-green-100 text-green-600"
                                    : "bg-gray-100 text-gray-600"
                                )}>
                                  {isCompleted ? (
                                    <CheckCircle className="w-4 h-4" />
                                  ) : (
                                    <PlayCircle className="w-4 h-4" />
                                  )}
                                </div>
                                <div>
                                  <h5 className="font-medium text-gray-900">
                                    {lessonIndex + 1}. {lesson.title}
                                  </h5>
                                  <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                                    <span className="flex items-center gap-1">
                                      <Clock className="w-3 h-3" />
                                      {formatDuration(lesson.duration)}
                                    </span>
                                    {watchTime > 0 && (
                                      <span>已学习 {formatWatchTime(watchTime)}</span>
                                    )}
                                    {lastPosition > 0 && !isCompleted && (
                                      <span className="text-blue-600">上次学习到 {Math.floor(lastPosition / 60)}分钟</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {isCompleted ? (
                                <span className="text-green-600 text-sm font-medium">
                                  已完成
                                </span>
                              ) : (
                                <Button
                                  size="sm"
                                  onClick={() => onContinueLearning?.(lesson.id)}
                                  className="text-blue-600 hover:text-blue-700"
                                >
                                  继续学习
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      {/* 学习统计 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">学习统计</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-gray-600">平均完成时间</span>
              <span className="font-medium text-gray-900">
                {totalLessons > 0 ? formatWatchTime(totalWatchTime / completedLessons) : '-'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-600">学习频率</span>
              <span className="font-medium text-gray-900">
                {Math.round(completedLessons / Math.max(1, Math.ceil((Date.now() - new Date(enrollment.enrolledAt).getTime()) / (1000 * 60 * 60 * 24))))} 节/天
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-gray-600">预计完成时间</span>
              <span className="font-medium text-gray-900">
                {totalLessons > completedLessons
                  ? formatDuration((totalLessons - completedLessons) * (totalWatchTime / Math.max(1, completedLessons)) / 60)
                  : '已完成'
                }
              </span>
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-4">学习成就</h3>
          <div className="space-y-4">
            {enrollment.progress >= 100 && enrollment.certificate && (
              <div className="flex items-center gap-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                <Award className="w-6 h-6 text-yellow-600" />
                <div>
                  <p className="font-medium text-gray-900">课程证书</p>
                  <p className="text-sm text-gray-600">已完成所有课程内容</p>
                </div>
              </div>
            )}

            {enrollment.progress >= 50 && enrollment.progress < 100 && (
              <div className="flex items-center gap-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <TrendingUp className="w-6 h-6 text-blue-600" />
                <div>
                  <p className="font-medium text-gray-900">学习先锋</p>
                  <p className="text-sm text-gray-600">已完成50%的课程内容</p>
                </div>
              </div>
            )}

            {completedLessons >= 10 && (
              <div className="flex items-center gap-3 p-3 bg-purple-50 border border-purple-200 rounded-lg">
                <BookOpen className="w-6 h-6 text-purple-600" />
                <div>
                  <p className="font-medium text-gray-900">勤奋学习者</p>
                  <p className="text-sm text-gray-600">已完成10个课时</p>
                </div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
};