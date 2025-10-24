import React, { useState, useCallback, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Save,
  X,
  Plus,
  Trash2,
  Upload,
  Image as ImageIcon,
  Eye,
  EyeOff,
  AlertCircle
} from 'lucide-react';
import { Course, CourseLevel, CourseCategory, CreateCourseRequest, UpdateCourseRequest } from '@/types/course';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Select } from '@/components/ui/Select';
import { Checkbox } from '@/components/ui/Checkbox';
import { cn } from '@/lib/utils';
import toast from 'react-hot-toast';

const courseFormSchema = z.object({
  title: z.string().min(1, '课程标题不能为空').max(100, '课程标题不能超过100个字符'),
  description: z.string().min(1, '课程描述不能为空').max(5000, '课程描述不能超过5000个字符'),
  shortDescription: z.string().min(1, '简短描述不能为空').max(200, '简短描述不能超过200个字符'),
  categoryId: z.string().min(1, '请选择课程分类'),
  price: z.number().min(0, '价格不能为负数'),
  originalPrice: z.number().optional(),
  currency: z.string().default('CNY'),
  language: z.string().min(1, '请选择课程语言'),
  level: z.nativeEnum(CourseLevel, { errorMap: () => ({ message: '请选择课程难度' }) }),
  tags: z.array(z.string()).default([]),
  requirements: z.array(z.string()).default([]),
  objectives: z.array(z.string()).default([]),
  thumbnail: z.any().optional(),
});

type CourseFormData = z.infer<typeof courseFormSchema>;

interface CourseFormProps {
  course?: Course;
  categories: CourseCategory[];
  onSubmit: (data: CreateCourseRequest | UpdateCourseRequest) => Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
  className?: string;
}

export const CourseForm: React.FC<CourseFormProps> = ({
  course,
  categories,
  onSubmit,
  onCancel,
  isLoading = false,
  className,
}) => {
  const [thumbnailPreview, setThumbnailPreview] = useState<string>('');
  const [isDragOver, setIsDragOver] = useState(false);
  const [newTag, setNewTag] = useState('');
  const [newRequirement, setNewRequirement] = useState('');
  const [newObjective, setNewObjective] = useState('');
  const [isPreview, setIsPreview] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isDirty },
    setValue,
    watch,
    reset,
  } = useForm<CourseFormData>({
    resolver: zodResolver(courseFormSchema),
    defaultValues: {
      title: course?.title || '',
      description: course?.description || '',
      shortDescription: course?.shortDescription || '',
      categoryId: course?.categoryId || '',
      price: course?.price || 0,
      originalPrice: course?.originalPrice || undefined,
      currency: course?.currency || 'CNY',
      language: course?.language || 'zh-CN',
      level: course?.level || CourseLevel.BEGINNER,
      tags: course?.tags || [],
      requirements: course?.requirements || [],
      objectives: course?.objectives || [],
    },
  });

  const watchedValues = watch();

  useEffect(() => {
    if (course?.thumbnail) {
      setThumbnailPreview(course.thumbnail);
    }
  }, [course?.thumbnail]);

  const handleThumbnailUpload = useCallback((file: File) => {
    if (file && file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const result = e.target?.result as string;
        setThumbnailPreview(result);
        setValue('thumbnail', file);
      };
      reader.readAsDataURL(file);
    } else {
      toast.error('请选择有效的图片文件');
    }
  }, [setValue]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);

    const files = Array.from(e.dataTransfer.files);
    const imageFile = files.find(file => file.type.startsWith('image/'));

    if (imageFile) {
      handleThumbnailUpload(imageFile);
    } else {
      toast.error('请选择图片文件');
    }
  }, [handleThumbnailUpload]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleThumbnailUpload(file);
    }
  }, [handleThumbnailUpload]);

  const addTag = useCallback(() => {
    if (newTag.trim() && !watchedValues.tags.includes(newTag.trim())) {
      setValue('tags', [...watchedValues.tags, newTag.trim()]);
      setNewTag('');
    }
  }, [newTag, watchedValues.tags, setValue]);

  const removeTag = useCallback((index: number) => {
    setValue('tags', watchedValues.tags.filter((_, i) => i !== index));
  }, [watchedValues.tags, setValue]);

  const addRequirement = useCallback(() => {
    if (newRequirement.trim()) {
      setValue('requirements', [...watchedValues.requirements, newRequirement.trim()]);
      setNewRequirement('');
    }
  }, [newRequirement, watchedValues.requirements, setValue]);

  const removeRequirement = useCallback((index: number) => {
    setValue('requirements', watchedValues.requirements.filter((_, i) => i !== index));
  }, [watchedValues.requirements, setValue]);

  const addObjective = useCallback(() => {
    if (newObjective.trim()) {
      setValue('objectives', [...watchedValues.objectives, newObjective.trim()]);
      setNewObjective('');
    }
  }, [newObjective, watchedValues.objectives, setValue]);

  const removeObjective = useCallback((index: number) => {
    setValue('objectives', watchedValues.objectives.filter((_, i) => i !== index));
  }, [watchedValues.objectives, setValue]);

  const handleFormSubmit = async (data: CourseFormData) => {
    try {
      await onSubmit(data);
      toast.success(course ? '课程更新成功' : '课程创建成功');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '操作失败');
    }
  };

  const categoryOptions = categories.map(cat => ({
    value: cat.id,
    label: cat.name,
  }));

  const levelOptions = [
    { value: CourseLevel.BEGINNER, label: '初级' },
    { value: CourseLevel.INTERMEDIATE, label: '中级' },
    { value: CourseLevel.ADVANCED, label: '高级' },
    { value: CourseLevel.ALL_LEVELS, label: '所有级别' },
  ];

  const languageOptions = [
    { value: 'zh-CN', label: '中文' },
    { value: 'en', label: 'English' },
    { value: 'ja', label: '日本語' },
    { value: 'ko', label: '한국어' },
  ];

  if (isPreview) {
    return (
      <div className="bg-white rounded-lg border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-semibold text-gray-900">课程预览</h2>
          <Button
            variant="outline"
            onClick={() => setIsPreview(false)}
          >
            <EyeOff className="w-4 h-4 mr-2" />
            退出预览
          </Button>
        </div>

        <div className="max-w-4xl mx-auto">
          <div className="bg-gray-50 rounded-lg p-6">
            <div className="aspect-video bg-gray-200 rounded-lg mb-6 flex items-center justify-center">
              {thumbnailPreview ? (
                <img
                  src={thumbnailPreview}
                  alt="课程封面"
                  className="w-full h-full object-cover rounded-lg"
                />
              ) : (
                <ImageIcon className="w-16 h-16 text-gray-400" />
              )}
            </div>

            <h1 className="text-3xl font-bold text-gray-900 mb-4">
              {watchedValues.title || '课程标题'}
            </h1>

            <p className="text-lg text-gray-600 mb-6">
              {watchedValues.shortDescription || '课程简短描述'}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
              <div className="bg-white p-4 rounded-lg border border-gray-200">
                <div className="text-sm text-gray-500 mb-1">难度等级</div>
                <div className="font-semibold">
                  {levelOptions.find(opt => opt.value === watchedValues.level)?.label}
                </div>
              </div>
              <div className="bg-white p-4 rounded-lg border border-gray-200">
                <div className="text-sm text-gray-500 mb-1">课程语言</div>
                <div className="font-semibold">
                  {languageOptions.find(opt => opt.value === watchedValues.language)?.label}
                </div>
              </div>
              <div className="bg-white p-4 rounded-lg border border-gray-200">
                <div className="text-sm text-gray-500 mb-1">课程价格</div>
                <div className="font-semibold">
                  {watchedValues.price === 0 ? '免费' : `¥${watchedValues.price}`}
                </div>
              </div>
            </div>

            <div className="mb-6">
              <h3 className="text-lg font-semibold mb-3">课程描述</h3>
              <div className="bg-white p-4 rounded-lg border border-gray-200">
                <p className="text-gray-700 whitespace-pre-wrap">
                  {watchedValues.description || '暂无课程描述'}
                </p>
              </div>
            </div>

            {watchedValues.requirements.length > 0 && (
              <div className="mb-6">
                <h3 className="text-lg font-semibold mb-3">学习要求</h3>
                <div className="bg-white p-4 rounded-lg border border-gray-200">
                  <ul className="list-disc list-inside space-y-2">
                    {watchedValues.requirements.map((req, index) => (
                      <li key={index} className="text-gray-700">{req}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {watchedValues.objectives.length > 0 && (
              <div className="mb-6">
                <h3 className="text-lg font-semibold mb-3">学习目标</h3>
                <div className="bg-white p-4 rounded-lg border border-gray-200">
                  <ul className="list-disc list-inside space-y-2">
                    {watchedValues.objectives.map((obj, index) => (
                      <li key={index} className="text-gray-700">{obj}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {watchedValues.tags.length > 0 && (
              <div>
                <h3 className="text-lg font-semibold mb-3">课程标签</h3>
                <div className="flex flex-wrap gap-2">
                  {watchedValues.tags.map((tag, index) => (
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
        </div>
      </div>
    );
  }

  return (
    <div className={cn("bg-white rounded-lg border border-gray-200", className)}>
      <div className="p-6 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold text-gray-900">
            {course ? '编辑课程' : '创建课程'}
          </h2>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => setIsPreview(true)}
              disabled={!isDirty}
            >
              <Eye className="w-4 h-4 mr-2" />
              预览
            </Button>
            <Button variant="ghost" onClick={onCancel}>
              <X className="w-4 h-4 mr-2" />
              取消
            </Button>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit(handleFormSubmit)} className="p-6 space-y-6">
        {/* 基本信息 */}
        <div className="space-y-4">
          <h3 className="text-lg font-medium text-gray-900">基本信息</h3>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <Input
                label="课程标题 *"
                placeholder="请输入课程标题"
                {...register('title')}
                error={errors.title?.message}
              />
            </div>

            <div>
              <Select
                label="课程分类 *"
                options={categoryOptions}
                {...register('categoryId')}
                error={errors.categoryId?.message}
              />
            </div>
          </div>

          <div>
            <Textarea
              label="简短描述 *"
              placeholder="请输入课程简短描述（200字以内）"
              rows={2}
              {...register('shortDescription')}
              error={errors.shortDescription?.message}
            />
          </div>

          <div>
            <Textarea
              label="详细描述 *"
              placeholder="请输入课程详细描述"
              rows={6}
              {...register('description')}
              error={errors.description?.message}
            />
          </div>
        </div>

        {/* 课程封面 */}
        <div className="space-y-4">
          <h3 className="text-lg font-medium text-gray-900">课程封面</h3>

          <div
            className={cn(
              "border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors",
              isDragOver
                ? "border-blue-500 bg-blue-50"
                : "border-gray-300 hover:border-gray-400"
            )}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
          >
            {thumbnailPreview ? (
              <div className="space-y-4">
                <img
                  src={thumbnailPreview}
                  alt="课程封面预览"
                  className="w-full max-w-md mx-auto h-48 object-cover rounded-lg"
                />
                <div className="flex items-center justify-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setThumbnailPreview('');
                      setValue('thumbnail', null);
                    }}
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    删除图片
                  </Button>
                  <label className="cursor-pointer">
                    <Button type="button" variant="outline" asChild>
                      <span>
                        <Upload className="w-4 h-4 mr-2" />
                        重新上传
                      </span>
                    </Button>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleFileSelect}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <ImageIcon className="w-12 h-12 text-gray-400 mx-auto" />
                <div>
                  <p className="text-gray-600">拖拽图片到此处或点击上传</p>
                  <p className="text-sm text-gray-500">支持 JPG、PNG、GIF 格式，建议尺寸 1280x720</p>
                </div>
                <label className="cursor-pointer">
                  <Button type="button" variant="outline" asChild>
                    <span>
                      <Upload className="w-4 h-4 mr-2" />
                      选择图片
                    </span>
                  </Button>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                </label>
              </div>
            )}
          </div>
        </div>

        {/* 课程设置 */}
        <div className="space-y-4">
          <h3 className="text-lg font-medium text-gray-900">课程设置</h3>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <Input
                label="课程价格 (¥) *"
                type="number"
                placeholder="0"
                min="0"
                step="0.01"
                {...register('price', { valueAsNumber: true })}
                error={errors.price?.message}
              />
            </div>

            <div>
              <Input
                label="原价 (¥)"
                type="number"
                placeholder="0"
                min="0"
                step="0.01"
                {...register('originalPrice', { valueAsNumber: true })}
              />
            </div>

            <div>
              <Select
                label="课程语言 *"
                options={languageOptions}
                {...register('language')}
                error={errors.language?.message}
              />
            </div>

            <div>
              <Select
                label="课程难度 *"
                options={levelOptions}
                {...register('level')}
                error={errors.level?.message}
              />
            </div>
          </div>
        </div>

        {/* 课程标签 */}
        <div className="space-y-4">
          <h3 className="text-lg font-medium text-gray-900">课程标签</h3>

          <div className="flex items-center gap-2">
            <Input
              placeholder="输入标签后按回车或点击添加"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addTag();
                }
              }}
              className="flex-1"
            />
            <Button type="button" onClick={addTag} disabled={!newTag.trim()}>
              <Plus className="w-4 h-4" />
            </Button>
          </div>

          {watchedValues.tags.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {watchedValues.tags.map((tag, index) => (
                <span
                  key={index}
                  className="inline-flex items-center gap-1 px-3 py-1 bg-blue-100 text-blue-800 rounded-full text-sm"
                >
                  {tag}
                  <button
                    type="button"
                    onClick={() => removeTag(index)}
                    className="hover:text-blue-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* 学习要求 */}
        <div className="space-y-4">
          <h3 className="text-lg font-medium text-gray-900">学习要求</h3>

          <div className="flex items-center gap-2">
            <Input
              placeholder="输入学习要求"
              value={newRequirement}
              onChange={(e) => setNewRequirement(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addRequirement();
                }
              }}
              className="flex-1"
            />
            <Button type="button" onClick={addRequirement} disabled={!newRequirement.trim()}>
              <Plus className="w-4 h-4" />
            </Button>
          </div>

          {watchedValues.requirements.length > 0 && (
            <div className="space-y-2">
              {watchedValues.requirements.map((requirement, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                >
                  <span className="text-gray-700">{requirement}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeRequirement(index)}
                  >
                    <Trash2 className="w-4 h-4 text-red-500" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 学习目标 */}
        <div className="space-y-4">
          <h3 className="text-lg font-medium text-gray-900">学习目标</h3>

          <div className="flex items-center gap-2">
            <Input
              placeholder="输入学习目标"
              value={newObjective}
              onChange={(e) => setNewObjective(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addObjective();
                }
              }}
              className="flex-1"
            />
            <Button type="button" onClick={addObjective} disabled={!newObjective.trim()}>
              <Plus className="w-4 h-4" />
            </Button>
          </div>

          {watchedValues.objectives.length > 0 && (
            <div className="space-y-2">
              {watchedValues.objectives.map((objective, index) => (
                <div
                  key={index}
                  className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                >
                  <span className="text-gray-700">{objective}</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => removeObjective(index)}
                  >
                    <Trash2 className="w-4 h-4 text-red-500" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 表单操作 */}
        <div className="flex items-center justify-end gap-4 pt-6 border-t border-gray-200">
          <Button variant="outline" onClick={onCancel} disabled={isLoading}>
            取消
          </Button>
          <Button type="submit" disabled={isLoading || !isDirty}>
            <Save className="w-4 h-4 mr-2" />
            {isLoading ? '保存中...' : (course ? '更新课程' : '创建课程')}
          </Button>
        </div>
      </form>
    </div>
  );
};