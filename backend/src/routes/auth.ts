import express from 'express';
import { asyncHandler } from '@/middleware/errorHandler';
import { authenticate } from '@/middleware/auth';
import * as authController from '@/controllers/authController';
import { validateRequest } from '@/middleware/validation';
import { signInSchema, signUpSchema, forgotPasswordSchema, resetPasswordSchema, changePasswordSchema } from '@/utils/validation';

const router = express.Router();

// Public routes
router.post('/signin', validateRequest(signInSchema), asyncHandler(authController.signIn));
router.post('/signup', validateRequest(signUpSchema), asyncHandler(authController.signUp));
router.post('/forgot-password', validateRequest(forgotPasswordSchema), asyncHandler(authController.forgotPassword));
router.post('/reset-password', validateRequest(resetPasswordSchema), asyncHandler(authController.resetPassword));
router.post('/refresh', asyncHandler(authController.refreshToken));

// Protected routes
router.post('/signout', authenticate, asyncHandler(authController.signOut));
router.get('/me', authenticate, asyncHandler(authController.getMe));
router.post('/change-password', authenticate, validateRequest(changePasswordSchema), asyncHandler(authController.changePassword));

export default router;