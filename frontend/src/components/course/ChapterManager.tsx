import React, { useState } from 'react';
import {
  Plus,
  Edit2,
  Trash2,
  GripVertical,
  ChevronDown,
  ChevronRight,
  Play,
  FileText,
  Video,
  Headphones,
  FileQuestion,
  File,
  Eye,
  EyeOff,
  Clock,
  BookOpen,
  Save,
  X
} from 'lucide-react';
import { Chapter, Lesson, LessonContentType, ChapterRequest, LessonRequest } from '@/types/course';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Textarea } from '@/components/ui/Textarea';
import { Checkbox } from '@/components/ui/Checkbox';
import { Select } from '@/components/ui/Select';
import { cn } from '@/lib/utils';
import toast from 'react-hot-toast';

interface ChapterManagerProps {
  chapters: Chapter[];
  onChapterCreate: (data: ChapterRequest) => Promise<void>;
  onChapterUpdate: (chapterId: string, data: ChapterRequest) => Promise<void>;
  onChapterDelete: (chapterId: string) => Promise<void>;
  onLessonCreate: (data: LessonRequest) => Promise<void>;
  onLessonUpdate: (lessonId: string, data: LessonRequest) => Promise<void>;
  onLessonDelete: (lessonId: string) => Promise<void>;
  onReorder: (chapters: Chapter[]) => Promise<void>;
  isLoading?: boolean;
  className?: string;
}

export const ChapterManager: React.FC<ChapterManagerProps> = ({
  chapters,
  onChapterCreate,
  onChapterUpdate,
  onChapterDelete,
  onLessonCreate,
  onLessonUpdate,
  onLessonDelete,
  onReorder,
  isLoading = false,
  className,
}) => {
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(new Set());
  const [editingChapter, setEditingChapter] = useState<string | null>(null);
  const [editingLesson, setEditingLesson] = useState<string | null>(null);
  const [newChapterTitle, setNewChapterTitle] = useState('');
  const [showAddChapter, setShowAddChapter] = useState(false);
  const [showAddLesson, setShowAddLesson] = useState<string | null>(null);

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

  const getContentTypeOptions = () => [
    { value: LessonContentType.VIDEO, label: '视频' },
    { value: LessonContentType.TEXT, label: '文本' },
    { value: LessonContentType.AUDIO, label: '音频' },
    { value: LessonContentType.QUIZ, label: '测验' },
    { value: LessonContentType.ASSIGNMENT, label: '作业' },
    { value: LessonContentType.DOCUMENT, label: '文档' },
  ];

  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
      return `${hours}h ${mins}m`;
    }
    return `${mins}m`;
  };

  const handleAddChapter = async () => {
    if (!newChapterTitle.trim()) {
      toast.error('请输入章节标题');
      return;
    }

    try {
      await onChapterCreate({
        title: newChapterTitle.trim(),
        description: '',
        orderIndex: chapters.length,
        isPublished: false,
      });

      setNewChapterTitle('');
      setShowAddChapter(false);
      toast.success('章节创建成功');
    } catch (error) {
      toast.error('创建章节失败');
    }
  };

  const handleAddLesson = async (chapterId: string, lessonData: any) => {
    try {
      await onLessonCreate({
        chapterId,
        ...lessonData,
        orderIndex: chapters.find(c => c.id === chapterId)?.lessons?.length || 0,
      });

      setShowAddLesson(null);
      toast.success('课时创建成功');
    } catch (error) {
      toast.error('创建课时失败');
    }
  };

  const handleChapterSave = async (chapterId: string, data: ChapterRequest) => {
    try {
      await onChapterUpdate(chapterId, data);
      setEditingChapter(null);
      toast.success('章节更新成功');
    } catch (error) {
      toast.error('更新章节失败');
    }
  };

  const handleLessonSave = async (lessonId: string, data: LessonRequest) => {
    try {
      await onLessonUpdate(lessonId, data);
      setEditingLesson(null);
      toast.success('课时更新成功');
    } catch (error) {
      toast.error('更新课时失败');
    }
  };

  const handleDeleteChapter = async (chapterId: string) => {
    if (!confirm('确定要删除这个章节吗？相关的课时也会被删除。')) {
      return;
    }

    try {
      await onChapterDelete(chapterId);
      toast.success('章节删除成功');
    } catch (error) {
      toast.error('删除章节失败');
    }
  };

  const handleDeleteLesson = async (lessonId: string) => {
    if (!confirm('确定要删除这个课时吗？')) {
      return;
    }

    try {
      await onLessonDelete(lessonId);
      toast.success('课时删除成功');
    } catch (error) {
      toast.error('删除课时失败');
    }
  };

  const ChapterForm: React.FC<{
    chapter?: Chapter;
    onSave: (data: ChapterRequest) => void;
    onCancel: () => void;
  }> = ({ chapter, onSave, onCancel }) => {
    const [title, setTitle] = useState(chapter?.title || '');
    const [description, setDescription] = useState(chapter?.description || '');
    const [isPublished, setIsPublished] = useState(chapter?.isPublished || false);

    return (
      <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg space-y-4">
        <Input
          placeholder="章节标题"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="font-medium"
        />
        <Textarea
          placeholder="章节描述（可选）"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
        />
        <div className="flex items-center gap-2">
          <Checkbox
            checked={isPublished}
            onChange={(e) => setIsPublished(e.target.checked)}
            label="发布章节"
          />
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={() => onSave({
              title: title.trim(),
              description: description.trim(),
              isPublished,
              orderIndex: chapter?.orderIndex || 0,
            })}
            disabled={!title.trim()}
          >
            <Save className="w-4 h-4 mr-1" />
            保存
          </Button>
          <Button size="sm" variant="outline" onClick={onCancel}>
            <X className="w-4 h-4 mr-1" />
            取消
          </Button>
        </div>
      </div>
    );
  };

  const LessonForm: React.FC<{
    chapterId: string;
    lesson?: Lesson;
    onSave: (data: LessonRequest) => void;
    onCancel: () => void;
  }> = ({ chapterId, lesson, onSave, onCancel }) => {
    const [title, setTitle] = useState(lesson?.title || '');
    const [description, setDescription] = useState(lesson?.description || '');
    const [contentType, setContentType] = useState<LessonContentType>(
      lesson?.contentType || LessonContentType.VIDEO
    );
    const [contentUrl, setContentUrl] = useState(lesson?.contentUrl || '');
    const [duration, setDuration] = useState(lesson?.duration || 0);
    const [isPreview, setIsPreview] = useState(lesson?.isPreview || false);
    const [isPublished, setIsPublished] = useState(lesson?.isPublished || false);

    return (
      <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg space-y-4 ml-8">
        <Input
          placeholder="课时标题"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="font-medium"
        />
        <Textarea
          placeholder="课时描述（可选）"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={2}
        />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Select
            label="内容类型"
            options={getContentTypeOptions()}
            value={contentType}
            onChange={(value) => setContentType(value as LessonContentType)}
          />
          <Input
            label="时长（分钟）"
            type="number"
            placeholder="0"
            value={duration || ''}
            onChange={(e) => setDuration(parseInt(e.target.value) || 0)}
            min="0"
          />
        </div>
        <Input
          label="内容链接"
          placeholder="视频链接、文档链接等"
          value={contentUrl}
          onChange={(e) => setContentUrl(e.target.value)}
        />
        <div className="flex items-center gap-4">
          <Checkbox
            checked={isPreview}
            onChange={(e) => setIsPreview(e.target.checked)}
            label="免费预览"
          />
          <Checkbox
            checked={isPublished}
            onChange={(e) => setIsPublished(e.target.checked)}
            label="发布课时"
          />
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            onClick={() => onSave({
              chapterId,
              title: title.trim(),
              description: description.trim(),
              contentType,
              contentUrl: contentUrl.trim(),
              duration,
              isPreview,
              isPublished,
              orderIndex: lesson?.orderIndex || 0,
            })}
            disabled={!title.trim()}
          >
            <Save className="w-4 h-4 mr-1" />
            保存
          </Button>
          <Button size="sm" variant="outline" onClick={onCancel}>
            <X className="w-4 h-4 mr-1" />
            取消
          </Button>
        </div>
      </div>
    );
  };

  return (
    <div className={cn("space-y-4", className)}>
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium text-gray-900">课程内容</h3>
        <Button
          onClick={() => setShowAddChapter(true)}
          disabled={showAddChapter}
        >
          <Plus className="w-4 h-4 mr-2" />
          添加章节
        </Button>
      </div>

      {/* 添加新章节 */}
      {showAddChapter && (
        <div className="p-4 bg-gray-50 border border-gray-200 rounded-lg">
          <div className="flex gap-2">
            <Input
              placeholder="新章节标题"
              value={newChapterTitle}
              onChange={(e) => setNewChapterTitle(e.target.value)}
              className="flex-1"
              onKeyPress={(e) => {
                if (e.key === 'Enter') {
                  handleAddChapter();
                }
              }}
            />
            <Button onClick={handleAddChapter} disabled={!newChapterTitle.trim()}>
              <Plus className="w-4 h-4 mr-1" />
              添加
            </Button>
            <Button variant="outline" onClick={() => {
              setShowAddChapter(false);
              setNewChapterTitle('');
            }}>
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* 章节列表 */}
      <div className="space-y-2">
        {chapters.map((chapter) => (
          <div key={chapter.id} className="border border-gray-200 rounded-lg overflow-hidden">
            {/* 章节头部 */}
            <div className="p-4 bg-white border-b border-gray-200">
              {editingChapter === chapter.id ? (
                <ChapterForm
                  chapter={chapter}
                  onSave={(data) => handleChapterSave(chapter.id, data)}
                  onCancel={() => setEditingChapter(null)}
                />
              ) : (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => toggleChapterExpand(chapter.id)}
                      className="text-gray-400 hover:text-gray-600"
                    >
                      {expandedChapters.has(chapter.id) ? (
                        <ChevronDown className="w-5 h-5" />
                      ) : (
                        <ChevronRight className="w-5 h-5" />
                      )}
                    </button>
                    <GripVertical className="w-5 h-5 text-gray-400" />
                    <div>
                      <h4 className="font-medium text-gray-900 flex items-center gap-2">
                        {chapter.title}
                        {chapter.isPublished ? (
                          <Eye className="w-4 h-4 text-green-500" />
                        ) : (
                          <EyeOff className="w-4 h-4 text-gray-400" />
                        )}
                      </h4>
                      {chapter.description && (
                        <p className="text-sm text-gray-600 mt-1">{chapter.description}</p>
                      )}
                      <div className="flex items-center gap-4 mt-2 text-sm text-gray-500">
                        <span className="flex items-center gap-1">
                          <BookOpen className="w-4 h-4" />
                          {chapter.lessons?.length || 0} 个课时
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="w-4 h-4" />
                          {formatDuration(
                            chapter.lessons?.reduce((total, lesson) => total + lesson.duration, 0) || 0
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setEditingChapter(chapter.id)}
                    >
                      <Edit2 className="w-4 h-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDeleteChapter(chapter.id)}
                      className="text-red-500 hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* 章节内容（课时列表） */}
            {expandedChapters.has(chapter.id) && editingChapter !== chapter.id && (
              <div className="p-4 bg-gray-50 space-y-2">
                {chapter.lessons?.map((lesson, index) => (
                  <div key={lesson.id}>
                    {editingLesson === lesson.id ? (
                      <LessonForm
                        chapterId={chapter.id}
                        lesson={lesson}
                        onSave={(data) => handleLessonSave(lesson.id, data)}
                        onCancel={() => setEditingLesson(null)}
                      />
                    ) : (
                      <div className="flex items-center justify-between p-3 bg-white border border-gray-200 rounded-lg">
                        <div className="flex items-center gap-3">
                          <span className="text-gray-400 font-medium w-6">
                            {index + 1}
                          </span>
                          <GripVertical className="w-4 h-4 text-gray-400" />
                          <div className={cn(
                            "p-1 rounded",
                            lesson.isPreview ? "bg-green-100" : "bg-gray-100"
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
                              {lesson.isPublished ? (
                                <Eye className="w-3 h-3 text-green-500" />
                              ) : (
                                <EyeOff className="w-3 h-3 text-gray-400" />
                              )}
                            </h5>
                            {lesson.description && (
                              <p className="text-sm text-gray-600">{lesson.description}</p>
                            )}
                            <div className="flex items-center gap-3 mt-1 text-xs text-gray-500">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />
                                {formatDuration(lesson.duration)}
                              </span>
                              <span className="capitalize">
                                {getContentTypeOptions().find(opt => opt.value === lesson.contentType)?.label}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingLesson(lesson.id)}
                          >
                            <Edit2 className="w-4 h-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDeleteLesson(lesson.id)}
                            className="text-red-500 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}

                {/* 添加新课时 */}
                {showAddLesson === chapter.id ? (
                  <LessonForm
                    chapterId={chapter.id}
                    onSave={(data) => handleAddLesson(chapter.id, data)}
                    onCancel={() => setShowAddLesson(null)}
                  />
                ) : (
                  <div className="flex justify-center pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setShowAddLesson(chapter.id)}
                      className="text-blue-600 hover:text-blue-700"
                    >
                      <Plus className="w-4 h-4 mr-1" />
                      添加课时
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {chapters.length === 0 && !showAddChapter && (
        <div className="text-center py-12 text-gray-500">
          <BookOpen className="w-16 h-16 mx-auto mb-4 text-gray-300" />
          <p className="text-lg font-medium mb-2">还没有章节</p>
          <p className="text-sm">点击上方"添加章节"按钮开始创建课程内容</p>
        </div>
      )}
    </div>
  );
};