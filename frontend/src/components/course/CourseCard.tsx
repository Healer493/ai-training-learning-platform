import React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { format } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { Clock, Users, Star, BookOpen, DollarSign, Award, PlayCircle } from 'lucide-react';
import { Course, CourseLevel } from '@/types/course';
import { cn } from '@/lib/utils';

interface CourseCardProps {
  course: Course;
  variant?: 'default' | 'featured' | 'compact';
  showInstructor?: boolean;
  showProgress?: boolean;
  progress?: number;
  className?: string;
}

export const CourseCard: React.FC<CourseCardProps> = ({
  course,
  variant = 'default',
  showInstructor = true,
  showProgress = false,
  progress = 0,
  className,
}) => {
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
      return <span className="text-green-600 font-semibold">免费</span>;
    }
    return (
      <div className="flex items-center gap-2">
        <span className="text-lg font-bold text-gray-900">
          ¥{price.toLocaleString()}
        </span>
        {originalPrice && originalPrice > price && (
          <span className="text-sm text-gray-500 line-through">
            ¥{originalPrice.toLocaleString()}
          </span>
        )}
      </div>
    );
  };

  if (variant === 'compact') {
    return (
      <Link href={`/courses/${course.id}`}>
        <div className={cn(
          "flex gap-4 p-4 bg-white rounded-lg border border-gray-200 hover:shadow-md transition-shadow cursor-pointer",
          className
        )}>
          <div className="relative w-24 h-18 flex-shrink-0">
            <Image
              src={course.thumbnail || '/images/course-placeholder.jpg'}
              alt={course.title}
              fill
              className="object-cover rounded-md"
            />
            {course.isPreview && (
              <div className="absolute inset-0 bg-black/40 rounded-md flex items-center justify-center">
                <PlayCircle className="w-8 h-8 text-white" />
              </div>
            )}
          </div>

          <div className="flex-1 min-w-0">
            <h3 className="font-semibold text-gray-900 truncate mb-1">
              {course.title}
            </h3>
            <p className="text-sm text-gray-600 line-clamp-2 mb-2">
              {course.shortDescription}
            </p>

            <div className="flex items-center gap-4 text-sm text-gray-500">
              <div className="flex items-center gap-1">
                <Clock className="w-4 h-4" />
                <span>{formatDuration(course.duration)}</span>
              </div>
              <div className="flex items-center gap-1">
                <BookOpen className="w-4 h-4" />
                <span>{course.totalLessons}课时</span>
              </div>
              <div className="flex items-center gap-1">
                <Users className="w-4 h-4" />
                <span>{course.totalStudents}</span>
              </div>
            </div>

            {showProgress && (
              <div className="mt-3">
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
          </div>

          <div className="flex flex-col items-end justify-between">
            {formatPrice(course.price, course.originalPrice)}
            <div className="flex items-center gap-1 text-sm">
              <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
              <span className="font-medium">{course.rating.toFixed(1)}</span>
              <span className="text-gray-500">({course.reviewCount})</span>
            </div>
          </div>
        </div>
      </Link>
    );
  }

  if (variant === 'featured') {
    return (
      <Link href={`/courses/${course.id}`}>
        <div className={cn(
          "group relative bg-white rounded-xl overflow-hidden shadow-lg hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1",
          className
        )}>
          <div className="relative h-48">
            <Image
              src={course.thumbnail || '/images/course-placeholder.jpg'}
              alt={course.title}
              fill
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />

            <div className="absolute top-4 left-4">
              <span className={cn(
                "px-3 py-1 rounded-full text-xs font-medium",
                getLevelColor(course.level)
              )}>
                {getLevelText(course.level)}
              </span>
            </div>

            {course.rating >= 4.5 && (
              <div className="absolute top-4 right-4">
                <div className="flex items-center gap-1 bg-yellow-400 text-yellow-900 px-2 py-1 rounded-full text-xs font-semibold">
                  <Star className="w-3 h-3 fill-current" />
                  精选课程
                </div>
              </div>
            )}

            {showProgress && (
              <div className="absolute bottom-4 left-4 right-4">
                <div className="bg-white/90 backdrop-blur-sm rounded-lg p-2">
                  <div className="flex justify-between text-sm mb-1">
                    <span className="font-medium">学习进度</span>
                    <span className="font-bold text-blue-600">{progress}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-2">
                    <div
                      className="bg-blue-600 h-2 rounded-full transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="p-6">
            <div className="flex items-start justify-between mb-3">
              <h3 className="text-xl font-bold text-gray-900 group-hover:text-blue-600 transition-colors line-clamp-2">
                {course.title}
              </h3>
            </div>

            <p className="text-gray-600 mb-4 line-clamp-2">
              {course.shortDescription}
            </p>

            {showInstructor && (
              <div className="flex items-center gap-3 mb-4">
                <div className="w-8 h-8 relative">
                  <Image
                    src={course.instructor.avatar || '/images/avatar-placeholder.jpg'}
                    alt={course.instructor.firstName}
                    fill
                    className="object-cover rounded-full"
                  />
                </div>
                <span className="text-sm text-gray-700">
                  {course.instructor.firstName} {course.instructor.lastName}
                </span>
              </div>
            )}

            <div className="flex items-center gap-4 text-sm text-gray-500 mb-4">
              <div className="flex items-center gap-1">
                <Clock className="w-4 h-4" />
                <span>{formatDuration(course.duration)}</span>
              </div>
              <div className="flex items-center gap-1">
                <BookOpen className="w-4 h-4" />
                <span>{course.totalLessons}课时</span>
              </div>
              <div className="flex items-center gap-1">
                <Users className="w-4 h-4" />
                <span>{course.totalStudents}人</span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-4 border-t">
              <div className="flex items-center gap-1">
                <Star className="w-5 h-5 fill-yellow-400 text-yellow-400" />
                <span className="font-semibold">{course.rating.toFixed(1)}</span>
                <span className="text-gray-500 text-sm">({course.reviewCount}评价)</span>
              </div>
              {formatPrice(course.price, course.originalPrice)}
            </div>
          </div>
        </div>
      </Link>
    );
  }

  // Default variant
  return (
    <Link href={`/courses/${course.id}`}>
      <div className={cn(
        "bg-white rounded-lg border border-gray-200 overflow-hidden hover:shadow-lg transition-shadow cursor-pointer group",
        className
      )}>
        <div className="relative h-40">
          <Image
            src={course.thumbnail || '/images/course-placeholder.jpg'}
            alt={course.title}
            fill
            className="object-cover group-hover:scale-105 transition-transform duration-300"
          />

          <div className="absolute top-2 left-2">
            <span className={cn(
              "px-2 py-1 rounded text-xs font-medium",
              getLevelColor(course.level)
            )}>
              {getLevelText(course.level)}
            </span>
          </div>

          {course.isPreview && (
            <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
              <PlayCircle className="w-12 h-12 text-white" />
            </div>
          )}

          {showProgress && (
            <div className="absolute bottom-2 left-2 right-2">
              <div className="bg-white/90 backdrop-blur-sm rounded px-2 py-1">
                <div className="flex items-center gap-2">
                  <div className="flex-1 bg-gray-200 rounded-full h-1.5">
                    <div
                      className="bg-blue-600 h-1.5 rounded-full transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                  <span className="text-xs font-medium text-gray-700">{progress}%</span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="p-4">
          <h3 className="font-semibold text-gray-900 mb-2 line-clamp-2 group-hover:text-blue-600 transition-colors">
            {course.title}
          </h3>

          <p className="text-sm text-gray-600 mb-3 line-clamp-2">
            {course.shortDescription}
          </p>

          {showInstructor && (
            <div className="flex items-center gap-2 mb-3">
              <div className="w-6 h-6 relative">
                <Image
                  src={course.instructor.avatar || '/images/avatar-placeholder.jpg'}
                  alt={course.instructor.firstName}
                  fill
                  className="object-cover rounded-full"
                />
              </div>
              <span className="text-xs text-gray-700">
                {course.instructor.firstName} {course.instructor.lastName}
              </span>
            </div>
          )}

          <div className="flex items-center justify-between text-xs text-gray-500 mb-3">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                <span>{formatDuration(course.duration)}</span>
              </div>
              <div className="flex items-center gap-1">
                <Users className="w-3 h-3" />
                <span>{course.totalStudents}</span>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Star className="w-3 h-3 fill-yellow-400 text-yellow-400" />
              <span className="font-medium">{course.rating.toFixed(1)}</span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t">
            {formatPrice(course.price, course.originalPrice)}
            <div className="flex items-center gap-1 text-xs text-gray-500">
              <BookOpen className="w-3 h-3" />
              <span>{course.totalLessons}课时</span>
            </div>
          </div>
        </div>
      </div>
    </Link>
  );
};