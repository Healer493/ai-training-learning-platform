import { prisma } from '@/config/database';
import { logger } from '@/utils/logger';
import {
  CourseModule,
  CreateCourseModuleInput,
  UpdateCourseModuleInput,
  ModuleQuery,
  PaginatedResponse,
  EntityStatus,
  ModuleAnalytics
} from '@/types';
import { AppError } from '@/utils/errors';

export class CourseModuleService {
  /**
   * Get modules for a course with pagination
   */
  async getModules(query: ModuleQuery): Promise<PaginatedResponse<CourseModule>> {
    try {
      const {
        page = 1,
        limit = 50,
        sortBy = 'orderIndex',
        sortOrder = 'asc',
        status
      } = query;

      const skip = (page - 1) * limit;
      const where: any = { courseId: query.courseId };

      if (status) {
        where.status = status;
      }

      const [modules, total] = await Promise.all([
        prisma.courseModule.findMany({
          where,
          include: {
            course: {
              select: {
                id: true,
                title: true,
                code: true
              }
            },
            _count: {
              select: {
                materials: true,
                quizzes: true
              }
            }
          },
          orderBy: { [sortBy]: sortOrder },
          skip,
          take: limit,
        }),
        prisma.courseModule.count({ where })
      ]);

      return {
        data: modules as CourseModule[],
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      };
    } catch (error) {
      logger.error('Error fetching course modules:', error);
      throw new AppError('Failed to fetch course modules', 500);
    }
  }

  /**
   * Get module by ID
   */
  async getModuleById(id: bigint, includeMaterials = false): Promise<CourseModule | null> {
    try {
      const include: any = {
        course: {
          select: {
            id: true,
            title: true,
            code: true,
            createdBy: true
          }
        },
        _count: {
          select: {
            materials: true,
            quizzes: true
          }
        }
      };

      if (includeMaterials) {
        include.materials = {
          where: { status: 'ACTIVE' },
          orderBy: { orderIndex: 'asc' }
        };
      }

      const module = await prisma.courseModule.findUnique({
        where: { id },
        include
      });

      return module as CourseModule | null;
    } catch (error) {
      logger.error(`Error fetching module ${id}:`, error);
      throw new AppError('Failed to fetch course module', 500);
    }
  }

  /**
   * Create new module
   */
  async createModule(data: CreateCourseModuleInput, userId: bigint): Promise<CourseModule> {
    try {
      // Verify course exists and user has permission
      const course = await prisma.course.findUnique({
        where: { id: data.courseId },
        select: { id: true, createdBy: true }
      });

      if (!course) {
        throw new AppError('Course not found', 404);
      }

      if (course.createdBy !== userId) {
        throw new AppError('You do not have permission to add modules to this course', 403);
      }

      // Check if order index already exists
      const existingModule = await prisma.courseModule.findFirst({
        where: {
          courseId: data.courseId,
          orderIndex: data.orderIndex
        }
      });

      if (existingModule) {
        // Shift existing modules to make space
        await prisma.courseModule.updateMany({
          where: {
            courseId: data.courseId,
            orderIndex: { gte: data.orderIndex }
          },
          data: {
            orderIndex: { increment: 1 }
          }
        });
      }

      const module = await prisma.courseModule.create({
        data: {
          ...data,
          isMandatory: data.isMandatory ?? true,
          status: EntityStatus.ACTIVE
        },
        include: {
          course: {
            select: {
              id: true,
              title: true,
              code: true
            }
          },
          _count: {
            select: {
              materials: true,
              quizzes: true
            }
          }
        }
      });

      logger.info(`Module created: ${module.id} in course: ${data.courseId}`);
      return module as CourseModule;
    } catch (error) {
      logger.error('Error creating module:', error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to create module', 500);
    }
  }

  /**
   * Update module
   */
  async updateModule(id: bigint, data: UpdateCourseModuleInput, userId: bigint): Promise<CourseModule> {
    try {
      // Verify module exists and user has permission
      const existingModule = await prisma.courseModule.findUnique({
        where: { id },
        include: {
          course: {
            select: { id: true, createdBy: true }
          }
        }
      });

      if (!existingModule) {
        throw new AppError('Module not found', 404);
      }

      if (existingModule.course.createdBy !== userId) {
        throw new AppError('You do not have permission to update this module', 403);
      }

      // If order index is changing, handle reordering
      if (data.orderIndex !== undefined && data.orderIndex !== existingModule.orderIndex) {
        const courseModules = await prisma.courseModule.findMany({
          where: { courseId: existingModule.courseId },
          select: { id: true, orderIndex: true },
          orderBy: { orderIndex: 'asc' }
        });

        if (data.orderIndex < 1) {
          data.orderIndex = 1;
        }

        const maxOrder = courseModules.length;
        if (data.orderIndex > maxOrder) {
          data.orderIndex = maxOrder;
        }

        // Shift modules to accommodate the new position
        if (data.orderIndex < existingModule.orderIndex) {
          // Move up - shift modules down
          await prisma.courseModule.updateMany({
            where: {
              courseId: existingModule.courseId,
              orderIndex: { gte: data.orderIndex, lt: existingModule.orderIndex },
              id: { not: id }
            },
            data: { orderIndex: { increment: 1 } }
          });
        } else {
          // Move down - shift modules up
          await prisma.courseModule.updateMany({
            where: {
              courseId: existingModule.courseId,
              orderIndex: { gt: existingModule.orderIndex, lte: data.orderIndex },
              id: { not: id }
            },
            data: { orderIndex: { decrement: 1 } }
          });
        }
      }

      const module = await prisma.courseModule.update({
        where: { id },
        data,
        include: {
          course: {
            select: {
              id: true,
              title: true,
              code: true
            }
          },
          _count: {
            select: {
              materials: true,
              quizzes: true
            }
          }
        }
      });

      logger.info(`Module updated: ${module.id}`);
      return module as CourseModule;
    } catch (error) {
      logger.error(`Error updating module ${id}:`, error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to update module', 500);
    }
  }

  /**
   * Delete module
   */
  async deleteModule(id: bigint, userId: bigint): Promise<void> {
    try {
      // Verify module exists and user has permission
      const existingModule = await prisma.courseModule.findUnique({
        where: { id },
        include: {
          course: {
            select: { id: true, createdBy: true }
          },
          _count: {
            select: {
              materials: true,
              quizzes: true
            }
          }
        }
      });

      if (!existingModule) {
        throw new AppError('Module not found', 404);
      }

      if (existingModule.course.createdBy !== userId) {
        throw new AppError('You do not have permission to delete this module', 403);
      }

      // Check if module has materials or quizzes
      if (existingModule._count.materials > 0 || existingModule._count.quizzes > 0) {
        throw new AppError('Cannot delete module with materials or quizzes', 400);
      }

      // Delete the module
      await prisma.courseModule.delete({
        where: { id }
      });

      // Reorder remaining modules
      await prisma.courseModule.updateMany({
        where: {
          courseId: existingModule.courseId,
          orderIndex: { gt: existingModule.orderIndex }
        },
        data: {
          orderIndex: { decrement: 1 }
        }
      });

      logger.info(`Module deleted: ${id}`);
    } catch (error) {
      logger.error(`Error deleting module ${id}:`, error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to delete module', 500);
    }
  }

  /**
   * Reorder modules in a course
   */
  async reorderModules(courseId: bigint, moduleOrders: Array<{ id: bigint; orderIndex: number }>, userId: bigint): Promise<void> {
    try {
      // Verify course ownership
      const course = await prisma.course.findUnique({
        where: { id: courseId },
        select: { id: true, createdBy: true }
      });

      if (!course) {
        throw new AppError('Course not found', 404);
      }

      if (course.createdBy !== userId) {
        throw new AppError('You do not have permission to reorder modules in this course', 403);
      }

      // Verify all modules belong to the course
      const moduleIds = moduleOrders.map(m => m.id);
      const modules = await prisma.courseModule.findMany({
        where: {
          id: { in: moduleIds },
          courseId
        }
      });

      if (modules.length !== moduleOrders.length) {
        throw new AppError('Some modules do not belong to this course', 400);
      }

      // Update order indices
      await prisma.$transaction(async (tx) => {
        for (const { id, orderIndex } of moduleOrders) {
          await tx.courseModule.update({
            where: { id },
            data: { orderIndex }
          });
        }
      });

      logger.info(`Reordered ${moduleOrders.length} modules in course: ${courseId}`);
    } catch (error) {
      logger.error('Error reordering modules:', error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to reorder modules', 500);
    }
  }

  /**
   * Duplicate module
   */
  async duplicateModule(id: bigint, userId: bigint, targetCourseId?: bigint): Promise<CourseModule> {
    try {
      const originalModule = await prisma.courseModule.findUnique({
        where: { id },
        include: {
          course: {
            select: { id: true, createdBy: true }
          },
          materials: true
        }
      });

      if (!originalModule) {
        throw new AppError('Module not found', 404);
      }

      const courseId = targetCourseId || originalModule.courseId;

      // Verify user has permission for the target course
      const targetCourse = await prisma.course.findUnique({
        where: { id: courseId },
        select: { id: true, createdBy: true }
      });

      if (!targetCourse) {
        throw new AppError('Target course not found', 404);
      }

      if (targetCourse.createdBy !== userId) {
        throw new AppError('You do not have permission to add modules to the target course', 403);
      }

      // Get the next order index
      const maxOrder = await prisma.courseModule.findFirst({
        where: { courseId },
        orderBy: { orderIndex: 'desc' },
        select: { orderIndex: true }
      });

      const nextOrderIndex = (maxOrder?.orderIndex || 0) + 1;

      // Create duplicated module
      const duplicatedModule = await prisma.courseModule.create({
        data: {
          courseId,
          title: `${originalModule.title} (Copy)`,
          description: originalModule.description,
          orderIndex: nextOrderIndex,
          estimatedMinutes: originalModule.estimatedMinutes,
          isMandatory: originalModule.isMandatory,
          status: originalModule.status
        },
        include: {
          course: {
            select: {
              id: true,
              title: true,
              code: true
            }
          },
          _count: {
            select: {
              materials: true,
              quizzes: true
            }
          }
        }
      });

      // Duplicate materials
      if (originalModule.materials.length > 0) {
        await prisma.$transaction(async (tx) => {
          for (const material of originalModule.materials) {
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
        });
      }

      logger.info(`Module duplicated: ${duplicatedModule.id} from original: ${id}`);
      return duplicatedModule as CourseModule;
    } catch (error) {
      logger.error(`Error duplicating module ${id}:`, error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to duplicate module', 500);
    }
  }

  /**
   * Get module analytics
   */
  async getModuleAnalytics(id: bigint): Promise<ModuleAnalytics> {
    try {
      const module = await prisma.courseModule.findUnique({
        where: { id },
        include: {
          learningProgress: {
            include: {
              user: {
                select: { id: true, username: true }
              }
            }
          },
          materials: {
            include: {
              learningProgress: true
            }
          }
        }
      });

      if (!module) {
        throw new AppError('Module not found', 404);
      }

      const totalStudents = module.learningProgress.length;
      const completedStudents = module.learningProgress.filter(p => p.status === 'COMPLETED').length;
      const completionRate = totalStudents > 0 ? (completedStudents / totalStudents) * 100 : 0;

      const totalTimeSpent = module.learningProgress.reduce((sum, p) => sum + p.timeSpentSeconds, 0);
      const averageTimeSpent = totalStudents > 0 ? totalTimeSpent / totalStudents : 0;

      // Find drop-off points (materials with low completion rates)
      const dropOffPoints: number[] = [];
      if (module.materials.length > 0) {
        module.materials.forEach((material, index) => {
          const materialCompletions = material.learningProgress.filter(p => p.status === 'COMPLETED').length;
          const materialCompletionRate = totalStudents > 0 ? (materialCompletions / totalStudents) * 100 : 0;

          // Consider it a drop-off point if completion rate is significantly lower than previous
          if (materialCompletionRate < completionRate * 0.7) {
            dropOffPoints.push(index + 1); // Module order starts from 1
          }
        });
      }

      const analytics: ModuleAnalytics = {
        moduleId: id,
        totalStudents,
        completionRate,
        averageTimeSpent,
        dropOffPoints
      };

      return analytics;
    } catch (error) {
      logger.error(`Error fetching analytics for module ${id}:`, error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to fetch module analytics', 500);
    }
  }

  /**
   * Get all modules for a course (no pagination)
   */
  async getCourseModules(courseId: bigint, includeMaterials = false): Promise<CourseModule[]> {
    try {
      const include: any = {
        _count: {
          select: {
            materials: true,
            quizzes: true
          }
        }
      };

      if (includeMaterials) {
        include.materials = {
          where: { status: 'ACTIVE' },
          orderBy: { orderIndex: 'asc' }
        };
      }

      const modules = await prisma.courseModule.findMany({
        where: { courseId },
        include,
        orderBy: { orderIndex: 'asc' }
      });

      return modules as CourseModule[];
    } catch (error) {
      logger.error(`Error fetching modules for course ${courseId}:`, error);
      throw new AppError('Failed to fetch course modules', 500);
    }
  }

  /**
   * Bulk update module status
   */
  async bulkUpdateStatus(moduleIds: bigint[], status: EntityStatus, userId: bigint): Promise<{ success: bigint[]; failed: bigint[] }> {
    const success: bigint[] = [];
    const failed: bigint[] = [];

    try {
      for (const moduleId of moduleIds) {
        try {
          // Verify user permission
          const module = await prisma.courseModule.findUnique({
            where: { id: moduleId },
            include: {
              course: {
                select: { createdBy: true }
              }
            }
          });

          if (!module) {
            failed.push(moduleId);
            continue;
          }

          if (module.course.createdBy !== userId) {
            failed.push(moduleId);
            continue;
          }

          await prisma.courseModule.update({
            where: { id: moduleId },
            data: { status }
          });

          success.push(moduleId);
        } catch (error) {
          logger.error(`Failed to update status for module ${moduleId}:`, error);
          failed.push(moduleId);
        }
      }

      logger.info(`Bulk status update completed. Success: ${success.length}, Failed: ${failed.length}`);
      return { success, failed };
    } catch (error) {
      logger.error('Error in bulk status update:', error);
      throw new AppError('Failed to perform bulk status update', 500);
    }
  }
}

export const courseModuleService = new CourseModuleService();