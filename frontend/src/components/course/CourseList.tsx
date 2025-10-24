import React, { useState, useCallback } from 'react';
import { useRouter } from 'next/router';
import { debounce } from 'lodash';
import { Search, Filter, Grid, List, SlidersHorizontal, ChevronDown } from 'lucide-react';
import { Course, CourseListRequest, CourseLevel, CourseCategory, User } from '@/types/course';
import { CourseCard } from './CourseCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/utils';

interface CourseListProps {
  courses: Course[];
  categories: CourseCategory[];
  instructors: User[];
  total: number;
  currentPage: number;
  totalPages: number;
  isLoading?: boolean;
  onPageChange: (page: number) => void;
  onFiltersChange: (filters: Partial<CourseListRequest>) => void;
  className?: string;
}

export const CourseList: React.FC<CourseListProps> = ({
  courses,
  categories,
  instructors,
  total,
  currentPage,
  totalPages,
  isLoading = false,
  onPageChange,
  onFiltersChange,
  className,
}) => {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState({
    categoryId: '',
    instructorId: '',
    level: '',
    sortBy: 'createdAt',
    sortOrder: 'desc',
    minPrice: '',
    maxPrice: '',
    language: '',
  });

  const debouncedSearch = useCallback(
    debounce((query: string) => {
      onFiltersChange({ search: query });
    }, 300),
    [onFiltersChange]
  );

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const query = e.target.value;
    setSearchQuery(query);
    debouncedSearch(query);
  };

  const handleFilterChange = (key: string, value: string) => {
    const newFilters = { ...filters, [key]: value };
    setFilters(newFilters);

    const apiFilters: Partial<CourseListRequest> = {};

    if (newFilters.categoryId) apiFilters.categoryId = newFilters.categoryId;
    if (newFilters.instructorId) apiFilters.instructorId = newFilters.instructorId;
    if (newFilters.level) apiFilters.level = newFilters.level as CourseLevel;
    if (newFilters.sortBy) apiFilters.sortBy = newFilters.sortBy as any;
    if (newFilters.sortOrder) apiFilters.sortOrder = newFilters.sortOrder as any;
    if (newFilters.minPrice) apiFilters.minPrice = parseFloat(newFilters.minPrice);
    if (newFilters.maxPrice) apiFilters.maxPrice = parseFloat(newFilters.maxPrice);
    if (newFilters.language) apiFilters.language = newFilters.language;

    onFiltersChange(apiFilters);
  };

  const clearFilters = () => {
    const defaultFilters = {
      categoryId: '',
      instructorId: '',
      level: '',
      sortBy: 'createdAt',
      sortOrder: 'desc',
      minPrice: '',
      maxPrice: '',
      language: '',
    };
    setFilters(defaultFilters);
    setSearchQuery('');
    onFiltersChange({});
  };

  const getLevelOptions = () => [
    { value: '', label: '所有级别' },
    { value: CourseLevel.BEGINNER, label: '初级' },
    { value: CourseLevel.INTERMEDIATE, label: '中级' },
    { value: CourseLevel.ADVANCED, label: '高级' },
    { value: CourseLevel.ALL_LEVELS, label: '所有级别' },
  ];

  const getSortOptions = () => [
    { value: 'createdAt-desc', label: '最新发布' },
    { value: 'createdAt-asc', label: '最早发布' },
    { value: 'title-asc', label: '标题 A-Z' },
    { value: 'title-desc', label: '标题 Z-A' },
    { value: 'rating-desc', label: '评分最高' },
    { value: 'students-desc', label: '学生最多' },
    { value: 'price-asc', label: '价格最低' },
    { value: 'price-desc', label: '价格最高' },
  ];

  const getLanguageOptions = () => [
    { value: '', label: '所有语言' },
    { value: 'zh-CN', label: '中文' },
    { value: 'en', label: 'English' },
  ];

  const handleSortChange = (value: string) => {
    const [sortBy, sortOrder] = value.split('-');
    handleFilterChange('sortBy', sortBy);
    handleFilterChange('sortOrder', sortOrder);
  };

  const renderPagination = () => {
    if (totalPages <= 1) return null;

    const pages = [];
    const maxVisible = 5;
    let startPage = Math.max(1, currentPage - Math.floor(maxVisible / 2));
    let endPage = Math.min(totalPages, startPage + maxVisible - 1);

    if (endPage - startPage < maxVisible - 1) {
      startPage = Math.max(1, endPage - maxVisible + 1);
    }

    for (let i = startPage; i <= endPage; i++) {
      pages.push(i);
    }

    return (
      <div className="flex items-center justify-center gap-2 mt-8">
        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(currentPage - 1)}
          disabled={currentPage === 1}
        >
          上一页
        </Button>

        {startPage > 1 && (
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(1)}
              className={currentPage === 1 ? 'bg-blue-600 text-white' : ''}
            >
              1
            </Button>
            {startPage > 2 && <span className="px-2 text-gray-500">...</span>}
          </>
        )}

        {pages.map((page) => (
          <Button
            key={page}
            variant="outline"
            size="sm"
            onClick={() => onPageChange(page)}
            className={currentPage === page ? 'bg-blue-600 text-white' : ''}
          >
            {page}
          </Button>
        ))}

        {endPage < totalPages && (
          <>
            {endPage < totalPages - 1 && <span className="px-2 text-gray-500">...</span>}
            <Button
              variant="outline"
              size="sm"
              onClick={() => onPageChange(totalPages)}
              className={currentPage === totalPages ? 'bg-blue-600 text-white' : ''}
            >
              {totalPages}
            </Button>
          </>
        )}

        <Button
          variant="outline"
          size="sm"
          onClick={() => onPageChange(currentPage + 1)}
          disabled={currentPage === totalPages}
        >
          下一页
        </Button>
      </div>
    );
  };

  const hasActiveFilters = Object.values(filters).some(value => value !== '') || searchQuery !== '';

  return (
    <div className={cn("space-y-6", className)}>
      {/* 搜索和筛选栏 */}
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <div className="flex flex-col lg:flex-row gap-4">
          {/* 搜索框 */}
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <Input
                type="text"
                placeholder="搜索课程名称、描述或关键词..."
                value={searchQuery}
                onChange={handleSearchChange}
                className="pl-10"
              />
            </div>
          </div>

          {/* 排序选择 */}
          <div className="lg:w-48">
            <Select
              value={`${filters.sortBy}-${filters.sortOrder}`}
              onChange={handleSortChange}
              options={getSortOptions()}
              className="w-full"
            />
          </div>

          {/* 视图切换 */}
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
            <Button
              variant={showFilters ? 'default' : 'outline'}
              size="sm"
              onClick={() => setShowFilters(!showFilters)}
            >
              <SlidersHorizontal className="w-4 h-4" />
              筛选
            </Button>
          </div>
        </div>

        {/* 高级筛选 */}
        {showFilters && (
          <div className="mt-4 pt-4 border-t border-gray-200">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* 分类筛选 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  课程分类
                </label>
                <Select
                  value={filters.categoryId}
                  onChange={(value) => handleFilterChange('categoryId', value)}
                  options={[
                    { value: '', label: '所有分类' },
                    ...categories.map((cat) => ({
                      value: cat.id,
                      label: cat.name,
                    })),
                  ]}
                  className="w-full"
                />
              </div>

              {/* 讲师筛选 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  授课讲师
                </label>
                <Select
                  value={filters.instructorId}
                  onChange={(value) => handleFilterChange('instructorId', value)}
                  options={[
                    { value: '', label: '所有讲师' },
                    ...instructors.map((inst) => ({
                      value: inst.id,
                      label: `${inst.firstName} ${inst.lastName}`,
                    })),
                  ]}
                  className="w-full"
                />
              </div>

              {/* 难度筛选 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  课程难度
                </label>
                <Select
                  value={filters.level}
                  onChange={(value) => handleFilterChange('level', value)}
                  options={getLevelOptions()}
                  className="w-full"
                />
              </div>

              {/* 语言筛选 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  课程语言
                </label>
                <Select
                  value={filters.language}
                  onChange={(value) => handleFilterChange('language', value)}
                  options={getLanguageOptions()}
                  className="w-full"
                />
              </div>

              {/* 价格范围 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  最低价格
                </label>
                <Input
                  type="number"
                  placeholder="最低价格"
                  value={filters.minPrice}
                  onChange={(e) => handleFilterChange('minPrice', e.target.value)}
                  min="0"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  最高价格
                </label>
                <Input
                  type="number"
                  placeholder="最高价格"
                  value={filters.maxPrice}
                  onChange={(e) => handleFilterChange('maxPrice', e.target.value)}
                  min="0"
                />
              </div>

              {/* 清除筛选按钮 */}
              <div className="flex items-end">
                <Button
                  variant="outline"
                  onClick={clearFilters}
                  disabled={!hasActiveFilters}
                  className="w-full"
                >
                  清除筛选
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* 结果统计 */}
        <div className="mt-4 flex items-center justify-between text-sm text-gray-600">
          <span>
            共找到 <span className="font-semibold text-gray-900">{total}</span> 门课程
            {hasActiveFilters && (
              <Button
                variant="link"
                onClick={clearFilters}
                className="ml-2 p-0 h-auto text-blue-600 hover:text-blue-700"
              >
                清除所有筛选
              </Button>
            )}
          </span>
          {isLoading && <span>加载中...</span>}
        </div>
      </div>

      {/* 课程列表 */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {[...Array(8)].map((_, index) => (
            <div key={index} className="animate-pulse">
              <div className="bg-gray-200 h-40 rounded-lg mb-4"></div>
              <div className="space-y-2">
                <div className="h-4 bg-gray-200 rounded w-3/4"></div>
                <div className="h-3 bg-gray-200 rounded w-1/2"></div>
                <div className="h-3 bg-gray-200 rounded w-2/3"></div>
              </div>
            </div>
          ))}
        </div>
      ) : courses.length === 0 ? (
        <div className="text-center py-12">
          <div className="text-gray-400 mb-4">
            <Search className="w-16 h-16 mx-auto" />
          </div>
          <h3 className="text-lg font-medium text-gray-900 mb-2">
            没有找到相关课程
          </h3>
          <p className="text-gray-600 mb-4">
            尝试调整搜索条件或筛选条件
          </p>
          <Button onClick={clearFilters} variant="outline">
            清除所有筛选条件
          </Button>
        </div>
      ) : (
        <>
          <div className={cn(
            viewMode === 'grid'
              ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
              : "space-y-4"
          )}>
            {courses.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                variant={viewMode === 'list' ? 'compact' : 'default'}
                showInstructor={true}
              />
            ))}
          </div>

          {/* 分页 */}
          {renderPagination()}
        </>
      )}
    </div>
  );
};