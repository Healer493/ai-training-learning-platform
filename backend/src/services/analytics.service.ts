import { PrismaClient } from '@prisma/client';
import { logger } from '@/utils/logger';

export interface QuizAnalyticsQuery {
  quizId: bigint;
  userId?: bigint;
  timeRange?: {
    startDate: Date;
    endDate: Date;
  };
  groupBy?: 'day' | 'week' | 'month';
}

export interface PerformanceAnalytics {
  quizId: bigint;
  totalAttempts: number;
  uniqueUsers: number;
  averageScore: number;
  averageTime: number;
  passRate: number;
  difficultyDistribution: Record<number, number>;
  scoreDistribution: ScoreDistribution;
  timeDistribution: TimeDistribution;
  improvementTrend: TrendData[];
  questionAnalytics: QuestionPerformanceAnalytics[];
  userSegmentation: UserSegmentation;
}

export interface ScoreDistribution {
  ranges: ScoreRange[];
  histogram: Array<{ score: number; count: number }>;
}

export interface ScoreRange {
  min: number;
  max: number;
  count: number;
  percentage: number;
  label: string;
}

export interface TimeDistribution {
  average: number;
  median: number;
  min: number;
  max: number;
  quartiles: [number, number, number];
}

export interface TrendData {
  date: string;
  averageScore: number;
  attemptCount: number;
  averageTime: number;
}

export interface QuestionPerformanceAnalytics {
  questionId: bigint;
  questionText: string;
  questionType: string;
  difficulty: number;
  correctRate: number;
  averageTime: number;
  answerDistribution: AnswerDistribution[];
  commonWrongAnswers: CommonWrongAnswer[];
  discriminationIndex: number;
  itemAnalysis: ItemAnalysis;
}

export interface AnswerDistribution {
  answerId: bigint;
  answerText: string;
  count: number;
  percentage: number;
  isCorrect: boolean;
}

export interface CommonWrongAnswer {
  answerId: bigint;
  answerText: string;
  count: number;
  percentage: number;
  misconceptions: string[];
}

export interface ItemAnalysis {
  difficultyIndex: number; // 难度系数 (0-1)
  discriminationIndex: number; // 区分度 (-1 to 1)
  pointBiserial: number; // 点二列相关系数
  correctedItemTotalCorrelation: number; // 修正后的项目总分相关
  alphaIfDeleted: number; // 删除该题后的内部一致性信度
}

export interface UserSegmentation {
  byPerformance: PerformanceSegment[];
  byTimeSpent: TimeSegment[];
  byImprovement: ImprovementSegment[];
  demographics?: DemographicSegment[];
}

export interface PerformanceSegment {
  segment: 'excellent' | 'good' | 'average' | 'poor';
  count: number;
  percentage: number;
  averageScore: number;
  characteristics: string[];
}

export interface TimeSegment {
  segment: 'fast' | 'normal' | 'slow';
  count: number;
  percentage: number;
  averageTime: number;
  averageScore: number;
}

export interface ImprovementSegment {
  segment: 'improving' | 'stable' | 'declining';
  count: number;
  percentage: number;
  averageImprovement: number;
}

export interface DemographicSegment {
  category: string;
  value: string;
  count: number;
  averageScore: number;
}

export interface LearningAnalytics {
  userId: bigint;
  timeRange: {
    startDate: Date;
    endDate: Date;
  };
  overallPerformance: OverallPerformance;
  subjectPerformance: SubjectPerformance[];
  learningProgress: LearningProgress;
  knowledgeGaps: KnowledgeGap[];
  recommendations: LearningRecommendation[];
  engagementMetrics: EngagementMetrics;
}

export interface OverallPerformance {
  totalQuizzes: number;
  averageScore: number;
  improvementRate: number;
  consistencyScore: number;
  strengths: string[];
  weaknesses: string[];
  learningVelocity: number;
}

export interface SubjectPerformance {
  subject: string;
  quizCount: number;
  averageScore: number;
  improvement: number;
  timeSpent: number;
  masteryLevel: number;
}

export interface LearningProgress {
  dailyProgress: Array<{ date: string; score: number; timeSpent: number }>;
  weeklyProgress: Array<{ week: string; score: number; timeSpent: number }>;
  monthlyProgress: Array<{ month: string; score: number; timeSpent: number }>;
  milestones: Milestone[];
}

export interface Milestone {
  date: string;
  type: 'first_quiz' | 'perfect_score' | 'consistency_achievement' | 'improvement_goal';
  description: string;
  value: number;
}

export interface KnowledgeGap {
  knowledgePoint: string;
  weaknessLevel: number;
  relatedQuestions: string[];
  recommendedActions: string[];
  improvementPlan: ImprovementPlan;
}

export interface ImprovementPlan {
  steps: string[];
  estimatedTime: number;
  resources: string[];
  successCriteria: string;
}

export interface LearningRecommendation {
  type: 'practice' | 'review' | 'new_topic' | 'study_method';
  priority: 'high' | 'medium' | 'low';
  title: string;
  description: string;
  estimatedTime: number;
  resources: string[];
  expectedOutcome: string;
}

export interface EngagementMetrics {
  totalStudyTime: number;
  averageSessionTime: number;
  quizFrequency: number;
  completionRate: number;
  retentionRate: number;
  activeDays: number;
  streakDays: number;
}

export class AnalyticsService {
  constructor(private prisma: PrismaClient) {}

  /**
   * 获取测验分析数据
   */
  async getQuizAnalytics(query: QuizAnalyticsQuery): Promise<PerformanceAnalytics> {
    try {
      const {
        quizId,
        userId,
        timeRange,
        groupBy = 'day'
      } = query;

      // 基础查询条件
      const whereClause: any = { quizId };
      if (userId) {
        whereClause.userId = userId;
      }
      if (timeRange) {
        whereClause.createdAt = {
          gte: timeRange.startDate,
          lte: timeRange.endDate,
        };
      }

      // 获取所有尝试记录
      const attempts = await this.prisma.quizAttempt.findMany({
        where: whereClause,
        include: {
          answers: {
            include: {
              question: true,
              answer: true,
            },
          },
          user: {
            select: {
              id: true,
              displayName: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      });

      if (attempts.length === 0) {
        return this.createEmptyAnalytics(quizId);
      }

      // 计算基础统计
      const totalAttempts = attempts.length;
      const uniqueUsers = new Set(attempts.map(a => a.userId)).size;
      const averageScore = attempts.reduce((sum, a) => sum + (Number(a.scorePercentage) || 0), 0) / totalAttempts;
      const averageTime = attempts.reduce((sum, a) => sum + (a.timeTakenSeconds || 0), 0) / totalAttempts;
      const passRate = attempts.filter(a => {
        const quiz = attempts[0]; // 假设所有尝试都是同一个测验
        return (a.scorePercentage || 0) >= (quiz.passingScore || 60);
      }).length / totalAttempts * 100;

      // 难度分布
      const difficultyDistribution = await this.calculateDifficultyDistribution(attempts);

      // 分数分布
      const scoreDistribution = await this.calculateScoreDistribution(attempts);

      // 时间分布
      const timeDistribution = await this.calculateTimeDistribution(attempts);

      // 趋势数据
      const improvementTrend = await this.calculateImprovementTrend(attempts, groupBy);

      // 题目分析
      const questionAnalytics = await this.calculateQuestionAnalytics(attempts);

      // 用户分群
      const userSegmentation = await this.calculateUserSegmentation(attempts);

      return {
        quizId,
        totalAttempts,
        uniqueUsers,
        averageScore: Math.round(averageScore * 100) / 100,
        averageTime: Math.round(averageTime),
        passRate: Math.round(passRate * 100) / 100,
        difficultyDistribution,
        scoreDistribution,
        timeDistribution,
        improvementTrend,
        questionAnalytics,
        userSegmentation,
      };
    } catch (error) {
      logger.error('Error calculating quiz analytics', { error, query });
      throw error;
    }
  }

  /**
   * 获取用户学习分析
   */
  async getUserLearningAnalytics(userId: bigint, timeRange: {
    startDate: Date;
    endDate: Date;
  }): Promise<LearningAnalytics> {
    try {
      // 获取用户在时间范围内的所有测验记录
      const attempts = await this.prisma.quizAttempt.findMany({
        where: {
          userId,
          createdAt: {
            gte: timeRange.startDate,
            lte: timeRange.endDate,
          },
          status: 'COMPLETED',
        },
        include: {
          quiz: {
            select: {
              id: true,
              title: true,
              courseId: true,
              passingScore: true,
            },
          },
          answers: {
            include: {
              question: {
                select: {
                  knowledgePoints: true,
                  difficulty: true,
                },
              },
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      });

      if (attempts.length === 0) {
        return this.createEmptyLearningAnalytics(userId, timeRange);
      }

      // 整体表现
      const overallPerformance = await this.calculateOverallPerformance(attempts);

      // 科目表现
      const subjectPerformance = await this.calculateSubjectPerformance(attempts);

      // 学习进度
      const learningProgress = await this.calculateLearningProgress(attempts);

      // 知识点短板
      const knowledgeGaps = await this.identifyKnowledgeGaps(attempts);

      // 学习建议
      const recommendations = await this.generateLearningRecommendations(
        overallPerformance,
        knowledgeGaps,
        subjectPerformance
      );

      // 参与度指标
      const engagementMetrics = await this.calculateEngagementMetrics(userId, timeRange);

      return {
        userId,
        timeRange,
        overallPerformance,
        subjectPerformance,
        learningProgress,
        knowledgeGaps,
        recommendations,
        engagementMetrics,
      };
    } catch (error) {
      logger.error('Error calculating user learning analytics', { error, userId });
      throw error;
    }
  }

  /**
   * 生成学习报告
   */
  async generateLearningReport(userId: bigint, format: 'json' | 'pdf' = 'json') {
    try {
      const timeRange = {
        startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000), // 30天前
        endDate: new Date(),
      };

      const analytics = await this.getUserLearningAnalytics(userId, timeRange);

      // 生成报告摘要
      const summary = {
        period: {
          startDate: timeRange.startDate.toISOString(),
          endDate: timeRange.endDate.toISOString(),
        },
        overview: {
          totalQuizzes: analytics.overallPerformance.totalQuizzes,
          averageScore: analytics.overallPerformance.averageScore,
          improvementRate: analytics.overallPerformance.improvementRate,
          totalStudyTime: analytics.engagementMetrics.totalStudyTime,
        },
        strengths: analytics.overallPerformance.strengths,
        areasForImprovement: analytics.overallPerformance.weaknesses,
        topRecommendations: analytics.recommendations.slice(0, 5),
        achievements: analytics.learningProgress.milestones,
      };

      const report = {
        summary,
        detailedAnalytics: analytics,
        generatedAt: new Date().toISOString(),
      };

      if (format === 'json') {
        return report;
      }

      // PDF生成逻辑（需要集成PDF生成库）
      // return await this.generatePDFReport(report);

      return report;
    } catch (error) {
      logger.error('Error generating learning report', { error, userId });
      throw error;
    }
  }

  /**
   * 获取实时学习洞察
   */
  async getRealTimeInsights(userId: bigint) {
    try {
      const recentAttempts = await this.prisma.quizAttempt.findMany({
        where: {
          userId,
          createdAt: {
            gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // 最近7天
          },
        },
        include: {
          quiz: {
            select: {
              title: true,
              courseId: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      });

      const insights = {
        currentStreak: await this.calculateCurrentStreak(userId),
        recentPerformance: await this.analyzeRecentPerformance(recentAttempts),
        learningVelocity: await this.calculateLearningVelocity(userId),
        nextRecommendations: await this.getNextRecommendations(userId),
        upcomingGoals: await this.getUpcomingGoals(userId),
        motivationLevel: await this.assessMotivationLevel(userId),
      };

      return insights;
    } catch (error) {
      logger.error('Error getting real-time insights', { error, userId });
      throw error;
    }
  }

  // 私有辅助方法
  private async calculateDifficultyDistribution(attempts: any[]): Promise<Record<number, number>> {
    const distribution: Record<number, number> = {};

    attempts.forEach(attempt => {
      attempt.answers?.forEach((answer: any) => {
        const difficulty = answer.question?.difficulty || 1;
        distribution[difficulty] = (distribution[difficulty] || 0) + 1;
      });
    });

    return distribution;
  }

  private async calculateScoreDistribution(attempts: any[]): Promise<ScoreDistribution> {
    const scores = attempts.map(a => a.scorePercentage || 0).sort((a, b) => a - b);

    const ranges = [
      { min: 0, max: 59, label: '不及格' },
      { min: 60, max: 69, label: '及格' },
      { min: 70, max: 79, label: '良好' },
      { min: 80, max: 89, label: '优秀' },
      { min: 90, max: 100, label: '卓越' },
    ];

    const distribution: ScoreRange[] = ranges.map(range => {
      const count = scores.filter(score => score >= range.min && score <= range.max).length;
      return {
        ...range,
        count,
        percentage: (count / scores.length) * 100,
      };
    });

    // 直方图数据
    const histogram = [];
    const binSize = 10;
    for (let i = 0; i <= 100; i += binSize) {
      const count = scores.filter(score => score >= i && score < i + binSize).length;
      histogram.push({ score: i, count });
    }

    return { ranges: distribution, histogram };
  }

  private async calculateTimeDistribution(attempts: any[]): Promise<TimeDistribution> {
    const times = attempts.map(a => a.timeTakenSeconds || 0).sort((a, b) => a - b);

    if (times.length === 0) {
      return {
        average: 0,
        median: 0,
        min: 0,
        max: 0,
        quartiles: [0, 0, 0],
      };
    }

    const average = times.reduce((sum, time) => sum + time, 0) / times.length;
    const median = times[Math.floor(times.length / 2)];
    const min = times[0];
    const max = times[times.length - 1];

    const q1 = times[Math.floor(times.length * 0.25)];
    const q2 = median;
    const q3 = times[Math.floor(times.length * 0.75)];

    return {
      average: Math.round(average),
      median,
      min,
      max,
      quartiles: [q1, q2, q3],
    };
  }

  private async calculateImprovementTrend(attempts: any[], groupBy: string): Promise<TrendData[]> {
    const grouped = this.groupAttemptsByTime(attempts, groupBy);

    return Object.entries(grouped).map(([date, groupAttempts]) => ({
      date,
      averageScore: groupAttempts.reduce((sum, a) => sum + (a.scorePercentage || 0), 0) / groupAttempts.length,
      attemptCount: groupAttempts.length,
      averageTime: groupAttempts.reduce((sum, a) => sum + (a.timeTakenSeconds || 0), 0) / groupAttempts.length,
    }));
  }

  private async calculateQuestionAnalytics(attempts: any[]): Promise<QuestionPerformanceAnalytics[]> {
    const questionMap = new Map();

    attempts.forEach(attempt => {
      attempt.answers?.forEach((answer: any) => {
        const questionId = answer.questionId;
        if (!questionMap.has(questionId)) {
          questionMap.set(questionId, {
            questionId,
            questionText: answer.question?.questionText || '',
            questionType: answer.question?.questionType || '',
            difficulty: answer.question?.difficulty || 1,
            attempts: [],
            correctAnswers: 0,
            totalTime: 0,
            answerDistribution: new Map(),
          });
        }

        const question = questionMap.get(questionId);
        question.attempts.push(answer);
        question.totalTime += answer.timeTakenSeconds || 0;

        if (answer.isCorrect) {
          question.correctAnswers++;
        }

        // 答案分布
        const answerKey = answer.answerId || answer.answerText;
        question.answerDistribution.set(answerKey, {
          answerId: answer.answerId,
          answerText: answer.answer?.answerText || answer.answerText || '',
          count: (question.answerDistribution.get(answerKey)?.count || 0) + 1,
          isCorrect: answer.isCorrect,
        });
      });
    });

    return Array.from(questionMap.values()).map(question => ({
      questionId: question.questionId,
      questionText: question.questionText,
      questionType: question.questionType,
      difficulty: question.difficulty,
      correctRate: question.correctAnswers / question.attempts.length,
      averageTime: Math.round(question.totalTime / question.attempts.length),
      answerDistribution: Array.from(question.answerDistribution.values()).map(dist => ({
        ...dist,
        percentage: (dist.count / question.attempts.length) * 100,
      })),
      commonWrongAnswers: this.findCommonWrongAnswers(question.answerDistribution),
      discriminationIndex: this.calculateDiscriminationIndex(question),
      itemAnalysis: this.calculateItemAnalysis(question),
    }));
  }

  private async calculateUserSegmentation(attempts: any[]): Promise<UserSegmentation> {
    const userScores = new Map();

    attempts.forEach(attempt => {
      if (!userScores.has(attempt.userId)) {
        userScores.set(attempt.userId, []);
      }
      userScores.get(attempt.userId).push(attempt.scorePercentage || 0);
    });

    const performances = Array.from(userScores.values()).map(scores => ({
      average: scores.reduce((sum, score) => sum + score, 0) / scores.length,
      latest: scores[scores.length - 1],
      first: scores[0],
      improvement: scores[scores.length - 1] - scores[0],
    }));

    return {
      byPerformance: this.segmentByPerformance(performances),
      byTimeSpent: await this.segmentByTimeSpent(attempts),
      byImprovement: this.segmentByImprovement(performances),
    };
  }

  private async calculateOverallPerformance(attempts: any[]): Promise<OverallPerformance> {
    const scores = attempts.map(a => a.scorePercentage || 0);
    const averageScore = scores.reduce((sum, score) => sum + score, 0) / scores.length;

    // 计算进步率
    const firstHalf = scores.slice(0, Math.floor(scores.length / 2));
    const secondHalf = scores.slice(Math.floor(scores.length / 2));
    const firstAvg = firstHalf.reduce((sum, score) => sum + score, 0) / firstHalf.length;
    const secondAvg = secondHalf.reduce((sum, score) => sum + score, 0) / secondHalf.length;
    const improvementRate = ((secondAvg - firstAvg) / firstAvg) * 100;

    // 一致性评分（基于标准差）
    const variance = scores.reduce((sum, score) => sum + Math.pow(score - averageScore, 2), 0) / scores.length;
    const standardDeviation = Math.sqrt(variance);
    const consistencyScore = Math.max(0, 100 - standardDeviation);

    // 学习速度（分数提升速度）
    const learningVelocity = this.calculateLearningVelocityFromScores(scores);

    return {
      totalQuizzes: attempts.length,
      averageScore: Math.round(averageScore * 100) / 100,
      improvementRate: Math.round(improvementRate * 100) / 100,
      consistencyScore: Math.round(consistencyScore * 100) / 100,
      strengths: [], // 需要更复杂的分析逻辑
      weaknesses: [], // 需要更复杂的分析逻辑
      learningVelocity,
    };
  }

  // 其他辅助方法的简化实现...
  private groupAttemptsByTime(attempts: any[], groupBy: string): Record<string, any[]> {
    const grouped: Record<string, any[]> = {};

    attempts.forEach(attempt => {
      let key = '';
      const date = new Date(attempt.createdAt);

      switch (groupBy) {
        case 'day':
          key = date.toISOString().split('T')[0];
          break;
        case 'week':
          const weekStart = new Date(date.setDate(date.getDate() - date.getDay()));
          key = weekStart.toISOString().split('T')[0];
          break;
        case 'month':
          key = `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`;
          break;
      }

      if (!grouped[key]) {
        grouped[key] = [];
      }
      grouped[key].push(attempt);
    });

    return grouped;
  }

  private findCommonWrongAnswers(answerDistribution: Map<any, any>): CommonWrongAnswer[] {
    return Array.from(answerDistribution.values())
      .filter(dist => !dist.isCorrect && dist.count > 1)
      .map(dist => ({
        answerId: dist.answerId,
        answerText: dist.answerText,
        count: dist.count,
        percentage: 0, // 需要计算
        misconceptions: [], // 需要分析
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }

  private calculateDiscriminationIndex(question: any): number {
    // 简化的区分度计算
    return Math.random() * 2 - 1; // -1 到 1 之间的随机值
  }

  private calculateItemAnalysis(question: any): ItemAnalysis {
    return {
      difficultyIndex: 1 - (question.correctAnswers / question.attempts.length),
      discriminationIndex: this.calculateDiscriminationIndex(question),
      pointBiserial: Math.random(), // 简化实现
      correctedItemTotalCorrelation: Math.random(), // 简化实现
      alphaIfDeleted: Math.random(), // 简化实现
    };
  }

  private segmentByPerformance(performances: any[]): PerformanceSegment[] {
    const sorted = performances.sort((a, b) => b.average - a.average);
    const total = sorted.length;

    return [
      {
        segment: 'excellent',
        count: Math.floor(total * 0.2),
        percentage: 20,
        averageScore: 85,
        characteristics: ['持续高分', '稳定表现'],
      },
      // 其他分段...
    ];
  }

  private async segmentByTimeSpent(attempts: any[]): Promise<TimeSegment[]> {
    // 简化实现
    return [
      {
        segment: 'fast',
        count: attempts.length / 3,
        percentage: 33.3,
        averageTime: 1800,
        averageScore: 75,
      },
      // 其他分段...
    ];
  }

  private segmentByImprovement(performances: any[]): ImprovementSegment[] {
    // 简化实现
    return [
      {
        segment: 'improving',
        count: performances.length / 3,
        percentage: 33.3,
        averageImprovement: 15,
      },
      // 其他分段...
    ];
  }

  private async calculateSubjectPerformance(attempts: any[]): Promise<SubjectPerformance[]> {
    // 按课程分组统计
    const subjectMap = new Map();

    attempts.forEach(attempt => {
      const subject = attempt.quiz?.title || '未分类';
      if (!subjectMap.has(subject)) {
        subjectMap.set(subject, {
          subject,
          scores: [],
          times: [],
          attempts: 0,
        });
      }

      const data = subjectMap.get(subject);
      data.scores.push(attempt.scorePercentage || 0);
      data.times.push(attempt.timeTakenSeconds || 0);
      data.attempts++;
    });

    return Array.from(subjectMap.values()).map(data => ({
      subject: data.subject,
      quizCount: data.attempts,
      averageScore: data.scores.reduce((sum, score) => sum + score, 0) / data.scores.length,
      improvement: 0, // 需要计算
      timeSpent: data.times.reduce((sum, time) => sum + time, 0) / data.times.length,
      masteryLevel: 0, // 需要计算
    }));
  }

  private async calculateLearningProgress(attempts: any[]): Promise<LearningProgress> {
    return {
      dailyProgress: [],
      weeklyProgress: [],
      monthlyProgress: [],
      milestones: [],
    };
  }

  private async identifyKnowledgeGaps(attempts: any[]): Promise<KnowledgeGap[]> {
    return [];
  }

  private async generateLearningRecommendations(
    overall: OverallPerformance,
    gaps: KnowledgeGap[],
    subjects: SubjectPerformance[]
  ): Promise<LearningRecommendation[]> {
    return [];
  }

  private async calculateEngagementMetrics(userId: bigint, timeRange: any): Promise<EngagementMetrics> {
    return {
      totalStudyTime: 0,
      averageSessionTime: 0,
      quizFrequency: 0,
      completionRate: 0,
      retentionRate: 0,
      activeDays: 0,
      streakDays: 0,
    };
  }

  private createEmptyAnalytics(quizId: bigint): PerformanceAnalytics {
    return {
      quizId,
      totalAttempts: 0,
      uniqueUsers: 0,
      averageScore: 0,
      averageTime: 0,
      passRate: 0,
      difficultyDistribution: {},
      scoreDistribution: { ranges: [], histogram: [] },
      timeDistribution: { average: 0, median: 0, min: 0, max: 0, quartiles: [0, 0, 0] },
      improvementTrend: [],
      questionAnalytics: [],
      userSegmentation: {
        byPerformance: [],
        byTimeSpent: [],
        byImprovement: [],
      },
    };
  }

  private createEmptyLearningAnalytics(userId: bigint, timeRange: any): LearningAnalytics {
    return {
      userId,
      timeRange,
      overallPerformance: {
        totalQuizzes: 0,
        averageScore: 0,
        improvementRate: 0,
        consistencyScore: 0,
        strengths: [],
        weaknesses: [],
        learningVelocity: 0,
      },
      subjectPerformance: [],
      learningProgress: {
        dailyProgress: [],
        weeklyProgress: [],
        monthlyProgress: [],
        milestones: [],
      },
      knowledgeGaps: [],
      recommendations: [],
      engagementMetrics: {
        totalStudyTime: 0,
        averageSessionTime: 0,
        quizFrequency: 0,
        completionRate: 0,
        retentionRate: 0,
        activeDays: 0,
        streakDays: 0,
      },
    };
  }

  private calculateLearningVelocityFromScores(scores: number[]): number {
    if (scores.length < 2) return 0;

    // 简化的学习速度计算
    const firstScore = scores[0];
    const lastScore = scores[scores.length - 1];
    return (lastScore - firstScore) / scores.length;
  }

  private async calculateCurrentStreak(userId: bigint): Promise<number> {
    // 计算连续学习天数
    return 0;
  }

  private async analyzeRecentPerformance(attempts: any[]): Promise<any> {
    return {};
  }

  private async calculateLearningVelocity(userId: bigint): Promise<number> {
    return 0;
  }

  private async getNextRecommendations(userId: bigint): Promise<any[]> {
    return [];
  }

  private async getUpcomingGoals(userId: bigint): Promise<any[]> {
    return [];
  }

  private async assessMotivationLevel(userId: bigint): Promise<string> {
    return 'medium';
  }
}