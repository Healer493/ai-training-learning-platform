import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';
import { validationResult } from 'express-validator';
import { PasswordService } from '../services/password.service';
import { EmailService } from '../services/email.service';
import { config } from '../config/config';

const prisma = new PrismaClient();

export interface GetUsersQuery {
  page?: string;
  limit?: string;
  search?: string;
  role?: string;
  isActive?: string;
  emailVerified?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface UpdateUserRequest {
  name?: string;
  email?: string;
  role?: 'ADMIN' | 'INSTRUCTOR' | 'STUDENT';
  isActive?: boolean;
  emailVerified?: boolean;
}

export interface CreateUserRequest {
  name: string;
  email: string;
  password: string;
  role: 'ADMIN' | 'INSTRUCTOR' | 'STUDENT';
}

export class AdminController {
  /**
   * Get all users with pagination and filtering
   */
  static async getUsers(req: Request, res: Response): Promise<void> {
    try {
      const {
        page = '1',
        limit = '20',
        search,
        role,
        isActive,
        emailVerified,
        sortBy = 'createdAt',
        sortOrder = 'desc',
      } = req.query as GetUsersQuery;

      const pageNum = parseInt(page, 10);
      const limitNum = parseInt(limit, 10);
      const skip = (pageNum - 1) * limitNum;

      // Build filter conditions
      const where: any = {};

      if (search) {
        where.OR = [
          { name: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
        ];
      }

      if (role) {
        where.role = role;
      }

      if (isActive !== undefined) {
        where.isActive = isActive === 'true';
      }

      if (emailVerified !== undefined) {
        where.emailVerified = emailVerified === 'true';
      }

      // Build order by
      const orderBy: any = {};
      orderBy[sortBy as string] = sortOrder;

      // Get users and total count
      const [users, totalCount] = await Promise.all([
        prisma.user.findMany({
          where,
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            isActive: true,
            emailVerified: true,
            avatar: true,
            createdAt: true,
            updatedAt: true,
            lastLoginAt: true,
            _count: {
              select: {
                coursesCreated: true,
                courseEnrollments: true,
                certificates: true,
                loginLogs: {
                  where: { success: true },
                },
              },
            },
          },
          orderBy,
          skip,
          take: limitNum,
        }),
        prisma.user.count({ where }),
      ]);

      const totalPages = Math.ceil(totalCount / limitNum);

      res.json({
        users,
        pagination: {
          currentPage: pageNum,
          totalPages,
          totalCount,
          limit: limitNum,
          hasNext: pageNum < totalPages,
          hasPrev: pageNum > 1,
        },
      });
    } catch (error) {
      logger.error('Get users error:', error);
      res.status(500).json({
        error: 'Failed to get users',
        code: 'GET_USERS_FAILED',
      });
    }
  }

  /**
   * Get user by ID
   */
  static async getUserById(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;

      if (!userId) {
        res.status(400).json({
          error: 'User ID is required',
          code: 'USER_ID_REQUIRED',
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
              loginLogs: {
                where: { success: true },
              },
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

      // Get user's recent login activity
      const recentLogins = await prisma.loginLog.findMany({
        where: { userId, success: true },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: {
          id: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true,
        },
      });

      // Get user's account lock information
      const accountLock = await prisma.accountLock.findUnique({
        where: { userId },
      });

      res.json({
        user,
        recentLogins,
        accountLock,
      });
    } catch (error) {
      logger.error('Get user by ID error:', error);
      res.status(500).json({
        error: 'Failed to get user',
        code: 'GET_USER_FAILED',
      });
    }
  }

  /**
   * Create new user (admin only)
   */
  static async createUser(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          error: 'Validation failed',
          details: errors.array(),
        });
        return;
      }

      const { name, email, password, role }: CreateUserRequest = req.body;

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

      // Hash password
      const hashedPassword = await PasswordService.hashPassword(password);

      // Create user
      const user = await prisma.user.create({
        data: {
          name: name.trim(),
          email: email.toLowerCase().trim(),
          password: hashedPassword,
          role,
          isActive: true,
          emailVerified: true, // Admin-created users are pre-verified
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

      logger.info(`Admin created user: ${user.email} (${user.role})`);

      res.status(201).json({
        message: 'User created successfully',
        user,
      });
    } catch (error) {
      logger.error('Create user error:', error);
      res.status(500).json({
        error: 'Failed to create user',
        code: 'CREATE_USER_FAILED',
      });
    }
  }

  /**
   * Update user (admin only)
   */
  static async updateUser(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          error: 'Validation failed',
          details: errors.array(),
        });
        return;
      }

      const { userId } = req.params;
      const updateData: UpdateUserRequest = req.body;

      if (!userId) {
        res.status(400).json({
          error: 'User ID is required',
          code: 'USER_ID_REQUIRED',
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

      // Check if email is being changed and if it's already taken
      if (updateData.email && updateData.email.toLowerCase() !== currentUser.email.toLowerCase()) {
        const existingUser = await prisma.user.findUnique({
          where: { email: updateData.email.toLowerCase() },
        });

        if (existingUser) {
          res.status(409).json({
            error: 'Email is already taken by another user',
            code: 'EMAIL_TAKEN',
          });
          return;
        }
      }

      // Prepare update data
      const data: any = {};

      if (updateData.name) {
        data.name = updateData.name.trim();
      }

      if (updateData.email) {
        data.email = updateData.email.toLowerCase().trim();
      }

      if (updateData.role) {
        data.role = updateData.role;
      }

      if (typeof updateData.isActive === 'boolean') {
        data.isActive = updateData.isActive;
      }

      if (typeof updateData.emailVerified === 'boolean') {
        data.emailVerified = updateData.emailVerified;
      }

      // Update user
      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data,
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isActive: true,
          emailVerified: true,
          avatar: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      logger.info(`Admin updated user: ${updatedUser.email}`);

      res.json({
        message: 'User updated successfully',
        user: updatedUser,
      });
    } catch (error) {
      logger.error('Update user error:', error);
      res.status(500).json({
        error: 'Failed to update user',
        code: 'UPDATE_USER_FAILED',
      });
    }
  }

  /**
   * Delete user (admin only)
   */
  static async deleteUser(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;

      if (!userId) {
        res.status(400).json({
          error: 'User ID is required',
          code: 'USER_ID_REQUIRED',
        });
        return;
      }

      // Check if user exists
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

      // Prevent deletion of admin users by non-super admins
      const currentUser = (req as any).user;
      if (user.role === 'ADMIN' && currentUser?.role !== 'SUPER_ADMIN') {
        res.status(403).json({
          error: 'Cannot delete admin users',
          code: 'CANNOT_DELETE_ADMIN',
        });
        return;
      }

      // Delete user (cascade delete will handle related records)
      await prisma.user.delete({
        where: { id: userId },
      });

      logger.info(`Admin deleted user: ${user.email}`);

      res.json({
        message: 'User deleted successfully',
      });
    } catch (error) {
      logger.error('Delete user error:', error);
      res.status(500).json({
        error: 'Failed to delete user',
        code: 'DELETE_USER_FAILED',
      });
    }
  }

  /**
   * Lock/Unlock user account
   */
  static async toggleUserLock(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const { reason, durationHours = 24 } = req.body;

      if (!userId) {
        res.status(400).json({
          error: 'User ID is required',
          code: 'USER_ID_REQUIRED',
        });
        return;
      }

      if (!reason) {
        res.status(400).json({
          error: 'Lock reason is required',
          code: 'REASON_REQUIRED',
        });
        return;
      }

      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: { accountLock: true },
      });

      if (!user) {
        res.status(404).json({
          error: 'User not found',
          code: 'USER_NOT_FOUND',
        });
        return;
      }

      let accountLock;

      if (user.accountLock && user.accountLock.isActive) {
        // Unlock account
        accountLock = await prisma.accountLock.update({
          where: { id: user.accountLock.id },
          data: {
            isActive: false,
            failedAttempts: 0,
            updatedAt: new Date(),
          },
        });

        logger.info(`Admin unlocked user account: ${user.email}`);

        res.json({
          message: 'User account unlocked successfully',
          accountLock,
        });
      } else {
        // Lock account
        const lockedUntil = new Date();
        lockedUntil.setHours(lockedUntil.getHours() + durationHours);

        if (user.accountLock) {
          // Update existing lock
          accountLock = await prisma.accountLock.update({
            where: { id: user.accountLock.id },
            data: {
              lockReason: reason,
              lockedUntil,
              failedAttempts: 0,
              isActive: true,
              updatedAt: new Date(),
            },
          });
        } else {
          // Create new lock
          accountLock = await prisma.accountLock.create({
            data: {
              userId,
              lockReason: reason,
              lockedUntil,
              failedAttempts: 0,
              isActive: true,
            },
          });
        }

        // Send account locked email
        try {
          await EmailService.sendAccountLocked(
            user.email,
            user.name,
            reason,
            lockedUntil
          );
        } catch (emailError) {
          logger.error('Failed to send account lock email:', emailError);
        }

        logger.info(`Admin locked user account: ${user.email} - ${reason}`);

        res.json({
          message: 'User account locked successfully',
          accountLock,
        });
      }
    } catch (error) {
      logger.error('Toggle user lock error:', error);
      res.status(500).json({
        error: 'Failed to toggle user lock',
        code: 'TOGGLE_LOCK_FAILED',
      });
    }
  }

  /**
   * Reset user password (admin only)
   */
  static async resetUserPassword(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const { sendEmail = true } = req.body;

      if (!userId) {
        res.status(400).json({
          error: 'User ID is required',
          code: 'USER_ID_REQUIRED',
        });
        return;
      }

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

      // Generate new password
      const newPassword = PasswordService.generateRandomPassword(12);
      const hashedPassword = await PasswordService.hashPassword(newPassword);

      // Update user password
      await prisma.user.update({
        where: { id: userId },
        data: { password: hashedPassword },
      });

      // Revoke all refresh tokens for this user
      const { JwtUtils } = require('../utils/jwt');
      await JwtUtils.revokeAllUserTokens(userId);

      if (sendEmail) {
        try {
          // TODO: Create email template for password reset notification
          logger.info(`New password generated for user: ${user.email}`);
        } catch (emailError) {
          logger.error('Failed to send password reset email:', emailError);
        }
      }

      logger.info(`Admin reset password for user: ${user.email}`);

      res.json({
        message: 'Password reset successfully',
        newPassword: sendEmail ? undefined : newPassword,
      });
    } catch (error) {
      logger.error('Reset user password error:', error);
      res.status(500).json({
        error: 'Failed to reset user password',
        code: 'RESET_PASSWORD_FAILED',
      });
    }
  }

  /**
   * Get user activity logs
   */
  static async getUserActivityLogs(req: Request, res: Response): Promise<void> {
    try {
      const { userId } = req.params;
      const { page = '1', limit = '50' } = req.query;

      if (!userId) {
        res.status(400).json({
          error: 'User ID is required',
          code: 'USER_ID_REQUIRED',
        });
        return;
      }

      const pageNum = parseInt(page as string, 10);
      const limitNum = parseInt(limit as string, 10);
      const skip = (pageNum - 1) * limitNum;

      const [logs, totalCount] = await Promise.all([
        prisma.loginLog.findMany({
          where: { userId },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limitNum,
          select: {
            id: true,
            ipAddress: true,
            userAgent: true,
            success: true,
            failureReason: true,
            createdAt: true,
          },
        }),
        prisma.loginLog.count({ where: { userId } }),
      ]);

      const totalPages = Math.ceil(totalCount / limitNum);

      res.json({
        logs,
        pagination: {
          currentPage: pageNum,
          totalPages,
          totalCount,
          limit: limitNum,
        },
      });
    } catch (error) {
      logger.error('Get user activity logs error:', error);
      res.status(500).json({
        error: 'Failed to get user activity logs',
        code: 'GET_ACTIVITY_LOGS_FAILED',
      });
    }
  }

  /**
   * Get system statistics (admin only)
   */
  static async getSystemStats(req: Request, res: Response): Promise<void> {
    try {
      const [
        totalUsers,
        activeUsers,
        adminUsers,
        instructorUsers,
        studentUsers,
        verifiedEmails,
        recentLogins,
        totalCourses,
        publishedCourses,
        totalEnrollments,
        recentRegistrations,
      ] = await Promise.all([
        prisma.user.count(),
        prisma.user.count({ where: { isActive: true } }),
        prisma.user.count({ where: { role: 'ADMIN' } }),
        prisma.user.count({ where: { role: 'INSTRUCTOR' } }),
        prisma.user.count({ where: { role: 'STUDENT' } }),
        prisma.user.count({ where: { emailVerified: true } }),
        prisma.loginLog.count({
          where: {
            success: true,
            createdAt: {
              gte: new Date(Date.now() - 24 * 60 * 60 * 1000), // Last 24 hours
            },
          },
        }),
        prisma.course.count(),
        prisma.course.count({ where: { isPublished: true } }),
        prisma.courseEnrollment.count(),
        prisma.user.count({
          where: {
            createdAt: {
              gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // Last 7 days
            },
          },
        }),
      ]);

      // Get daily registration data for last 30 days
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const dailyRegistrations = await prisma.$queryRaw`
        SELECT
          DATE(created_at) as date,
          COUNT(*) as count
        FROM users
        WHERE created_at >= ${thirtyDaysAgo}
        GROUP BY DATE(created_at)
        ORDER BY date DESC
      `;

      // Get daily login data for last 30 days
      const dailyLogins = await prisma.$queryRaw`
        SELECT
          DATE(created_at) as date,
          COUNT(*) as count
        FROM login_logs
        WHERE created_at >= ${thirtyDaysAgo} AND success = true
        GROUP BY DATE(created_at)
        ORDER BY date DESC
      `;

      res.json({
        overview: {
          totalUsers,
          activeUsers,
          adminUsers,
          instructorUsers,
          studentUsers,
          verifiedEmails,
          recentLogins,
          totalCourses,
          publishedCourses,
          totalEnrollments,
          recentRegistrations,
        },
        charts: {
          dailyRegistrations,
          dailyLogins,
        },
      });
    } catch (error) {
      logger.error('Get system stats error:', error);
      res.status(500).json({
        error: 'Failed to get system statistics',
        code: 'GET_SYSTEM_STATS_FAILED',
      });
    }
  }
}

export default AdminController;