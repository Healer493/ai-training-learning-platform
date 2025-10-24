import { prisma } from '@/config/database';
import { logger } from '@/utils/logger';
import {
  CourseEnrollment,
  CreateCourseEnrollmentInput,
  UpdateCourseEnrollmentInput,
  EnrollmentQuery,
  PaginatedResponse,
  LearningStatus
} from '@/types';
import { AppError } from '@/utils/errors';

export class CourseEnrollmentService {
  /**
   * Get enrollments with pagination and filtering
   */
  async getEnrollments(query: EnrollmentQuery = {}): Promise<PaginatedResponse<CourseEnrollment>> {
    try {
      const {
        page = 1,
        limit = 20,
        sortBy = 'enrolledAt',
        sortOrder = 'desc',
        userId,
        courseId,
        status
      } = query;

      const skip = (page - 1) * limit;
      const where: any = {};

      if (userId) {
        where.userId = userId;
      }

      if (courseId) {
        where.courseId = courseId;
      }

      if (status) {
        where.status = status;
      }

      const [enrollments, total] = await Promise.all([
        prisma.courseEnrollment.findMany({
          where,
          include: {
            user: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
                email: true
              }
            },
            course: {
              include: {
                category: true,
                creator: {
                  select: {
                    id: true,
                    username: true,
                    displayName: true
                  }
                }
              }
            },
            certificates: true
          },
          orderBy: { [sortBy]: sortOrder },
          skip,
          take: limit,
        }),
        prisma.courseEnrollment.count({ where })
      ]);

      return {
        data: enrollments as CourseEnrollment[],
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      };
    } catch (error) {
      logger.error('Error fetching course enrollments:', error);
      throw new AppError('Failed to fetch course enrollments', 500);
    }
  }

  /**
   * Get enrollment by ID
   */
  async getEnrollmentById(id: bigint): Promise<CourseEnrollment | null> {
    try {
      const enrollment = await prisma.courseEnrollment.findUnique({
        where: { id },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
              email: true,
              firstName: true,
              lastName: true
            }
          },
          course: {
            include: {
              category: true,
              creator: {
                select: {
                  id: true,
                  username: true,
                  displayName: true,
                  avatarUrl: true
                }
              },
              modules: {
                where: { status: 'ACTIVE' },
                orderBy: { orderIndex: 'asc' },
                include: {
                  materials: {
                    where: { status: 'ACTIVE' },
                    orderBy: { orderIndex: 'asc' }
                  }
                }
              }
            }
          },
          certificates: true
        }
      });

      return enrollment as CourseEnrollment | null;
    } catch (error) {
      logger.error(`Error fetching enrollment ${id}:`, error);
      throw new AppError('Failed to fetch course enrollment', 500);
    }
  }

  /**
   * Enroll user in a course
   */
  async enrollUser(data: CreateCourseEnrollmentInput, userId?: bigint): Promise<CourseEnrollment> {
    try {
      // Check if course exists and is available for enrollment
      const course = await prisma.course.findUnique({
        where: { id: data.courseId },
        include: {
          _count: {
            select: {
              enrollments: true
            }
          }
        }
      });

      if (!course) {
        throw new AppError('Course not found', 404);
      }

      if (course.status !== 'PUBLISHED') {
        throw new AppError('Course is not available for enrollment', 400);
      }

      if (!course.isPublic) {
        throw new AppError('Course is not open for public enrollment', 400);
      }

      // Check if user is already enrolled
      const existingEnrollment = await prisma.courseEnrollment.findUnique({
        where: {
          userId_courseId: {
            userId: data.userId,
            courseId: data.courseId
          }
        }
      });

      if (existingEnrollment) {
        throw new AppError('User is already enrolled in this course', 409);
      }

      // Check enrollment limits
      if (course.maxEnrollments && course._count.enrollments >= course.maxEnrollments) {
        throw new AppError('Course has reached maximum enrollment capacity', 400);
      }

      // Create enrollment
      const enrollment = await prisma.courseEnrollment.create({
        data: {
          ...data,
          status: LearningStatus.NOT_STARTED,
          progressPercentage: 0,
          lastAccessedAt: new Date()
        },
        include: {
          user: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
              email: true
            }
          },
          course: {
            include: {
              category: true,
              creator: {
                select: {
                  id: true,
                  username: true,
                  displayName: true
                }
              }
            }
          }
        }
      });

      // Update course enrollment count
      await prisma.course.update({
        where: { id: data.courseId },
        data: {
          currentEnrollments: {
            increment: 1
          }
        }
      });

      logger.info(`User enrolled in course: userId=${data.userId}, courseId=${data.courseId}`);
      return enrollment as CourseEnrollment;
    } catch (error) {
      logger.error('Error enrolling user in course:', error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to enroll user in course', 500);
    }
  }

  /**
   * Unenroll user from a course
   */
  async unenrollUser(userId: bigint, courseId: bigint): Promise<void> {
    try {
      const enrollment = await prisma.courseEnrollment.findUnique({
        where: {
          userId_courseId: {
            userId,
            courseId
          }
        }
      });

      if (!enrollment) {
        throw new AppError('Enrollment not found', 404);
      }

      // Check if user has completed the course
      if (enrollment.status === LearningStatus.COMPLETED) {
        throw new AppError('Cannot unenroll from a completed course', 400);
      }

      // Delete enrollment
      await prisma.courseEnrollment.delete({
        where: {
          userId_courseId: {
            userId,
            courseId
          }
        }
      });

      // Update course enrollment count
      await prisma.course.update({
        where: { id: courseId },
        data: {
          currentEnrollments: {
            decrement: 1
          }
        }
      });

      // Delete related learning progress
      await prisma.learningProgress.deleteMany({
        where: {
          userId,
          courseId
        }
      });

      logger.info(`User unenrolled from course: userId=${userId}, courseId=${courseId}`);
    } catch (error) {
      logger.error('Error unenrolling user from course:', error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to unenroll user from course', 500);
    }
  }

  /**
   * Update enrollment progress
   */
  async updateEnrollmentProgress(
    enrollmentId: bigint,
    data: UpdateCourseEnrollmentInput,
    userId?: bigint
  ): Promise<CourseEnrollment> {
    try {
      // Verify enrollment exists and user has permission
      const existingEnrollment = await prisma.courseEnrollment.findUnique({
        where: { id: enrollmentId },
        select: { id: true, userId: true, courseId: true, status: true }
      });

      if (!existingEnrollment) {
        throw new AppError('Enrollment not found', 404);
      }

      if (userId && existingEnrollment.userId !== userId) {
        throw new AppError('You do not have permission to update this enrollment', 403);
      }

      const updateData: any = {
        ...data,
        lastAccessedAt: new Date()
      };

      // If status is being changed to completed, set completion date
      if (data.status === LearningStatus.COMPLETED && existingEnrollment.status !== LearningStatus.COMPLETED) {
        updateData.completedAt = new Date();
        updateData.progressPercentage = 100;
      }

      const enrollment = await prisma.courseEnrollment.update({
        where: { id: enrollmentId },
        data: updateData,
        include: {
          user: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true,
              email: true
            }
          },
          course: {
            include: {
              category: true,
              creator: {
                select: {
                  id: true,
                  username: true,
                  displayName: true
                }
              }
            }
          },
          certificates: true
        }
      });

      logger.info(`Enrollment progress updated: ${enrollmentId}`);
      return enrollment as CourseEnrollment;
    } catch (error) {
      logger.error(`Error updating enrollment progress ${enrollmentId}:`, error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to update enrollment progress', 500);
    }
  }

  /**
   * Get user's enrollments
   */
  async getUserEnrollments(
    userId: bigint,
    query: {
      status?: LearningStatus;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<PaginatedResponse<CourseEnrollment>> {
    try {
      const { status, page = 1, limit = 20 } = query;
      const skip = (page - 1) * limit;

      const where: any = { userId };
      if (status) {
        where.status = status;
      }

      const [enrollments, total] = await Promise.all([
        prisma.courseEnrollment.findMany({
          where,
          include: {
            course: {
              include: {
                category: true,
                creator: {
                  select: {
                    id: true,
                    username: true,
                    displayName: true,
                    avatarUrl: true
                  }
                },
                _count: {
                  select: {
                    modules: true,
                    quizzes: true
                  }
                }
              }
            },
            certificates: true
          },
          orderBy: { enrolledAt: 'desc' },
          skip,
          take: limit
        }),
        prisma.courseEnrollment.count({ where })
      ]);

      return {
        data: enrollments as CourseEnrollment[],
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      };
    } catch (error) {
      logger.error(`Error fetching enrollments for user ${userId}:`, error);
      throw new AppError('Failed to fetch user enrollments', 500);
    }
  }

  /**
   * Get course enrollments
   */
  async getCourseEnrollments(
    courseId: bigint,
    query: {
      status?: LearningStatus;
      page?: number;
      limit?: number;
    } = {}
  ): Promise<PaginatedResponse<CourseEnrollment>> {
    try {
      const { status, page = 1, limit = 20 } = query;
      const skip = (page - 1) * limit;

      const where: any = { courseId };
      if (status) {
        where.status = status;
      }

      const [enrollments, total] = await Promise.all([
        prisma.courseEnrollment.findMany({
          where,
          include: {
            user: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatarUrl: true,
                email: true,
                firstName: true,
                lastName: true
              }
            },
            certificates: true
          },
          orderBy: { enrolledAt: 'desc' },
          skip,
          take: limit
        }),
        prisma.courseEnrollment.count({ where })
      ]);

      return {
        data: enrollments as CourseEnrollment[],
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      };
    } catch (error) {
      logger.error(`Error fetching enrollments for course ${courseId}:`, error);
      throw new AppError('Failed to fetch course enrollments', 500);
    }
  }

  /**
   * Check if user is enrolled in a course
   */
  async isUserEnrolled(userId: bigint, courseId: bigint): Promise<boolean> {
    try {
      const enrollment = await prisma.courseEnrollment.findUnique({
        where: {
          userId_courseId: {
            userId,
            courseId
          }
        }
      });

      return !!enrollment;
    } catch (error) {
      logger.error('Error checking enrollment status:', error);
      return false;
    }
  }

  /**
   * Get enrollment statistics for a course
   */
  async getCourseEnrollmentStats(courseId: bigint): Promise<{
    totalEnrollments: number;
    activeEnrollments: number;
    completedEnrollments: number;
    averageProgress: number;
    recentEnrollments: number;
  }> {
    try {
      const enrollments = await prisma.courseEnrollment.findMany({
        where: { courseId },
        select: {
          status: true,
          progressPercentage: true,
          enrolledAt: true
        }
      });

      const totalEnrollments = enrollments.length;
      const activeEnrollments = enrollments.filter(e =>
        e.status === LearningStatus.IN_PROGRESS || e.status === LearningStatus.NOT_STARTED
      ).length;
      const completedEnrollments = enrollments.filter(e =>
        e.status === LearningStatus.COMPLETED
      ).length;

      const averageProgress = totalEnrollments > 0
        ? enrollments.reduce((sum, e) => sum + e.progressPercentage, 0) / totalEnrollments
        : 0;

      // Recent enrollments (last 30 days)
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const recentEnrollments = enrollments.filter(e =>
        e.enrolledAt >= thirtyDaysAgo
      ).length;

      return {
        totalEnrollments,
        activeEnrollments,
        completedEnrollments,
        averageProgress,
        recentEnrollments
      };
    } catch (error) {
      logger.error(`Error fetching enrollment stats for course ${courseId}:`, error);
      throw new AppError('Failed to fetch enrollment statistics', 500);
    }
  }

  /**
   * Bulk update enrollment status
   */
  async bulkUpdateStatus(
    enrollmentIds: bigint[],
    status: LearningStatus,
    userId?: bigint
  ): Promise<{ success: bigint[]; failed: bigint[] }> {
    const success: bigint[] = [];
    const failed: bigint[] = [];

    try {
      for (const enrollmentId of enrollmentIds) {
        try {
          // Verify user permission if userId is provided
          if (userId) {
            const enrollment = await prisma.courseEnrollment.findUnique({
              where: { id: enrollmentId },
              select: { userId: true }
            });

            if (!enrollment || enrollment.userId !== userId) {
              failed.push(enrollmentId);
              continue;
            }
          }

          const updateData: any = { status };
          if (status === LearningStatus.COMPLETED) {
            updateData.completedAt = new Date();
            updateData.progressPercentage = 100;
          }

          await prisma.courseEnrollment.update({
            where: { id: enrollmentId },
            data: updateData
          });

          success.push(enrollmentId);
        } catch (error) {
          logger.error(`Failed to update status for enrollment ${enrollmentId}:`, error);
          failed.push(enrollmentId);
        }
      }

      logger.info(`Bulk status update completed. Success: ${success.length}, Failed: ${failed.length}`);
      return { success, failed };
    } catch (error) {
      logger.error('Error in bulk status update:', error);
      throw new AppError('Failed to perform bulk status update', 500);
    }
  }

  /**
   * Get enrollment analytics for a user
   */
  async getUserEnrollmentAnalytics(userId: bigint): Promise<{
    totalEnrollments: number;
    completedCourses: number;
    inProgressCourses: number;
    averageProgress: number;
    totalTimeSpent: number;
    certificatesEarned: number;
  }> {
    try {
      const enrollments = await prisma.courseEnrollment.findMany({
        where: { userId },
        include: {
          course: {
            select: {
              estimatedHours: true
            }
          },
          certificates: true
        }
      });

      const totalEnrollments = enrollments.length;
      const completedCourses = enrollments.filter(e => e.status === LearningStatus.COMPLETED).length;
      const inProgressCourses = enrollments.filter(e => e.status === LearningStatus.IN_PROGRESS).length;

      const averageProgress = totalEnrollments > 0
        ? enrollments.reduce((sum, e) => sum + e.progressPercentage, 0) / totalEnrollments
        : 0;

      // Get learning progress to calculate total time spent
      const learningProgress = await prisma.learningProgress.findMany({
        where: { userId },
        select: { timeSpentSeconds: true }
      });

      const totalTimeSpent = learningProgress.reduce((sum, p) => sum + p.timeSpentSeconds, 0);
      const certificatesEarned = enrollments.reduce((sum, e) => sum + e.certificates.length, 0);

      return {
        totalEnrollments,
        completedCourses,
        inProgressCourses,
        averageProgress,
        totalTimeSpent,
        certificatesEarned
      };
    } catch (error) {
      logger.error(`Error fetching enrollment analytics for user ${userId}:`, error);
      throw new AppError('Failed to fetch enrollment analytics', 500);
    }
  }
}

export const courseEnrollmentService = new CourseEnrollmentService();