import { prisma } from '@/config/database';
import { logger } from '@/utils/logger';
import {
  CourseCategory,
  CreateCourseCategoryInput,
  UpdateCourseCategoryInput,
  PaginationQuery,
  PaginatedResponse,
  EntityStatus
} from '@/types';
import { AppError } from '@/utils/errors';

export class CourseCategoryService {
  /**
   * Get all course categories with pagination and filtering
   */
  async getCategories(
    query: PaginationQuery & {
      parentId?: bigint;
      status?: EntityStatus;
      includeChildren?: boolean;
    } = {}
  ): Promise<PaginatedResponse<CourseCategory>> {
    try {
      const {
        page = 1,
        limit = 20,
        sortBy = 'sortOrder',
        sortOrder = 'asc',
        search,
        parentId,
        status,
        includeChildren = false
      } = query;

      const skip = (page - 1) * limit;
      const where: any = {};

      if (parentId !== undefined) {
        where.parentId = parentId;
      }

      if (status) {
        where.status = status;
      }

      if (search) {
        where.OR = [
          { name: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
          { code: { contains: search, mode: 'insensitive' } }
        ];
      }

      const [categories, total] = await Promise.all([
        prisma.courseCategory.findMany({
          where,
          include: {
            parent: true,
            children: includeChildren,
            _count: {
              select: { courses: true }
            }
          },
          orderBy: { [sortBy]: sortOrder },
          skip,
          take: limit,
        }),
        prisma.courseCategory.count({ where })
      ]);

      return {
        data: categories as CourseCategory[],
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      };
    } catch (error) {
      logger.error('Error fetching course categories:', error);
      throw new AppError('Failed to fetch course categories', 500);
    }
  }

  /**
   * Get category by ID
   */
  async getCategoryById(id: bigint, includeChildren = true): Promise<CourseCategory | null> {
    try {
      const category = await prisma.courseCategory.findUnique({
        where: { id },
        include: {
          parent: true,
          children: includeChildren ? {
            orderBy: { sortOrder: 'asc' }
          } : false,
          courses: {
            where: { status: 'PUBLISHED' },
            take: 5,
            orderBy: { createdAt: 'desc' },
            select: {
              id: true,
              title: true,
              thumbnailUrl: true,
              ratingAvg: true,
              currentEnrollments: true
            }
          },
          _count: {
            select: {
              courses: true,
              children: true
            }
          }
        }
      });

      return category as CourseCategory | null;
    } catch (error) {
      logger.error(`Error fetching category ${id}:`, error);
      throw new AppError('Failed to fetch course category', 500);
    }
  }

  /**
   * Create new course category
   */
  async createCategory(data: CreateCourseCategoryInput): Promise<CourseCategory> {
    try {
      // Check if code already exists
      const existingCategory = await prisma.courseCategory.findUnique({
        where: { code: data.code }
      });

      if (existingCategory) {
        throw new AppError('Category code already exists', 409);
      }

      // If parentId is provided, verify parent exists
      if (data.parentId) {
        const parent = await prisma.courseCategory.findUnique({
          where: { id: data.parentId }
        });

        if (!parent) {
          throw new AppError('Parent category not found', 404);
        }
      }

      const category = await prisma.courseCategory.create({
        data: {
          ...data,
          sortOrder: data.sortOrder ?? 0
        },
        include: {
          parent: true,
          children: true,
          _count: {
            select: { courses: true }
          }
        }
      });

      logger.info(`Course category created: ${category.id} - ${category.name}`);
      return category as CourseCategory;
    } catch (error) {
      logger.error('Error creating course category:', error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to create course category', 500);
    }
  }

  /**
   * Update course category
   */
  async updateCategory(id: bigint, data: UpdateCourseCategoryInput): Promise<CourseCategory> {
    try {
      // Check if category exists
      const existingCategory = await prisma.courseCategory.findUnique({
        where: { id }
      });

      if (!existingCategory) {
        throw new AppError('Course category not found', 404);
      }

      // If parentId is being updated, verify new parent exists and prevent circular references
      if (data.parentId !== undefined) {
        if (data.parentId === id) {
          throw new AppError('Category cannot be its own parent', 400);
        }

        if (data.parentId) {
          const parent = await prisma.courseCategory.findUnique({
            where: { id: data.parentId }
          });

          if (!parent) {
            throw new AppError('Parent category not found', 404);
          }

          // Check for circular reference
          const isDescendant = await this.isDescendant(data.parentId, id);
          if (isDescendant) {
            throw new AppError('Cannot move category to its own descendant', 400);
          }
        }
      }

      const category = await prisma.courseCategory.update({
        where: { id },
        data,
        include: {
          parent: true,
          children: true,
          _count: {
            select: { courses: true }
          }
        }
      });

      logger.info(`Course category updated: ${category.id} - ${category.name}`);
      return category as CourseCategory;
    } catch (error) {
      logger.error(`Error updating category ${id}:`, error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to update course category', 500);
    }
  }

  /**
   * Delete course category
   */
  async deleteCategory(id: bigint): Promise<void> {
    try {
      const category = await prisma.courseCategory.findUnique({
        where: { id },
        include: {
          _count: {
            select: {
              courses: true,
              children: true
            }
          }
        }
      });

      if (!category) {
        throw new AppError('Course category not found', 404);
      }

      // Check if category has courses
      if (category._count.courses > 0) {
        throw new AppError('Cannot delete category with associated courses', 400);
      }

      // Check if category has children
      if (category._count.children > 0) {
        throw new AppError('Cannot delete category with child categories', 400);
      }

      await prisma.courseCategory.delete({
        where: { id }
      });

      logger.info(`Course category deleted: ${id}`);
    } catch (error) {
      logger.error(`Error deleting category ${id}:`, error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to delete course category', 500);
    }
  }

  /**
   * Get category tree structure
   */
  async getCategoryTree(status?: EntityStatus): Promise<CourseCategory[]> {
    try {
      const where = status ? { status } : {};

      const categories = await prisma.courseCategory.findMany({
        where,
        include: {
          children: {
            where,
            include: {
              children: {
                where,
                include: {
                  _count: {
                    select: { courses: true }
                  }
                }
              },
              _count: {
                select: { courses: true }
              }
            }
          },
          _count: {
            select: { courses: true }
          }
        },
        orderBy: [
          { sortOrder: 'asc' },
          { name: 'asc' }
        ]
      });

      // Filter root categories (no parent)
      return categories.filter(cat => !cat.parentId) as CourseCategory[];
    } catch (error) {
      logger.error('Error fetching category tree:', error);
      throw new AppError('Failed to fetch category tree', 500);
    }
  }

  /**
   * Update category sort order
   */
  async updateCategoryOrder(updates: Array<{ id: bigint; sortOrder: number }>): Promise<void> {
    try {
      await prisma.$transaction(async (tx) => {
        for (const update of updates) {
          await tx.courseCategory.update({
            where: { id: update.id },
            data: { sortOrder: update.sortOrder }
          });
        }
      });

      logger.info(`Updated sort order for ${updates.length} categories`);
    } catch (error) {
      logger.error('Error updating category order:', error);
      throw new AppError('Failed to update category order', 500);
    }
  }

  /**
   * Get popular categories (with most courses)
   */
  async getPopularCategories(limit = 10): Promise<CourseCategory[]> {
    try {
      const categories = await prisma.courseCategory.findMany({
        where: {
          status: 'ACTIVE',
          courses: {
            some: {
              status: 'PUBLISHED',
              isPublic: true
            }
          }
        },
        include: {
          _count: {
            select: { courses: true }
          }
        },
        orderBy: {
          courses: {
            _count: 'desc'
          }
        },
        take: limit
      });

      return categories as CourseCategory[];
    } catch (error) {
      logger.error('Error fetching popular categories:', error);
      throw new AppError('Failed to fetch popular categories', 500);
    }
  }

  /**
   * Check if a category is a descendant of another category
   */
  private async isDescendant(ancestorId: bigint, descendantId: bigint): Promise<boolean> {
    try {
      const descendant = await prisma.courseCategory.findUnique({
        where: { id: descendantId },
        include: {
          parent: true
        }
      });

      if (!descendant || !descendant.parent) {
        return false;
      }

      if (descendant.parentId === ancestorId) {
        return true;
      }

      return this.isDescendant(ancestorId, descendant.parentId);
    } catch (error) {
      logger.error('Error checking category descendant:', error);
      return false;
    }
  }

  /**
   * Bulk update category status
   */
  async bulkUpdateStatus(ids: bigint[], status: EntityStatus): Promise<{ success: bigint[]; failed: bigint[] }> {
    const success: bigint[] = [];
    const failed: bigint[] = [];

    try {
      for (const id of ids) {
        try {
          await prisma.courseCategory.update({
            where: { id },
            data: { status }
          });
          success.push(id);
        } catch (error) {
          logger.error(`Failed to update status for category ${id}:`, error);
          failed.push(id);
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

export const courseCategoryService = new CourseCategoryService();