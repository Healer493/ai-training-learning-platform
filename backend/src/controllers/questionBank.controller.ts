import { Request, Response } from 'express';
import { QuestionBankService } from '@/services/questionBank.service';
import { PrismaClient } from '@prisma/client';
import { logger } from '@/utils/logger';
import {
  CreateQuestionBankDto,
  UpdateQuestionBankDto,
  QuestionBankQueryDto,
  BulkImportQuestionDto,
  PaperGenerationRequest
} from '@/types/questionBank';
import { validate as isUuid } from 'uuid';

export class QuestionBankController {
  private questionBankService: QuestionBankService;

  constructor(private prisma: PrismaClient) {
    this.questionBankService = new QuestionBankService(prisma);
  }

  /**
   * 创建题库题目
   */
  createQuestion = async (req: Request, res: Response) => {
    try {
      const userId = BigInt(req.user!.id);
      const questionData: CreateQuestionBankDto = req.body;

      // 验证必填字段
      if (!questionData.name || !questionData.questionText || !questionData.correctAnswer) {
        return res.status(400).json({
          success: false,
          message: 'Missing required fields: name, questionText, correctAnswer',
        });
      }

      // 验证题目类型
      if (!Object.values(questionData.questionType).includes(questionData.questionType)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid question type',
        });
      }

      // 验证难度等级
      if (questionData.difficulty < 1 || questionData.difficulty > 5) {
        return res.status(400).json({
          success: false,
          message: 'Difficulty must be between 1 and 5',
        });
      }

      const question = await this.questionBankService.createQuestion(questionData, userId);

      res.status(201).json({
        success: true,
        message: 'Question created successfully',
        data: question,
      });
    } catch (error) {
      logger.error('Error creating question bank item', { error, userId: req.user!.id });
      res.status(500).json({
        success: false,
        message: 'Failed to create question',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 批量导入题库题目
   */
  importQuestionsBulk = async (req: Request, res: Response) => {
    try {
      const userId = BigInt(req.user!.id);
      const questions: BulkImportQuestionDto[] = req.body.questions;

      if (!Array.isArray(questions) || questions.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'Questions array is required and cannot be empty',
        });
      }

      // 验证每个题目
      const validationErrors = questions.map((question, index) => {
        if (!question.name || !question.questionText || !question.correctAnswer) {
          return {
            row: index + 1,
            error: 'Missing required fields: name, questionText, correctAnswer',
          };
        }
        return null;
      }).filter(Boolean);

      if (validationErrors.length > 0) {
        return res.status(400).json({
          success: false,
          message: 'Validation errors found',
          errors: validationErrors,
        });
      }

      const importedQuestions = await this.questionBankService.importQuestionsBulk(
        questions as CreateQuestionBankDto[],
        userId
      );

      res.status(201).json({
        success: true,
        message: 'Questions imported successfully',
        data: {
          total: questions.length,
          imported: importedQuestions.length,
          questions: importedQuestions,
        },
      });
    } catch (error) {
      logger.error('Error bulk importing questions', { error, userId: req.user!.id });
      res.status(500).json({
        success: false,
        message: 'Failed to import questions',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 获取题库题目列表
   */
  getQuestions = async (req: Request, res: Response) => {
    try {
      const query: QuestionBankQueryDto = {
        page: parseInt(req.query.page as string) || 1,
        limit: parseInt(req.query.limit as string) || 20,
        questionType: req.query.questionType as any,
        difficulty: req.query.difficulty ? parseInt(req.query.difficulty as string) : undefined,
        tags: req.query.tags ? (req.query.tags as string).split(',') : undefined,
        knowledgePoints: req.query.knowledgePoints ? (req.query.knowledgePoints as string).split(',') : undefined,
        search: req.query.search as string,
        status: req.query.status as any,
        sortBy: req.query.sortBy as string || 'createdAt',
        sortOrder: (req.query.sortOrder as string) === 'asc' ? 'asc' : 'desc',
        createdBy: req.query.createdBy ? BigInt(req.query.createdBy as string) : undefined,
      };

      const result = await this.questionBankService.getQuestions(query);

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error('Error getting questions', { error, query: req.query });
      res.status(500).json({
        success: false,
        message: 'Failed to get questions',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 根据ID获取题库题目
   */
  getQuestionById = async (req: Request, res: Response) => {
    try {
      const id = BigInt(req.params.id);
      const question = await this.questionBankService.getQuestionById(id);

      res.json({
        success: true,
        data: question,
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'Question not found') {
        return res.status(404).json({
          success: false,
          message: 'Question not found',
        });
      }

      logger.error('Error getting question by ID', { error, id: req.params.id });
      res.status(500).json({
        success: false,
        message: 'Failed to get question',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 更新题库题目
   */
  updateQuestion = async (req: Request, res: Response) => {
    try {
      const id = BigInt(req.params.id);
      const updateData: UpdateQuestionBankDto = req.body;

      // 验证难度等级
      if (updateData.difficulty !== undefined && (updateData.difficulty < 1 || updateData.difficulty > 5)) {
        return res.status(400).json({
          success: false,
          message: 'Difficulty must be between 1 and 5',
        });
      }

      const question = await this.questionBankService.updateQuestion(id, updateData);

      res.json({
        success: true,
        message: 'Question updated successfully',
        data: question,
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'Question not found') {
        return res.status(404).json({
          success: false,
          message: 'Question not found',
        });
      }

      logger.error('Error updating question', { error, id: req.params.id });
      res.status(500).json({
        success: false,
        message: 'Failed to update question',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 删除题库题目
   */
  deleteQuestion = async (req: Request, res: Response) => {
    try {
      const id = BigInt(req.params.id);
      const result = await this.questionBankService.deleteQuestion(id);

      res.json({
        success: true,
        message: result.message,
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'Question not found') {
        return res.status(404).json({
          success: false,
          message: 'Question not found',
        });
      }

      logger.error('Error deleting question', { error, id: req.params.id });
      res.status(500).json({
        success: false,
        message: 'Failed to delete question',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 获取题库统计信息
   */
  getStatistics = async (req: Request, res: Response) => {
    try {
      const statistics = await this.questionBankService.getStatistics();

      res.json({
        success: true,
        data: statistics,
      });
    } catch (error) {
      logger.error('Error getting question bank statistics', { error });
      res.status(500).json({
        success: false,
        message: 'Failed to get statistics',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 获取热门标签
   */
  getPopularTags = async (req: Request, res: Response) => {
    try {
      const limit = parseInt(req.query.limit as string) || 50;
      const tags = await this.questionBankService.getPopularTags(limit);

      res.json({
        success: true,
        data: tags,
      });
    } catch (error) {
      logger.error('Error getting popular tags', { error });
      res.status(500).json({
        success: false,
        message: 'Failed to get popular tags',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 获取知识点列表
   */
  getKnowledgePoints = async (req: Request, res: Response) => {
    try {
      const knowledgePoints = await this.questionBankService.getKnowledgePoints();

      res.json({
        success: true,
        data: knowledgePoints,
      });
    } catch (error) {
      logger.error('Error getting knowledge points', { error });
      res.status(500).json({
        success: false,
        message: 'Failed to get knowledge points',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 随机获取题目
   */
  getRandomQuestions = async (req: Request, res: Response) => {
    try {
      const count = parseInt(req.query.count as string) || 10;
      const params = {
        count,
        questionType: req.query.questionType as any,
        difficulty: req.query.difficulty ? parseInt(req.query.difficulty as string) : undefined,
        tags: req.query.tags ? (req.query.tags as string).split(',') : undefined,
        knowledgePoints: req.query.knowledgePoints ? (req.query.knowledgePoints as string).split(',') : undefined,
      };

      if (count > 100) {
        return res.status(400).json({
          success: false,
          message: 'Maximum 100 questions can be requested at once',
        });
      }

      const questions = await this.questionBankService.getRandomQuestions(params);

      res.json({
        success: true,
        data: questions,
      });
    } catch (error) {
      logger.error('Error getting random questions', { error, query: req.query });
      res.status(500).json({
        success: false,
        message: 'Failed to get random questions',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 导出题目
   */
  exportQuestions = async (req: Request, res: Response) => {
    try {
      const query: QuestionBankQueryDto = {
        page: 1,
        limit: 10000, // 导出限制
        questionType: req.query.questionType as any,
        difficulty: req.query.difficulty ? parseInt(req.query.difficulty as string) : undefined,
        tags: req.query.tags ? (req.query.tags as string).split(',') : undefined,
        knowledgePoints: req.query.knowledgePoints ? (req.query.knowledgePoints as string).split(',') : undefined,
        search: req.query.search as string,
        status: req.query.status as any,
      };

      const result = await this.questionBankService.getQuestions(query);

      // 格式化导出数据
      const exportData = result.questions.map(question => ({
        id: question.id.toString(),
        name: question.name,
        description: question.description,
        difficulty: question.difficulty,
        questionType: question.questionType,
        questionText: question.questionText,
        explanation: question.explanation,
        correctAnswer: question.correctAnswer,
        points: question.points,
        tags: question.tags.join(', '),
        knowledgePoints: question.knowledgePoints.join(', '),
        createdAt: question.createdAt,
      }));

      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', 'attachment; filename=questions-export.json');

      res.json({
        success: true,
        data: {
          exportedAt: new Date().toISOString(),
          total: exportData.length,
          questions: exportData,
        },
      });
    } catch (error) {
      logger.error('Error exporting questions', { error, query: req.query });
      res.status(500).json({
        success: false,
        message: 'Failed to export questions',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };
}