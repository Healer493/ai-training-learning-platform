import React, { useState } from 'react';
import {
  Plus,
  Search,
  Filter,
  Grid,
  List,
  BarChart3,
  BookOpen,
  Users,
  Settings,
  Eye,
  Edit,
  Trash2,
  Star,
  Clock,
  DollarSign
} from 'lucide-react';
import { Course, CourseListRequest, CourseStats, InstructorDashboard } from '@/types/course';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { CourseList } from './CourseList';
import { CourseForm } from './CourseForm';
import { CourseDetail } from './CourseDetail';
import { ChapterManager } from './ChapterManager';
import { CourseAnalytics } from './CourseAnalytics';
import { CourseFilters } from './CourseFilters';
import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/utils';
import toast from 'react-hot-toast';

type ViewMode = 'list' | 'detail' | 'create' | 'edit' | 'chapters' | 'analytics';

interface CourseManagementProps {
  mode?: 'instructor' | 'admin' | 'student';
  initialView?: ViewMode;
  className?: string;
}

export const CourseManagement: React.FC<CourseManagementProps> = ({
  mode = 'instructor',
  initialView = 'list',
  className,
}) => {
  const [currentView, setCurrentView] = useState<ViewMode>(initialView);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  // Mock data - 在实际应用中这些会从API获取
  const mockCourses: Course[] = [
    {
      id: '1',
      title: 'React 完整开发指南',
      description: '从零开始学习React，包含Hooks、Redux、Next.js等现代React开发技术栈',
      shortDescription: '全面掌握React开发技能',
      instructorId: 'inst1',
      instructor: {
        id: 'inst1',
        email: 'instructor@example.com',
        firstName: '张',
        lastName: '老师',
        role: 'instructor',
        isVerified: true,
        createdAt: '2024-01-01',
        updatedAt: '2024-01-01',
      },
      categoryId: 'cat1',
      category: {
        id: 'cat1',
        name: '前端开发',
        orderIndex: 1,
        isActive: true,
      },
      thumbnail: '/images/course1.jpg',
      price: 299,
      originalPrice: 399,
      currency: 'CNY',
      language: 'zh-CN',
      level: 'intermediate' as any,
      status: 'published' as any,
      duration: 1200, // 20小时
      totalLessons: 45,
      totalStudents: 1234,
      rating: 4.8,
      reviewCount: 156,
      tags: ['React', 'JavaScript', '前端'],
      requirements: ['HTML/CSS基础', 'JavaScript基础'],
      objectives: ['掌握React核心概念', '学会现代React开发'],
      publishedAt: '2024-01-15',
      createdAt: '2024-01-01',
      updatedAt: '2024-01-01',
    },
    // 更多课程...
  ];

  const mockStats: CourseStats = {
    totalCourses: 12,
    publishedCourses: 8,
    draftCourses: 4,
    totalStudents: 5432,
    totalRevenue: 258900,
    averageRating: 4.7,
    completionRate: 78,
    recentEnrollments: [],
    popularCourses: mockCourses.slice(0, 5),
  };

  const mockDashboard: InstructorDashboard = {
    stats: mockStats,
    recentCourses: mockCourses.slice(0, 3),
    pendingReviews: [],
    revenueChart: [
      { date: '2024-01', revenue: 15000, enrollments: 45 },
      { date: '2024-02', revenue: 22000, enrollments: 67 },
      { date: '2024-03', revenue: 28000, enrollments: 89 },
      { date: '2024-04', revenue: 35000, enrollments: 102 },
      { date: '2024-05', revenue: 42000, enrollments: 128 },
      { date: '2024-06', revenue: 48000, enrollments: 145 },
    ],
  };

  const handleCourseSelect = (course: Course) => {
    setSelectedCourse(course);
    setCurrentView('detail');
  };

  const handleCourseCreate = () => {
    setSelectedCourse(null);
    setCurrentView('create');
  };

  const handleCourseEdit = (course: Course) => {
    setSelectedCourse(course);
    setCurrentView('edit');
  };

  const handleCourseManage = (course: Course) => {
    setSelectedCourse(course);
    setCurrentView('chapters');
  };

  const handleCourseAnalytics = (course: Course) => {
    setSelectedCourse(course);
    setCurrentView('analytics');
  };

  const handleCourseSave = async (data: any) => {
    try {
      // 这里会调用API保存课程
      toast.success('课程保存成功');
      setCurrentView('list');
    } catch (error) {
      toast.error('保存失败');
    }
  };

  const handleCourseDelete = async (courseId: string) => {
    if (!confirm('确定要删除这个课程吗？')) return;

    try {
      // 这里会调用API删除课程
      toast.success('课程删除成功');
    } catch (error) {
      toast.error('删除失败');
    }
  };

  const renderHeader = () => {
    return (
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {mode === 'instructor' ? '课程管理' :
             mode === 'admin' ? '课程管理' : '我的课程'}
          </h1>
          <p className="text-gray-600 mt-1">
            {mode === 'instructor' ? '管理和创建您的课程' :
             mode === 'admin' ? '管理所有课程内容' : '查看和学习的课程'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {mode !== 'student' && (
            <Button onClick={handleCourseCreate}>
              <Plus className="w-4 h-4 mr-2" />
              创建课程
            </Button>
          )}
        </div>
      </div>
    );
  };

  const renderToolbar = () => {
    return (
      <Card className="p-4 mb-6">
        <div className="flex flex-col lg:flex-row gap-4">
          {/* 搜索框 */}
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <Input
                type="text"
                placeholder="搜索课程..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          {/* 工具按钮 */}
          <div className="flex items-center gap-2">
            <Button
              variant={viewMode === 'grid' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setViewMode('grid')}
            >
              <Grid className="w-4 h-4" />
            </Button>
            <Button
              variant={viewMode === 'list' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setViewMode('list')}
            >
              <List className="w-4 h-4" />
            </Button>
            {mode !== 'student' && (
              <Button
                variant={showFilters ? 'default' : 'outline'}
                size="sm"
                onClick={() => setShowFilters(!showFilters)}
              >
                <Filter className="w-4 h-4 mr-2" />
                筛选
              </Button>
            )}
          </div>
        </div>
      </Card>
    );
  };

  const renderNavigation = () => {
    if (currentView === 'list') return null;

    return (
      <div className="flex items-center gap-2 mb-6">
        <Button
          variant="ghost"
          onClick={() => setCurrentView('list')}
          className="text-gray-600 hover:text-gray-900"
        >
          ← 返回列表
        </Button>

        <div className="flex items-center gap-2 text-sm text-gray-500">
          <span>/</span>
          <span>
            {currentView === 'detail' ? '课程详情' :
             currentView === 'create' ? '创建课程' :
             currentView === 'edit' ? '编辑课程' :
             currentView === 'chapters' ? '章节管理' :
             currentView === 'analytics' ? '数据分析' : ''}
          </span>
          {selectedCourse && (
            <>
              <span>/</span>
              <span className="text-gray-900 font-medium">{selectedCourse.title}</span>
            </>
          )}
        </div>
      </div>
    );
  };

  const renderContent = () => {
    switch (currentView) {
      case 'list':
        return (
          <>
            {renderToolbar()}
            {showFilters && (
              <div className="mb-6">
                <CourseFilters
                  categories={[]} // 从API获取
                  filters={{
                    query: searchQuery,
                    categories: [],
                    levels: [],
                    priceRange: [0, 10000],
                    languages: [],
                    rating: 0,
                    duration: [0, 100],
                    hasCertificate: false,
                    sortBy: 'relevance',
                  }}
                  onFiltersChange={() => {}}
                  onClearFilters={() => {}}
                />
              </div>
            )}
            <CourseList
              courses={mockCourses}
              categories={[]} // 从API获取
              instructors={[]} // 从API获取
              total={mockCourses.length}
              currentPage={1}
              totalPages={1}
              onPageChange={() => {}}
              onFiltersChange={() => {}}
              onCourseSelect={handleCourseSelect}
              viewMode={viewMode}
              onCourseEdit={handleCourseEdit}
              onCourseManage={handleCourseManage}
              onCourseAnalytics={handleCourseAnalytics}
              onCourseDelete={handleCourseDelete}
            />
          </>
        );

      case 'detail':
        return selectedCourse ? (
          <CourseDetail
            course={selectedCourse}
            reviews={[]} // 从API获取
            isEnrolled={mode === 'student'}
            onEnroll={() => {}} // 学生报名功能
            onStartLearning={() => {}} // 开始学习功能
            onReview={() => {}} // 评价功能
            onShare={() => {}} // 分享功能
            onFavorite={() => {}} // 收藏功能
          />
        ) : null;

      case 'create':
      case 'edit':
        return (
          <CourseForm
            course={selectedCourse || undefined}
            categories={[]} // 从API获取
            onSubmit={handleCourseSave}
            onCancel={() => setCurrentView('list')}
          />
        );

      case 'chapters':
        return selectedCourse ? (
          <ChapterManager
            chapters={selectedCourse.chapters || []}
            onChapterCreate={() => {}}
            onChapterUpdate={() => {}}
            onChapterDelete={() => {}}
            onLessonCreate={() => {}}
            onLessonUpdate={() => {}}
            onLessonDelete={() => {}}
            onReorder={() => {}}
          />
        ) : null;

      case 'analytics':
        return (
          <CourseAnalytics
            course={selectedCourse || undefined}
            stats={mode !== 'student' ? mockStats : undefined}
            instructorDashboard={mode === 'instructor' ? mockDashboard : undefined}
            mode={mode}
            onTimeRangeChange={() => {}}
          />
        );

      default:
        return null;
    }
  };

  return (
    <div className={cn("min-h-screen bg-gray-50", className)}>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {currentView === 'list' && renderHeader()}
        {renderNavigation()}
        {renderContent()}
      </div>
    </div>
  );
};