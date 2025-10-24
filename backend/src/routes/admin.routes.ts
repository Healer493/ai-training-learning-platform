import { Router } from 'express';
import { body, param, query } from 'express-validator';
import AdminController from '../controllers/admin.controller';
import { authenticateToken, requireAdmin, logActivity } from '../middleware/auth.middleware';
import { adminRateLimiter, userApiRateLimiter, sensitiveOperationRateLimiter } from '../middleware/rateLimit.middleware';
import { addSecurityHeaders, sanitizeInput } from '../middleware/security.middleware';

const router = Router();

// Apply security headers and input sanitization to all routes
router.use(addSecurityHeaders);
router.use(sanitizeInput);

// All admin routes require authentication and admin role
router.use(authenticateToken);
router.use(requireAdmin);

// Validation rules
const createUserValidation = [
  body('name')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Name must be between 2 and 50 characters')
    .matches(/^[a-zA-Z\s]+$/)
    .withMessage('Name can only contain letters and spaces'),
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email address'),
  body('password')
    .isLength({ min: 8, max: 128 })
    .withMessage('Password must be between 8 and 128 characters')
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?])/)
    .withMessage('Password must contain at least one lowercase letter, one uppercase letter, one number, and one special character'),
  body('role')
    .isIn(['ADMIN', 'INSTRUCTOR', 'STUDENT'])
    .withMessage('Role must be one of: ADMIN, INSTRUCTOR, STUDENT'),
];

const updateUserValidation = [
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Name must be between 2 and 50 characters')
    .matches(/^[a-zA-Z\s]+$/)
    .withMessage('Name can only contain letters and spaces'),
  body('email')
    .optional()
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email address'),
  body('role')
    .optional()
    .isIn(['ADMIN', 'INSTRUCTOR', 'STUDENT'])
    .withMessage('Role must be one of: ADMIN, INSTRUCTOR, STUDENT'),
  body('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean'),
  body('emailVerified')
    .optional()
    .isBoolean()
    .withMessage('emailVerified must be a boolean'),
];

const userIdValidation = [
  param('userId')
    .notEmpty()
    .withMessage('User ID is required')
    .isString()
    .withMessage('User ID must be a string'),
];

const getUsersQueryValidation = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('search')
    .optional()
    .isLength({ min: 1, max: 100 })
    .withMessage('Search term must be between 1 and 100 characters'),
  query('role')
    .optional()
    .isIn(['ADMIN', 'INSTRUCTOR', 'STUDENT'])
    .withMessage('Role must be one of: ADMIN, INSTRUCTOR, STUDENT'),
  query('isActive')
    .optional()
    .isBoolean()
    .withMessage('isActive must be a boolean'),
  query('emailVerified')
    .optional()
    .isBoolean()
    .withMessage('emailVerified must be a boolean'),
  query('sortBy')
    .optional()
    .isIn(['name', 'email', 'role', 'isActive', 'emailVerified', 'createdAt', 'updatedAt'])
    .withMessage('Invalid sort field'),
  query('sortOrder')
    .optional()
    .isIn(['asc', 'desc'])
    .withMessage('Sort order must be asc or desc'),
];

const toggleUserLockValidation = [
  body('reason')
    .trim()
    .isLength({ min: 5, max: 500 })
    .withMessage('Lock reason must be between 5 and 500 characters'),
  body('durationHours')
    .optional()
    .isInt({ min: 1, max: 8760 }) // Max 1 year
    .withMessage('Duration must be between 1 and 8760 hours'),
];

/**
 * @route   GET /api/admin/users
 * @desc    Get all users with pagination and filtering
 * @access  Admin
 */
router.get(
  '/users',
  adminRateLimiter,
  getUsersQueryValidation,
  AdminController.getUsers,
  logActivity('admin_users_view')
);

/**
 * @route   GET /api/admin/users/:userId
 * @desc    Get user by ID
 * @access  Admin
 */
router.get(
  '/users/:userId',
  userApiRateLimiter,
  userIdValidation,
  AdminController.getUserById,
  logActivity('admin_user_view')
);

/**
 * @route   POST /api/admin/users
 * @desc    Create new user
 * @access  Admin
 */
router.post(
  '/users',
  adminRateLimiter,
  createUserValidation,
  AdminController.createUser,
  logActivity('admin_user_create')
);

/**
 * @route   PUT /api/admin/users/:userId
 * @desc    Update user
 * @access  Admin
 */
router.put(
  '/users/:userId',
  adminRateLimiter,
  userIdValidation,
  updateUserValidation,
  AdminController.updateUser,
  logActivity('admin_user_update')
);

/**
 * @route   DELETE /api/admin/users/:userId
 * @desc    Delete user
 * @access  Admin
 */
router.delete(
  '/users/:userId',
  sensitiveOperationRateLimiter,
  userIdValidation,
  AdminController.deleteUser,
  logActivity('admin_user_delete')
);

/**
 * @route   POST /api/admin/users/:userId/toggle-lock
 * @desc    Lock/Unlock user account
 * @access  Admin
 */
router.post(
  '/users/:userId/toggle-lock',
  adminRateLimiter,
  userIdValidation,
  toggleUserLockValidation,
  AdminController.toggleUserLock,
  logActivity('admin_user_toggle_lock')
);

/**
 * @route   POST /api/admin/users/:userId/reset-password
 * @desc    Reset user password
 * @access  Admin
 */
router.post(
  '/users/:userId/reset-password',
  sensitiveOperationRateLimiter,
  userIdValidation,
  body('sendEmail')
    .optional()
    .isBoolean()
    .withMessage('sendEmail must be a boolean'),
  AdminController.resetUserPassword,
  logActivity('admin_user_reset_password')
);

/**
 * @route   GET /api/admin/users/:userId/activity
 * @desc    Get user activity logs
 * @access  Admin
 */
router.get(
  '/users/:userId/activity',
  userApiRateLimiter,
  userIdValidation,
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  AdminController.getUserActivityLogs,
  logActivity('admin_user_activity_view')
);

/**
 * @route   GET /api/admin/stats
 * @desc    Get system statistics
 * @access  Admin
 */
router.get(
  '/stats',
  userApiRateLimiter,
  AdminController.getSystemStats,
  logActivity('admin_stats_view')
);

// Error handling middleware for admin routes
router.use((error: any, req: any, res: any, next: any) => {
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: 'Invalid JSON in request body',
      code: 'INVALID_JSON',
    });
  }

  if (error.type === 'entity.too.large') {
    return res.status(413).json({
      error: 'Request entity too large',
      code: 'PAYLOAD_TOO_LARGE',
    });
  }

  next(error);
});

export default router;