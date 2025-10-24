import React, { useState, useEffect } from 'react';
import { useQuery } from 'react-query';
import { PlayCircle, BookOpen, Clock, Users, Star, Award, Target, CheckCircle, Lock, Download, FileText, Video } from 'lucide-react';
import { Course, Enrollment, LessonProgress, Chapter } from '@/types/course';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { CourseProgress } from './CourseProgress';
import { cn } from '@/lib/utils';

interface StudentCourseViewProps {
  course: Course;
  enrollment?: Enrollment;
  lessonProgresses?: LessonProgress[];
  onEnroll?: () => Promise<void>;
  onStartLesson?: (lessonId: string) => void;
  onContinueLearning?: () => void;
  onDownloadCertificate?: () => Promise<void>;
  className?: string;
}

export const StudentCourseView: React.FC<StudentCourseViewProps> = ({
  course,
  enrollment,
  lessonProgresses = [],
  onEnroll,
  onStartLesson,
  onContinueLearning,
  onDownloadCertificate,
  className,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'curriculum' | 'progress'>('overview');
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(new Set());

  const isEnrolled = !!enrollment;
  const progress = enrollment?.progress || 0;
  const isCompleted = progress >= 100;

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

  const getNextLesson = () => {
    if (!course.chapters) return null;

    for (const chapter of course.chapters) {
      for (const lesson of chapter.lessons || []) {
        const progress = lessonProgresses.find(p => p.lessonId === lesson.id);
        if (!progress || !progress.isCompleted) {
          return { chapter, lesson };
        }
      }
    }
    return null;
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

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}小时${mins > 0 ? mins + '分钟' : ''}`;
    }
    return `${mins}分钟`;
  };

  const getLessonIcon = (contentType: string) => {
    switch (contentType) {
      case 'video':
        return <Video className="w-4 h-4" />;
      case 'text':
        return <FileText className="w-4 h-4" />;
      default:
        return <BookOpen className="w-4 h-4" />;
    }
  };

  const nextLesson = getNextLesson();

  // 自动展开第一个章节
  useEffect(() => {
    if (course.chapters && course.chapters.length > 0) {
      setExpandedChapters(new Set([course.chapters[0].id]));
    }
  }, [course.chapters]);

  const renderStars = (rating: number) => {
    return Array.from({ length: 5 }, (_, index) => (
      <Star
        key={index}
        className={cn(
          "w-4 h-4",
          index < Math.floor(rating)
            ? "fill-yellow-400 text-yellow-400"
            : "text-gray-300"
        )}
      />
    ));
  };

  return (
    <div className={cn("max-w-7xl mx-auto", className)}>
      {/* 课程头部 */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden mb-8">
        <div className="relative h-64">
          <img
            src={course.thumbnail || '/images/course-placeholder.jpg'}
            alt={course.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />

          <div className="absolute bottom-6 left-6 right-6 text-white">
            <h1 className="text-3xl font-bold mb-2">{course.title}</h1>
            <p className="text-lg opacity-90 mb-4">{course.shortDescription}</p>

            <div className="flex flex-wrap items-center gap-6 text-sm">
              <div className="flex items-center gap-1">
                <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                <span>{course.rating.toFixed(1)}</span>
                <span>({course.reviewCount})</span>
              </div>
              <div className="flex items-center gap-1">
                <Users className="w-4 h-4" />
                <span>{course.totalStudents} 学生</span>
              </div>
              <div className="flex items-center gap-1">
                <Clock className="w-4 h-4" />
                <span>{formatDuration(course.duration)}</span>
              </div>
              <div className="flex items-center gap-1">
                <BookOpen className="w-4 h-4" />
                <span>{course.totalLessons} 课时</span>
              </div>
            </div>
          </div>
        </div>

        <div className="p-6">
          <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
            <div>
              <div className="flex items-center gap-4 mb-2">
                <span className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm font-medium">
                  {course.level === 'beginner' ? '初级' :
                   course.level === 'intermediate' ? '中级' :
                   course.level === 'advanced' ? '高级' : '所有级别'}
                </span>
                <span className="text-gray-600">
                  讲师: {course.instructor.firstName} {course.instructor.lastName}
                </span>
              </div>
              {isEnrolled && (
                <div className="flex items-center gap-2">
                  <div className="flex-1 bg-gray-200 rounded-full h-2 max-w-xs">
                    <div
                      className="bg-blue-600 h-2 rounded-full transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <span className="text-sm font-medium text-gray-700">{progress}%</span>
                </div>
              )}
            </div>

            <div className="flex gap-3">
              {isEnrolled ? (
                <>
                  {nextLesson && (
                    <Button
                      onClick={() => onStartLesson?.(nextLesson.lesson.id)}
                      className="bg-blue-600 hover:bg-blue-700"
                    >
                      <PlayCircle className="w-5 h-5 mr-2" />
                      继续学习
                    </Button>
                  )}
                  {isCompleted && enrollment?.certificate && (
                    <Button
                      variant="outline"
                      onClick={onDownloadCertificate}
                    >
                      <Download className="w-5 h-5 mr-2" />
                      下载证书
                    </Button>
                  )}
                </>
              ) : (
                <Button
                  onClick={onEnroll}
                  className="bg-blue-600 hover:bg-blue-700"
                >
                  <BookOpen className="w-5 h-5 mr-2" />
                  立即报名
                </Button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 标签导航 */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 mb-8">
        <div className="flex border-b border-gray-200">
          {[
            { id: 'overview', label: '课程介绍', icon: BookOpen },
            { id: 'curriculum', label: '课程内容', icon: Target },
            ...(isEnrolled ? [{ id: 'progress', label: '学习进度', icon: Award }] : []),
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "flex items-center gap-2 px-6 py-4 font-medium text-sm transition-colors",
                activeTab === tab.id
                  ? "text-blue-600 border-b-2 border-blue-600"
                  : "text-gray-600 hover:text-gray-900"
              )}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 标签内容 */}
      <div>
        {/* 课程介绍 */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-8">
              {/* 课程描述 */}
              <Card className="p-6">
                <h3 className="text-xl font-semibold text-gray-900 mb-4">课程介绍</h3>
                <div className="prose max-w-none text-gray-700">
                  <p className="whitespace-pre-wrap">{course.description}</p>
                </div>
              </Card>

              {/* 学习目标 */}
              {course.objectives.length > 0 && (
                <Card className="p-6">
                  <h3 className="text-xl font-semibold text-gray-900 mb-4">学习目标</h3>
                  <ul className="space-y-2">
                    {course.objectives.map((objective, index) => (
                      <li key={index} className="flex items-start gap-2">
                        <Target className="w-5 h-5 text-blue-500 mt-0.5 flex-shrink-0" />
                        <span className="text-gray-700">{objective}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              {/* 学习要求 */}
              {course.requirements.length > 0 && (
                <Card className="p-6">
                  <h3 className="text-xl font-semibold text-gray-900 mb-4">学习要求</h3>
                  <ul className="space-y-2">
                    {course.requirements.map((requirement, index) => (
                      <li key={index} className="flex items-start gap-2">
                        <CheckCircle className="w-5 h-5 text-green-500 mt-0.5 flex-shrink-0" />
                        <span className="text-gray-700">{requirement}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>

            {/* 侧边栏 */}
            <div className="space-y-6">
              {/* 课程信息 */}
              <Card className="p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">课程信息</h3>
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">课程时长</span>
                    <span className="font-medium">{formatDuration(course.duration)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">课时数量</span>
                    <span className="font-medium">{course.totalLessons} 节</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">难度等级</span>
                    <span className="font-medium">
                      {course.level === 'beginner' ? '初级' :
                       course.level === 'intermediate' ? '中级' :
                       course.level === 'advanced' ? '高级' : '所有级别'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">课程语言</span>
                    <span className="font-medium">
                      {course.language === 'zh-CN' ? '中文' : 'English'}
                    </span>
                  </div>
                </div>
              </Card>

              {/* 讲师信息 */}
              <Card className="p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4">授课讲师</h3>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-gray-200 rounded-full"></div>
                  <div>
                    <h4 className="font-medium text-gray-900">
                      {course.instructor.firstName} {course.instructor.lastName}
                    </h4>
                    {course.instructor.bio && (
                      <p className="text-sm text-gray-600 mt-1">{course.instructor.bio}</p>
                    )}
                  </div>
                </div>
              </Card>
            </div>
          </div>
        )}

        {/* 课程内容 */}
        {activeTab === 'curriculum' && (
          <Card className="p-6">
            <h3 className="text-xl font-semibold text-gray-900 mb-6">课程大纲</h3>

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
                          <div className="text-gray-400">
                            {isExpanded ? (
                              <div className="w-6 h-6">▼</div>
                            ) : (
                              <div className="w-6 h-6">▶</div>
                            )}
                          </div>
                          <div>
                            <h4 className="font-medium text-gray-900">
                              第{chapterIndex + 1}章 {chapter.title}
                            </h4>
                            {chapter.description && (
                              <p className="text-sm text-gray-600 mt-1">{chapter.description}</p>
                            )}
                            <div className="flex items-center gap-4 mt-2 text-xs text-gray-500">
                              <span>{chapter.lessons?.length || 0} 个课时</span>
                              <span>{formatDuration(chapter.lessons?.reduce((total, lesson) => total + lesson.duration, 0) || 0)}</span>
                              {isEnrolled && (
                                <span>完成度 {chapterProgress}%</span>
                              )}
                            </div>
                          </div>
                        </div>

                        {isEnrolled && (
                          <div className="flex items-center gap-3">
                            <div className="text-right">
                              <p className="text-sm font-medium text-gray-900">{chapterProgress}%</p>
                              <p className="text-xs text-gray-500">完成</p>
                            </div>
                            <div className="w-20 bg-gray-200 rounded-full h-2">
                              <div
                                className={cn(
                                  "h-2 rounded-full transition-all",
                                  chapterProgress === 100 ? "bg-green-500" : "bg-blue-500"
                                )}
                                style={{ width: `${chapterProgress}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="p-4 bg-white">
                        <div className="space-y-2">
                          {chapter.lessons?.map((lesson, lessonIndex) => {
                            const progress = lessonProgresses.find(p => p.lessonId === lesson.id);
                            const isCompleted = progress?.isCompleted || false;
                            const canAccess = isEnrolled || lesson.isPreview;

                            return (
                              <div
                                key={lesson.id}
                                className={cn(
                                  "flex items-center justify-between p-3 rounded-lg border",
                                  isCompleted
                                    ? "border-green-200 bg-green-50"
                                    : canAccess
                                    ? "border-gray-200 bg-gray-50 hover:bg-gray-100"
                                    : "border-gray-200 bg-gray-50 opacity-60"
                                )}
                              >
                                <div className="flex items-center gap-3">
                                  <div className="w-8 h-8 rounded-full flex items-center justify-center">
                                    {isCompleted ? (
                                      <CheckCircle className="w-4 h-4 text-green-600" />
                                    ) : canAccess ? (
                                      <PlayCircle className="w-4 h-4 text-blue-600" />
                                    ) : (
                                      <Lock className="w-4 h-4 text-gray-400" />
                                    )}
                                  </div>
                                  <div>
                                    <h5 className="font-medium text-gray-900 flex items-center gap-2">
                                      {lesson.title}
                                      {lesson.isPreview && (
                                        <span className="text-xs bg-green-100 text-green-800 px-2 py-0.5 rounded">
                                          预览
                                        </span>
                                      )}
                                    </h5>
                                    <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                                      <span>{formatDuration(lesson.duration)}</span>
                                      <span className="flex items-center gap-1">
                                        {getLessonIcon(lesson.contentType)}
                                        {lesson.contentType === 'video' ? '视频' :
                                         lesson.contentType === 'text' ? '文本' : '文档'}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2">
                                  {isCompleted && (
                                    <span className="text-green-600 text-sm font-medium">
                                      已完成
                                    </span>
                                  )}
                                  {canAccess && !isCompleted && (
                                    <Button
                                      size="sm"
                                      onClick={() => onStartLesson?.(lesson.id)}
                                      className="text-blue-600 hover:text-blue-700"
                                    >
                                      {isEnrolled ? '继续学习' : '预览'}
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
        )}

        {/* 学习进度 */}
        {activeTab === 'progress' && isEnrolled && (
          <CourseProgress
            course={course}
            enrollment={enrollment!}
            lessonProgresses={lessonProgresses}
            onContinueLearning={onContinueLearning}
          />
        )}
      </div>
    </div>
  );
};