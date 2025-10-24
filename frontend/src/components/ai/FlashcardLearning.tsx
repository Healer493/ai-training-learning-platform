'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Check,
  X,
  Plus,
  Brain,
  Clock,
  Target,
  TrendingUp,
  BookOpen,
  Star,
  Shuffle,
  Filter,
  Settings,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'react-hot-toast';

interface Flashcard {
  id: string;
  front: string;
  back: string;
  difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
  category?: string;
  tags: string[];
  reviewCount: number;
  correctCount: number;
  accuracy: number;
  lastReviewed?: Date;
  nextReview: Date;
  daysUntilReview: number;
  easeFactor: number;
  interval: number;
}

interface FlashcardStats {
  totalFlashcards: number;
  newFlashcards: number;
  learningFlashcards: number;
  matureFlashcards: number;
  dueToday: number;
  overdue: number;
  averageAccuracy: number;
  difficultyDistribution: Record<string, number>;
  categoryDistribution: Array<{ category: string; count: number }>;
  studyStreak: number;
  totalReviews: number;
}

interface FlashcardLearningProps {
  userId?: string;
  className?: string;
}

export function FlashcardLearning({ userId, className }: FlashcardLearningProps) {
  const [activeTab, setActiveTab] = useState('study');
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [studyStats, setStudyStats] = useState<FlashcardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showAnswer, setShowAnswer] = useState(false);
  const [sessionStats, setSessionStats] = useState({
    total: 0,
    correct: 0,
    studied: 0,
  });
  const [filters, setFilters] = useState({
    difficulty: [] as string[],
    category: '',
    tags: [] as string[],
  });

  // Create flashcard dialog state
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [newFlashcard, setNewFlashcard] = useState({
    front: '',
    back: '',
    difficulty: 'INTERMEDIATE' as const,
    category: '',
    tags: [] as string[],
  });

  useEffect(() => {
    loadFlashcards();
    loadStats();
  }, [filters]);

  const loadFlashcards = async () => {
    try {
      setIsLoading(true);
      const params = new URLSearchParams();
      params.set('type', 'due');

      if (filters.difficulty.length > 0) {
        filters.difficulty.forEach(d => params.append('difficulty', d));
      }
      if (filters.category) {
        params.set('category', filters.category);
      }

      const response = await fetch(`/api/ai/flashcards?${params}`);
      if (response.ok) {
        const data = await response.json();
        setFlashcards(data.data);
        setCurrentCardIndex(0);
        setIsFlipped(false);
        setShowAnswer(false);
      }
    } catch (error) {
      toast.error('加载闪卡失败');
    } finally {
      setIsLoading(false);
    }
  };

  const loadStats = async () => {
    try {
      const response = await fetch('/api/ai/flashcards/stats');
      if (response.ok) {
        const data = await response.json();
        setStudyStats(data.data);
      }
    } catch (error) {
      console.error('Failed to load flashcard stats:', error);
    }
  };

  const handleFlip = () => {
    setIsFlipped(!isFlipped);
    setShowAnswer(!showAnswer);
  };

  const handleRating = async (quality: number) => {
    if (currentCardIndex >= flashcards.length) return;

    const currentCard = flashcards[currentCardIndex];
    const startTime = Date.now(); // Simplified timing

    try {
      const response = await fetch('/api/ai/flashcards/review', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          flashcardId: currentCard.id,
          quality,
          timeSpent: 10, // Simplified
        }),
      });

      if (response.ok) {
        const data = await response.json();

        // Update the card in the list
        const updatedCards = [...flashcards];
        updatedCards[currentCardIndex] = {
          ...currentCard,
          ...data.data.flashcard,
        };
        setFlashcards(updatedCards);

        // Update session stats
        setSessionStats(prev => ({
          total: prev.total + 1,
          correct: prev.correct + (quality >= 3 ? 1 : 0),
          studied: prev.studied + 1,
        }));

        // Move to next card
        if (currentCardIndex < flashcards.length - 1) {
          setCurrentCardIndex(currentCardIndex + 1);
          setIsFlipped(false);
          setShowAnswer(false);
        } else {
          // Session complete
          toast.success('学习完成！');
          setActiveTab('stats');
        }
      }
    } catch (error) {
      toast.error('提交评价失败');
    }
  };

  const handleCreateFlashcard = async () => {
    if (!newFlashcard.front || !newFlashcard.back) {
      toast.error('请填写正面和反面内容');
      return;
    }

    try {
      const response = await fetch('/api/ai/flashcards', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(newFlashcard),
      });

      if (response.ok) {
        toast.success('闪卡创建成功');
        setCreateDialogOpen(false);
        setNewFlashcard({
          front: '',
          back: '',
          difficulty: 'INTERMEDIATE',
          category: '',
          tags: [],
        });
        loadFlashcards();
        loadStats();
      }
    } catch (error) {
      toast.error('创建闪卡失败');
    }
  };

  const handleGenerateFlashcards = async (content: string) => {
    try {
      const response = await fetch('/api/ai/flashcards/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content }),
      });

      if (response.ok) {
        const data = await response.json();
        toast.success(`生成了 ${data.data.length} 张闪卡`);
        loadFlashcards();
        loadStats();
      }
    } catch (error) {
      toast.error('生成闪卡失败');
    }
  };

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case 'BEGINNER':
        return 'bg-green-100 text-green-800';
      case 'INTERMEDIATE':
        return 'bg-blue-100 text-blue-800';
      case 'ADVANCED':
        return 'bg-purple-100 text-purple-800';
      case 'EXPERT':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-gray-100 text-gray-800';
    }
  };

  const getRatingButtonColor = (quality: number) => {
    if (quality <= 1) return 'bg-red-500 hover:bg-red-600';
    if (quality <= 3) return 'bg-yellow-500 hover:bg-yellow-600';
    return 'bg-green-500 hover:bg-green-600';
  };

  const currentCard = flashcards[currentCardIndex];
  const progress = flashcards.length > 0 ? ((currentCardIndex + 1) / flashcards.length) * 100 : 0;

  if (activeTab === 'study' && isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className={cn('space-y-6', className)}>
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <div className="flex items-center justify-between">
          <TabsList>
            <TabsTrigger value="study" className="flex items-center gap-2">
              <Brain className="h-4 w-4" />
              学习
            </TabsTrigger>
            <TabsTrigger value="create" className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              创建
            </TabsTrigger>
            <TabsTrigger value="stats" className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4" />
              统计
            </TabsTrigger>
          </TabsList>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadFlashcards()}
            >
              <RotateCcw className="h-4 w-4 mr-2" />
              刷新
            </Button>

            <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="h-4 w-4 mr-2" />
                  创建闪卡
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[425px]">
                <DialogHeader>
                  <DialogTitle>创建新闪卡</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="front">正面内容</Label>
                    <Textarea
                      id="front"
                      placeholder="输入问题或概念..."
                      value={newFlashcard.front}
                      onChange={(e) => setNewFlashcard(prev => ({ ...prev, front: e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="back">反面内容</Label>
                    <Textarea
                      id="back"
                      placeholder="输入答案或解释..."
                      value={newFlashcard.back}
                      onChange={(e) => setNewFlashcard(prev => ({ ...prev, back: e.target.value }))}
                    />
                  </div>
                  <div>
                    <Label htmlFor="difficulty">难度</Label>
                    <Select
                      value={newFlashcard.difficulty}
                      onValueChange={(value: any) => setNewFlashcard(prev => ({ ...prev, difficulty: value }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="BEGINNER">初级</SelectItem>
                        <SelectItem value="INTERMEDIATE">中级</SelectItem>
                        <SelectItem value="ADVANCED">高级</SelectItem>
                        <SelectItem value="EXPERT">专家</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="category">分类</Label>
                    <Input
                      id="category"
                      placeholder="可选分类..."
                      value={newFlashcard.category}
                      onChange={(e) => setNewFlashcard(prev => ({ ...prev, category: e.target.value }))}
                    />
                  </div>
                  <Button onClick={handleCreateFlashcard} className="w-full">
                    创建闪卡
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        <TabsContent value="study" className="space-y-4">
          {flashcards.length === 0 ? (
            <Card>
              <CardContent className="flex flex-col items-center justify-center py-12">
                <Brain className="h-12 w-12 text-muted-foreground mb-4" />
                <h3 className="text-lg font-medium mb-2">暂无需要复习的闪卡</h3>
                <p className="text-muted-foreground mb-4">
                  创建新闪卡或等待现有闪卡到达复习时间
                </p>
                <Button onClick={() => setActiveTab('create')}>
                  <Plus className="h-4 w-4 mr-2" />
                  创建闪卡
                </Button>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* Progress */}
              <div className="space-y-2">
                <div className="flex justify-between text-sm">
                  <span>进度</span>
                  <span>{currentCardIndex + 1} / {flashcards.length}</span>
                </div>
                <Progress value={progress} className="h-2" />
              </div>

              {/* Flashcard */}
              <div className="flex justify-center">
                <div className="relative w-full max-w-md">
                  <Card
                    className={cn(
                      'cursor-pointer transition-all duration-300 min-h-[300px]',
                      isFlipped && 'rotate-y-180'
                    )}
                    onClick={handleFlip}
                  >
                    <CardContent className="flex flex-col items-center justify-center p-8 min-h-[300px]">
                      {!showAnswer ? (
                        <div className="text-center space-y-4">
                          <div className="text-lg font-medium">
                            {currentCard?.front}
                          </div>
                          {currentCard?.category && (
                            <Badge variant="secondary" className="mt-2">
                              {currentCard.category}
                            </Badge>
                          )}
                          <div className="text-xs text-muted-foreground">
                            点击查看答案
                          </div>
                        </div>
                      ) : (
                        <div className="text-center space-y-4">
                          <div className="text-base">
                            {currentCard?.back}
                          </div>
                          {currentCard?.tags.length > 0 && (
                            <div className="flex flex-wrap gap-1 justify-center">
                              {currentCard.tags.map((tag, index) => (
                                <Badge key={index} variant="outline" className="text-xs">
                                  {tag}
                                </Badge>
                              ))}
                            </div>
                          )}
                          <div className="text-xs text-muted-foreground">
                            点击返回正面
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  {/* Card info */}
                  <div className="flex justify-between items-center mt-4 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <Badge className={getDifficultyColor(currentCard?.difficulty || 'INTERMEDIATE')}>
                        {currentCard?.difficulty}
                      </Badge>
                      <span>准确率: {currentCard?.accuracy}%</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="h-3 w-3" />
                      <span>间隔: {currentCard?.interval}天</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Rating buttons */}
              {showAnswer && (
                <div className="space-y-4">
                  <div className="text-center text-sm text-muted-foreground">
                    您对这个答案的掌握程度如何？
                  </div>
                  <div className="flex justify-center gap-2">
                    {[1, 2, 3, 4, 5].map((quality) => (
                      <Button
                        key={quality}
                        className={cn(
                          'flex flex-col items-center p-4 min-w-[80px]',
                          getRatingButtonColor(quality)
                        )}
                        onClick={() => handleRating(quality)}
                      >
                        <div className="text-lg mb-1">
                          {quality <= 1 && '😰'}
                          {quality === 2 && '😐'}
                          {quality === 3 && '🙂'}
                          {quality === 4 && '😊'}
                          {quality >= 5 && '🎉'}
                        </div>
                        <div className="text-xs">
                          {quality <= 1 && '完全忘记'}
                          {quality === 2 && '有点印象'}
                          {quality === 3 && '基本掌握'}
                          {quality === 4 && '比较熟悉'}
                          {quality >= 5 && '完全掌握'}
                        </div>
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              {/* Navigation */}
              <div className="flex justify-between">
                <Button
                  variant="outline"
                  onClick={() => {
                    if (currentCardIndex > 0) {
                      setCurrentCardIndex(currentCardIndex - 1);
                      setIsFlipped(false);
                      setShowAnswer(false);
                    }
                  }}
                  disabled={currentCardIndex === 0}
                >
                  <ChevronLeft className="h-4 w-4 mr-2" />
                  上一张
                </Button>

                <Button
                  variant="outline"
                  onClick={() => {
                    if (currentCardIndex < flashcards.length - 1) {
                      setCurrentCardIndex(currentCardIndex + 1);
                      setIsFlipped(false);
                      setShowAnswer(false);
                    }
                  }}
                  disabled={currentCardIndex === flashcards.length - 1}
                >
                  下一张
                  <ChevronRight className="h-4 w-4 ml-2" />
                </Button>
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="create" className="space-y-4">
          <Card>
            <CardContent className="p-6">
              <h3 className="text-lg font-medium mb-4">智能生成闪卡</h3>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="content">学习内容</Label>
                  <Textarea
                    id="content"
                    placeholder="粘贴您的学习内容，AI将自动生成闪卡..."
                    className="min-h-[200px]"
                  />
                </div>
                <Button
                  onClick={() => {
                    const content = (document.getElementById('content') as HTMLTextAreaElement)?.value;
                    if (content) {
                      handleGenerateFlashcards(content);
                    } else {
                      toast.error('请输入学习内容');
                    }
                  }}
                >
                  <Brain className="h-4 w-4 mr-2" />
                  生成闪卡
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="stats" className="space-y-4">
          {studyStats && (
            <>
              {/* Overview Stats */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">总闪卡数</p>
                        <p className="text-2xl font-bold">{studyStats.totalFlashcards}</p>
                      </div>
                      <BookOpen className="h-8 w-8 text-blue-500" />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">今日待复习</p>
                        <p className="text-2xl font-bold">{studyStats.dueToday}</p>
                      </div>
                      <Clock className="h-8 w-8 text-orange-500" />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">平均准确率</p>
                        <p className="text-2xl font-bold">{studyStats.averageAccuracy}%</p>
                      </div>
                      <Target className="h-8 w-8 text-green-500" />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-muted-foreground">学习连续天数</p>
                        <p className="text-2xl font-bold">{studyStats.studyStreak}</p>
                      </div>
                      <Star className="h-8 w-8 text-purple-500" />
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Difficulty Distribution */}
              <Card>
                <CardContent className="p-6">
                  <h3 className="text-lg font-medium mb-4">难度分布</h3>
                  <div className="space-y-3">
                    {Object.entries(studyStats.difficultyDistribution).map(([difficulty, count]) => (
                      <div key={difficulty} className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Badge className={getDifficultyColor(difficulty)}>
                            {difficulty}
                          </Badge>
                          <span className="text-sm">{count} 张</span>
                        </div>
                        <div className="flex-1 max-w-[200px] mx-4">
                          <Progress
                            value={(count / studyStats.totalFlashcards) * 100}
                            className="h-2"
                          />
                        </div>
                        <span className="text-sm text-muted-foreground">
                          {Math.round((count / studyStats.totalFlashcards) * 100)}%
                        </span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              {/* Session Stats */}
              {sessionStats.studied > 0 && (
                <Card>
                  <CardContent className="p-6">
                    <h3 className="text-lg font-medium mb-4">本次学习统计</h3>
                    <div className="grid grid-cols-3 gap-4 text-center">
                      <div>
                        <p className="text-2xl font-bold">{sessionStats.studied}</p>
                        <p className="text-sm text-muted-foreground">已学习</p>
                      </div>
                      <div>
                        <p className="text-2xl font-bold">{sessionStats.correct}</p>
                        <p className="text-sm text-muted-foreground">答对</p>
                      </div>
                      <div>
                        <p className="text-2xl font-bold">
                          {sessionStats.total > 0
                            ? Math.round((sessionStats.correct / sessionStats.total) * 100)
                            : 0}%
                        </p>
                        <p className="text-sm text-muted-foreground">准确率</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}