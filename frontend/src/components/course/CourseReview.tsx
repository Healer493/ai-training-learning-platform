import React, { useState } from 'react';
import Image from 'next/image';
import { format } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import {
  Star,
  ThumbsUp,
  MessageSquare,
  Filter,
  Search,
  ChevronDown,
  ChevronUp,
  Flag,
  Edit,
  Trash2,
  User
} from 'lucide-react';
import { Review, ReviewRequest } from '@/types/course';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Select } from '@/components/ui/Select';
import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/utils';
import toast from 'react-hot-toast';

interface CourseReviewProps {
  courseId: string;
  reviews: Review[];
  canReview?: boolean;
  canManage?: boolean;
  currentUserReview?: Review;
  averageRating: number;
  totalReviews: number;
  onSubmitReview?: (data: ReviewRequest) => Promise<void>;
  onUpdateReview?: (reviewId: string, data: ReviewRequest) => Promise<void>;
  onDeleteReview?: (reviewId: string) => Promise<void>;
  onHelpfulReview?: (reviewId: string) => Promise<void>;
  onReportReview?: (reviewId: string, reason: string) => Promise<void>;
  className?: string;
}

export const CourseReview: React.FC<CourseReviewProps> = ({
  courseId,
  reviews,
  canReview = false,
  canManage = false,
  currentUserReview,
  averageRating,
  totalReviews,
  onSubmitReview,
  onUpdateReview,
  onDeleteReview,
  onHelpfulReview,
  onReportReview,
  className,
}) => {
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [editingReview, setEditingReview] = useState(false);
  const [rating, setRating] = useState(currentUserReview?.rating || 0);
  const [comment, setComment] = useState(currentUserReview?.comment || '');
  const [isPublic, setIsPublic] = useState(currentUserReview?.isPublic ?? true);
  const [hoveredRating, setHoveredRating] = useState(0);
  const [sortBy, setSortBy] = useState('newest');
  const [filterRating, setFilterRating] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedReviews, setExpandedReviews] = useState<Set<string>>(new Set());

  const handleSubmitReview = async () => {
    if (rating === 0) {
      toast.error('请选择评分');
      return;
    }

    if (!comment.trim()) {
      toast.error('请输入评价内容');
      return;
    }

    try {
      const reviewData: ReviewRequest = {
        rating,
        comment: comment.trim(),
        isPublic,
      };

      if (editingReview && currentUserReview) {
        await onUpdateReview?.(currentUserReview.id, reviewData);
        toast.success('评价更新成功');
      } else {
        await onSubmitReview?.(reviewData);
        toast.success('评价提交成功');
      }

      setShowReviewForm(false);
      setEditingReview(false);
    } catch (error) {
      toast.error('操作失败');
    }
  };

  const handleDeleteReview = async () => {
    if (!currentUserReview) return;

    if (!confirm('确定要删除这条评价吗？')) {
      return;
    }

    try {
      await onDeleteReview?.(currentUserReview.id);
      toast.success('评价删除成功');
    } catch (error) {
      toast.error('删除失败');
    }
  };

  const handleHelpful = async (reviewId: string) => {
    try {
      await onHelpfulReview?.(reviewId);
      toast.success('感谢您的反馈');
    } catch (error) {
      toast.error('操作失败');
    }
  };

  const handleReport = async (reviewId: string) => {
    const reason = prompt('请举报原因：');
    if (!reason?.trim()) return;

    try {
      await onReportReview?.(reviewId, reason.trim());
      toast.success('举报已提交');
    } catch (error) {
      toast.error('举报失败');
    }
  };

  const toggleReviewExpand = (reviewId: string) => {
    setExpandedReviews(prev => {
      const newSet = new Set(prev);
      if (newSet.has(reviewId)) {
        newSet.delete(reviewId);
      } else {
        newSet.add(reviewId);
      }
      return newSet;
    });
  };

  const renderStars = (rating: number, interactive = false, size = 'normal') => {
    const starSize = size === 'large' ? 'w-8 h-8' : 'w-4 h-4';

    return (
      <div className="flex gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            disabled={!interactive}
            onClick={() => interactive && setRating(star)}
            onMouseEnter={() => interactive && setHoveredRating(star)}
            onMouseLeave={() => interactive && setHoveredRating(0)}
            className={cn(
              starSize,
              interactive && "cursor-pointer hover:scale-110 transition-transform"
            )}
          >
            <Star
              className={cn(
                "w-full h-full",
                star <= (interactive ? hoveredRating || rating : rating)
                  ? "fill-yellow-400 text-yellow-400"
                  : "text-gray-300"
              )}
            />
          </button>
        ))}
      </div>
    );
  };

  const getSortOptions = () => [
    { value: 'newest', label: '最新' },
    { value: 'oldest', label: '最早' },
    { value: 'highest', label: '评分最高' },
    { value: 'lowest', label: '评分最低' },
    { value: 'helpful', label: '最有用' },
  ];

  const getFilteredReviews = () => {
    let filtered = [...reviews];

    // 按评分筛选
    if (filterRating > 0) {
      filtered = filtered.filter(review => review.rating === filterRating);
    }

    // 按搜索查询筛选
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(review =>
        review.comment.toLowerCase().includes(query) ||
        `${review.user.firstName} ${review.user.lastName}`.toLowerCase().includes(query)
      );
    }

    // 排序
    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'newest':
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        case 'oldest':
          return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
        case 'highest':
          return b.rating - a.rating;
        case 'lowest':
          return a.rating - b.rating;
        case 'helpful':
          return b.helpfulCount - a.helpfulCount;
        default:
          return 0;
      }
    });

    return filtered;
  };

  const getRatingDistribution = () => {
    const distribution = [5, 4, 3, 2, 1].map(rating => ({
      rating,
      count: reviews.filter(review => review.rating === rating).length,
      percentage: reviews.length > 0 ? (reviews.filter(review => review.rating === rating).length / reviews.length) * 100 : 0,
    }));
    return distribution;
  };

  const filteredReviews = getFilteredReviews();
  const ratingDistribution = getRatingDistribution();

  return (
    <div className={cn("space-y-6", className)}>
      {/* 评分统计 */}
      <Card className="p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* 平均评分 */}
          <div className="text-center">
            <div className="text-5xl font-bold text-gray-900 mb-2">
              {averageRating.toFixed(1)}
            </div>
            <div className="flex justify-center gap-1 mb-2">
              {renderStars(Math.round(averageRating))}
            </div>
            <p className="text-gray-600">
              基于 {totalReviews} 条评价
            </p>
          </div>

          {/* 评分分布 */}
          <div className="space-y-2">
            {ratingDistribution.map(({ rating, count, percentage }) => (
              <div key={rating} className="flex items-center gap-3">
                <div className="flex items-center gap-1 w-12">
                  <span className="text-sm text-gray-600">{rating}</span>
                  <Star className="w-4 h-4 fill-yellow-400 text-yellow-400" />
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
      </Card>

      {/* 写评价 */}
      {canReview && (
        <Card className="p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-semibold text-gray-900">
              {currentUserReview ? '我的评价' : '写评价'}
            </h3>
            {currentUserReview && !showReviewForm && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditingReview(true);
                    setShowReviewForm(true);
                  }}
                >
                  <Edit className="w-4 h-4 mr-1" />
                  编辑
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDeleteReview}
                  className="text-red-500 hover:text-red-700"
                >
                  <Trash2 className="w-4 h-4 mr-1" />
                  删除
                </Button>
              </div>
            )}
          </div>

          {!showReviewForm ? (
            <div className="text-center py-8">
              {currentUserReview ? (
                <div className="space-y-4">
                  <div className="flex justify-center">
                    {renderStars(currentUserReview.rating)}
                  </div>
                  <p className="text-gray-700">{currentUserReview.comment}</p>
                  <p className="text-sm text-gray-500">
                    {format(new Date(currentUserReview.createdAt), 'yyyy年MM月dd日 HH:mm', { locale: zhCN })}
                  </p>
                </div>
              ) : (
                <div>
                  <Button onClick={() => setShowReviewForm(true)}>
                    <Star className="w-4 h-4 mr-2" />
                    写评价
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* 评分选择 */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  课程评分 *
                </label>
                <div className="flex justify-center">
                  {renderStars(rating, true, 'large')}
                </div>
                <p className="text-center text-sm text-gray-500 mt-2">
                  {rating === 0 ? '请选择评分' :
                   rating === 1 ? '非常不满意' :
                   rating === 2 ? '不满意' :
                   rating === 3 ? '一般' :
                   rating === 4 ? '满意' : '非常满意'}
                </p>
              </div>

              {/* 评价内容 */}
              <div>
                <Textarea
                  label="评价内容 *"
                  placeholder="分享您对这门课程的看法..."
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={4}
                />
              </div>

              {/* 公开设置 */}
              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="is-public"
                  checked={isPublic}
                  onChange={(e) => setIsPublic(e.target.checked)}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <label htmlFor="is-public" className="ml-2 text-sm text-gray-700">
                  公开显示我的评价
                </label>
              </div>

              {/* 操作按钮 */}
              <div className="flex gap-3 justify-end">
                <Button
                  variant="outline"
                  onClick={() => {
                    setShowReviewForm(false);
                    setEditingReview(false);
                    if (!currentUserReview) {
                      setRating(0);
                      setComment('');
                    }
                  }}
                >
                  取消
                </Button>
                <Button
                  onClick={handleSubmitReview}
                  disabled={rating === 0 || !comment.trim()}
                >
                  {editingReview ? '更新评价' : '提交评价'}
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* 评价筛选和搜索 */}
      <Card className="p-6">
        <div className="flex flex-col sm:flex-row gap-4 mb-6">
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
              <Input
                placeholder="搜索评价内容或用户..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <Select
              value={filterRating.toString()}
              onChange={(value) => setFilterRating(parseInt(value))}
              options={[
                { value: '0', label: '所有评分' },
                { value: '5', label: '5星' },
                { value: '4', label: '4星' },
                { value: '3', label: '3星' },
                { value: '2', label: '2星' },
                { value: '1', label: '1星' },
              ]}
            />

            <Select
              value={sortBy}
              onChange={setSortBy}
              options={getSortOptions()}
            />
          </div>
        </div>

        {/* 评价列表 */}
        <div className="space-y-4">
          {filteredReviews.map((review) => {
            const isExpanded = expandedReviews.has(review.id);
            const shouldTruncate = review.comment.length > 300 && !isExpanded;

            return (
              <div key={review.id} className="border-b border-gray-200 pb-4 last:border-0">
                <div className="flex items-start gap-4">
                  {/* 用户头像 */}
                  <div className="w-12 h-12 relative flex-shrink-0">
                    {review.user.avatar ? (
                      <Image
                        src={review.user.avatar}
                        alt={`${review.user.firstName} ${review.user.lastName}`}
                        fill
                        className="object-cover rounded-full"
                      />
                    ) : (
                      <div className="w-full h-full bg-gray-200 rounded-full flex items-center justify-center">
                        <User className="w-6 h-6 text-gray-400" />
                      </div>
                    )}
                  </div>

                  {/* 评价内容 */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-2">
                      <h4 className="font-medium text-gray-900">
                        {review.user.firstName} {review.user.lastName}
                      </h4>
                      <div className="flex gap-1">
                        {renderStars(review.rating)}
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-sm text-gray-500 mb-3">
                      <span>{format(new Date(review.createdAt), 'yyyy年MM月dd日', { locale: zhCN })}</span>
                      {review.updatedAt && review.updatedAt !== review.createdAt && (
                        <span>已编辑</span>
                      )}
                    </div>

                    <p className="text-gray-700 whitespace-pre-wrap">
                      {shouldTruncate ? `${review.comment.substring(0, 300)}...` : review.comment}
                    </p>

                    {review.comment.length > 300 && (
                      <button
                        onClick={() => toggleReviewExpand(review.id)}
                        className="text-blue-600 hover:text-blue-700 text-sm mt-2"
                      >
                        {isExpanded ? '收起' : '展开更多'}
                      </button>
                    )}

                    {/* 评价操作 */}
                    <div className="flex items-center gap-4 mt-4">
                      <button
                        onClick={() => handleHelpful(review.id)}
                        className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
                      >
                        <ThumbsUp className="w-4 h-4" />
                        有用 ({review.helpfulCount})
                      </button>

                      <button
                        onClick={() => handleReport(review.id)}
                        className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
                      >
                        <Flag className="w-4 h-4" />
                        举报
                      </button>

                      {canManage && (
                        <div className="flex items-center gap-2 ml-auto">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-red-500 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}

          {filteredReviews.length === 0 && (
            <div className="text-center py-12 text-gray-500">
              <MessageSquare className="w-16 h-16 mx-auto mb-4 text-gray-300" />
              <p className="text-lg font-medium mb-2">暂无评价</p>
              <p className="text-sm">
                {searchQuery || filterRating > 0
                  ? '没有找到符合条件的评价'
                  : '成为第一个评价这门课程的人吧！'}
              </p>
            </div>
          )}
        </div>
      </Card>
    </div>
  );
};