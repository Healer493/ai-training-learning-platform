import { PrismaClient, QuestionType, EntityStatus } from '@prisma/client';
import { CreateQuestionBankDto, UpdateQuestionBankDto, QuestionBankQueryDto } from '@/types/questionBank';
import { PrismaClientKnownRequestError } from '@prisma/client/runtime/library';
import { logger } from '@/utils/logger';

export class QuestionBankService {
  constructor(private prisma: PrismaClient) {}

  /**
   * 创建题库题目
   */
  async createQuestion(data: CreateQuestionBankDto, createdBy: bigint) {
    try {
      const question = await this.prisma.questionBank.create({
        data: {
          ...data,
          createdBy,
        },
        include: {
          creator: {
            select: {
              id: true,
              username: true,
              displayName: true,
            },
          },
        },
      });

      logger.info('Question bank item created', { questionId: question.id, createdBy });
      return question;
    } catch (error) {
      if (error instanceof PrismaClientKnownRequestError) {
        logger.error('Prisma error creating question', { error: error.message });
        throw new Error('Failed to create question in database');
      }
      logger.error('Error creating question bank item', { error, data });
      throw error;
    }
  }

  /**
   * 批量导入题库题目
   */
  async importQuestionsBulk(questions: CreateQuestionBankDto[], createdBy: bigint) {
    try {
      const results = await this.prisma.$transaction(
        questions.map(question =>
          this.prisma.questionBank.create({
            data: {
              ...question,
              createdBy,
            },
          })
        )
      );

      logger.info('Bulk questions imported', { count: results.length, createdBy });
      return results;
    } catch (error) {
      logger.error('Error bulk importing questions', { error, count: questions.length });
      throw error;
    }
  }

  /**
   * 获取题库题目列表
   */
  async getQuestions(query: QuestionBankQueryDto) {
    const {
      page = 1,
      limit = 20,
      questionType,
      difficulty,
      tags,
      knowledgePoints,
      search,
      status = EntityStatus.ACTIVE,
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = query;

    const skip = (page - 1) * limit;
    const where: any = { status };

    if (questionType) {
      where.questionType = questionType;
    }

    if (difficulty !== undefined) {
      where.difficulty = difficulty;
    }

    if (tags && tags.length > 0) {
      where.tags = {
        hasSome: tags,
      };
    }

    if (knowledgePoints && knowledgePoints.length > 0) {
      where.knowledgePoints = {
        hasSome: knowledgePoints,
      };
    }

    if (search) {
      where.OR = [
        { questionText: { contains: search, mode: 'insensitive' } },
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [questions, total] = await Promise.all([
      this.prisma.questionBank.findMany({
        where,
        skip,
        take: limit,
        orderBy: { [sortBy]: sortOrder },
        include: {
          creator: {
            select: {
              id: true,
              username: true,
              displayName: true,
            },
          },
        },
      }),
      this.prisma.questionBank.count({ where }),
    ]);

    return {
      questions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * 根据ID获取题库题目
   */
  async getQuestionById(id: bigint) {
    const question = await this.prisma.questionBank.findUnique({
      where: { id },
      include: {
        creator: {
          select: {
            id: true,
            username: true,
            displayName: true,
          },
        },
      },
    });

    if (!question) {
      throw new Error('Question not found');
    }

    return question;
  }

  /**
   * 更新题库题目
   */
  async updateQuestion(id: bigint, data: UpdateQuestionBankDto) {
    try {
      const question = await this.prisma.questionBank.update({
        where: { id },
        data,
        include: {
          creator: {
            select: {
              id: true,
              username: true,
              displayName: true,
            },
          },
        },
      });

      logger.info('Question bank item updated', { questionId: id });
      return question;
    } catch (error) {
      if (error instanceof PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new Error('Question not found');
      }
      logger.error('Error updating question bank item', { error, id, data });
      throw error;
    }
  }

  /**
   * 删除题库题目（软删除）
   */
  async deleteQuestion(id: bigint) {
    try {
      await this.prisma.questionBank.update({
        where: { id },
        data: { status: EntityStatus.DELETED },
      });

      logger.info('Question bank item deleted', { questionId: id });
      return { message: 'Question deleted successfully' };
    } catch (error) {
      if (error instanceof PrismaClientKnownRequestError && error.code === 'P2025') {
        throw new Error('Question not found');
      }
      logger.error('Error deleting question bank item', { error, id });
      throw error;
    }
  }

  /**
   * 获取题库统计信息
   */
  async getStatistics() {
    const [
      totalQuestions,
      questionsByType,
      questionsByDifficulty,
      averageCorrectRate,
      recentlyAdded,
    ] = await Promise.all([
      this.prisma.questionBank.count({
        where: { status: EntityStatus.ACTIVE },
      }),
      this.prisma.questionBank.groupBy({
        by: ['questionType'],
        where: { status: EntityStatus.ACTIVE },
        _count: true,
      }),
      this.prisma.questionBank.groupBy({
        by: ['difficulty'],
        where: { status: EntityStatus.ACTIVE },
        _count: true,
      }),
      this.prisma.questionBank.aggregate({
        where: { status: EntityStatus.ACTIVE },
        _avg: { correctRate: true },
      }),
      this.prisma.questionBank.findMany({
        where: { status: EntityStatus.ACTIVE },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          name: true,
          questionType: true,
          difficulty: true,
          createdAt: true,
          creator: {
            select: {
              displayName: true,
            },
          },
        },
      }),
    ]);

    return {
      totalQuestions,
      questionsByType,
      questionsByDifficulty,
      averageCorrectRate: averageCorrectRate._avg.correctRate || 0,
      recentlyAdded,
    };
  }

  /**
   * 获取热门标签
   */
  async getPopularTags(limit = 50) {
    const questions = await this.prisma.questionBank.findMany({
      where: { status: EntityStatus.ACTIVE },
      select: { tags: true },
    });

    const tagCounts = questions.reduce((acc, question) => {
      question.tags.forEach(tag => {
        acc[tag] = (acc[tag] || 0) + 1;
      });
      return acc;
    }, {} as Record<string, number>);

    return Object.entries(tagCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, limit)
      .map(([tag, count]) => ({ tag, count }));
  }

  /**
   * 获取知识点列表
   */
  async getKnowledgePoints() {
    const questions = await this.prisma.questionBank.findMany({
      where: { status: EntityStatus.ACTIVE },
      select: { knowledgePoints: true },
    });

    const knowledgePointCounts = questions.reduce((acc, question) => {
      question.knowledgePoints.forEach(point => {
        acc[point] = (acc[point] || 0) + 1;
      });
      return acc;
    }, {} as Record<string, number>);

    return Object.entries(knowledgePointCounts)
      .sort(([, a], [, b]) => b - a)
      .map(([point, count]) => ({ knowledgePoint: point, count }));
  }

  /**
   * 随机获取题目
   */
  async getRandomQuestions(params: {
    count: number;
    questionType?: QuestionType;
    difficulty?: number;
    tags?: string[];
    knowledgePoints?: string[];
  }) {
    const { count, questionType, difficulty, tags, knowledgePoints } = params;
    const where: any = { status: EntityStatus.ACTIVE };

    if (questionType) {
      where.questionType = questionType;
    }

    if (difficulty !== undefined) {
      where.difficulty = difficulty;
    }

    if (tags && tags.length > 0) {
      where.tags = { hasSome: tags };
    }

    if (knowledgePoints && knowledgePoints.length > 0) {
      where.knowledgePoints = { hasSome: knowledgePoints };
    }

    // 获取匹配的题目总数
    const totalCount = await this.prisma.questionBank.count({ where });

    if (totalCount === 0) {
      return [];
    }

    // 随机选择题目
    const questions = await this.prisma.questionBank.findMany({
      where,
      orderBy: 'random()',
      take: Math.min(count, totalCount),
      include: {
        creator: {
          select: {
            id: true,
            username: true,
            displayName: true,
          },
        },
      },
    });

    return questions;
  }

  /**
   * 更新题目使用统计
   */
  async updateUsageStats(id: bigint, isCorrect: boolean) {
    try {
      await this.prisma.questionBank.update({
        where: { id },
        data: {
          usageCount: { increment: 1 },
          correctRate: isCorrect
            ? { increment: 0.01 }
            : { decrement: 0.005 },
        },
      });

      logger.debug('Question usage stats updated', { questionId: id, isCorrect });
    } catch (error) {
      logger.error('Error updating question usage stats', { error, id, isCorrect });
    }
  }
}