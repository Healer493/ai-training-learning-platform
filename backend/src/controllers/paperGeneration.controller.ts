import { Request, Response } from 'express';
import { PaperGenerationService } from '@/services/paperGeneration.service';
import { PrismaClient } from '@prisma/client';
import { logger } from '@/utils/logger';

export class PaperGenerationController {
  private paperGenerationService: PaperGenerationService;

  constructor(private prisma: PrismaClient) {
    this.paperGenerationService = new PaperGenerationService(prisma);
  }

  /**
   * 创建组卷策略
   */
  createGenerationStrategy = async (req: Request, res: Response) => {
    try {
      const userId = BigInt(req.user!.id);
      const strategyData = {
        name: req.body.name,
        description: req.body.description,
        totalPoints: req.body.totalPoints,
        timeLimitMinutes: req.body.timeLimitMinutes,
        questionDistribution: req.body.questionDistribution,
        difficultyDistribution: req.body.difficultyDistribution,
        knowledgePointDistribution: req.body.knowledgePointDistribution,
        randomSeed: req.body.randomSeed,
        tags: req.body.tags,
        excludeQuestionIds: req.body.excludeQuestionIds,
        maxQuestionsPerType: req.body.maxQuestionsPerType,
        minQuestionsPerType: req.body.minQuestionsPerType,
      };

      const strategy = await this.paperGenerationService.createGenerationStrategy(strategyData, userId);

      res.status(201).json({
        success: true,
        message: 'Paper generation strategy created successfully',
        data: strategy,
      });
    } catch (error) {
      logger.error('Error creating paper generation strategy', { error, userId: req.user!.id });
      res.status(500).json({
        success: false,
        message: 'Failed to create paper generation strategy',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 生成试卷
   */
  generatePaper = async (req: Request, res: Response) => {
    try {
      const strategyId = BigInt(req.params.strategyId);
      const userId = BigInt(req.user!.id);

      const paper = await this.paperGenerationService.generatePaper(strategyId, userId);

      res.status(201).json({
        success: true,
        message: 'Paper generated successfully',
        data: paper,
      });
    } catch (error) {
      logger.error('Error generating paper', { error, strategyId: req.params.strategyId });
      res.status(500).json({
        success: false,
        message: 'Failed to generate paper',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 智能生成试卷
   */
  generateSmartPaper = async (req: Request, res: Response) => {
    try {
      const criteria = {
        subject: req.body.subject,
        difficulty: req.body.difficulty,
        questionCount: req.body.questionCount,
        timeLimitMinutes: req.body.timeLimitMinutes,
        knowledgePoints: req.body.knowledgePoints,
        avoidRepetition: req.body.avoidRepetition,
        previousAttempts: req.body.previousAttempts,
      };

      const paper = await this.paperGenerationService.generateSmartPaper(criteria);

      res.status(201).json({
        success: true,
        message: 'Smart paper generated successfully',
        data: paper,
      });
    } catch (error) {
      logger.error('Error generating smart paper', { error, criteria: req.body });
      res.status(500).json({
        success: false,
        message: 'Failed to generate smart paper',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 获取组卷策略列表
   */
  getGenerationStrategies = async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const skip = (page - 1) * limit;

      const [strategies, total] = await Promise.all([
        this.prisma.paperGenerationStrategy.findMany({
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: {
            creator: {
              select: {
                id: true,
                username: true,
                displayName: true,
              },
            },
            _count: {
              select: {
                generatedExams: true,
              },
            },
          },
        }),
        this.prisma.paperGenerationStrategy.count(),
      ]);

      res.json({
        success: true,
        data: {
          strategies,
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
          },
        },
      });
    } catch (error) {
      logger.error('Error getting generation strategies', { error });
      res.status(500).json({
        success: false,
        message: 'Failed to get generation strategies',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 获取生成的试卷列表
   */
  getGeneratedPapers = async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;
      const strategyId = req.query.strategyId ? BigInt(req.query.strategyId as string) : undefined;
      const skip = (page - 1) * limit;

      const where = strategyId ? { strategyId } : {};

      const [papers, total] = await Promise.all([
        this.prisma.generatedExam.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
          include: {
            strategy: {
              select: {
                id: true,
                name: true,
                description: true,
              },
            },
          },
        }),
        this.prisma.generatedExam.count({ where }),
      ]);

      res.json({
        success: true,
        data: {
          papers,
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
          },
        },
      });
    } catch (error) {
      logger.error('Error getting generated papers', { error });
      res.status(500).json({
        success: false,
        message: 'Failed to get generated papers',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 获取生成的试卷详情
   */
  getGeneratedPaperById = async (req: Request, res: Response) => {
    try {
      const id = BigInt(req.params.id);

      const paper = await this.prisma.generatedExam.findUnique({
        where: { id },
        include: {
          strategy: {
            select: {
              id: true,
              name: true,
              description: true,
              questionDistribution: true,
              difficultyDistribution: true,
              knowledgePointDistribution: true,
            },
          },
        },
      });

      if (!paper) {
        return res.status(404).json({
          success: false,
          message: 'Generated paper not found',
        });
      }

      // 获取题目详情
      const questions = await this.prisma.questionBank.findMany({
        where: {
          id: { in: paper.questionIds },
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

      res.json({
        success: true,
        data: {
          ...paper,
          questions,
        },
      });
    } catch (error) {
      logger.error('Error getting generated paper by ID', { error, id: req.params.id });
      res.status(500).json({
        success: false,
        message: 'Failed to get generated paper',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 预览试卷
   */
  previewPaper = async (req: Request, res: Response) => {
    try {
      const strategyData = {
        name: req.body.name,
        description: req.body.description,
        totalPoints: req.body.totalPoints,
        timeLimitMinutes: req.body.timeLimitMinutes,
        questionDistribution: req.body.questionDistribution,
        difficultyDistribution: req.body.difficultyDistribution,
        knowledgePointDistribution: req.body.knowledgePointDistribution,
        randomSeed: req.body.randomSeed,
        tags: req.body.tags,
        excludeQuestionIds: req.body.excludeQuestionIds,
      };

      // 创建临时策略
      const tempStrategy = {
        id: BigInt(0),
        ...strategyData,
        status: 'ACTIVE' as const,
        createdBy: BigInt(req.user!.id),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      // 生成预览试卷（不保存到数据库）
      const preview = await this.paperGenerationService.generatePaper(BigInt(0));

      res.json({
        success: true,
        message: 'Paper preview generated successfully',
        data: {
          ...preview,
          isPreview: true,
        },
      });
    } catch (error) {
      logger.error('Error previewing paper', { error, strategyData: req.body });
      res.status(500).json({
        success: false,
        message: 'Failed to preview paper',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 删除组卷策略
   */
  deleteGenerationStrategy = async (req: Request, res: Response) => {
    try {
      const id = BigInt(req.params.id);
      const userId = BigInt(req.user!.id);

      const strategy = await this.prisma.paperGenerationStrategy.findUnique({
        where: { id },
      });

      if (!strategy) {
        return res.status(404).json({
          success: false,
          message: 'Generation strategy not found',
        });
      }

      if (strategy.createdBy !== userId) {
        return res.status(403).json({
          success: false,
          message: 'Permission denied',
        });
      }

      await this.prisma.paperGenerationStrategy.update({
        where: { id },
        data: { status: 'DELETED' },
      });

      res.json({
        success: true,
        message: 'Generation strategy deleted successfully',
      });
    } catch (error) {
      logger.error('Error deleting generation strategy', { error, id: req.params.id });
      res.status(500).json({
        success: false,
        message: 'Failed to delete generation strategy',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 删除生成的试卷
   */
  deleteGeneratedPaper = async (req: Request, res: Response) => {
    try {
      const id = BigInt(req.params.id);

      const paper = await this.prisma.generatedExam.findUnique({
        where: { id },
        include: {
          strategy: {
            select: {
              createdBy: true,
            },
          },
        },
      });

      if (!paper) {
        return res.status(404).json({
          success: false,
          message: 'Generated paper not found',
        });
      }

      const userId = BigInt(req.user!.id);
      const isAdmin = req.user!.role === 'ADMIN';

      if (!isAdmin && paper.strategy?.createdBy !== userId) {
        return res.status(403).json({
          success: false,
          message: 'Permission denied',
        });
      }

      await this.prisma.generatedExam.delete({
        where: { id },
      });

      res.json({
        success: true,
        message: 'Generated paper deleted successfully',
      });
    } catch (error) {
      logger.error('Error deleting generated paper', { error, id: req.params.id });
      res.status(500).json({
        success: false,
        message: 'Failed to delete generated paper',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 导出试卷
   */
  exportPaper = async (req: Request, res: Response) => {
    try {
      const id = BigInt(req.params.id);
      const format = req.query.format as string || 'json';

      const paper = await this.prisma.generatedExam.findUnique({
        where: { id },
        include: {
          strategy: true,
        },
      });

      if (!paper) {
        return res.status(404).json({
          success: false,
          message: 'Generated paper not found',
        });
      }

      // 获取题目详情
      const questions = await this.prisma.questionBank.findMany({
        where: {
          id: { in: paper.questionIds },
        },
        select: {
          id: true,
          name: true,
          questionText: true,
          questionType: true,
          difficulty: true,
          points: true,
          explanation: true,
          correctAnswer: true,
          tags: true,
          knowledgePoints: true,
        },
      });

      const exportData = {
        paper: {
          title: paper.title,
          description: paper.description,
          totalPoints: questions.reduce((sum, q) => sum + Number(q.points), 0),
          questionCount: questions.length,
          timeLimitMinutes: paper.configData?.strategy?.timeLimitMinutes || 60,
          createdAt: paper.createdAt,
        },
        strategy: paper.strategy,
        questions: questions.map((q, index) => ({
          ...q,
          orderIndex: index + 1,
        })),
        exportedAt: new Date().toISOString(),
      };

      if (format === 'json') {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="paper-${id}.json"`);
        res.json(exportData);
      } else {
        // 可以支持其他格式如Word、PDF等
        res.status(400).json({
          success: false,
          message: 'Unsupported export format',
        });
      }
    } catch (error) {
      logger.error('Error exporting paper', { error, id: req.params.id });
      res.status(500).json({
        success: false,
        message: 'Failed to export paper',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };
}