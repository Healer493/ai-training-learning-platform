import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { PasswordService } from '../services/password.service';
import { logger } from '../utils/logger';
import { validationResult } from 'express-validator';
import path from 'path';
import fs from 'fs/promises';
import sharp from 'sharp';

const prisma = new PrismaClient();

export interface UpdateProfileRequest {
  name?: string;
  email?: string;
  preferences?: Record<string, any>;
}

export interface UpdateAvatarRequest {
  avatar: File;
}

export class UserController {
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
          _count: {
            select: {
              coursesCreated: true,
              courseEnrollments: true,
              certificates: true,
            },
          },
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
   * Update user profile
   */
  static async updateProfile(req: Request, res: Response): Promise<void> {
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
      const { name, email, preferences }: UpdateProfileRequest = req.body;

      if (!userId) {
        res.status(401).json({
          error: 'Authentication required',
          code: 'AUTHENTICATION_REQUIRED',
        });
        return;
      }

      // Get current user
      const currentUser = await prisma.user.findUnique({
        where: { id: userId },
      });

      if (!currentUser) {
        res.status(404).json({
          error: 'User not found',
          code: 'USER_NOT_FOUND',
        });
        return;
      }

      // Check if email is being changed
      if (email && email.toLowerCase() !== currentUser.email.toLowerCase()) {
        // Check if new email is already taken
        const existingUser = await prisma.user.findUnique({
          where: { email: email.toLowerCase() },
        });

        if (existingUser) {
          res.status(409).json({
            error: 'Email is already taken by another user',
            code: 'EMAIL_TAKEN',
          });
          return;
        }

        // Update email and set emailVerified to false
        await prisma.user.update({
          where: { id: userId },
          data: {
            email: email.toLowerCase().trim(),
            emailVerified: false,
          },
        });

        // TODO: Send email verification for new email
        logger.info(`Email changed for user ${userId}: ${currentUser.email} -> ${email}`);
      }

      // Update other profile fields
      const updateData: any = {};

      if (name) {
        updateData.name = name.trim();
      }

      if (preferences) {
        // Validate preferences object
        try {
          if (typeof preferences === 'object' && preferences !== null) {
            updateData.preferences = preferences;
          } else {
            res.status(400).json({
              error: 'Preferences must be a valid JSON object',
              code: 'INVALID_PREFERENCES',
            });
            return;
          }
        } catch (error) {
          res.status(400).json({
            error: 'Invalid preferences format',
            code: 'INVALID_PREFERENCES',
          });
          return;
        }
      }

      if (Object.keys(updateData).length > 0) {
        await prisma.user.update({
          where: { id: userId },
          data: updateData,
        });
      }

      // Get updated user
      const updatedUser = await prisma.user.findUnique({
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

      logger.info(`Profile updated for user: ${updatedUser?.email}`);

      res.json({
        message: 'Profile updated successfully',
        user: updatedUser,
      });
    } catch (error) {
      logger.error('Update profile error:', error);
      res.status(500).json({
        error: 'Failed to update profile',
        code: 'UPDATE_PROFILE_FAILED',
      });
    }
  }

  /**
   * Upload avatar
   */
  static async uploadAvatar(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.userId;

      if (!userId) {
        res.status(401).json({
          error: 'Authentication required',
          code: 'AUTHENTICATION_REQUIRED',
        });
        return;
      }

      if (!req.file) {
        res.status(400).json({
          error: 'Avatar file is required',
          code: 'AVATAR_REQUIRED',
        });
        return;
      }

      const file = req.file;
      const maxSize = 5 * 1024 * 1024; // 5MB
      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

      // Validate file size
      if (file.size > maxSize) {
        res.status(400).json({
          error: 'Avatar file size must be less than 5MB',
          code: 'AVATAR_TOO_LARGE',
        });
        return;
      }

      // Validate file type
      if (!allowedTypes.includes(file.mimetype)) {
        res.status(400).json({
          error: 'Avatar must be a JPEG, PNG, or WebP image',
          code: 'INVALID_AVATAR_TYPE',
        });
        return;
      }

      try {
        // Create uploads directory if it doesn't exist
        const uploadsDir = path.join(process.cwd(), 'uploads', 'avatars');
        await fs.mkdir(uploadsDir, { recursive: true });

        // Generate unique filename
        const fileExtension = path.extname(file.originalname);
        const uniqueFilename = `${userId}_${Date.now()}${fileExtension}`;
        const filePath = path.join(uploadsDir, uniqueFilename);

        // Process and resize image using sharp
        await sharp(file.buffer)
          .resize(200, 200, {
            fit: 'cover',
            position: 'center',
          })
          .jpeg({ quality: 90 })
          .toFile(filePath);

        // Get old avatar path to delete later
        const currentUser = await prisma.user.findUnique({
          where: { id: userId },
          select: { avatar: true },
        });

        // Update user avatar in database
        const avatarUrl = `/uploads/avatars/${uniqueFilename}`;
        await prisma.user.update({
          where: { id: userId },
          data: { avatar: avatarUrl },
        });

        // Delete old avatar file if it exists
        if (currentUser?.avatar) {
          try {
            const oldAvatarPath = path.join(process.cwd(), currentUser.avatar);
            await fs.unlink(oldAvatarPath);
          } catch (deleteError) {
            logger.warn('Failed to delete old avatar:', deleteError);
          }
        }

        logger.info(`Avatar uploaded for user: ${userId}`);

        res.json({
          message: 'Avatar uploaded successfully',
          avatarUrl,
        });
      } catch (imageError) {
        logger.error('Error processing avatar image:', imageError);
        res.status(500).json({
          error: 'Failed to process avatar image',
          code: 'AVATAR_PROCESSING_FAILED',
        });
      }
    } catch (error) {
      logger.error('Upload avatar error:', error);
      res.status(500).json({
        error: 'Failed to upload avatar',
        code: 'AVATAR_UPLOAD_FAILED',
      });
    }
  }

  /**
   * Remove avatar
   */
  static async removeAvatar(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.userId;

      if (!userId) {
        res.status(401).json({
          error: 'Authentication required',
          code: 'AUTHENTICATION_REQUIRED',
        });
        return;
      }

      // Get current user with avatar
      const currentUser = await prisma.user.findUnique({
        where: { id: userId },
        select: { avatar: true },
      });

      if (!currentUser) {
        res.status(404).json({
          error: 'User not found',
          code: 'USER_NOT_FOUND',
        });
        return;
      }

      if (!currentUser.avatar) {
        res.status(400).json({
          error: 'No avatar to remove',
          code: 'NO_AVATAR',
        });
        return;
      }

      // Delete avatar file
      try {
        const avatarPath = path.join(process.cwd(), currentUser.avatar);
        await fs.unlink(avatarPath);
      } catch (deleteError) {
        logger.warn('Failed to delete avatar file:', deleteError);
      }

      // Update user avatar in database
      await prisma.user.update({
        where: { id: userId },
        data: { avatar: null },
      });

      logger.info(`Avatar removed for user: ${userId}`);

      res.json({
        message: 'Avatar removed successfully',
      });
    } catch (error) {
      logger.error('Remove avatar error:', error);
      res.status(500).json({
        error: 'Failed to remove avatar',
        code: 'AVATAR_REMOVAL_FAILED',
      });
    }
  }

  /**
   * Get user statistics
   */
  static async getUserStats(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.userId;

      if (!userId) {
        res.status(401).json({
          error: 'Authentication required',
          code: 'AUTHENTICATION_REQUIRED',
        });
        return;
      }

      // Get user statistics
      const [
        coursesCreated,
        courseEnrollments,
        completedCourses,
        certificates,
        totalWatchTime,
        quizSubmissions,
        chatSessions,
      ] = await Promise.all([
        prisma.course.count({
          where: { instructorId: userId },
        }),
        prisma.courseEnrollment.count({
          where: { userId },
        }),
        prisma.courseProgress.count({
          where: {
            userId,
            completedAt: { not: null },
          },
        }),
        prisma.certificate.count({
          where: { userId },
        }),
        prisma.lessonProgress.aggregate({
          where: { userId },
          _sum: { watchTime: true },
        }),
        prisma.quizSubmission.count({
          where: { userId },
        }),
        prisma.chatSession.count({
          where: { userId },
        }),
      ]);

      // Get recent activity
      const recentActivity = await prisma.loginLog.findMany({
        where: { userId, success: true },
        orderBy: { createdAt: 'desc' },
        take: 5,
        select: {
          createdAt: true,
          ipAddress: true,
          userAgent: true,
        },
      });

      // Get course progress details
      const courseProgressDetails = await prisma.courseProgress.findMany({
        where: { userId },
        include: {
          course: {
            select: {
              id: true,
              title: true,
              thumbnail: true,
            },
          },
        },
        orderBy: { lastAccessedAt: 'desc' },
        take: 5,
      });

      res.json({
        stats: {
          coursesCreated,
          courseEnrollments,
          completedCourses,
          certificates,
          totalWatchTime: totalWatchTime._sum.watchTime || 0,
          quizSubmissions,
          chatSessions,
        },
        recentActivity,
        recentCourses: courseProgressDetails,
      });
    } catch (error) {
      logger.error('Get user stats error:', error);
      res.status(500).json({
        error: 'Failed to get user statistics',
        code: 'GET_USER_STATS_FAILED',
      });
    }
  }

  /**
   * Delete user account
   */
  static async deleteAccount(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.userId;
      const { password, confirmation } = req.body;

      if (!userId) {
        res.status(401).json({
          error: 'Authentication required',
          code: 'AUTHENTICATION_REQUIRED',
        });
        return;
      }

      if (confirmation !== 'DELETE') {
        res.status(400).json({
          error: 'Account deletion confirmation is required',
          code: 'CONFIRMATION_REQUIRED',
        });
        return;
      }

      // Get user to verify password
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

      // Verify password
      const isPasswordValid = await PasswordService.verifyPassword(password, user.password);
      if (!isPasswordValid) {
        res.status(400).json({
          error: 'Invalid password',
          code: 'INVALID_PASSWORD',
        });
        return;
      }

      // TODO: Handle user data before deletion (backup, anonymization, etc.)
      // For now, we'll cascade delete related records

      // Delete user and all related data
      await prisma.user.delete({
        where: { id: userId },
      });

      logger.info(`User account deleted: ${user.email}`);

      res.json({
        message: 'Account deleted successfully',
      });
    } catch (error) {
      logger.error('Delete account error:', error);
      res.status(500).json({
        error: 'Failed to delete account',
        code: 'DELETE_ACCOUNT_FAILED',
      });
    }
  }

  /**
   * Get user preferences
   */
  static async getPreferences(req: Request, res: Response): Promise<void> {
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
        select: { preferences: true },
      });

      if (!user) {
        res.status(404).json({
          error: 'User not found',
          code: 'USER_NOT_FOUND',
        });
        return;
      }

      res.json({
        preferences: user.preferences || {},
      });
    } catch (error) {
      logger.error('Get preferences error:', error);
      res.status(500).json({
        error: 'Failed to get user preferences',
        code: 'GET_PREFERENCES_FAILED',
      });
    }
  }

  /**
   * Update user preferences
   */
  static async updatePreferences(req: Request, res: Response): Promise<void> {
    try {
      const userId = (req as any).user?.userId;
      const { preferences } = req.body;

      if (!userId) {
        res.status(401).json({
          error: 'Authentication required',
          code: 'AUTHENTICATION_REQUIRED',
        });
        return;
      }

      if (!preferences || typeof preferences !== 'object') {
        res.status(400).json({
          error: 'Preferences must be a valid object',
          code: 'INVALID_PREFERENCES',
        });
        return;
      }

      await prisma.user.update({
        where: { id: userId },
        data: { preferences },
      });

      logger.info(`Preferences updated for user: ${userId}`);

      res.json({
        message: 'Preferences updated successfully',
        preferences,
      });
    } catch (error) {
      logger.error('Update preferences error:', error);
      res.status(500).json({
        error: 'Failed to update preferences',
        code: 'UPDATE_PREFERENCES_FAILED',
      });
    }
  }
}

export default UserController;