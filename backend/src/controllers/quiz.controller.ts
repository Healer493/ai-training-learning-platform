import { Request, Response } from 'express';
import { PrismaClient, QuizType, EntityStatus, AttemptStatus, QuestionType } from '@prisma/client';
import { logger } from '@/utils/logger';
import { QuizService } from '@/services/quiz.service';
import { QuizMonitoringService } from '@/services/quizMonitoring.service';

export class QuizController {
  private quizService: QuizService;
  private monitoringService: QuizMonitoringService;

  constructor(private prisma: PrismaClient) {
    this.quizService = new QuizService(prisma);
    this.monitoringService = new QuizMonitoringService(prisma);
  }

  /**
   * 创建测验
   */
  createQuiz = async (req: Request, res: Response) => {
    try {
      const userId = BigInt(req.user!.id);
      const quizData = {
        title: req.body.title,
        description: req.body.description,
        type: req.body.type || QuizType.PRACTICE,
        courseId: req.body.courseId ? BigInt(req.body.courseId) : undefined,
        moduleId: req.body.moduleId ? BigInt(req.body.moduleId) : undefined,
        timeLimitMinutes: req.body.timeLimitMinutes,
        maxAttempts: req.body.maxAttempts || 1,
        passingScore: req.body.passingScore,
        randomizeQuestions: req.body.randomizeQuestions || false,
        randomizeAnswers: req.body.randomizeAnswers || false,
        showAnswersAfter: req.body.showAnswersAfter !== false,
        allowReview: req.body.allowReview !== false,
        status: EntityStatus.DRAFT,
        createdBy: userId,
      };

      const quiz = await this.quizService.createQuiz(quizData);

      logger.info('Quiz created', { quizId: quiz.id, userId });
      res.status(201).json({
        success: true,
        message: 'Quiz created successfully',
        data: quiz,
      });
    } catch (error) {
      logger.error('Error creating quiz', { error, userId: req.user!.id });
      res.status(500).json({
        success: false,
        message: 'Failed to create quiz',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 获取测验列表
   */
  getQuizzes = async (req: Request, res: Response) => {
    try {
      const query = {
        page: parseInt(req.query.page as string) || 1,
        limit: parseInt(req.query.limit as string) || 20,
        courseId: req.query.courseId ? BigInt(req.query.courseId as string) : undefined,
        type: req.query.type as QuizType,
        status: req.query.status as EntityStatus,
        search: req.query.search as string,
      };

      const result = await this.quizService.getQuizzes(query);

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error('Error getting quizzes', { error, query: req.query });
      res.status(500).json({
        success: false,
        message: 'Failed to get quizzes',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 根据ID获取测验
   */
  getQuizById = async (req: Request, res: Response) => {
    try {
      const id = BigInt(req.params.id);
      const userId = BigInt(req.user!.id);
      const includeAnswers = req.query.includeAnswers === 'true';

      const quiz = await this.quizService.getQuizById(id, userId, includeAnswers);

      res.json({
        success: true,
        data: quiz,
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'Quiz not found') {
        return res.status(404).json({
          success: false,
          message: 'Quiz not found',
        });
      }

      logger.error('Error getting quiz by ID', { error, id: req.params.id });
      res.status(500).json({
        success: false,
        message: 'Failed to get quiz',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 更新测验
   */
  updateQuiz = async (req: Request, res: Response) => {
    try {
      const id = BigInt(req.params.id);
      const userId = BigInt(req.user!.id);
      const updateData = req.body;

      const quiz = await this.quizService.updateQuiz(id, updateData, userId);

      logger.info('Quiz updated', { quizId: id, userId });
      res.json({
        success: true,
        message: 'Quiz updated successfully',
        data: quiz,
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'Quiz not found') {
        return res.status(404).json({
          success: false,
          message: 'Quiz not found',
        });
      }

      if (error instanceof Error && error.message === 'Permission denied') {
        return res.status(403).json({
          success: false,
          message: 'Permission denied',
        });
      }

      logger.error('Error updating quiz', { error, id: req.params.id });
      res.status(500).json({
        success: false,
        message: 'Failed to update quiz',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 删除测验
   */
  deleteQuiz = async (req: Request, res: Response) => {
    try {
      const id = BigInt(req.params.id);
      const userId = BigInt(req.user!.id);

      await this.quizService.deleteQuiz(id, userId);

      logger.info('Quiz deleted', { quizId: id, userId });
      res.json({
        success: true,
        message: 'Quiz deleted successfully',
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'Quiz not found') {
        return res.status(404).json({
          success: false,
          message: 'Quiz not found',
        });
      }

      if (error instanceof Error && error.message === 'Permission denied') {
        return res.status(403).json({
          success: false,
          message: 'Permission denied',
        });
      }

      logger.error('Error deleting quiz', { error, id: req.params.id });
      res.status(500).json({
        success: false,
        message: 'Failed to delete quiz',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 开始测验
   */
  startQuiz = async (req: Request, res: Response) => {
    try {
      const quizId = BigInt(req.params.id);
      const userId = BigInt(req.user!.id);
      const clientIp = req.ip || req.connection.remoteAddress;
      const userAgent = req.get('User-Agent');

      const attempt = await this.quizService.startQuiz(quizId, userId);

      // 记录考试开始监控日志
      await this.monitoringService.logEvent({
        attemptId: attempt.id,
        eventType: 'EXAM_START',
        eventDescription: 'Student started the quiz',
        eventData: {
          startTime: attempt.startedAt,
          timeLimit: attempt.timeLimitSeconds,
        },
        ipAddress: clientIp,
        userAgent,
      });

      logger.info('Quiz started', { quizId, userId, attemptId: attempt.id });
      res.status(201).json({
        success: true,
        message: 'Quiz started successfully',
        data: attempt,
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'Quiz not found') {
        return res.status(404).json({
          success: false,
          message: 'Quiz not found',
        });
      }

      if (error instanceof Error && error.message === 'Max attempts reached') {
        return res.status(400).json({
          success: false,
          message: 'Maximum attempts reached',
        });
      }

      logger.error('Error starting quiz', { error, quizId: req.params.id });
      res.status(500).json({
        success: false,
        message: 'Failed to start quiz',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 提交测验答案
   */
  submitQuiz = async (req: Request, res: Response) => {
    try {
      const quizId = BigInt(req.params.id);
      const userId = BigInt(req.user!.id);
      const answers = req.body.answers;
      const clientIp = req.ip || req.connection.remoteAddress;
      const userAgent = req.get('User-Agent');

      const result = await this.quizService.submitQuiz(quizId, userId, answers);

      // 记录考试提交监控日志
      await this.monitoringService.logEvent({
        attemptId: result.attempt.id,
        eventType: 'EXAM_END',
        eventDescription: 'Student submitted the quiz',
        eventData: {
          endTime: result.attempt.completedAt,
          timeTaken: result.attempt.timeTakenSeconds,
          score: result.attempt.scorePercentage,
        },
        ipAddress: clientIp,
        userAgent,
      });

      logger.info('Quiz submitted', { quizId, userId, attemptId: result.attempt.id, score: result.attempt.scorePercentage });
      res.json({
        success: true,
        message: 'Quiz submitted successfully',
        data: result,
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'Attempt not found') {
        return res.status(404).json({
          success: false,
          message: 'Quiz attempt not found',
        });
      }

      if (error instanceof Error && error.message === 'Quiz already completed') {
        return res.status(400).json({
          success: false,
          message: 'Quiz already completed',
        });
      }

      logger.error('Error submitting quiz', { error, quizId: req.params.id });
      res.status(500).json({
        success: false,
        message: 'Failed to submit quiz',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 获取测验结果
   */
  getQuizResults = async (req: Request, res: Response) => {
    try {
      const quizId = BigInt(req.params.id);
      const userId = BigInt(req.user!.id);
      const attemptId = req.query.attemptId ? BigInt(req.query.attemptId as string) : undefined;

      const results = await this.quizService.getQuizResults(quizId, userId, attemptId);

      res.json({
        success: true,
        data: results,
      });
    } catch (error) {
      if (error instanceof Error && error.message === 'Results not found') {
        return res.status(404).json({
          success: false,
          message: 'Quiz results not found',
        });
      }

      logger.error('Error getting quiz results', { error, quizId: req.params.id });
      res.status(500).json({
        success: false,
        message: 'Failed to get quiz results',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 获取测验尝试记录
   */
  getQuizAttempts = async (req: Request, res: Response) => {
    try {
      const quizId = BigInt(req.params.id);
      const userId = BigInt(req.user!.id);
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 20;

      const attempts = await this.quizService.getQuizAttempts(quizId, userId, page, limit);

      res.json({
        success: true,
        data: attempts,
      });
    } catch (error) {
      logger.error('Error getting quiz attempts', { error, quizId: req.params.id });
      res.status(500).json({
        success: false,
        message: 'Failed to get quiz attempts',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 获取测验监控日志
   */
  getMonitoringLogs = async (req: Request, res: Response) => {
    try {
      const attemptId = BigInt(req.params.attemptId);
      const userId = BigInt(req.user!.id);

      // 验证用户是否有权限查看该尝试的监控日志
      const attempt = await this.prisma.quizAttempt.findFirst({
        where: {
          id: attemptId,
          userId,
        },
      });

      if (!attempt) {
        return res.status(404).json({
          success: false,
          message: 'Quiz attempt not found',
        });
      }

      const logs = await this.monitoringService.getMonitoringLogs(attemptId);

      res.json({
        success: true,
        data: logs,
      });
    } catch (error) {
      logger.error('Error getting monitoring logs', { error, attemptId: req.params.attemptId });
      res.status(500).json({
        success: false,
        message: 'Failed to get monitoring logs',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * 记录监控事件
   */
  logMonitoringEvent = async (req: Request, res: Response) => {
    try {
      const attemptId = BigInt(req.params.attemptId);
      const userId = BigInt(req.user!.id);
      const { eventType, eventDescription, eventData } = req.body;
      const clientIp = req.ip || req.connection.remoteAddress;
      const userAgent = req.get('User-Agent');

      // 验证用户是否有权限记录该尝试的事件
      const attempt = await this.prisma.quizAttempt.findFirst({
        where: {
          id: attemptId,
          userId,
          status: AttemptStatus.IN_PROGRESS,
        },
      });

      if (!attempt) {
        return res.status(404).json({
          success: false,
          message: 'Quiz attempt not found or already completed',
        });
      }

      const log = await this.monitoringService.logEvent({
        attemptId,
        eventType,
        eventDescription,
        eventData,
        ipAddress: clientIp,
        userAgent,
      });

      res.status(201).json({
        success: true,
        message: 'Monitoring event logged successfully',
        data: log,
      });
    } catch (error) {
      logger.error('Error logging monitoring event', { error, attemptId: req.params.attemptId });
      res.status(500).json({
        success: false,
        message: 'Failed to log monitoring event',
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };
}