import { prisma } from '@/config/database';
import { logger } from '@/utils/logger';
import {
  Course,
  CreateCourseInput,
  UpdateCourseInput,
  CourseQuery,
  PaginatedResponse,
  CourseStatus,
  EnrollmentType,
  CourseAnalytics,
  BulkOperationInput,
  BulkOperationResult
} from '@/types';
import { AppError } from '@/utils/errors';

export class CourseService {
  /**
   * Get courses with pagination and filtering
   */
  async getCourses(query: CourseQuery = {}): Promise<PaginatedResponse<Course>> {
    try {
      const {
        page = 1,
        limit = 20,
        sortBy = 'createdAt',
        sortOrder = 'desc',
        search,
        categoryId,
        difficultyLevel,
        isPublic,
        status,
        enrollmentType,
        minPrice,
        maxPrice,
        tags,
        createdBy
      } = query;

      const skip = (page - 1) * limit;
      const where: any = {};

      // Build filter conditions
      if (categoryId) {
        where.categoryId = categoryId;
      }

      if (difficultyLevel !== undefined) {
        where.difficultyLevel = difficultyLevel;
      }

      if (isPublic !== undefined) {
        where.isPublic = isPublic;
      }

      if (status) {
        where.status = status;
      }

      if (enrollmentType) {
        where.enrollmentType = enrollmentType;
      }

      if (createdBy) {
        where.createdBy = createdBy;
      }

      if (minPrice !== undefined || maxPrice !== undefined) {
        where.price = {};
        if (minPrice !== undefined) where.price.gte = minPrice;
        if (maxPrice !== undefined) where.price.lte = maxPrice;
      }

      if (tags && tags.length > 0) {
        where.tags = {
          hasSome: tags
        };
      }

      if (search) {
        where.OR = [
          { title: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
          { code: { contains: search, mode: 'insensitive' } }
        ];
      }

      const [courses, total] = await Promise.all([
        prisma.course.findMany({
          where,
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
                enrollments: true,
                quizzes: true
              }
            }
          },
          orderBy: { [sortBy]: sortOrder },
          skip,
          take: limit,
        }),
        prisma.course.count({ where })
      ]);

      return {
        data: courses as Course[],
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      };
    } catch (error) {
      logger.error('Error fetching courses:', error);
      throw new AppError('Failed to fetch courses', 500);
    }
  }

  /**
   * Get course by ID
   */
  async getCourseById(id: bigint, includeModules = false, includeContent = false): Promise<Course | null> {
    try {
      const include: any = {
        category: true,
        creator: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatarUrl: true,
            firstName: true,
            lastName: true
          }
        },
        _count: {
          select: {
            enrollments: true,
            quizzes: true
          }
        }
      };

      if (includeModules) {
        include.modules = {
          where: { status: 'ACTIVE' },
          orderBy: { orderIndex: 'asc' },
          include: includeContent ? {
            materials: {
              where: { status: 'ACTIVE' },
              orderBy: { orderIndex: 'asc' }
            }
          } : false
        };
      }

      const course = await prisma.course.findUnique({
        where: { id },
        include
      });

      // Increment view count
      if (course) {
        await prisma.course.update({
          where: { id },
          data: { viewCount: { increment: 1 } }
        });
      }

      return course as Course | null;
    } catch (error) {
      logger.error(`Error fetching course ${id}:`, error);
      throw new AppError('Failed to fetch course', 500);
    }
  }

  /**
   * Create new course
   */
  async createCourse(data: CreateCourseInput, createdBy: bigint): Promise<Course> {
    try {
      // Check if course code already exists
      const existingCourse = await prisma.course.findUnique({
        where: { code: data.code }
      });

      if (existingCourse) {
        throw new AppError('Course code already exists', 409);
      }

      // Verify category exists if provided
      if (data.categoryId) {
        const category = await prisma.courseCategory.findUnique({
          where: { id: data.categoryId }
        });

        if (!category) {
          throw new AppError('Course category not found', 404);
        }
      }

      const course = await prisma.course.create({
        data: {
          ...data,
          createdBy,
          difficultyLevel: data.difficultyLevel ?? 1,
          isPublic: data.isPublic ?? false,
          enrollmentType: data.enrollmentType ?? EnrollmentType.OPEN,
          price: data.price ?? 0,
          currency: data.currency ?? 'CNY',
          tags: data.tags ?? []
        },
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
              enrollments: true,
              quizzes: true
            }
          }
        }
      });

      logger.info(`Course created: ${course.id} - ${course.title}`);
      return course as Course;
    } catch (error) {
      logger.error('Error creating course:', error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to create course', 500);
    }
  }

  /**
   * Update course
   */
  async updateCourse(id: bigint, data: UpdateCourseInput, userId: bigint): Promise<Course> {
    try {
      // Check if course exists and user has permission
      const existingCourse = await prisma.course.findUnique({
        where: { id },
        select: { id: true, createdBy: true, status: true }
      });

      if (!existingCourse) {
        throw new AppError('Course not found', 404);
      }

      if (existingCourse.createdBy !== userId) {
        throw new AppError('You do not have permission to update this course', 403);
      }

      // Verify category exists if provided
      if (data.categoryId) {
        const category = await prisma.courseCategory.findUnique({
          where: { id: data.categoryId }
        });

        if (!category) {
          throw new AppError('Course category not found', 404);
        }
      }

      // If publishing course, set publishedAt date
      const updateData: any = { ...data };
      if (data.status === CourseStatus.PUBLISHED && existingCourse.status !== CourseStatus.PUBLISHED) {
        updateData.publishedAt = new Date();
      }

      const course = await prisma.course.update({
        where: { id },
        data: updateData,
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
              enrollments: true,
              quizzes: true
            }
          }
        }
      });

      logger.info(`Course updated: ${course.id} - ${course.title}`);
      return course as Course;
    } catch (error) {
      logger.error(`Error updating course ${id}:`, error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to update course', 500);
    }
  }

  /**
   * Delete course
   */
  async deleteCourse(id: bigint, userId: bigint): Promise<void> {
    try {
      // Check if course exists and user has permission
      const existingCourse = await prisma.course.findUnique({
        where: { id },
        include: {
          _count: {
            select: {
              enrollments: true,
              modules: true,
              quizzes: true
            }
          }
        }
      });

      if (!existingCourse) {
        throw new AppError('Course not found', 404);
      }

      if (existingCourse.createdBy !== userId) {
        throw new AppError('You do not have permission to delete this course', 403);
      }

      // Check if course has enrollments
      if (existingCourse._count.enrollments > 0) {
        throw new AppError('Cannot delete course with enrolled students', 400);
      }

      await prisma.course.delete({
        where: { id }
      });

      logger.info(`Course deleted: ${id}`);
    } catch (error) {
      logger.error(`Error deleting course ${id}:`, error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to delete course', 500);
    }
  }

  /**
   * Duplicate course
   */
  async duplicateCourse(id: bigint, userId: bigint, newTitle?: string): Promise<Course> {
    try {
      const originalCourse = await prisma.course.findUnique({
        where: { id },
        include: {
          modules: {
            include: {
              materials: true
            }
          }
        }
      });

      if (!originalCourse) {
        throw new AppError('Course not found', 404);
      }

      // Generate new course code
      const newCode = `${originalCourse.code}-copy-${Date.now()}`;

      // Create duplicated course
      const duplicatedCourse = await prisma.course.create({
        data: {
          title: newTitle || `${originalCourse.title} (Copy)`,
          description: originalCourse.description,
          code: newCode,
          categoryId: originalCourse.categoryId,
          tags: originalCourse.tags,
          difficultyLevel: originalCourse.difficultyLevel,
          estimatedHours: originalCourse.estimatedHours,
          thumbnailUrl: originalCourse.thumbnailUrl,
          status: CourseStatus.DRAFT,
          isPublic: false,
          enrollmentType: originalCourse.enrollmentType,
          price: originalCourse.price,
          currency: originalCourse.currency,
          maxEnrollments: originalCourse.maxEnrollments,
          createdBy: userId
        },
        include: {
          category: true,
          creator: {
            select: {
              id: true,
              username: true,
              displayName: true,
              avatarUrl: true
            }
          }
        }
      });

      // Duplicate modules and materials
      if (originalCourse.modules.length > 0) {
        await prisma.$transaction(async (tx) => {
          for (const module of originalCourse.modules) {
            const duplicatedModule = await tx.courseModule.create({
              data: {
                courseId: duplicatedCourse.id,
                title: module.title,
                description: module.description,
                orderIndex: module.orderIndex,
                estimatedMinutes: module.estimatedMinutes,
                isMandatory: module.isMandatory,
                status: module.status
              }
            });

            // Duplicate materials
            if (module.materials.length > 0) {
              for (const material of module.materials) {
                await tx.courseMaterial.create({
                  data: {
                    moduleId: duplicatedModule.id,
                    title: material.title,
                    description: material.description,
                    type: material.type,
                    fileUrl: material.fileUrl,
                    fileName: material.fileName,
                    fileSize: material.fileSize,
                    fileFormat: material.fileFormat,
                    durationSeconds: material.durationSeconds,
                    downloadUrl: material.downloadUrl,
                    embedCode: material.embedCode,
                    orderIndex: material.orderIndex,
                    isDownloadable: material.isDownloadable,
                    isMandatory: material.isMandatory,
                    status: material.status,
                    metadata: material.metadata
                  }
                });
              }
            }
          }
        });
      }

      logger.info(`Course duplicated: ${duplicatedCourse.id} from original: ${id}`);
      return duplicatedCourse as Course;
    } catch (error) {
      logger.error(`Error duplicating course ${id}:`, error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to duplicate course', 500);
    }
  }

  /**
   * Get course analytics
   */
  async getCourseAnalytics(id: bigint): Promise<CourseAnalytics> {
    try {
      const course = await prisma.course.findUnique({
        where: { id },
        include: {
          enrollments: {
            include: {
              user: true
            }
          }
        }
      });

      if (!course) {
        throw new AppError('Course not found', 404);
      }

      const totalEnrollments = course.enrollments.length;
      const activeEnrollments = course.enrollments.filter(e =>
        e.status === 'IN_PROGRESS' || e.status === 'NOT_STARTED'
      ).length;
      const completedEnrollments = course.enrollments.filter(e =>
        e.status === 'COMPLETED'
      ).length;

      const averageProgress = totalEnrollments > 0
        ? course.enrollments.reduce((sum, e) => sum + e.progressPercentage, 0) / totalEnrollments
        : 0;

      const totalRevenue = course.enrollments.reduce((sum, e) => sum + course.price, 0);

      const analytics: CourseAnalytics = {
        courseId: id,
        totalEnrollments,
        activeEnrollments,
        completedEnrollments,
        averageProgress,
        averageCompletionTime: 0, // Calculate based on completion dates
        totalRevenue,
        averageRating: course.ratingAvg,
        recentActivity: 0 // Calculate based on recent enrollments/completions
      };

      return analytics;
    } catch (error) {
      logger.error(`Error fetching analytics for course ${id}:`, error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to fetch course analytics', 500);
    }
  }

  /**
   * Bulk operations on courses
   */
  async bulkOperation(input: BulkOperationInput, userId: bigint): Promise<BulkOperationResult> {
    try {
      const { ids, action } = input;
      const success: bigint[] = [];
      const failed: bigint[] = [];
      const errors: string[] = [];

      for (const id of ids) {
        try {
          const course = await prisma.course.findUnique({
            where: { id },
            select: { id: true, createdBy: true, status: true }
          });

          if (!course) {
            failed.push(id);
            errors.push(`Course ${id} not found`);
            continue;
          }

          if (course.createdBy !== userId) {
            failed.push(id);
            errors.push(`No permission to modify course ${id}`);
            continue;
          }

          let updateData: any = {};

          switch (action) {
            case 'publish':
              updateData = { status: CourseStatus.PUBLISHED, publishedAt: new Date() };
              break;
            case 'archive':
              updateData = { status: CourseStatus.ARCHIVED };
              break;
            case 'delete':
              // Check enrollments before deletion
              const enrollmentCount = await prisma.courseEnrollment.count({
                where: { courseId: id }
              });

              if (enrollmentCount > 0) {
                failed.push(id);
                errors.push(`Cannot delete course ${id} with enrollments`);
                continue;
              }

              await prisma.course.delete({ where: { id } });
              success.push(id);
              continue;
            case 'activate':
              updateData = { status: CourseStatus.PUBLISHED };
              break;
            case 'deactivate':
              updateData = { status: CourseStatus.DRAFT };
              break;
          }

          if (action !== 'delete') {
            await prisma.course.update({
              where: { id },
              data: updateData
            });
            success.push(id);
          }

        } catch (error) {
          failed.push(id);
          errors.push(`Failed to process course ${id}: ${error}`);
        }
      }

      logger.info(`Bulk operation ${action} completed. Success: ${success.length}, Failed: ${failed.length}`);
      return { success, failed, errors };
    } catch (error) {
      logger.error('Error in bulk operation:', error);
      throw new AppError('Failed to perform bulk operation', 500);
    }
  }

  /**
   * Get featured courses
   */
  async getFeaturedCourses(limit = 10): Promise<Course[]> {
    try {
      const courses = await prisma.course.findMany({
        where: {
          status: CourseStatus.PUBLISHED,
          isPublic: true,
          ratingAvg: { gte: 4.0 },
          currentEnrollments: { gte: 10 }
        },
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
              enrollments: true,
              modules: true
            }
          }
        },
        orderBy: [
          { ratingAvg: 'desc' },
          { currentEnrollments: 'desc' }
        ],
        take: limit
      });

      return courses as Course[];
    } catch (error) {
      logger.error('Error fetching featured courses:', error);
      throw new AppError('Failed to fetch featured courses', 500);
    }
  }

  /**
   * Get user's enrolled courses
   */
  async getUserEnrolledCourses(userId: bigint, query: CourseQuery = {}): Promise<PaginatedResponse<Course>> {
    try {
      const { page = 1, limit = 20, status, sortBy = 'enrolledAt', sortOrder = 'desc' } = query;
      const skip = (page - 1) * limit;

      const where: any = {
        userId,
        ...(status && { status })
      };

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
            }
          },
          orderBy: { [sortBy]: sortOrder },
          skip,
          take: limit
        }),
        prisma.courseEnrollment.count({ where })
      ]);

      const courses = enrollments.map(enrollment => enrollment.course) as Course[];

      return {
        data: courses,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      };
    } catch (error) {
      logger.error('Error fetching user enrolled courses:', error);
      throw new AppError('Failed to fetch enrolled courses', 500);
    }
  }

  /**
   * Search courses with advanced filtering
   */
  async searchCourses(query: {
    q?: string;
    categories?: bigint[];
    difficultyLevels?: number[];
    priceRange?: { min: number; max: number };
    durationRange?: { min: number; max: number };
    tags?: string[];
    rating?: number;
    page?: number;
    limit?: number;
  }): Promise<PaginatedResponse<Course>> {
    try {
      const {
        q,
        categories,
        difficultyLevels,
        priceRange,
        durationRange,
        tags,
        rating,
        page = 1,
        limit = 20
      } = query;

      const skip = (page - 1) * limit;
      const where: any = {
        status: CourseStatus.PUBLISHED,
        isPublic: true
      };

      if (q) {
        where.OR = [
          { title: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          { tags: { hasSome: [q] } }
        ];
      }

      if (categories && categories.length > 0) {
        where.categoryId = { in: categories };
      }

      if (difficultyLevels && difficultyLevels.length > 0) {
        where.difficultyLevel = { in: difficultyLevels };
      }

      if (priceRange) {
        where.price = {};
        if (priceRange.min !== undefined) where.price.gte = priceRange.min;
        if (priceRange.max !== undefined) where.price.lte = priceRange.max;
      }

      if (durationRange) {
        where.estimatedHours = {};
        if (durationRange.min !== undefined) where.estimatedHours.gte = durationRange.min;
        if (durationRange.max !== undefined) where.estimatedHours.lte = durationRange.max;
      }

      if (tags && tags.length > 0) {
        where.tags = { hasSome: tags };
      }

      if (rating) {
        where.ratingAvg = { gte: rating };
      }

      const [courses, total] = await Promise.all([
        prisma.course.findMany({
          where,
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
                enrollments: true,
                modules: true,
                quizzes: true
              }
            }
          },
          orderBy: [
            { ratingAvg: 'desc' },
            { currentEnrollments: 'desc' }
          ],
          skip,
          take: limit
        }),
        prisma.course.count({ where })
      ]);

      return {
        data: courses as Course[],
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      };
    } catch (error) {
      logger.error('Error searching courses:', error);
      throw new AppError('Failed to search courses', 500);
    }
  }
}

export const courseService = new CourseService();