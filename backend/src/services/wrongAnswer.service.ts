import { PrismaClient, ReviewStatus } from '@prisma/client';
import { logger } from '@/utils/logger';

export interface CreateWrongAnswerDto {
  userId: bigint;
  questionId: bigint;
  attemptId: bigint;
  userAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
}

export interface WrongAnswerQueryDto {
  page?: number;
  limit?: number;
  reviewStatus?: ReviewStatus;
  questionType?: string;
  difficulty?: number;
  tags?: string[];
  knowledgePoints?: string[];
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export class WrongAnswerService {
  constructor(private prisma: PrismaClient) {}

  /**
   * 记录错题
   */
  async recordWrongAnswer(data: CreateWrongAnswerDto) {
    try {
      // 检查是否已存在相同的错题记录
      const existingWrongAnswer = await this.prisma.wrongAnswer.findFirst({
        where: {
          userId: data.userId,
          questionId: data.questionId,
        },
      });

      if (existingWrongAnswer) {
        // 更新现有记录
        const updated = await this.prisma.wrongAnswer.update({
          where: { id: existingWrongAnswer.id },
          data: {
            userAnswer: data.userAnswer,
            reviewStatus: ReviewStatus.NOT_REVIEWED,
            reviewCount: { increment: 1 },
            lastReviewedAt: new Date(),
            updatedAt: new Date(),
          },
        });

        logger.info('Wrong answer updated', { wrongAnswerId: updated.id, userId: data.userId });
        return updated;
      } else {
        // 创建新记录
        const wrongAnswer = await this.prisma.wrongAnswer.create({
          data,
        });

        logger.info('Wrong answer recorded', { wrongAnswerId: wrongAnswer.id, userId: data.userId });
        return wrongAnswer;
      }
    } catch (error) {
      logger.error('Error recording wrong answer', { error, data });
      throw error;
    }
  }

  /**
   * 获取错题列表
   */
  async getWrongAnswers(userId: bigint, query: WrongAnswerQueryDto) {
    const {
      page = 1,
      limit = 20,
      reviewStatus,
      questionType,
      difficulty,
      tags,
      knowledgePoints,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = query;

    const skip = (page - 1) * limit;
    const where: any = { userId };

    if (reviewStatus) {
      where.reviewStatus = reviewStatus;
    }

    // 构建查询条件
    const questionsFilter: any = {};
    if (questionType) {
      questionsFilter.questionType = questionType;
    }
    if (difficulty !== undefined) {
      questionsFilter.difficulty = difficulty;
    }
    if (tags && tags.length > 0) {
      questionsFilter.tags = { hasSome: tags };
    }
    if (knowledgePoints && knowledgePoints.length > 0) {
      questionsFilter.knowledgePoints = { hasSome: knowledgePoints };
    }

    if (Object.keys(questionsFilter).length > 0) {
      where.question = questionsFilter;
    }

    const [wrongAnswers, total] = await Promise.all([
      this.prisma.wrongAnswer.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        include: {
          question: {
            select: {
              id: true,
              questionText: true,
              questionType: true,
              difficulty: true,
              points: true,
              explanation: true,
              tags: true,
              knowledgePoints: true,
            },
          },
          attempt: {
            select: {
              id: true,
              attemptNumber: true,
              scorePercentage: true,
              completedAt: true,
            },
          },
        },
      }),
      this.prisma.wrongAnswer.count({ where }),
    ]);

    return {
      wrongAnswers,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * 更新错题复习状态
   */
  async updateReviewStatus(wrongAnswerId: bigint, userId: bigint, status: ReviewStatus, reviewNote?: string) {
    try {
      const wrongAnswer = await this.prisma.wrongAnswer.findFirst({
        where: {
          id: wrongAnswerId,
          userId,
        },
      });

      if (!wrongAnswer) {
        throw new Error('Wrong answer not found');
      }

      const updateData: any = {
        reviewStatus: status,
        reviewCount: { increment: 1 },
        lastReviewedAt: new Date(),
        updatedAt: new Date(),
      };

      if (reviewNote) {
        updateData.reviewNote = reviewNote;
      }

      if (status === ReviewStatus.MASTERED) {
        updateData.masteredAt = new Date();
      }

      const updated = await this.prisma.wrongAnswer.update({
        where: { id: wrongAnswerId },
        data: updateData,
        include: {
          question: {
            select: {
              id: true,
              questionText: true,
              questionType: true,
              difficulty: true,
              points: true,
              explanation: true,
            },
          },
        },
      });

      logger.info('Wrong answer review status updated', { wrongAnswerId, userId, status });
      return updated;
    } catch (error) {
      logger.error('Error updating wrong answer review status', { error, wrongAnswerId, userId });
      throw error;
    }
  }

  /**
   * 批量更新错题复习状态
   */
  async batchUpdateReviewStatus(wrongAnswerIds: bigint[], userId: bigint, status: ReviewStatus) {
    try {
      const results = await this.prisma.$transaction(
        wrongAnswerIds.map(id =>
          this.prisma.wrongAnswer.updateMany({
            where: {
              id,
              userId,
            },
            data: {
              reviewStatus: status,
              reviewCount: { increment: 1 },
              lastReviewedAt: new Date(),
              updatedAt: new Date(),
              ...(status === ReviewStatus.MASTERED && { masteredAt: new Date() }),
            },
          })
        )
      );

      const updatedCount = results.reduce((sum, result) => sum + result.count, 0);

      logger.info('Batch wrong answer review status updated', {
        wrongAnswerIds,
        userId,
        status,
        updatedCount
      });

      return { updatedCount, message: `${updatedCount} wrong answers updated successfully` };
    } catch (error) {
      logger.error('Error batch updating wrong answer review status', {
        error,
        wrongAnswerIds,
        userId
      });
      throw error;
    }
  }

  /**
   * 获取错题统计信息
   */
  async getWrongAnswerStatistics(userId: bigint) {
    try {
      const [
        totalWrongAnswers,
        wrongAnswersByStatus,
        wrongAnswersByType,
        wrongAnswersByDifficulty,
        recentWrongAnswers,
        masteredCount,
      ] = await Promise.all([
        // 总错题数
        this.prisma.wrongAnswer.count({
          where: { userId },
        }),
        // 按复习状态分组
        this.prisma.wrongAnswer.groupBy({
          by: ['reviewStatus'],
          where: { userId },
          _count: true,
        }),
        // 按题目类型分组
        this.prisma.wrongAnswer.groupBy({
          by: ['questionId'],
          where: { userId },
          _count: true,
        }),
        // 按难度分组（需要通过question关联）
        this.prisma.wrongAnswer.findMany({
          where: { userId },
          include: {
            question: {
              select: { difficulty: true },
            },
          },
        }),
        // 最近的错题
        this.prisma.wrongAnswer.findMany({
          where: { userId },
          include: {
            question: {
              select: {
                id: true,
                questionText: true,
                questionType: true,
                difficulty: true,
              },
            },
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        }),
        // 已掌握的错题数
        this.prisma.wrongAnswer.count({
          where: {
            userId,
            reviewStatus: ReviewStatus.MASTERED,
          },
        }),
      ]);

      // 处理按难度分组的统计
      const difficultyStats = wrongAnswersByDifficulty.reduce((acc, wa) => {
        const difficulty = wa.question.difficulty;
        acc[difficulty] = (acc[difficulty] || 0) + 1;
        return acc;
      }, {} as Record<number, number>);

      // 计算掌握率
      const masteryRate = totalWrongAnswers > 0 ? (masteredCount / totalWrongAnswers) * 100 : 0;

      return {
        totalWrongAnswers,
        masteredCount,
        masteryRate,
        wrongAnswersByStatus,
        difficultyStats,
        recentWrongAnswers,
        needsReview: totalWrongAnswers - masteredCount,
      };
    } catch (error) {
      logger.error('Error getting wrong answer statistics', { error, userId });
      throw error;
    }
  }

  /**
   * 获取推荐复习题目
   */
  async getRecommendedReviewQuestions(userId: bigint, limit = 10) {
    try {
      // 获取需要复习的错题，优先推荐复习次数少、最近出错的
      const questions = await this.prisma.wrongAnswer.findMany({
        where: {
          userId,
          reviewStatus: {
            in: [ReviewStatus.NOT_REVIEWED, ReviewStatus.NEED_PRACTICE],
          },
        },
        include: {
          question: {
            select: {
              id: true,
              questionText: true,
              questionType: true,
              difficulty: true,
              points: true,
              tags: true,
              knowledgePoints: true,
            },
          },
        },
        orderBy: [
          { reviewCount: 'asc' },
          { createdAt: 'desc' },
        ],
        take: limit,
      });

      return questions;
    } catch (error) {
      logger.error('Error getting recommended review questions', { error, userId });
      throw error;
    }
  }

  /**
   * 删除错题记录
   */
  async deleteWrongAnswer(wrongAnswerId: bigint, userId: bigint) {
    try {
      const wrongAnswer = await this.prisma.wrongAnswer.findFirst({
        where: {
          id: wrongAnswerId,
          userId,
        },
      });

      if (!wrongAnswer) {
        throw new Error('Wrong answer not found');
      }

      await this.prisma.wrongAnswer.delete({
        where: { id: wrongAnswerId },
      });

      logger.info('Wrong answer deleted', { wrongAnswerId, userId });
      return { message: 'Wrong answer deleted successfully' };
    } catch (error) {
      logger.error('Error deleting wrong answer', { error, wrongAnswerId, userId });
      throw error;
    }
  }

  /**
   * 清空已掌握的错题
   */
  async clearMasteredWrongAnswers(userId: bigint) {
    try {
      const result = await this.prisma.wrongAnswer.deleteMany({
        where: {
          userId,
          reviewStatus: ReviewStatus.MASTERED,
        },
      });

      logger.info('Mastered wrong answers cleared', { userId, deletedCount: result.count });
      return {
        deletedCount: result.count,
        message: `${result.count} mastered wrong answers cleared successfully`
      };
    } catch (error) {
      logger.error('Error clearing mastered wrong answers', { error, userId });
      throw error;
    }
  }

  /**
   * 导出错题
   */
  async exportWrongAnswers(userId: bigint, format: 'json' | 'csv' = 'json') {
    try {
      const wrongAnswers = await this.prisma.wrongAnswer.findMany({
        where: { userId },
        include: {
          question: {
            select: {
              id: true,
              questionText: true,
              questionType: true,
              difficulty: true,
              points: true,
              explanation: true,
              tags: true,
              knowledgePoints: true,
            },
          },
          attempt: {
            select: {
              id: true,
              attemptNumber: true,
              scorePercentage: true,
              completedAt: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      const exportData = wrongAnswers.map(wa => ({
        id: wa.id.toString(),
        questionText: wa.question.questionText,
        questionType: wa.question.questionType,
        difficulty: wa.question.difficulty,
        points: wa.question.points,
        userAnswer: wa.userAnswer,
        correctAnswer: wa.correctAnswer,
        reviewStatus: wa.reviewStatus,
        reviewNote: wa.reviewNote,
        reviewCount: wa.reviewCount,
        createdAt: wa.createdAt,
        lastReviewedAt: wa.lastReviewedAt,
        masteredAt: wa.masteredAt,
        tags: wa.question.tags.join(', '),
        knowledgePoints: wa.question.knowledgePoints.join(', '),
        explanation: wa.question.explanation,
      }));

      return {
        exportedAt: new Date().toISOString(),
        total: exportData.length,
        data: exportData,
      };
    } catch (error) {
      logger.error('Error exporting wrong answers', { error, userId });
      throw error;
    }
  }
}