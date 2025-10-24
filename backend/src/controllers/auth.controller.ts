import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { JwtUtils } from '../utils/jwt';
import { PasswordService } from '../services/password.service';
import { EmailService } from '../services/email.service';
import { config } from '../config/config';
import { logger } from '../utils/logger';
import { validationResult } from 'express-validator';

const prisma = new PrismaClient();

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  confirmPassword?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface PasswordResetRequest {
  email: string;
}

export interface ResetPasswordRequest {
  token: string;
  password: string;
  confirmPassword: string;
}

export interface ChangePasswordRequest {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export class AuthController {
  /**
   * Register a new user
   */
  static async register(req: Request, res: Response): Promise<void> {
    try {
      // Validate request
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          error: 'Validation failed',
          details: errors.array(),
        });
        return;
      }

      const { name, email, password }: RegisterRequest = req.body;

      // Check if user already exists
      const existingUser = await prisma.user.findUnique({
        where: { email: email.toLowerCase() },
      });

      if (existingUser) {
        res.status(409).json({
          error: 'User with this email already exists',
          code: 'USER_EXISTS',
        });
        return;
      }

      // Validate password strength
      const passwordValidation = PasswordService.validatePasswordRequirements(password);
      if (!passwordValidation.isValid) {
        res.status(400).json({
          error: 'Password does not meet security requirements',
          details: passwordValidation.errors,
        });
        return;
      }

      // Check if password is compromised
      if (PasswordService.isPasswordCompromised(password)) {
        res.status(400).json({
          error: 'Password is too common and easily guessable',
          code: 'WEAK_PASSWORD',
        });
        return;
      }

      // Hash password
      const hashedPassword = await PasswordService.hashPassword(password);

      // Create user
      const user = await prisma.user.create({
        data: {
          name: name.trim(),
          email: email.toLowerCase().trim(),
          password: hashedPassword,
          role: 'STUDENT', // Default role
          isActive: true,
          emailVerified: false,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          emailVerified: true,
          createdAt: true,
        },
      });

      // Generate email verification token
      const verificationToken = uuidv4();
      const expiresAt = new Date();
      expiresAt.setMinutes(expiresAt.getMinutes() + config.security.emailVerificationExpiryMinutes);

      await prisma.emailVerificationToken.create({
        data: {
          token: verificationToken,
          userId: user.id,
          expiresAt,
        },
      });

      // Send verification email
      const verificationLink = `${config.email.frontendUrl}/verify-email?token=${verificationToken}`;
      try {
        await EmailService.sendEmailVerification(user.email, {
          name: user.name,
          verificationLink,
        });
        logger.info(`Verification email sent to ${user.email}`);
      } catch (emailError) {
        logger.error('Failed to send verification email:', emailError);
        // Don't fail registration if email fails
      }

      // Generate tokens
      const tokens = JwtUtils.generateTokenPair({
        id: user.id,
        email: user.email,
        role: user.role,
      });

      // Save refresh token
      await JwtUtils.saveRefreshToken(user.id, tokens.refreshToken);

      logger.info(`New user registered: ${user.email}`);

      res.status(201).json({
        message: 'User registered successfully. Please check your email for verification.',
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
          emailVerified: user.emailVerified,
          createdAt: user.createdAt,
        },
        tokens: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        },
      });
    } catch (error) {
      logger.error('Registration error:', error);
      res.status(500).json({
        error: 'Failed to register user',
        code: 'REGISTRATION_FAILED',
      });
    }
  }

  /**
   * Login user
   */
  static async login(req: Request, res: Response): Promise<void> {
    try {
      // Validate request
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          error: 'Validation failed',
          details: errors.array(),
        });
        return;
      }

      const { email, password, rememberMe }: LoginRequest = req.body;

      // Find user
      const user = await prisma.user.findUnique({
        where: { email: email.toLowerCase() },
        include: {
          accountLock: true,
        },
      });

      if (!user) {
        res.status(401).json({
          error: 'Invalid email or password',
          code: 'INVALID_CREDENTIALS',
        });
        return;
      }

      // Check if account is locked
      if (user.accountLock && user.accountLock.isActive && new Date() < user.accountLock.lockedUntil) {
        res.status(423).json({
          error: 'Account is temporarily locked',
          code: 'ACCOUNT_LOCKED',
          lockReason: user.accountLock.lockReason,
          lockedUntil: user.accountLock.lockedUntil,
          retryAfter: Math.ceil((user.accountLock.lockedUntil.getTime() - Date.now()) / 1000),
        });
        return;
      }

      // Check if account is active
      if (!user.isActive) {
        res.status(403).json({
          error: 'Account is inactive',
          code: 'ACCOUNT_INACTIVE',
        });
        return;
      }

      // Verify password
      const isPasswordValid = await PasswordService.verifyPassword(password, user.password);
      if (!isPasswordValid) {
        res.status(401).json({
          error: 'Invalid email or password',
          code: 'INVALID_CREDENTIALS',
        });
        return;
      }

      // Generate tokens
      const tokens = JwtUtils.generateTokenPair({
        id: user.id,
        email: user.email,
        role: user.role,
      });

      // Save refresh token
      await JwtUtils.saveRefreshToken(user.id, tokens.refreshToken);

      // Record successful login
      const ipAddress = req.ip || req.connection.remoteAddress || 'unknown';
      const userAgent = req.get('User-Agent') || 'unknown';

      await prisma.loginLog.create({
        data: {
          userId: user.id,
          ipAddress,
          userAgent,
          success: true,
        },
      });

      // Reset failed login attempts
      if (user.accountLock) {
        await prisma.accountLock.update({
          where: { id: user.accountLock.id },
          data: {
            failedAttempts: 0,
            isActive: false,
            updatedAt: new Date(),
          },
        });
      }

      logger.info(`User logged in: ${user.email}`);

      res.json({
        message: 'Login successful',
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          isActive: user.isActive,
          emailVerified: user.emailVerified,
          avatar: user.avatar,
          preferences: user.preferences,
        },
        tokens: {
          accessToken: tokens.accessToken,
          refreshToken: tokens.refreshToken,
        },
        rememberMe: rememberMe || false,
      });
    } catch (error) {
      logger.error('Login error:', error);
      res.status(500).json({
        error: 'Failed to login',
        code: 'LOGIN_FAILED',
      });
    }
  }

  /**
   * Logout user
   */
  static async logout(req: Request, res: Response): Promise<void> {
    try {
      const { refreshToken } = req.body;
      const userId = (req as any).user?.userId;

      if (refreshToken) {
        // Revoke specific refresh token
        await JwtUtils.revokeRefreshToken(refreshToken);
      }

      if (userId) {
        // Optionally revoke all tokens for this user
        // await JwtUtils.revokeAllUserTokens(userId);
      }

      logger.info(`User logged out: ${userId}`);

      res.json({
        message: 'Logout successful',
      });
    } catch (error) {
      logger.error('Logout error:', error);
      res.status(500).json({
        error: 'Failed to logout',
        code: 'LOGOUT_FAILED',
      });
    }
  }

  /**
   * Refresh access token
   */
  static async refreshToken(req: Request, res: Response): Promise<void> {
    try {
      const { refreshToken } = req.body;

      if (!refreshToken) {
        res.status(400).json({
          error: 'Refresh token is required',
          code: 'REFRESH_TOKEN_REQUIRED',
        });
        return;
      }

      const result = await JwtUtils.refreshAccessToken(refreshToken);

      if (!result) {
        res.status(401).json({
          error: 'Invalid or expired refresh token',
          code: 'REFRESH_TOKEN_INVALID',
        });
        return;
      }

      logger.info(`Token refreshed for user: ${result.user.userId}`);

      res.json({
        accessToken: result.accessToken,
        user: result.user,
      });
    } catch (error) {
      logger.error('Token refresh error:', error);
      res.status(500).json({
        error: 'Failed to refresh token',
        code: 'TOKEN_REFRESH_FAILED',
      });
    }
  }

  /**
   * Request password reset
   */
  static async requestPasswordReset(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          error: 'Validation failed',
          details: errors.array(),
        });
        return;
      }

      const { email }: PasswordResetRequest = req.body;

      const user = await prisma.user.findUnique({
        where: { email: email.toLowerCase() },
      });

      if (!user) {
        // Don't reveal that user doesn't exist
        res.json({
          message: 'If an account with that email exists, a password reset link has been sent.',
        });
        return;
      }

      // Delete any existing password reset tokens
      await prisma.passwordResetToken.deleteMany({
        where: { userId: user.id },
      });

      // Generate password reset token
      const resetToken = uuidv4();
      const expiresAt = new Date();
      expiresAt.setMinutes(expiresAt.getMinutes() + config.security.passwordResetExpiryMinutes);

      await prisma.passwordResetToken.create({
        data: {
          token: resetToken,
          userId: user.id,
          expiresAt,
        },
      });

      // Send password reset email
      const resetLink = `${config.email.frontendUrl}/reset-password?token=${resetToken}`;
      try {
        await EmailService.sendPasswordReset(user.email, {
          name: user.name,
          resetLink,
          expiryHours: Math.floor(config.security.passwordResetExpiryMinutes / 60),
        });
        logger.info(`Password reset email sent to ${user.email}`);
      } catch (emailError) {
        logger.error('Failed to send password reset email:', emailError);
        res.status(500).json({
          error: 'Failed to send password reset email',
          code: 'EMAIL_SEND_FAILED',
        });
        return;
      }

      res.json({
        message: 'If an account with that email exists, a password reset link has been sent.',
      });
    } catch (error) {
      logger.error('Password reset request error:', error);
      res.status(500).json({
        error: 'Failed to process password reset request',
        code: 'PASSWORD_RESET_REQUEST_FAILED',
      });
    }
  }

  /**
   * Reset password
   */
  static async resetPassword(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          error: 'Validation failed',
          details: errors.array(),
        });
        return;
      }

      const { token, password }: ResetPasswordRequest = req.body;

      // Find valid password reset token
      const resetToken = await prisma.passwordResetToken.findFirst({
        where: {
          token,
          expiresAt: {
            gt: new Date(),
          },
        },
        include: {
          user: true,
        },
      });

      if (!resetToken) {
        res.status(400).json({
          error: 'Invalid or expired reset token',
          code: 'INVALID_RESET_TOKEN',
        });
        return;
      }

      // Validate password strength
      const passwordValidation = PasswordService.validatePasswordRequirements(password);
      if (!passwordValidation.isValid) {
        res.status(400).json({
          error: 'Password does not meet security requirements',
          details: passwordValidation.errors,
        });
        return;
      }

      // Check if password is compromised
      if (PasswordService.isPasswordCompromised(password)) {
        res.status(400).json({
          error: 'Password is too common and easily guessable',
          code: 'WEAK_PASSWORD',
        });
        return;
      }

      // Hash new password
      const hashedPassword = await PasswordService.hashPassword(password);

      // Update user password
      await prisma.user.update({
        where: { id: resetToken.userId },
        data: { password: hashedPassword },
      });

      // Delete all password reset tokens for this user
      await prisma.passwordResetToken.deleteMany({
        where: { userId: resetToken.userId },
      });

      // Revoke all refresh tokens for this user (force re-login)
      await JwtUtils.revokeAllUserTokens(resetToken.userId);

      logger.info(`Password reset completed for user: ${resetToken.user.email}`);

      res.json({
        message: 'Password has been reset successfully. Please login with your new password.',
      });
    } catch (error) {
      logger.error('Password reset error:', error);
      res.status(500).json({
        error: 'Failed to reset password',
        code: 'PASSWORD_RESET_FAILED',
      });
    }
  }

  /**
   * Verify email
   */
  static async verifyEmail(req: Request, res: Response): Promise<void> {
    try {
      const { token } = req.query;

      if (!token || typeof token !== 'string') {
        res.status(400).json({
          error: 'Verification token is required',
          code: 'TOKEN_REQUIRED',
        });
        return;
      }

      // Find valid email verification token
      const verificationToken = await prisma.emailVerificationToken.findFirst({
        where: {
          token,
          expiresAt: {
            gt: new Date(),
          },
        },
        include: {
          user: true,
        },
      });

      if (!verificationToken) {
        res.status(400).json({
          error: 'Invalid or expired verification token',
          code: 'INVALID_VERIFICATION_TOKEN',
        });
        return;
      }

      // Update user email verification status
      await prisma.user.update({
        where: { id: verificationToken.userId },
        data: { emailVerified: true },
      });

      // Delete verification token
      await prisma.emailVerificationToken.delete({
        where: { id: verificationToken.id },
      });

      // Send welcome email
      try {
        await EmailService.sendWelcomeEmail(
          verificationToken.user.email,
          verificationToken.user.name
        );
      } catch (emailError) {
        logger.error('Failed to send welcome email:', emailError);
        // Don't fail verification if welcome email fails
      }

      logger.info(`Email verified for user: ${verificationToken.user.email}`);

      res.json({
        message: 'Email verified successfully',
      });
    } catch (error) {
      logger.error('Email verification error:', error);
      res.status(500).json({
        error: 'Failed to verify email',
        code: 'EMAIL_VERIFICATION_FAILED',
      });
    }
  }

  /**
   * Resend verification email
   */
  static async resendVerificationEmail(req: Request, res: Response): Promise<void> {
    try {
      const { email } = req.body;

      if (!email) {
        res.status(400).json({
          error: 'Email is required',
          code: 'EMAIL_REQUIRED',
        });
        return;
      }

      const user = await prisma.user.findUnique({
        where: { email: email.toLowerCase() },
      });

      if (!user) {
        // Don't reveal that user doesn't exist
        res.json({
          message: 'If an account with that email exists and is not verified, a verification email has been sent.',
        });
        return;
      }

      if (user.emailVerified) {
        res.status(400).json({
          error: 'Email is already verified',
          code: 'EMAIL_ALREADY_VERIFIED',
        });
        return;
      }

      // Delete existing verification tokens
      await prisma.emailVerificationToken.deleteMany({
        where: { userId: user.id },
      });

      // Generate new verification token
      const verificationToken = uuidv4();
      const expiresAt = new Date();
      expiresAt.setMinutes(expiresAt.getMinutes() + config.security.emailVerificationExpiryMinutes);

      await prisma.emailVerificationToken.create({
        data: {
          token: verificationToken,
          userId: user.id,
          expiresAt,
        },
      });

      // Send verification email
      const verificationLink = `${config.email.frontendUrl}/verify-email?token=${verificationToken}`;
      try {
        await EmailService.sendEmailVerification(user.email, {
          name: user.name,
          verificationLink,
        });
        logger.info(`Verification email resent to ${user.email}`);
      } catch (emailError) {
        logger.error('Failed to resend verification email:', emailError);
        res.status(500).json({
          error: 'Failed to send verification email',
          code: 'EMAIL_SEND_FAILED',
        });
        return;
      }

      res.json({
        message: 'If an account with that email exists and is not verified, a verification email has been sent.',
      });
    } catch (error) {
      logger.error('Resend verification email error:', error);
      res.status(500).json({
        error: 'Failed to resend verification email',
        code: 'RESEND_VERIFICATION_FAILED',
      });
    }
  }

  /**
   * Get current user profile
   */
  static async getProfile(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.userId;

      if (!userId) {
        res.status(401).json({
          error: 'Authentication required',
          code: 'AUTHENTICATION_REQUIRED',
        });
        return;
      }

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          emailVerified: true,
          avatar: true,
          preferences: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      if (!user) {
        res.status(404).json({
          error: 'User not found',
          code: 'USER_NOT_FOUND',
        });
        return;
      }

      res.json({
        user,
      });
    } catch (error) {
      logger.error('Get profile error:', error);
      res.status(500).json({
        error: 'Failed to get user profile',
        code: 'GET_PROFILE_FAILED',
      });
    }
  }

  /**
   * Change password
   */
  static async changePassword(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          error: 'Validation failed',
          details: errors.array(),
        });
        return;
      }

      const userId = (req as any).user?.userId;
      const { currentPassword, newPassword }: ChangePasswordRequest = req.body;

      if (!userId) {
        res.status(401).json({
          error: 'Authentication required',
          code: 'AUTHENTICATION_REQUIRED',
        });
        return;
      }

      // Get user with password
      const user = await prisma.user.findUnique({
        where: { id: userId },
      });

      if (!user) {
        res.status(404).json({
          error: 'User not found',
          code: 'USER_NOT_FOUND',
        });
        return;
      }

      // Verify current password
      const isCurrentPasswordValid = await PasswordService.verifyPassword(currentPassword, user.password);
      if (!isCurrentPasswordValid) {
        res.status(400).json({
          error: 'Current password is incorrect',
          code: 'INVALID_CURRENT_PASSWORD',
        });
        return;
      }

      // Validate new password
      const passwordValidation = PasswordService.validatePasswordRequirements(newPassword);
      if (!passwordValidation.isValid) {
        res.status(400).json({
          error: 'New password does not meet security requirements',
          details: passwordValidation.errors,
        });
        return;
      }

      // Check if new password is same as current password
      const isSamePassword = await PasswordService.verifyPassword(newPassword, user.password);
      if (isSamePassword) {
        res.status(400).json({
          error: 'New password must be different from current password',
          code: 'SAME_PASSWORD',
        });
        return;
      }

      // Hash new password
      const hashedPassword = await PasswordService.hashPassword(newPassword);

      // Update password
      await prisma.user.update({
        where: { id: userId },
        data: { password: hashedPassword },
      });

      // Revoke all refresh tokens (force re-login on all devices)
      await JwtUtils.revokeAllUserTokens(userId);

      logger.info(`Password changed for user: ${user.email}`);

      res.json({
        message: 'Password changed successfully. You will need to login again on all devices.',
      });
    } catch (error) {
      logger.error('Change password error:', error);
      res.status(500).json({
        error: 'Failed to change password',
        code: 'CHANGE_PASSWORD_FAILED',
      });
    }
  }
}

export default AuthController;