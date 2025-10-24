import { Router } from 'express';
import { body } from 'express-validator';
import multer from 'multer';
import UserController from '../controllers/user.controller';
import { authenticateToken, requireOwnershipOrAdmin, logActivity } from '../middleware/auth.middleware';
import { userApiRateLimiter, uploadRateLimiter, sensitiveOperationRateLimiter } from '../middleware/rateLimit.middleware';
import { addSecurityHeaders, sanitizeInput } from '../middleware/security.middleware';
import { config } from '../config/config';

const router = Router();

// Apply security headers and input sanitization to all routes
router.use(addSecurityHeaders);
router.use(sanitizeInput);

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: config.upload.maxFileSize,
  },
  fileFilter: (req, file, cb) => {
    if (config.upload.allowedImageTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only JPEG, PNG, and WebP images are allowed.'));
    }
  },
});

// Validation rules
const updateProfileValidation = [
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
  body('preferences')
    .optional()
    .custom((value) => {
      try {
        if (value !== null && typeof value !== 'object') {
          throw new Error('Preferences must be an object');
        }
        return true;
      } catch (error) {
        throw new Error('Invalid preferences format');
      }
    }),
];

const updatePreferencesValidation = [
  body('preferences')
    .isObject()
    .withMessage('Preferences must be a valid object'),
];

const deleteAccountValidation = [
  body('password')
    .notEmpty()
    .withMessage('Password is required for account deletion'),
  body('confirmation')
    .equals('DELETE')
    .withMessage('You must type "DELETE" to confirm account deletion'),
];

/**
 * @route   GET /api/users/profile
 * @desc    Get current user profile
 * @access  Private
 */
router.get(
  '/profile',
  authenticateToken,
  userApiRateLimiter,
  UserController.getProfile
);

/**
 * @route   PUT /api/users/profile
 * @desc    Update current user profile
 * @access  Private
 */
router.put(
  '/profile',
  authenticateToken,
  sensitiveOperationRateLimiter,
  updateProfileValidation,
  UserController.updateProfile,
  logActivity('profile_update')
);

/**
 * @route   POST /api/users/avatar
 * @desc    Upload user avatar
 * @access  Private
 */
router.post(
  '/avatar',
  authenticateToken,
  uploadRateLimiter,
  upload.single('avatar'),
  UserController.uploadAvatar,
  logActivity('avatar_upload')
);

/**
 * @route   DELETE /api/users/avatar
 * @desc    Remove user avatar
 * @access  Private
 */
router.delete(
  '/avatar',
  authenticateToken,
  UserController.removeAvatar,
  logActivity('avatar_removal')
);

/**
 * @route   GET /api/users/stats
 * @desc    Get current user statistics
 * @access  Private
 */
router.get(
  '/stats',
  authenticateToken,
  userApiRateLimiter,
  UserController.getUserStats
);

/**
 * @route   DELETE /api/users/account
 * @desc    Delete user account
 * @access  Private
 */
router.delete(
  '/account',
  authenticateToken,
  sensitiveOperationRateLimiter,
  deleteAccountValidation,
  UserController.deleteAccount,
  logActivity('account_deletion')
);

/**
 * @route   GET /api/users/preferences
 * @desc    Get user preferences
 * @access  Private
 */
router.get(
  '/preferences',
  authenticateToken,
  userApiRateLimiter,
  UserController.getPreferences
);

/**
 * @route   PUT /api/users/preferences
 * @desc    Update user preferences
 * @access  Private
 */
router.put(
  '/preferences',
  authenticateToken,
  userApiRateLimiter,
  updatePreferencesValidation,
  UserController.updatePreferences,
  logActivity('preferences_update')
);

// Error handling middleware for user routes
router.use((error: any, req: any, res: any, next: any) => {
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: 'File too large',
        code: 'FILE_TOO_LARGE',
        maxSize: `${config.upload.maxFileSize / 1024 / 1024}MB`,
      });
    }
    if (error.code === 'LIMIT_FILE_COUNT') {
      return res.status(400).json({
        error: 'Too many files',
        code: 'TOO_MANY_FILES',
      });
    }
  }

  if (error.message === 'Invalid file type. Only JPEG, PNG, and WebP images are allowed.') {
    return res.status(400).json({
      error: error.message,
      code: 'INVALID_FILE_TYPE',
      allowedTypes: config.upload.allowedImageTypes,
    });
  }

  next(error);
});

export default router;