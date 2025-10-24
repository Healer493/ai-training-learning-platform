import React, { useState } from 'react';
import {
  Search,
  Filter,
  X,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Star,
  Clock,
  DollarSign,
  Award,
  Users
} from 'lucide-react';
import { CourseLevel, CourseCategory, SearchFilters } from '@/types/course';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Checkbox } from '@/components/ui/Checkbox';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/utils';

interface CourseFiltersProps {
  categories: CourseCategory[];
  filters: SearchFilters;
  onFiltersChange: (filters: SearchFilters) => void;
  onClearFilters: () => void;
  className?: string;
}

export const CourseFilters: React.FC<CourseFiltersProps> = ({
  categories,
  filters,
  onFiltersChange,
  onClearFilters,
  className,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [expandedSections, setExpandedSections] = useState<string[]>(['categories', 'level']);

  const toggleSection = (section: string) => {
    setExpandedSections(prev =>
      prev.includes(section)
        ? prev.filter(s => s !== section)
        : [...prev, section]
    );
  };

  const handleQueryChange = (query: string) => {
    onFiltersChange({ ...filters, query });
  };

  const handleCategoryToggle = (categoryId: string) => {
    const newCategories = filters.categories.includes(categoryId)
      ? filters.categories.filter(id => id !== categoryId)
      : [...filters.categories, categoryId];
    onFiltersChange({ ...filters, categories: newCategories });
  };

  const handleLevelToggle = (level: CourseLevel) => {
    const newLevels = filters.levels.includes(level)
      ? filters.levels.filter(l => l !== level)
      : [...filters.levels, level];
    onFiltersChange({ ...filters, levels: newLevels });
  };

  const handlePriceRangeChange = (index: number, value: number) => {
    const newPriceRange = [...filters.priceRange] as [number, number];
    newPriceRange[index] = value;
    onFiltersChange({ ...filters, priceRange: newPriceRange });
  };

  const handleDurationChange = (index: number, value: number) => {
    const newDuration = [...filters.duration] as [number, number];
    newDuration[index] = value;
    onFiltersChange({ ...filters, duration: newDuration });
  };

  const handleRatingChange = (rating: number) => {
    onFiltersChange({ ...filters, rating });
  };

  const handleLanguageToggle = (language: string) => {
    const newLanguages = filters.languages.includes(language)
      ? filters.languages.filter(l => l !== language)
      : [...filters.languages, language];
    onFiltersChange({ ...filters, languages: newLanguages });
  };

  const handleCertificateToggle = () => {
    onFiltersChange({ ...filters, hasCertificate: !filters.hasCertificate });
  };

  const handleSortChange = (sortBy: string) => {
    onFiltersChange({ ...filters, sortBy });
  };

  const hasActiveFilters =
    filters.query ||
    filters.categories.length > 0 ||
    filters.levels.length > 0 ||
    filters.languages.length > 0 ||
    filters.rating > 0 ||
    filters.hasCertificate ||
    filters.priceRange[0] > 0 ||
    filters.priceRange[1] < 10000 ||
    filters.duration[0] > 0 ||
    filters.duration[1] < 1000;

  const levelOptions = [
    { value: CourseLevel.BEGINNER, label: '初级', icon: '🌱' },
    { value: CourseLevel.INTERMEDIATE, label: '中级', icon: '🚀' },
    { value: CourseLevel.ADVANCED, label: '高级', icon: '💎' },
    { value: CourseLevel.ALL_LEVELS, label: '所有级别', icon: '🌟' },
  ];

  const languageOptions = [
    { value: 'zh-CN', label: '中文' },
    { value: 'en', label: 'English' },
    { value: 'ja', label: '日本語' },
    { value: 'ko', label: '한국어' },
  ];

  const sortOptions = [
    { value: 'relevance', label: '相关性' },
    { value: 'rating_desc', label: '评分最高' },
    { value: 'students_desc', label: '学生最多' },
    { value: 'newest', label: '最新发布' },
    { value: 'price_asc', label: '价格最低' },
    { value: 'price_desc', label: '价格最高' },
  ];

  return (
    <div className={cn("bg-white rounded-lg border border-gray-200", className)}>
      {/* 搜索框 */}
      <div className="p-4 border-b border-gray-200">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
          <Input
            type="text"
            placeholder="搜索课程、讲师或关键词..."
            value={filters.query}
            onChange={(e) => handleQueryChange(e.target.value)}
            className="pl-10 pr-10"
          />
          {filters.query && (
            <button
              onClick={() => handleQueryChange('')}
              className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 快速筛选 */}
      <div className="p-4 border-b border-gray-200">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-medium text-gray-900">快速筛选</h3>
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={onClearFilters}
              className="text-red-600 hover:text-red-700"
            >
              清除所有
            </Button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant={filters.rating >= 4 ? 'default' : 'outline'}
            size="sm"
            onClick={() => handleRatingChange(filters.rating >= 4 ? 0 : 4)}
            className="flex items-center gap-1"
          >
            <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
            4星以上
          </Button>
          <Button
            variant={filters.hasCertificate ? 'default' : 'outline'}
            size="sm"
            onClick={handleCertificateToggle}
            className="flex items-center gap-1"
          >
            <Award className="w-4 h-4" />
            有证书
          </Button>
          <Button
            variant={filters.priceRange[1] === 0 ? 'default' : 'outline'}
            size="sm"
            onClick={() => handlePriceRangeChange(1, 0)}
            className="flex items-center gap-1"
          >
            <DollarSign className="w-4 h-4" />
            免费
          </Button>
        </div>
      </div>

      {/* 高级筛选 */}
      <div className="p-4">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-medium text-gray-900">高级筛选</h3>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsExpanded(!isExpanded)}
            className="text-blue-600 hover:text-blue-700"
          >
            <SlidersHorizontal className="w-4 h-4 mr-1" />
            {isExpanded ? '收起' : '展开'}
            {isExpanded ? <ChevronUp className="w-4 h-4 ml-1" /> : <ChevronDown className="w-4 h-4 ml-1" />}
          </Button>
        </div>

        {isExpanded && (
          <div className="space-y-6">
            {/* 分类筛选 */}
            <div>
              <button
                onClick={() => toggleSection('categories')}
                className="flex items-center justify-between w-full text-left font-medium text-gray-900 mb-3"
              >
                <span>课程分类</span>
                {expandedSections.includes('categories') ?
                  <ChevronUp className="w-4 h-4" /> :
                  <ChevronDown className="w-4 h-4" />
                }
              </button>
              {expandedSections.includes('categories') && (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {categories.map((category) => (
                    <label
                      key={category.id}
                      className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-2 rounded"
                    >
                      <Checkbox
                        checked={filters.categories.includes(category.id)}
                        onChange={() => handleCategoryToggle(category.id)}
                      />
                      <span className="text-sm text-gray-700">{category.name}</span>
                      {category.courseCount && (
                        <span className="text-xs text-gray-500">({category.courseCount})</span>
                      )}
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* 难度筛选 */}
            <div>
              <button
                onClick={() => toggleSection('level')}
                className="flex items-center justify-between w-full text-left font-medium text-gray-900 mb-3"
              >
                <span>课程难度</span>
                {expandedSections.includes('level') ?
                  <ChevronUp className="w-4 h-4" /> :
                  <ChevronDown className="w-4 h-4" />
                }
              </button>
              {expandedSections.includes('level') && (
                <div className="space-y-2">
                  {levelOptions.map((option) => (
                    <label
                      key={option.value}
                      className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-2 rounded"
                    >
                      <Checkbox
                        checked={filters.levels.includes(option.value as CourseLevel)}
                        onChange={() => handleLevelToggle(option.value as CourseLevel)}
                      />
                      <span className="text-sm text-gray-700">
                        {option.icon} {option.label}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* 价格范围 */}
            <div>
              <button
                onClick={() => toggleSection('price')}
                className="flex items-center justify-between w-full text-left font-medium text-gray-900 mb-3"
              >
                <span>价格范围</span>
                {expandedSections.includes('price') ?
                  <ChevronUp className="w-4 h-4" /> :
                  <ChevronDown className="w-4 h-4" />
                }
              </button>
              {expandedSections.includes('price') && (
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <Input
                      type="number"
                      placeholder="最低价格"
                      value={filters.priceRange[0] || ''}
                      onChange={(e) => handlePriceRangeChange(0, parseFloat(e.target.value) || 0)}
                      className="flex-1"
                    />
                    <span className="text-gray-500">-</span>
                    <Input
                      type="number"
                      placeholder="最高价格"
                      value={filters.priceRange[1] || ''}
                      onChange={(e) => handlePriceRangeChange(1, parseFloat(e.target.value) || 10000)}
                      className="flex-1"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onFiltersChange({ ...filters, priceRange: [0, 0] })}
                    >
                      免费
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onFiltersChange({ ...filters, priceRange: [0, 100] })}
                    >
                      ¥0-100
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onFiltersChange({ ...filters, priceRange: [100, 500] })}
                    >
                      ¥100-500
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onFiltersChange({ ...filters, priceRange: [500, 10000] })}
                    >
                      ¥500+
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* 课程时长 */}
            <div>
              <button
                onClick={() => toggleSection('duration')}
                className="flex items-center justify-between w-full text-left font-medium text-gray-900 mb-3"
              >
                <span>课程时长</span>
                {expandedSections.includes('duration') ?
                  <ChevronUp className="w-4 h-4" /> :
                  <ChevronDown className="w-4 h-4" />
                }
              </button>
              {expandedSections.includes('duration') && (
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <Input
                      type="number"
                      placeholder="最短时长(小时)"
                      value={filters.duration[0] || ''}
                      onChange={(e) => handleDurationChange(0, parseFloat(e.target.value) || 0)}
                      className="flex-1"
                    />
                    <span className="text-gray-500">-</span>
                    <Input
                      type="number"
                      placeholder="最长时长(小时)"
                      value={filters.duration[1] || ''}
                      onChange={(e) => handleDurationChange(1, parseFloat(e.target.value) || 1000)}
                      className="flex-1"
                    />
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onFiltersChange({ ...filters, duration: [0, 2] })}
                    >
                      <Clock className="w-4 h-4 mr-1" />
                      2小时内
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onFiltersChange({ ...filters, duration: [2, 5] })}
                    >
                      <Clock className="w-4 h-4 mr-1" />
                      2-5小时
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onFiltersChange({ ...filters, duration: [5, 1000] })}
                    >
                      <Clock className="w-4 h-4 mr-1" />
                      5小时以上
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* 语言筛选 */}
            <div>
              <button
                onClick={() => toggleSection('language')}
                className="flex items-center justify-between w-full text-left font-medium text-gray-900 mb-3"
              >
                <span>课程语言</span>
                {expandedSections.includes('language') ?
                  <ChevronUp className="w-4 h-4" /> :
                  <ChevronDown className="w-4 h-4" />
                }
              </button>
              {expandedSections.includes('language') && (
                <div className="space-y-2">
                  {languageOptions.map((option) => (
                    <label
                      key={option.value}
                      className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-2 rounded"
                    >
                      <Checkbox
                        checked={filters.languages.includes(option.value)}
                        onChange={() => handleLanguageToggle(option.value)}
                      />
                      <span className="text-sm text-gray-700">{option.label}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* 评分筛选 */}
            <div>
              <button
                onClick={() => toggleSection('rating')}
                className="flex items-center justify-between w-full text-left font-medium text-gray-900 mb-3"
              >
                <span>用户评分</span>
                {expandedSections.includes('rating') ?
                  <ChevronUp className="w-4 h-4" /> :
                  <ChevronDown className="w-4 h-4" />
                }
              </button>
              {expandedSections.includes('rating') && (
                <div className="space-y-2">
                  {[4.5, 4, 3.5, 3].map((rating) => (
                    <label
                      key={rating}
                      className="flex items-center space-x-2 cursor-pointer hover:bg-gray-50 p-2 rounded"
                    >
                      <Checkbox
                        checked={filters.rating >= rating}
                        onChange={() => handleRatingChange(filters.rating >= rating ? 0 : rating)}
                      />
                      <div className="flex items-center space-x-1">
                        <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
                        <span className="text-sm text-gray-700">{rating}分以上</span>
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* 排序方式 */}
            <div>
              <label className="block font-medium text-gray-900 mb-3">
                排序方式
              </label>
              <Select
                value={filters.sortBy}
                onChange={handleSortChange}
                options={sortOptions}
                className="w-full"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};