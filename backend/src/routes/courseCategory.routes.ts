import { Router } from 'express';
import { body, param, query } from 'express-validator';
import { CourseCategoryController } from '../controllers/courseCategory.controller';
import { authenticateToken, requireRole } from '../middleware/auth.middleware';
import { rateLimiter } from '../middleware/rateLimit.middleware';
import { validateRequest } from '../middleware/validation.middleware';

const router = Router();

// Apply authentication to all routes
router.use(authenticateToken);

// Rate limiting for category operations
router.use(rateLimiter({ windowMs: 15 * 60 * 1000, max: 100 })); // 100 requests per 15 minutes

// Validation rules
const createCategoryValidation = [
  body('name')
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Category name must be between 1 and 100 characters'),
  body('code')
    .trim()
    .isLength({ min: 1, max: 50 })
    .matches(/^[a-zA-Z0-9_-]+$/)
    .withMessage('Category code must contain only letters, numbers, underscores, and hyphens'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Description must not exceed 500 characters'),
  body('parentId')
    .optional()
    .isNumeric()
    .withMessage('Parent ID must be a valid number'),
  body('iconUrl')
    .optional()
    .isURL()
    .withMessage('Icon URL must be a valid URL'),
  body('sortOrder')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Sort order must be a non-negative integer'),
  validateRequest
];

const updateCategoryValidation = [
  param('id')
    .isNumeric()
    .withMessage('Category ID must be a valid number'),
  body('name')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Category name must be between 1 and 100 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Description must not exceed 500 characters'),
  body('parentId')
    .optional()
    .isNumeric()
    .withMessage('Parent ID must be a valid number'),
  body('iconUrl')
    .optional()
    .isURL()
    .withMessage('Icon URL must be a valid URL'),
  body('sortOrder')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Sort order must be a non-negative integer'),
  body('status')
    .optional()
    .isIn(['ACTIVE', 'INACTIVE', 'DRAFT', 'PUBLISHED', 'ARCHIVED', 'DELETED'])
    .withMessage('Invalid status value'),
  validateRequest
];

const getCategoryValidation = [
  param('id')
    .isNumeric()
    .withMessage('Category ID must be a valid number'),
  validateRequest
];

const listCategoriesValidation = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('sortBy')
    .optional()
    .isIn(['name', 'code', 'sortOrder', 'createdAt', 'status'])
    .withMessage('Invalid sort field'),
  query('sortOrder')
    .optional()
    .isIn(['asc', 'desc'])
    .withMessage('Sort order must be asc or desc'),
  query('search')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Search term must be between 1 and 100 characters'),
  query('parentId')
    .optional()
    .isNumeric()
    .withMessage('Parent ID must be a valid number'),
  query('status')
    .optional()
    .isIn(['ACTIVE', 'INACTIVE', 'DRAFT', 'PUBLISHED', 'ARCHIVED', 'DELETED'])
    .withMessage('Invalid status value'),
  query('includeChildren')
    .optional()
    .isBoolean()
    .withMessage('Include children must be a boolean'),
  validateRequest
];

const updateOrderValidation = [
  body('updates')
    .isArray({ min: 1 })
    .withMessage('Updates must be a non-empty array'),
  body('updates.*.id')
    .isNumeric()
    .withMessage('Category ID must be a valid number'),
  body('updates.*.sortOrder')
    .isInt({ min: 0 })
    .withMessage('Sort order must be a non-negative integer'),
  validateRequest
];

const bulkStatusUpdateValidation = [
  body('ids')
    .isArray({ min: 1 })
    .withMessage('IDs must be a non-empty array'),
  body('ids.*')
    .isNumeric()
    .withMessage('Each ID must be a valid number'),
  body('status')
    .isIn(['ACTIVE', 'INACTIVE', 'DRAFT', 'PUBLISHED', 'ARCHIVED', 'DELETED'])
    .withMessage('Invalid status value'),
  validateRequest
];

// Routes

// GET /api/course-categories - Get all categories (public access)
router.get('/', listCategoriesValidation, CourseCategoryController.getCategories);

// GET /api/course-categories/tree - Get category tree structure (public access)
router.get('/tree', CourseCategoryController.getCategoryTree);

// GET /api/course-categories/popular - Get popular categories (public access)
router.get('/popular', CourseCategoryController.getPopularCategories);

// GET /api/course-categories/:id - Get category by ID (public access)
router.get('/:id', getCategoryValidation, CourseCategoryController.getCategoryById);

// POST /api/course-categories - Create new category (admin/instructor only)
router.post('/',
  requireRole(['ADMIN', 'INSTRUCTOR']),
  createCategoryValidation,
  CourseCategoryController.createCategory
);

// PUT /api/course-categories/:id - Update category (admin/instructor only)
router.put('/:id',
  requireRole(['ADMIN', 'INSTRUCTOR']),
  updateCategoryValidation,
  CourseCategoryController.updateCategory
);

// DELETE /api/course-categories/:id - Delete category (admin only)
router.delete('/:id',
  requireRole(['ADMIN']),
  getCategoryValidation,
  CourseCategoryController.deleteCategory
);

// PUT /api/course-categories/order - Update category order (admin/instructor only)
router.put('/order',
  requireRole(['ADMIN', 'INSTRUCTOR']),
  updateOrderValidation,
  CourseCategoryController.updateCategoryOrder
);

// PUT /api/course-categories/bulk-status - Bulk update category status (admin only)
router.put('/bulk-status',
  requireRole(['ADMIN']),
  bulkStatusUpdateValidation,
  CourseCategoryController.bulkUpdateStatus
);

export default router;