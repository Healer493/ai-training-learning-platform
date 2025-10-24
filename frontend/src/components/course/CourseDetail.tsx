import React, { useState } from 'react';
import Image from 'next/image';
import { format } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import {
  Clock,
  Users,
  Star,
  BookOpen,
  DollarSign,
  Award,
  PlayCircle,
  User,
  Calendar,
  Target,
  CheckCircle,
  ChevronRight,
  Share2,
  Heart,
  Download,
  Play,
  FileText,
  Video,
  Headphones,
  FileQuestion,
  File,
  Lock,
  Eye
} from 'lucide-react';
import { Course, Chapter, Lesson, LessonContentType, CourseLevel, Review } from '@/types/course';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

interface CourseDetailProps {
  course: Course;
  reviews?: Review[];
  isEnrolled?: boolean;
  progress?: number;
  canAccess?: boolean;
  onEnroll?: () => void;
  onStartLearning?: () => void;
  onReview?: (review: { rating: number; comment: string }) => void;
  onShare?: () => void;
  onFavorite?: () => void;
  className?: string;
}

export const CourseDetail: React.FC<CourseDetailProps> = ({
  course,
  reviews = [],
  isEnrolled = false,
  progress = 0,
  canAccess = false,
  onEnroll,
  onStartLearning,
  onReview,
  onShare,
  onFavorite,
  className,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'curriculum' | 'reviews'>('overview');
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(new Set());

  const getLevelText = (level: CourseLevel) => {
    const levels = {
      [CourseLevel.BEGINNER]: '初级',
      [CourseLevel.INTERMEDIATE]: '中级',
      [CourseLevel.ADVANCED]: '高级',
      [CourseLevel.ALL_LEVELS]: '所有级别',
    };
    return levels[level] || level;
  };

  const getLevelColor = (level: CourseLevel) => {
    const colors = {
      [CourseLevel.BEGINNER]: 'bg-green-100 text-green-800',
      [CourseLevel.INTERMEDIATE]: 'bg-blue-100 text-blue-800',
      [CourseLevel.ADVANCED]: 'bg-purple-100 text-purple-800',
      [CourseLevel.ALL_LEVELS]: 'bg-gray-100 text-gray-800',
    };
    return colors[level] || 'bg-gray-100 text-gray-800';
  };

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}小时${mins > 0 ? mins + '分钟' : ''}`;
    }
    return `${mins}分钟`;
  };

  const formatPrice = (price: number, originalPrice?: number) => {
    if (price === 0) {
      return <span className="text-green-600 font-semibold text-2xl">免费</span>;
    }
    return (
      <div className="flex items-baseline gap-2">
        <span className="text-3xl font-bold text-gray-900">
          ¥{price.toLocaleString()}
        </span>
        {originalPrice && originalPrice > price && (
          <span className="text-lg text-gray-500 line-through">
            ¥{originalPrice.toLocaleString()}
          </span>
        )}
      </div>
    );
  };

  const getLessonIcon = (contentType: LessonContentType) => {
    const icons = {
      [LessonContentType.VIDEO]: <Video className="w-4 h-4" />,
      [LessonContentType.TEXT]: <FileText className="w-4 h-4" />,
      [LessonContentType.AUDIO]: <Headphones className="w-4 h-4" />,
      [LessonContentType.QUIZ]: <FileQuestion className="w-4 h-4" />,
      [LessonContentType.ASSIGNMENT]: <File className="w-4 h-4" />,
      [LessonContentType.DOCUMENT]: <FileText className="w-4 h-4" />,
    };
    return icons[contentType] || <File className="w-4 h-4" />;
  };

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

  const averageRating = reviews.length > 0
    ? reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length
    : course.rating;

  const ratingDistribution = [5, 4, 3, 2, 1].map(rating => ({
    rating,
    count: reviews.filter(review => review.rating === rating).length,
    percentage: reviews.length > 0 ? (reviews.filter(review => review.rating === rating).length / reviews.length) * 100 : 0,
  }));

  return (
    <div className={cn("max-w-7xl mx-auto", className)}>
      {/* 课程头部 */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
        <div className="relative h-96">
          <Image
            src={course.thumbnail || '/images/course-placeholder.jpg'}
            alt={course.title}
            fill
            className="object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />

          {/* 播放按钮 */}
          <div className="absolute inset-0 flex items-center justify-center">
            {isEnrolled ? (
              <Button
                size="lg"
                onClick={onStartLearning}
                className="bg-blue-600 hover:bg-blue-700 text-white px-8 py-4 text-lg"
              >
                <Play className="w-6 h-6 mr-2" />
                继续学习
              </Button>
            ) : (
              <div className="text-center text-white">
                <PlayCircle className="w-20 h-20 mx-auto mb-4 opacity-80" />
                <p className="text-lg opacity-90">预览课程</p>
              </div>
            )}
          </div>

          {/* 浮动操作按钮 */}
          <div className="absolute top-4 right-4 flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={onShare}
              className="bg-white/10 backdrop-blur-sm text-white hover:bg-white/20"
            >
              <Share2 className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={onFavorite}
              className="bg-white/10 backdrop-blur-sm text-white hover:bg-white/20"
            >
              <Heart className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div className="p-8">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            {/* 主要内容 */}
            <div className="lg:col-span-2 space-y-6">
              {/* 标题和基本信息 */}
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <span className={cn(
                    "px-3 py-1 rounded-full text-sm font-medium",
                    getLevelColor(course.level)
                  )}>
                    {getLevelText(course.level)}
                  </span>
                  {course.rating >= 4.5 && (
                    <span className="px-3 py-1 bg-yellow-100 text-yellow-800 rounded-full text-sm font-semibold">
                      精选课程
                    </span>
                  )}
                </div>

                <h1 className="text-3xl font-bold text-gray-900 mb-4">
                  {course.title}
                </h1>

                <p className="text-lg text-gray-600 mb-6">
                  {course.shortDescription}
                </p>

                {/* 统计信息 */}
                <div className="flex flex-wrap items-center gap-6 text-sm text-gray-500">
                  <div className="flex items-center gap-1">
                    <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                    <span className="font-semibold text-gray-900">
                      {averageRating.toFixed(1)}
                    </span>
                    <span>({reviews.length + course.reviewCount} 评价)</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Users className="w-4 h-4" />
                    <span>{course.totalStudents.toLocaleString()} 学生</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Clock className="w-4 h-4" />
                    <span>{formatDuration(course.duration)}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <BookOpen className="w-4 h-4" />
                    <span>{course.totalLessons} 课时</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Calendar className="w-4 h-4" />
                    <span>发布于 {format(new Date(course.publishedAt || course.createdAt), 'yyyy年MM月', { locale: zhCN })}</span>
                  </div>
                </div>
              </div>

              {/* 标签导航 */}
              <div className="border-b border-gray-200">
                <nav className="flex space-x-8">
                  {[
                    { id: 'overview', label: '课程概览' },
                    { id: 'curriculum', label: '课程内容' },
                    { id: 'reviews', label: '学员评价' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      onClick={() => setActiveTab(tab.id as any)}
                      className={cn(
                        "py-4 px-1 border-b-2 font-medium text-sm transition-colors",
                        activeTab === tab.id
                          ? "border-blue-500 text-blue-600"
                          : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </nav>
              </div>

              {/* 标签内容 */}
              <div className="min-h-[400px]">
                {/* 课程概览 */}
                {activeTab === 'overview' && (
                  <div className="space-y-8">
                    {/* 讲师信息 */}
                    <div>
                      <h3 className="text-xl font-semibold text-gray-900 mb-4">授课讲师</h3>
                      <div className="flex items-center gap-4 p-4 bg-gray-50 rounded-lg">
                        <div className="w-16 h-16 relative">
                          <Image
                            src={course.instructor.avatar || '/images/avatar-placeholder.jpg'}
                            alt={course.instructor.firstName}
                            fill
                            className="object-cover rounded-full"
                          />
                        </div>
                        <div>
                          <h4 className="font-semibold text-gray-900">
                            {course.instructor.firstName} {course.instructor.lastName}
                          </h4>
                          {course.instructor.bio && (
                            <p className="text-gray-600 mt-1">{course.instructor.bio}</p>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 课程描述 */}
                    <div>
                      <h3 className="text-xl font-semibold text-gray-900 mb-4">课程介绍</h3>
                      <div className="prose max-w-none text-gray-700">
                        <p className="whitespace-pre-wrap">{course.description}</p>
                      </div>
                    </div>

                    {/* 学习要求 */}
                    {course.requirements.length > 0 && (
                      <div>
                        <h3 className="text-xl font-semibold text-gray-900 mb-4">学习要求</h3>
                        <ul className="space-y-2">
                          {course.requirements.map((requirement, index) => (
                            <li key={index} className="flex items-start gap-2">
                              <CheckCircle className="w-5 h-5 text-green-500 mt-0.5 flex-shrink-0" />
                              <span className="text-gray-700">{requirement}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* 学习目标 */}
                    {course.objectives.length > 0 && (
                      <div>
                        <h3 className="text-xl font-semibold text-gray-900 mb-4">学习目标</h3>
                        <ul className="space-y-2">
                          {course.objectives.map((objective, index) => (
                            <li key={index} className="flex items-start gap-2">
                              <Target className="w-5 h-5 text-blue-500 mt-0.5 flex-shrink-0" />
                              <span className="text-gray-700">{objective}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* 课程标签 */}
                    {course.tags.length > 0 && (
                      <div>
                        <h3 className="text-xl font-semibold text-gray-900 mb-4">课程标签</h3>
                        <div className="flex flex-wrap gap-2">
                          {course.tags.map((tag, index) => (
                            <span
                              key={index}
                              className="px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 课程内容 */}
                {activeTab === 'curriculum' && (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between mb-6">
                      <h3 className="text-xl font-semibold text-gray-900">课程大纲</h3>
                      <div className="text-sm text-gray-500">
                        {course.chapters?.length || 0} 个章节 • {course.totalLessons} 个课时 • {formatDuration(course.duration)}
                      </div>
                    </div>

                    {course.chapters?.map((chapter, chapterIndex) => (
                      <div key={chapter.id} className="border border-gray-200 rounded-lg overflow-hidden">
                        <div
                          className="p-4 bg-gray-50 border-b border-gray-200 cursor-pointer hover:bg-gray-100 transition-colors"
                          onClick={() => toggleChapterExpand(chapter.id)}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <ChevronRight
                                className={cn(
                                  "w-5 h-5 text-gray-400 transition-transform",
                                  expandedChapters.has(chapter.id) && "rotate-90"
                                )}
                              />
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
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        {expandedChapters.has(chapter.id) && (
                          <div className="divide-y divide-gray-200">
                            {chapter.lessons?.map((lesson, lessonIndex) => (
                              <div
                                key={lesson.id}
                                className={cn(
                                  "p-4 flex items-center justify-between hover:bg-gray-50 transition-colors",
                                  !isEnrolled && !lesson.isPreview && "opacity-60"
                                )}
                              >
                                <div className="flex items-center gap-3">
                                  <span className="text-gray-400 text-sm w-8">
                                    {lessonIndex + 1}
                                  </span>
                                  <div className={cn(
                                    "p-2 rounded",
                                    lesson.isPreview ? "bg-green-100 text-green-600" : "bg-gray-100 text-gray-600"
                                  )}>
                                    {getLessonIcon(lesson.contentType)}
                                  </div>
                                  <div>
                                    <h5 className="font-medium text-gray-900 flex items-center gap-2">
                                      {lesson.title}
                                      {lesson.isPreview && (
                                        <span className="text-xs bg-green-100 text-green-800 px-2 py-0.5 rounded">
                                          预览
                                        </span>
                                      )}
                                      {!isEnrolled && !lesson.isPreview && (
                                        <Lock className="w-4 h-4 text-gray-400" />
                                      )}
                                    </h5>
                                    {lesson.description && (
                                      <p className="text-sm text-gray-600 mt-1">{lesson.description}</p>
                                    )}
                                    <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                                      <span>{formatDuration(lesson.duration)}</span>
                                      <span className="capitalize">
                                        {lesson.contentType === 'video' ? '视频' :
                                         lesson.contentType === 'text' ? '文本' :
                                         lesson.contentType === 'audio' ? '音频' :
                                         lesson.contentType === 'quiz' ? '测验' :
                                         lesson.contentType === 'assignment' ? '作业' : '文档'}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                {isEnrolled && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-blue-600 hover:text-blue-700"
                                  >
                                    <Play className="w-4 h-4 mr-1" />
                                    学习
                                  </Button>
                                )}

                                {!isEnrolled && lesson.isPreview && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-blue-600 hover:text-blue-700"
                                  >
                                    <Eye className="w-4 h-4 mr-1" />
                                    预览
                                  </Button>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}

                    {(!course.chapters || course.chapters.length === 0) && (
                      <div className="text-center py-12 text-gray-500">
                        <BookOpen className="w-16 h-16 mx-auto mb-4 text-gray-300" />
                        <p>课程内容正在准备中...</p>
                      </div>
                    )}
                  </div>
                )}

                {/* 学员评价 */}
                {activeTab === 'reviews' && (
                  <div className="space-y-6">
                    {/* 评分统计 */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      <div>
                        <div className="text-center">
                          <div className="text-5xl font-bold text-gray-900 mb-2">
                            {averageRating.toFixed(1)}
                          </div>
                          <div className="flex justify-center gap-1 mb-2">
                            {renderStars(averageRating)}
                          </div>
                          <p className="text-gray-600">
                            基于 {reviews.length + course.reviewCount} 条评价
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2">
                        {ratingDistribution.map(({ rating, count, percentage }) => (
                          <div key={rating} className="flex items-center gap-3">
                            <div className="flex items-center gap-1 w-12">
                              <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                              <span className="text-sm text-gray-600">{rating}</span>
                            </div>
                            <div className="flex-1 bg-gray-200 rounded-full h-2">
                              <div
                                className="bg-yellow-400 h-2 rounded-full"
                                style={{ width: `${percentage}%` }}
                              />
                            </div>
                            <span className="text-sm text-gray-600 w-8 text-right">
                              {count}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* 评价列表 */}
                    <div className="space-y-4">
                      {reviews.map((review) => (
                        <div key={review.id} className="border-b border-gray-200 pb-4">
                          <div className="flex items-start gap-4">
                            <div className="w-10 h-10 relative">
                              <Image
                                src={review.user.avatar || '/images/avatar-placeholder.jpg'}
                                alt={review.user.firstName}
                                fill
                                className="object-cover rounded-full"
                              />
                            </div>
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                <h4 className="font-medium text-gray-900">
                                  {review.user.firstName} {review.user.lastName}
                                </h4>
                                <div className="flex gap-1">
                                  {renderStars(review.rating)}
                                </div>
                                <span className="text-sm text-gray-500">
                                  {format(new Date(review.createdAt), 'yyyy年MM月dd日', { locale: zhCN })}
                                </span>
                              </div>
                              <p className="text-gray-700">{review.comment}</p>
                            </div>
                          </div>
                        </div>
                      ))}

                      {reviews.length === 0 && (
                        <div className="text-center py-8 text-gray-500">
                          <p>还没有评价，成为第一个评价这门课程的人吧！</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 侧边栏 */}
            <div className="space-y-6">
              {/* 价格和操作 */}
              <div className="bg-gray-50 rounded-lg p-6">
                <div className="mb-6">
                  {formatPrice(course.price, course.originalPrice)}
                </div>

                <div className="space-y-3">
                  {isEnrolled ? (
                    <>
                      {progress > 0 && (
                        <div className="mb-4">
                          <div className="flex justify-between text-sm mb-1">
                            <span className="text-gray-600">学习进度</span>
                            <span className="font-medium text-gray-900">{progress}%</span>
                          </div>
                          <div className="w-full bg-gray-200 rounded-full h-2">
                            <div
                              className="bg-blue-600 h-2 rounded-full transition-all"
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      )}
                      <Button
                        size="lg"
                        onClick={onStartLearning}
                        className="w-full bg-blue-600 hover:bg-blue-700"
                      >
                        <Play className="w-5 h-5 mr-2" />
                        继续学习
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="lg"
                      onClick={onEnroll}
                      className="w-full bg-blue-600 hover:bg-blue-700"
                    >
                      立即报名
                    </Button>
                  )}

                  <Button
                    variant="outline"
                    size="lg"
                    onClick={onShare}
                    className="w-full"
                  >
                    <Share2 className="w-5 h-5 mr-2" />
                    分享课程
                  </Button>
                </div>

                {/* 课程特性 */}
                <div className="mt-6 space-y-3 text-sm">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-green-500" />
                    <span>完成课程获得证书</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-blue-500" />
                    <span>永久访问权限</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Download className="w-4 h-4 text-purple-500" />
                    <span>可下载资源</span>
                  </div>
                </div>
              </div>

              {/* 课程信息 */}
              <div className="bg-gray-50 rounded-lg p-6">
                <h3 className="font-semibold text-gray-900 mb-4">课程信息</h3>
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
                    <span className="font-medium">{getLevelText(course.level)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">课程语言</span>
                    <span className="font-medium">{course.language === 'zh-CN' ? '中文' : 'English'}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">学生数量</span>
                    <span className="font-medium">{course.totalStudents.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};