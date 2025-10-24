import { Router } from 'express';
import { QuestionBankController } from '@/controllers/questionBank.controller';
import { PrismaClient } from '@prisma/client';
import { authenticate } from '@/middleware/auth.middleware';
import { body, query, param, validationResult } from 'express-validator';
import { validateRequest } from '@/middleware/validation.middleware';

const router = Router();
const prisma = new PrismaClient();
const questionBankController = new QuestionBankController(prisma);

// 所有题库路由都需要认证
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
 * @route   POST /api/question-bank
 * @desc    创建题库题目
 * @access  Private (Admin, Instructor)
 */
router.post('/',
  [
    body('name')
      .trim()
      .notEmpty()
      .withMessage('Question name is required')
      .isLength({ max: 200 })
      .withMessage('Question name cannot exceed 200 characters'),

    body('description')
      .optional()
      .trim()
      .isLength({ max: 1000 })
      .withMessage('Description cannot exceed 1000 characters'),

    body('difficulty')
      .isInt({ min: 1, max: 5 })
      .withMessage('Difficulty must be between 1 and 5'),

    body('questionType')
      .isIn(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_BLANK', 'SHORT_ANSWER', 'ESSAY', 'PROGRAMMING', 'MATCHING', 'DRAG_DROP'])
      .withMessage('Invalid question type'),

    body('questionText')
      .trim()
      .notEmpty()
      .withMessage('Question text is required')
      .isLength({ min: 10, max: 5000 })
      .withMessage('Question text must be between 10 and 5000 characters'),

    body('explanation')
      .optional()
      .trim()
      .isLength({ max: 2000 })
      .withMessage('Explanation cannot exceed 2000 characters'),

    body('correctAnswer')
      .trim()
      .notEmpty()
      .withMessage('Correct answer is required')
      .isLength({ max: 2000 })
      .withMessage('Correct answer cannot exceed 2000 characters'),

    body('testCases')
      .optional()
      .isArray()
      .withMessage('Test cases must be an array'),

    body('templateCode')
      .optional()
      .trim()
      .isLength({ max: 10000 })
      .withMessage('Template code cannot exceed 10000 characters'),

    body('language')
      .optional()
      .trim()
      .isLength({ max: 20 })
      .withMessage('Language cannot exceed 20 characters'),

    body('points')
      .optional()
      .isFloat({ min: 0.1, max: 100 })
      .withMessage('Points must be between 0.1 and 100'),

    body('tags')
      .optional()
      .isArray()
      .withMessage('Tags must be an array')
      .custom((tags) => {
        if (tags.length > 10) {
          throw new Error('Cannot have more than 10 tags');
        }
        for (const tag of tags) {
          if (typeof tag !== 'string' || tag.length > 50) {
            throw new Error('Each tag must be a string with max 50 characters');
          }
        }
        return true;
      }),

    body('knowledgePoints')
      .optional()
      .isArray()
      .withMessage('Knowledge points must be an array')
      .custom((knowledgePoints) => {
        if (knowledgePoints.length > 20) {
          throw new Error('Cannot have more than 20 knowledge points');
        }
        for (const point of knowledgePoints) {
          if (typeof point !== 'string' || point.length > 100) {
            throw new Error('Each knowledge point must be a string with max 100 characters');
          }
        }
        return true;
      }),

    body('hasMedia')
      .optional()
      .isBoolean()
      .withMessage('hasMedia must be a boolean'),

    body('mediaUrl')
      .optional()
      .trim()
      .isURL()
      .withMessage('Media URL must be a valid URL'),

    body('mediaType')
      .optional()
      .trim()
      .isLength({ max: 20 })
      .withMessage('Media type cannot exceed 20 characters'),
  ],
  handleValidationErrors,
  questionBankController.createQuestion
);

/**
 * @route   POST /api/question-bank/bulk-import
 * @desc    批量导入题库题目
 * @access  Private (Admin, Instructor)
 */
router.post('/bulk-import',
  [
    body('questions')
      .isArray({ min: 1, max: 100 })
      .withMessage('Questions array is required and must contain 1-100 items'),

    body('questions.*.name')
      .trim()
      .notEmpty()
      .withMessage('Question name is required')
      .isLength({ max: 200 })
      .withMessage('Question name cannot exceed 200 characters'),

    body('questions.*.questionText')
      .trim()
      .notEmpty()
      .withMessage('Question text is required')
      .isLength({ min: 10, max: 5000 })
      .withMessage('Question text must be between 10 and 5000 characters'),

    body('questions.*.difficulty')
      .isInt({ min: 1, max: 5 })
      .withMessage('Difficulty must be between 1 and 5'),

    body('questions.*.questionType')
      .isIn(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_BLANK', 'SHORT_ANSWER', 'ESSAY', 'PROGRAMMING', 'MATCHING', 'DRAG_DROP'])
      .withMessage('Invalid question type'),

    body('questions.*.correctAnswer')
      .trim()
      .notEmpty()
      .withMessage('Correct answer is required'),
  ],
  handleValidationErrors,
  questionBankController.importQuestionsBulk
);

/**
 * @route   GET /api/question-bank
 * @desc    获取题库题目列表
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

    query('questionType')
      .optional()
      .isIn(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_BLANK', 'SHORT_ANSWER', 'ESSAY', 'PROGRAMMING', 'MATCHING', 'DRAG_DROP'])
      .withMessage('Invalid question type'),

    query('difficulty')
      .optional()
      .isInt({ min: 1, max: 5 })
      .withMessage('Difficulty must be between 1 and 5'),

    query('search')
      .optional()
      .trim()
      .isLength({ min: 1, max: 100 })
      .withMessage('Search term must be between 1 and 100 characters'),

    query('status')
      .optional()
      .isIn(['ACTIVE', 'INACTIVE', 'DRAFT', 'PUBLISHED', 'ARCHIVED', 'DELETED'])
      .withMessage('Invalid status'),

    query('sortBy')
      .optional()
      .isIn(['createdAt', 'updatedAt', 'name', 'difficulty', 'questionType', 'usageCount', 'correctRate'])
      .withMessage('Invalid sort field'),

    query('sortOrder')
      .optional()
      .isIn(['asc', 'desc'])
      .withMessage('Sort order must be asc or desc'),

    query('tags')
      .optional()
      .trim()
      .custom((value) => {
        if (typeof value === 'string') {
          const tags = value.split(',');
          if (tags.length > 10) {
            throw new Error('Cannot filter by more than 10 tags');
          }
        }
        return true;
      }),

    query('knowledgePoints')
      .optional()
      .trim()
      .custom((value) => {
        if (typeof value === 'string') {
          const points = value.split(',');
          if (points.length > 10) {
            throw new Error('Cannot filter by more than 10 knowledge points');
          }
        }
        return true;
      }),
  ],
  handleValidationErrors,
  questionBankController.getQuestions
);

/**
 * @route   GET /api/question-bank/statistics
 * @desc    获取题库统计信息
 * @access  Private
 */
router.get('/statistics',
  questionBankController.getStatistics
);

/**
 * @route   GET /api/question-bank/popular-tags
 * @desc    获取热门标签
 * @access  Private
 */
router.get('/popular-tags',
  [
    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be between 1 and 100'),
  ],
  handleValidationErrors,
  questionBankController.getPopularTags
);

/**
 * @route   GET /api/question-bank/knowledge-points
 * @desc    获取知识点列表
 * @access  Private
 */
router.get('/knowledge-points',
  questionBankController.getKnowledgePoints
);

/**
 * @route   GET /api/question-bank/random
 * @desc    随机获取题目
 * @access  Private
 */
router.get('/random',
  [
    query('count')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Count must be between 1 and 100'),

    query('questionType')
      .optional()
      .isIn(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_BLANK', 'SHORT_ANSWER', 'ESSAY', 'PROGRAMMING', 'MATCHING', 'DRAG_DROP'])
      .withMessage('Invalid question type'),

    query('difficulty')
      .optional()
      .isInt({ min: 1, max: 5 })
      .withMessage('Difficulty must be between 1 and 5'),
  ],
  handleValidationErrors,
  questionBankController.getRandomQuestions
);

/**
 * @route   GET /api/question-bank/export
 * @desc    导出题目
 * @access  Private
 */
router.get('/export',
  [
    query('questionType')
      .optional()
      .isIn(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_BLANK', 'SHORT_ANSWER', 'ESSAY', 'PROGRAMMING', 'MATCHING', 'DRAG_DROP'])
      .withMessage('Invalid question type'),

    query('difficulty')
      .optional()
      .isInt({ min: 1, max: 5 })
      .withMessage('Difficulty must be between 1 and 5'),

    query('search')
      .optional()
      .trim()
      .isLength({ min: 1, max: 100 })
      .withMessage('Search term must be between 1 and 100 characters'),

    query('status')
      .optional()
      .isIn(['ACTIVE', 'INACTIVE', 'DRAFT', 'PUBLISHED', 'ARCHIVED', 'DELETED'])
      .withMessage('Invalid status'),
  ],
  handleValidationErrors,
  questionBankController.exportQuestions
);

/**
 * @route   GET /api/question-bank/:id
 * @desc    根据ID获取题库题目
 * @access  Private
 */
router.get('/:id',
  [
    param('id')
      .isNumeric()
      .withMessage('ID must be a number'),
  ],
  handleValidationErrors,
  questionBankController.getQuestionById
);

/**
 * @route   PUT /api/question-bank/:id
 * @desc    更新题库题目
 * @access  Private (Admin, Instructor, Creator)
 */
router.put('/:id',
  [
    param('id')
      .isNumeric()
      .withMessage('ID must be a number'),

    body('name')
      .optional()
      .trim()
      .isLength({ min: 1, max: 200 })
      .withMessage('Question name must be between 1 and 200 characters'),

    body('description')
      .optional()
      .trim()
      .isLength({ max: 1000 })
      .withMessage('Description cannot exceed 1000 characters'),

    body('difficulty')
      .optional()
      .isInt({ min: 1, max: 5 })
      .withMessage('Difficulty must be between 1 and 5'),

    body('questionType')
      .optional()
      .isIn(['SINGLE_CHOICE', 'MULTIPLE_CHOICE', 'TRUE_FALSE', 'FILL_BLANK', 'SHORT_ANSWER', 'ESSAY', 'PROGRAMMING', 'MATCHING', 'DRAG_DROP'])
      .withMessage('Invalid question type'),

    body('questionText')
      .optional()
      .trim()
      .isLength({ min: 10, max: 5000 })
      .withMessage('Question text must be between 10 and 5000 characters'),

    body('correctAnswer')
      .optional()
      .trim()
      .isLength({ min: 1, max: 2000 })
      .withMessage('Correct answer must be between 1 and 2000 characters'),
  ],
  handleValidationErrors,
  questionBankController.updateQuestion
);

/**
 * @route   DELETE /api/question-bank/:id
 * @desc    删除题库题目
 * @access  Private (Admin, Instructor, Creator)
 */
router.delete('/:id',
  [
    param('id')
      .isNumeric()
      .withMessage('ID must be a number'),
  ],
  handleValidationErrors,
  questionBankController.deleteQuestion
);

export default router;