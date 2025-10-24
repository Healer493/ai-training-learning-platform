import { Router } from 'express';
import { QuizController } from '@/controllers/quiz.controller';
import { PrismaClient } from '@prisma/client';
import { authenticate } from '@/middleware/auth.middleware';
import { body, query, param, validationResult } from 'express-validator';

const router = Router();
const prisma = new PrismaClient();
const quizController = new QuizController(prisma);

// 所有测验路由都需要认证
router.use(authenticate);

// 验证中间件
const handleValidationErrors = (req: any, res: any, next: any) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array(),
    });
  }
  next();
};

/**
 * @route   POST /api/quizzes
 * @desc    创建测验
 * @access  Private (Admin, Instructor)
 */
router.post('/',
  [
    body('title')
      .trim()
      .notEmpty()
      .withMessage('Quiz title is required')
      .isLength({ max: 200 })
      .withMessage('Title cannot exceed 200 characters'),

    body('description')
      .optional()
      .trim()
      .isLength({ max: 1000 })
      .withMessage('Description cannot exceed 1000 characters'),

    body('type')
      .optional()
      .isIn(['PRACTICE', 'EXAM', 'SURVEY'])
      .withMessage('Invalid quiz type'),

    body('courseId')
      .optional()
      .isNumeric()
      .withMessage('Course ID must be a number'),

    body('moduleId')
      .optional()
      .isNumeric()
      .withMessage('Module ID must be a number'),

    body('timeLimitMinutes')
      .optional()
      .isInt({ min: 1, max: 1440 })
      .withMessage('Time limit must be between 1 and 1440 minutes'),

    body('maxAttempts')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Max attempts must be between 1 and 100'),

    body('passingScore')
      .optional()
      .isFloat({ min: 0, max: 100 })
      .withMessage('Passing score must be between 0 and 100'),
  ],
  handleValidationErrors,
  quizController.createQuiz
);

/**
 * @route   GET /api/quizzes
 * @desc    获取测验列表
 * @access  Private
 */
router.get('/',
  [
    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Page must be a positive integer'),

    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be between 1 and 100'),

    query('courseId')
      .optional()
      .isNumeric()
      .withMessage('Course ID must be a number'),

    query('type')
      .optional()
      .isIn(['PRACTICE', 'EXAM', 'SURVEY'])
      .withMessage('Invalid quiz type'),

    query('status')
      .optional()
      .isIn(['ACTIVE', 'INACTIVE', 'DRAFT', 'PUBLISHED', 'ARCHIVED', 'DELETED'])
      .withMessage('Invalid status'),
  ],
  handleValidationErrors,
  quizController.getQuizzes
);

/**
 * @route   GET /api/quizzes/:id
 * @desc    根据ID获取测验
 * @access  Private
 */
router.get('/:id',
  [
    param('id')
      .isNumeric()
      .withMessage('ID must be a number'),
  ],
  handleValidationErrors,
  quizController.getQuizById
);

/**
 * @route   PUT /api/quizzes/:id
 * @desc    更新测验
 * @access  Private (Admin, Instructor, Creator)
 */
router.put('/:id',
  [
    param('id')
      .isNumeric()
      .withMessage('ID must be a number'),

    body('title')
      .optional()
      .trim()
      .isLength({ min: 1, max: 200 })
      .withMessage('Title must be between 1 and 200 characters'),

    body('description')
      .optional()
      .trim()
      .isLength({ max: 1000 })
      .withMessage('Description cannot exceed 1000 characters'),
  ],
  handleValidationErrors,
  quizController.updateQuiz
);

/**
 * @route   DELETE /api/quizzes/:id
 * @desc    删除测验
 * @access  Private (Admin, Instructor, Creator)
 */
router.delete('/:id',
  [
    param('id')
      .isNumeric()
      .withMessage('ID must be a number'),
  ],
  handleValidationErrors,
  quizController.deleteQuiz
);

/**
 * @route   POST /api/quizzes/:id/start
 * @desc    开始测验
 * @access  Private
 */
router.post('/:id/start',
  [
    param('id')
      .isNumeric()
      .withMessage('ID must be a number'),
  ],
  handleValidationErrors,
  quizController.startQuiz
);

/**
 * @route   POST /api/quizzes/:id/submit
 * @desc    提交测验答案
 * @access  Private
 */
router.post('/:id/submit',
  [
    param('id')
      .isNumeric()
      .withMessage('ID must be a number'),

    body('answers')
      .isArray()
      .withMessage('Answers must be an array'),

    body('answers.*.questionId')
      .isNumeric()
      .withMessage('Question ID must be a number'),

    body('answers.*.answerId')
      .optional()
      .isNumeric()
      .withMessage('Answer ID must be a number'),

    body('answers.*.answerText')
      .optional()
      .trim()
      .isLength({ max: 2000 })
      .withMessage('Answer text cannot exceed 2000 characters'),
  ],
  handleValidationErrors,
  quizController.submitQuiz
);

/**
 * @route   GET /api/quizzes/:id/results
 * @desc    获取测验结果
 * @access  Private
 */
router.get('/:id/results',
  [
    param('id')
      .isNumeric()
      .withMessage('ID must be a number'),
  ],
  handleValidationErrors,
  quizController.getQuizResults
);

/**
 * @route   GET /api/quizzes/:id/attempts
 * @desc    获取测验尝试记录
 * @access  Private
 */
router.get('/:id/attempts',
  [
    param('id')
      .isNumeric()
      .withMessage('ID must be a number'),

    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Page must be a positive integer'),

    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be between 1 and 100'),
  ],
  handleValidationErrors,
  quizController.getQuizAttempts
);

export default router;