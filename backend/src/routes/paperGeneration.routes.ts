import { Router } from 'express';
import { PaperGenerationController } from '@/controllers/paperGeneration.controller';
import { PrismaClient } from '@prisma/client';
import { authenticate } from '@/middleware/auth.middleware';
import { body, query, param, validationResult } from 'express-validator';

const router = Router();
const prisma = new PrismaClient();
const paperGenerationController = new PaperGenerationController(prisma);

// 所有组卷路由都需要认证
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
 * @route   POST /api/paper-generation/strategies
 * @desc    创建组卷策略
 * @access  Private (Admin, Instructor)
 */
router.post('/strategies',
  [
    body('name')
      .trim()
      .notEmpty()
      .withMessage('Strategy name is required')
      .isLength({ max: 200 })
      .withMessage('Strategy name cannot exceed 200 characters'),

    body('description')
      .optional()
      .trim()
      .isLength({ max: 1000 })
      .withMessage('Description cannot exceed 1000 characters'),

    body('totalPoints')
      .isFloat({ min: 1, max: 1000 })
      .withMessage('Total points must be between 1 and 1000'),

    body('timeLimitMinutes')
      .isInt({ min: 1, max: 1440 })
      .withMessage('Time limit must be between 1 and 1440 minutes'),

    body('questionDistribution')
      .isObject()
      .withMessage('Question distribution must be an object'),

    body('difficultyDistribution')
      .isObject()
      .withMessage('Difficulty distribution must be an object'),

    body('knowledgePointDistribution')
      .isObject()
      .withMessage('Knowledge point distribution must be an object'),

    body('randomSeed')
      .optional()
      .isLength({ max: 50 })
      .withMessage('Random seed cannot exceed 50 characters'),

    body('tags')
      .optional()
      .isArray()
      .withMessage('Tags must be an array'),

    body('excludeQuestionIds')
      .optional()
      .isArray()
      .withMessage('Exclude question IDs must be an array'),
  ],
  handleValidationErrors,
  paperGenerationController.createGenerationStrategy
);

/**
 * @route   GET /api/paper-generation/strategies
 * @desc    获取组卷策略列表
 * @access  Private
 */
router.get('/strategies',
  [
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
  paperGenerationController.getGenerationStrategies
);

/**
 * @route   POST /api/paper-generation/strategies/:strategyId/generate
 * @desc    根据策略生成试卷
 * @access  Private (Admin, Instructor)
 */
router.post('/strategies/:strategyId/generate',
  [
    param('strategyId')
      .isNumeric()
      .withMessage('Strategy ID must be a number'),
  ],
  handleValidationErrors,
  paperGenerationController.generatePaper
);

/**
 * @route   DELETE /api/paper-generation/strategies/:id
 * @desc    删除组卷策略
 * @access  Private (Admin, Creator)
 */
router.delete('/strategies/:id',
  [
    param('id')
      .isNumeric()
      .withMessage('ID must be a number'),
  ],
  handleValidationErrors,
  paperGenerationController.deleteGenerationStrategy
);

/**
 * @route   POST /api/paper-generation/smart
 * @desc    智能生成试卷
 * @access  Private (Admin, Instructor)
 */
router.post('/smart',
  [
    body('subject')
      .trim()
      .notEmpty()
      .withMessage('Subject is required')
      .isLength({ max: 100 })
      .withMessage('Subject cannot exceed 100 characters'),

    body('difficulty')
      .isInt({ min: 1, max: 5 })
      .withMessage('Difficulty must be between 1 and 5'),

    body('questionCount')
      .isInt({ min: 1, max: 200 })
      .withMessage('Question count must be between 1 and 200'),

    body('timeLimitMinutes')
      .optional()
      .isInt({ min: 1, max: 1440 })
      .withMessage('Time limit must be between 1 and 1440 minutes'),

    body('knowledgePoints')
      .optional()
      .isArray()
      .withMessage('Knowledge points must be an array'),

    body('avoidRepetition')
      .optional()
      .isBoolean()
      .withMessage('Avoid repetition must be a boolean'),

    body('previousAttempts')
      .optional()
      .isArray()
      .withMessage('Previous attempts must be an array'),
  ],
  handleValidationErrors,
  paperGenerationController.generateSmartPaper
);

/**
 * @route   POST /api/paper-generation/preview
 * @desc    预览试卷
 * @access  Private (Admin, Instructor)
 */
router.post('/preview',
  [
    body('name')
      .trim()
      .notEmpty()
      .withMessage('Strategy name is required')
      .isLength({ max: 200 })
      .withMessage('Strategy name cannot exceed 200 characters'),

    body('totalPoints')
      .isFloat({ min: 1, max: 1000 })
      .withMessage('Total points must be between 1 and 1000'),

    body('timeLimitMinutes')
      .isInt({ min: 1, max: 1440 })
      .withMessage('Time limit must be between 1 and 1440 minutes'),

    body('questionDistribution')
      .isObject()
      .withMessage('Question distribution must be an object'),

    body('difficultyDistribution')
      .isObject()
      .withMessage('Difficulty distribution must be an object'),

    body('knowledgePointDistribution')
      .isObject()
      .withMessage('Knowledge point distribution must be an object'),
  ],
  handleValidationErrors,
  paperGenerationController.previewPaper
);

/**
 * @route   GET /api/paper-generation/papers
 * @desc    获取生成的试卷列表
 * @access  Private
 */
router.get('/papers',
  [
    query('page')
      .optional()
      .isInt({ min: 1 })
      .withMessage('Page must be a positive integer'),

    query('limit')
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage('Limit must be between 1 and 100'),

    query('strategyId')
      .optional()
      .isNumeric()
      .withMessage('Strategy ID must be a number'),
  ],
  handleValidationErrors,
  paperGenerationController.getGeneratedPapers
);

/**
 * @route   GET /api/paper-generation/papers/:id
 * @desc    获取生成的试卷详情
 * @access  Private
 */
router.get('/papers/:id',
  [
    param('id')
      .isNumeric()
      .withMessage('ID must be a number'),
  ],
  handleValidationErrors,
  paperGenerationController.getGeneratedPaperById
);

/**
 * @route   DELETE /api/paper-generation/papers/:id
 * @desc    删除生成的试卷
 * @access  Private (Admin, Creator)
 */
router.delete('/papers/:id',
  [
    param('id')
      .isNumeric()
      .withMessage('ID must be a number'),
  ],
  handleValidationErrors,
  paperGenerationController.deleteGeneratedPaper
);

/**
 * @route   GET /api/paper-generation/papers/:id/export
 * @desc    导出试卷
 * @access  Private
 */
router.get('/papers/:id/export',
  [
    param('id')
      .isNumeric()
      .withMessage('ID must be a number'),

    query('format')
      .optional()
      .isIn(['json', 'word', 'pdf'])
      .withMessage('Format must be json, word, or pdf'),
  ],
  handleValidationErrors,
  paperGenerationController.exportPaper
);

export default router;