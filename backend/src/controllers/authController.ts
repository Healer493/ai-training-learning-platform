import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { PrismaClient, UserRole } from '@prisma/client';
import { asyncHandler, createError } from '@/middleware/errorHandler';
import { logger } from '@/utils/logger';
import { JwtPayload, SignInInput, SignUpInput, AuthResponse } from '@/types';

const prisma = new PrismaClient();

// Generate JWT tokens
const generateTokens = (userId: string, email: string, role: UserRole) => {
  const accessToken = jwt.sign(
    { userId, email, role },
    process.env.JWT_SECRET!,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );

  const refreshToken = jwt.sign(
    { userId, email, role },
    process.env.JWT_SECRET!,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d' }
  );

  return { accessToken, refreshToken };
};

// Sign in controller
export const signIn = asyncHandler(async (req: Request, res: Response) => {
  const { email, password }: SignInInput = req.body;

  // Find user by email
  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      password: true,
      role: true,
      avatar: true,
      isActive: true,
      emailVerified: true,
    },
  });

  if (!user) {
    throw createError('Invalid email or password', 401);
  }

  if (!user.isActive) {
    throw createError('Account is deactivated', 401);
  }

  if (!user.emailVerified) {
    throw createError('Please verify your email first', 401);
  }

  // Check password
  const isPasswordValid = await bcrypt.compare(password, user.password);
  if (!isPasswordValid) {
    throw createError('Invalid email or password', 401);
  }

  // Generate tokens
  const { accessToken, refreshToken } = generateTokens(
    user.id,
    user.email,
    user.role
  );

  // Remove password from response
  const { password: _, ...userWithoutPassword } = user;

  // Log successful sign in
  logger.info('User signed in successfully', {
    userId: user.id,
    email: user.email,
    role: user.role,
  });

  res.status(200).json({
    success: true,
    data: {
      user: userWithoutPassword,
      token: accessToken,
      refreshToken,
    } as AuthResponse,
    message: 'Signed in successfully',
  });
});

// Sign up controller
export const signUp = asyncHandler(async (req: Request, res: Response) => {
  const { name, email, password, role }: SignUpInput = req.body;

  // Check if user already exists
  const existingUser = await prisma.user.findUnique({
    where: { email },
  });

  if (existingUser) {
    throw createError('User with this email already exists', 409);
  }

  // Hash password
  const saltRounds = 12;
  const hashedPassword = await bcrypt.hash(password, saltRounds);

  // Create user
  const user = await prisma.user.create({
    data: {
      name,
      email,
      password: hashedPassword,
      role,
      emailVerified: false, // In production, you'd send a verification email
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      avatar: true,
      isActive: true,
      emailVerified: true,
      createdAt: true,
    },
  });

  // Generate tokens
  const { accessToken, refreshToken } = generateTokens(
    user.id,
    user.email,
    user.role
  );

  // Log successful sign up
  logger.info('User signed up successfully', {
    userId: user.id,
    email: user.email,
    role: user.role,
  });

  res.status(201).json({
    success: true,
    data: {
      user,
      token: accessToken,
      refreshToken,
    } as AuthResponse,
    message: 'Account created successfully',
  });
});

// Sign out controller
export const signOut = asyncHandler(async (req: Request, res: Response) => {
  // In a real application, you might want to:
  // 1. Add the token to a blacklist
  // 2. Clear refresh tokens from database
  // 3. Clear cookies

  logger.info('User signed out', {
    userId: req.user?.id,
    email: req.user?.email,
  });

  res.status(200).json({
    success: true,
    message: 'Signed out successfully',
  });
});

// Refresh token controller
export const refreshToken = asyncHandler(async (req: Request, res: Response) => {
  const { refreshToken } = req.body;

  if (!refreshToken) {
    throw createError('Refresh token is required', 400);
  }

  try {
    // Verify refresh token
    const decoded = jwt.verify(refreshToken, process.env.JWT_SECRET!) as JwtPayload;

    // Get user from database
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        avatar: true,
        isActive: true,
        emailVerified: true,
      },
    });

    if (!user || !user.isActive) {
      throw createError('Invalid refresh token', 401);
    }

    // Generate new tokens
    const { accessToken, refreshToken: newRefreshToken } = generateTokens(
      user.id,
      user.email,
      user.role
    );

    logger.info('Token refreshed successfully', {
      userId: user.id,
      email: user.email,
    });

    res.status(200).json({
      success: true,
      data: {
        user,
        token: accessToken,
        refreshToken: newRefreshToken,
      } as AuthResponse,
      message: 'Token refreshed successfully',
    });
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      throw createError('Invalid refresh token', 401);
    }
    throw error;
  }
});

// Get current user controller
export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      avatar: true,
      preferences: true,
      emailVerified: true,
      isActive: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!user) {
    throw createError('User not found', 404);
  }

  res.status(200).json({
    success: true,
    data: user,
    message: 'User retrieved successfully',
  });
});

// Change password controller
export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  const { currentPassword, newPassword } = req.body;
  const userId = req.user!.id;

  // Get user with password
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      password: true,
    },
  });

  if (!user) {
    throw createError('User not found', 404);
  }

  // Verify current password
  const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password);
  if (!isCurrentPasswordValid) {
    throw createError('Current password is incorrect', 400);
  }

  // Hash new password
  const saltRounds = 12;
  const hashedNewPassword = await bcrypt.hash(newPassword, saltRounds);

  // Update password
  await prisma.user.update({
    where: { id: userId },
    data: { password: hashedNewPassword },
  });

  logger.info('Password changed successfully', {
    userId,
    email: req.user!.email,
  });

  res.status(200).json({
    success: true,
    message: 'Password changed successfully',
  });
});

// Forgot password controller
export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const { email } = req.body;

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
    },
  });

  // Always return success to prevent email enumeration attacks
  if (!user) {
    return res.status(200).json({
      success: true,
      message: 'If an account with that email exists, a password reset link has been sent',
    });
  }

  // In a real application, you would:
  // 1. Generate a reset token
  // 2. Save it to the database with an expiration
  // 3. Send an email with the reset link
  // For now, we'll just log it

  logger.info('Password reset requested', {
    userId: user.id,
    email: user.email,
  });

  // Generate reset token (valid for 1 hour)
  const resetToken = jwt.sign(
    { userId: user.id, type: 'password_reset' },
    process.env.JWT_SECRET!,
    { expiresIn: '1h' }
  );

  // TODO: Send email with reset token
  // For now, we'll just return the token in development
  const resetLink = `${process.env.FRONTEND_BASE_URL}/reset-password?token=${resetToken}`;

  if (process.env.NODE_ENV === 'development') {
    console.log('Password reset link:', resetLink);
  }

  res.status(200).json({
    success: true,
    message: 'If an account with that email exists, a password reset link has been sent',
    ...(process.env.NODE_ENV === 'development' && { resetLink }),
  });
});

// Reset password controller
export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const { token, password } = req.body;

  try {
    // Verify reset token
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;

    if (decoded.type !== 'password_reset') {
      throw createError('Invalid reset token', 400);
    }

    // Hash new password
    const saltRounds = 12;
    const hashedPassword = await bcrypt.hash(password, saltRounds);

    // Update password
    await prisma.user.update({
      where: { id: decoded.userId },
      data: { password: hashedPassword },
    });

    logger.info('Password reset successfully', {
      userId: decoded.userId,
    });

    res.status(200).json({
      success: true,
      message: 'Password reset successfully',
    });
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      throw createError('Invalid or expired reset token', 400);
    }
    throw error;
  }
});