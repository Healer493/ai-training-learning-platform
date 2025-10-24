import { Router } from 'express';
import { body, param, query } from 'express-validator';
import { CourseController } from '../controllers/course.controller';
import { authenticateToken, requireRole } from '../middleware/auth.middleware';
import { rateLimiter } from '../middleware/rateLimit.middleware';
import { validateRequest } from '../middleware/validation.middleware';

const router = Router();

// Apply authentication to all routes except public GET endpoints
router.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.includes('enrolled') && !req.path.includes('analytics')) {
    return next(); // Skip auth for public GET endpoints
  }
  authenticateToken(req, res, next);
});

// Rate limiting for course operations
router.use(rateLimiter({ windowMs: 15 * 60 * 1000, max: 200 })); // 200 requests per 15 minutes

// Validation rules
const createCourseValidation = [
  body('title')
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Course title must be between 1 and 200 characters'),
  body('code')
    .trim()
    .isLength({ min: 1, max: 50 })
    .matches(/^[a-zA-Z0-9_-]+$/)
    .withMessage('Course code must contain only letters, numbers, underscores, and hyphens'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Description must not exceed 2000 characters'),
  body('categoryId')
    .optional()
    .isNumeric()
    .withMessage('Category ID must be a valid number'),
  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array'),
  body('tags.*')
    .optional()
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Each tag must be between 1 and 50 characters'),
  body('difficultyLevel')
    .optional()
    .isInt({ min: 1, max: 5 })
    .withMessage('Difficulty level must be between 1 and 5'),
  body('estimatedHours')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Estimated hours must be a positive number'),
  body('thumbnailUrl')
    .optional()
    .isURL()
    .withMessage('Thumbnail URL must be a valid URL'),
  body('isPublic')
    .optional()
    .isBoolean()
    .withMessage('Is public must be a boolean'),
  body('enrollmentType')
    .optional()
    .isIn(['OPEN', 'INVITATION', 'PAYMENT'])
    .withMessage('Invalid enrollment type'),
  body('price')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Price must be a non-negative number'),
  body('currency')
    .optional()
    .isLength({ min: 3, max: 3 })
    .withMessage('Currency must be a 3-character code'),
  body('maxEnrollments')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Max enrollments must be a positive integer'),
  validateRequest
];

const updateCourseValidation = [
  param('id')
    .isNumeric()
    .withMessage('Course ID must be a valid number'),
  body('title')
    .optional()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Course title must be between 1 and 200 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Description must not exceed 2000 characters'),
  body('categoryId')
    .optional()
    .isNumeric()
    .withMessage('Category ID must be a valid number'),
  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array'),
  body('tags.*')
    .optional()
    .trim()
    .isLength({ min: 1, max: 50 })
    .withMessage('Each tag must be between 1 and 50 characters'),
  body('difficultyLevel')
    .optional()
    .isInt({ min: 1, max: 5 })
    .withMessage('Difficulty level must be between 1 and 5'),
  body('estimatedHours')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Estimated hours must be a positive number'),
  body('thumbnailUrl')
    .optional()
    .isURL()
    .withMessage('Thumbnail URL must be a valid URL'),
  body('status')
    .optional()
    .isIn(['DRAFT', 'PUBLISHED', 'ARCHIVED', 'DELETED'])
    .withMessage('Invalid status value'),
  body('isPublic')
    .optional()
    .isBoolean()
    .withMessage('Is public must be a boolean'),
  body('enrollmentType')
    .optional()
    .isIn(['OPEN', 'INVITATION', 'PAYMENT'])
    .withMessage('Invalid enrollment type'),
  body('price')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Price must be a non-negative number'),
  body('currency')
    .optional()
    .isLength({ min: 3, max: 3 })
    .withMessage('Currency must be a 3-character code'),
  body('maxEnrollments')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Max enrollments must be a positive integer'),
  validateRequest
];

const getCourseValidation = [
  param('id')
    .isNumeric()
    .withMessage('Course ID must be a valid number'),
  query('includeModules')
    .optional()
    .isBoolean()
    .withMessage('Include modules must be a boolean'),
  query('includeContent')
    .optional()
    .isBoolean()
    .withMessage('Include content must be a boolean'),
  validateRequest
];

const listCoursesValidation = [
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
    .isIn(['title', 'createdAt', 'updatedAt', 'ratingAvg', 'currentEnrollments', 'price'])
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
  query('categoryId')
    .optional()
    .isNumeric()
    .withMessage('Category ID must be a valid number'),
  query('difficultyLevel')
    .optional()
    .isInt({ min: 1, max: 5 })
    .withMessage('Difficulty level must be between 1 and 5'),
  query('isPublic')
    .optional()
    .isBoolean()
    .withMessage('Is public must be a boolean'),
  query('status')
    .optional()
    .isIn(['DRAFT', 'PUBLISHED', 'ARCHIVED', 'DELETED'])
    .withMessage('Invalid status value'),
  query('enrollmentType')
    .optional()
    .isIn(['OPEN', 'INVITATION', 'PAYMENT'])
    .withMessage('Invalid enrollment type'),
  query('minPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Min price must be a non-negative number'),
  query('maxPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Max price must be a non-negative number'),
  query('tags')
    .optional()
    .trim()
    .isLength({ min: 1 })
    .withMessage('Tags must not be empty'),
  query('createdBy')
    .optional()
    .isNumeric()
    .withMessage('Created by must be a valid number'),
  validateRequest
];

const duplicateCourseValidation = [
  param('id')
    .isNumeric()
    .withMessage('Course ID must be a valid number'),
  body('newTitle')
    .optional()
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('New title must be between 1 and 200 characters'),
  validateRequest
];

const bulkOperationValidation = [
  body('ids')
    .isArray({ min: 1 })
    .withMessage('IDs must be a non-empty array'),
  body('ids.*')
    .isNumeric()
    .withMessage('Each ID must be a valid number'),
  body('action')
    .isIn(['publish', 'archive', 'delete', 'activate', 'deactivate'])
    .withMessage('Invalid action'),
  validateRequest
];

const searchCoursesValidation = [
  query('q')
    .optional()
    .trim()
    .isLength({ min: 1, max: 100 })
    .withMessage('Search query must be between 1 and 100 characters'),
  query('categories')
    .optional()
    .trim()
    .matches(/^[0-9,]+$/)
    .withMessage('Categories must be comma-separated numbers'),
  query('difficultyLevels')
    .optional()
    .trim()
    .matches(/^[1-5,]+$/)
    .withMessage('Difficulty levels must be comma-separated numbers 1-5'),
  query('priceRange')
    .optional()
    .matches(/^\d+-\d+$/)
    .withMessage('Price range must be in format min-max'),
  query('durationRange')
    .optional()
    .matches(/^\d+-\d+$/)
    .withMessage('Duration range must be in format min-max'),
  query('tags')
    .optional()
    .trim()
    .isLength({ min: 1 })
    .withMessage('Tags must not be empty'),
  query('rating')
    .optional()
    .isFloat({ min: 0, max: 5 })
    .withMessage('Rating must be between 0 and 5'),
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  validateRequest
];

// Routes

// GET /api/courses - Get all courses (public access)
router.get('/', listCoursesValidation, CourseController.getCourses);

// GET /api/courses/featured - Get featured courses (public access)
router.get('/featured', CourseController.getFeaturedCourses);

// GET /api/courses/search - Search courses with advanced filtering (public access)
router.get('/search', searchCoursesValidation, CourseController.searchCourses);

// GET /api/courses/enrolled - Get user's enrolled courses (authenticated users only)
router.get('/enrolled', listCoursesValidation, CourseController.getUserEnrolledCourses);

// GET /api/courses/:id - Get course by ID (public access)
router.get('/:id', getCourseValidation, CourseController.getCourseById);

// GET /api/courses/:id/analytics - Get course analytics (admin/instructor/owner only)
router.get('/:id/analytics',
  requireRole(['ADMIN', 'INSTRUCTOR']),
  getCourseValidation,
  CourseController.getCourseAnalytics
);

// POST /api/courses - Create new course (admin/instructor only)
router.post('/',
  requireRole(['ADMIN', 'INSTRUCTOR']),
  createCourseValidation,
  CourseController.createCourse
);

// PUT /api/courses/:id - Update course (admin/instructor/owner only)
router.put('/:id',
  requireRole(['ADMIN', 'INSTRUCTOR']),
  updateCourseValidation,
  CourseController.updateCourse
);

// DELETE /api/courses/:id - Delete course (admin/instructor/owner only)
router.delete('/:id',
  requireRole(['ADMIN', 'INSTRUCTOR']),
  getCourseValidation,
  CourseController.deleteCourse
);

// POST /api/courses/:id/duplicate - Duplicate course (admin/instructor/owner only)
router.post('/:id/duplicate',
  requireRole(['ADMIN', 'INSTRUCTOR']),
  duplicateCourseValidation,
  CourseController.duplicateCourse
);

// POST /api/courses/bulk-operation - Bulk operations on courses (admin/instructor only)
router.post('/bulk-operation',
  requireRole(['ADMIN', 'INSTRUCTOR']),
  bulkOperationValidation,
  CourseController.bulkOperation
);

export default router;