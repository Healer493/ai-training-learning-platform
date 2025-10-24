import { prisma } from '@/config/database';
import { logger } from '@/utils/logger';
import {
  CourseMaterial,
  CreateCourseMaterialInput,
  UpdateCourseMaterialInput,
  MaterialQuery,
  PaginatedResponse,
  EntityStatus,
  MaterialType,
  MaterialAnalytics
} from '@/types';
import { AppError } from '@/utils/errors';

export class CourseMaterialService {
  /**
   * Get materials for a module with pagination
   */
  async getMaterials(query: MaterialQuery): Promise<PaginatedResponse<CourseMaterial>> {
    try {
      const {
        page = 1,
        limit = 50,
        sortBy = 'orderIndex',
        sortOrder = 'asc',
        type,
        status
      } = query;

      const skip = (page - 1) * limit;
      const where: any = { moduleId: query.moduleId };

      if (type) {
        where.type = type;
      }

      if (status) {
        where.status = status;
      }

      const [materials, total] = await Promise.all([
        prisma.courseMaterial.findMany({
          where,
          include: {
            module: {
              select: {
                id: true,
                title: true,
                course: {
                  select: {
                    id: true,
                    title: true,
                    code: true,
                    createdBy: true
                  }
                }
              }
            },
            learningProgress: {
              select: {
                userId: true,
                status: true,
                progressPercentage: true
              }
            }
          },
          orderBy: { [sortBy]: sortOrder },
          skip,
          take: limit,
        }),
        prisma.courseMaterial.count({ where })
      ]);

      return {
        data: materials as CourseMaterial[],
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit)
        }
      };
    } catch (error) {
      logger.error('Error fetching course materials:', error);
      throw new AppError('Failed to fetch course materials', 500);
    }
  }

  /**
   * Get material by ID
   */
  async getMaterialById(id: bigint): Promise<CourseMaterial | null> {
    try {
      const material = await prisma.courseMaterial.findUnique({
        where: { id },
        include: {
          module: {
            include: {
              course: {
                select: {
                  id: true,
                  title: true,
                  code: true,
                  createdBy: true
                }
              }
            }
          },
          learningProgress: {
            select: {
              userId: true,
              status: true,
              progressPercentage: true,
              timeSpentSeconds: true,
              lastAccessedAt: true
            }
          }
        }
      });

      return material as CourseMaterial | null;
    } catch (error) {
      logger.error(`Error fetching material ${id}:`, error);
      throw new AppError('Failed to fetch course material', 500);
    }
  }

  /**
   * Create new material
   */
  async createMaterial(data: CreateCourseMaterialInput, userId: bigint): Promise<CourseMaterial> {
    try {
      // Verify module exists and user has permission
      const module = await prisma.courseModule.findUnique({
        where: { id: data.moduleId },
        include: {
          course: {
            select: { id: true, createdBy: true }
          }
        }
      });

      if (!module) {
        throw new AppError('Module not found', 404);
      }

      if (module.course.createdBy !== userId) {
        throw new AppError('You do not have permission to add materials to this module', 403);
      }

      // Check if order index already exists
      const existingMaterial = await prisma.courseMaterial.findFirst({
        where: {
          moduleId: data.moduleId,
          orderIndex: data.orderIndex
        }
      });

      if (existingMaterial) {
        // Shift existing materials to make space
        await prisma.courseMaterial.updateMany({
          where: {
            moduleId: data.moduleId,
            orderIndex: { gte: data.orderIndex }
          },
          data: {
            orderIndex: { increment: 1 }
          }
        });
      }

      const material = await prisma.courseMaterial.create({
        data: {
          ...data,
          isDownloadable: data.isDownloadable ?? false,
          isMandatory: data.isMandatory ?? true,
          version: 1,
          status: EntityStatus.ACTIVE,
          metadata: data.metadata ?? {}
        },
        include: {
          module: {
            select: {
              id: true,
              title: true,
              course: {
                select: {
                  id: true,
                  title: true,
                  code: true
                }
              }
            }
          }
        }
      });

      logger.info(`Material created: ${material.id} in module: ${data.moduleId}`);
      return material as CourseMaterial;
    } catch (error) {
      logger.error('Error creating material:', error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to create material', 500);
    }
  }

  /**
   * Update material
   */
  async updateMaterial(id: bigint, data: UpdateCourseMaterialInput, userId: bigint): Promise<CourseMaterial> {
    try {
      // Verify material exists and user has permission
      const existingMaterial = await prisma.courseMaterial.findUnique({
        where: { id },
        include: {
          module: {
            include: {
              course: {
                select: { id: true, createdBy: true }
              }
            }
          }
        }
      });

      if (!existingMaterial) {
        throw new AppError('Material not found', 404);
      }

      if (existingMaterial.module.course.createdBy !== userId) {
        throw new AppError('You do not have permission to update this material', 403);
      }

      // If order index is changing, handle reordering
      if (data.orderIndex !== undefined && data.orderIndex !== existingMaterial.orderIndex) {
        const moduleMaterials = await prisma.courseMaterial.findMany({
          where: { moduleId: existingMaterial.moduleId },
          select: { id: true, orderIndex: true },
          orderBy: { orderIndex: 'asc' }
        });

        if (data.orderIndex < 1) {
          data.orderIndex = 1;
        }

        const maxOrder = moduleMaterials.length;
        if (data.orderIndex > maxOrder) {
          data.orderIndex = maxOrder;
        }

        // Shift materials to accommodate the new position
        if (data.orderIndex < existingMaterial.orderIndex) {
          // Move up - shift materials down
          await prisma.courseMaterial.updateMany({
            where: {
              moduleId: existingMaterial.moduleId,
              orderIndex: { gte: data.orderIndex, lt: existingMaterial.orderIndex },
              id: { not: id }
            },
            data: { orderIndex: { increment: 1 } }
          });
        } else {
          // Move down - shift materials up
          await prisma.courseMaterial.updateMany({
            where: {
              moduleId: existingMaterial.moduleId,
              orderIndex: { gt: existingMaterial.orderIndex, lte: data.orderIndex },
              id: { not: id }
            },
            data: { orderIndex: { decrement: 1 } }
          });
        }
      }

      // Increment version if content changes
      const updateData: any = { ...data };
      const contentFields = ['title', 'description', 'fileUrl', 'embedCode', 'metadata'];
      const hasContentChange = contentFields.some(field =>
        data[field as keyof UpdateCourseMaterialInput] !== undefined &&
        data[field as keyof UpdateCourseMaterialInput] !== (existingMaterial as any)[field]
      );

      if (hasContentChange) {
        updateData.version = existingMaterial.version + 1;
      }

      const material = await prisma.courseMaterial.update({
        where: { id },
        data: updateData,
        include: {
          module: {
            select: {
              id: true,
              title: true,
              course: {
                select: {
                  id: true,
                  title: true,
                  code: true
                }
              }
            }
          }
        }
      });

      logger.info(`Material updated: ${material.id} (version: ${material.version})`);
      return material as CourseMaterial;
    } catch (error) {
      logger.error(`Error updating material ${id}:`, error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to update material', 500);
    }
  }

  /**
   * Delete material
   */
  async deleteMaterial(id: bigint, userId: bigint): Promise<void> {
    try {
      // Verify material exists and user has permission
      const existingMaterial = await prisma.courseMaterial.findUnique({
        where: { id },
        include: {
          module: {
            include: {
              course: {
                select: { id: true, createdBy: true }
              }
            }
          }
        }
      });

      if (!existingMaterial) {
        throw new AppError('Material not found', 404);
      }

      if (existingMaterial.module.course.createdBy !== userId) {
        throw new AppError('You do not have permission to delete this material', 403);
      }

      // Delete the material
      await prisma.courseMaterial.delete({
        where: { id }
      });

      // Reorder remaining materials
      await prisma.courseMaterial.updateMany({
        where: {
          moduleId: existingMaterial.moduleId,
          orderIndex: { gt: existingMaterial.orderIndex }
        },
        data: {
          orderIndex: { decrement: 1 }
        }
      });

      logger.info(`Material deleted: ${id}`);
    } catch (error) {
      logger.error(`Error deleting material ${id}:`, error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to delete material', 500);
    }
  }

  /**
   * Reorder materials in a module
   */
  async reorderMaterials(moduleId: bigint, materialOrders: Array<{ id: bigint; orderIndex: number }>, userId: bigint): Promise<void> {
    try {
      // Verify module ownership
      const module = await prisma.courseModule.findUnique({
        where: { id: moduleId },
        include: {
          course: {
            select: { id: true, createdBy: true }
          }
        }
      });

      if (!module) {
        throw new AppError('Module not found', 404);
      }

      if (module.course.createdBy !== userId) {
        throw new AppError('You do not have permission to reorder materials in this module', 403);
      }

      // Verify all materials belong to the module
      const materialIds = materialOrders.map(m => m.id);
      const materials = await prisma.courseMaterial.findMany({
        where: {
          id: { in: materialIds },
          moduleId
        }
      });

      if (materials.length !== materialOrders.length) {
        throw new AppError('Some materials do not belong to this module', 400);
      }

      // Update order indices
      await prisma.$transaction(async (tx) => {
        for (const { id, orderIndex } of materialOrders) {
          await tx.courseMaterial.update({
            where: { id },
            data: { orderIndex }
          });
        }
      });

      logger.info(`Reordered ${materialOrders.length} materials in module: ${moduleId}`);
    } catch (error) {
      logger.error('Error reordering materials:', error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to reorder materials', 500);
    }
  }

  /**
   * Duplicate material
   */
  async duplicateMaterial(id: bigint, userId: bigint, targetModuleId?: bigint): Promise<CourseMaterial> {
    try {
      const originalMaterial = await prisma.courseMaterial.findUnique({
        where: { id },
        include: {
          module: {
            include: {
              course: {
                select: { id: true, createdBy: true }
              }
            }
          }
        }
      });

      if (!originalMaterial) {
        throw new AppError('Material not found', 404);
      }

      const moduleId = targetModuleId || originalMaterial.moduleId;

      // Verify user has permission for the target module
      const targetModule = await prisma.courseModule.findUnique({
        where: { id: moduleId },
        include: {
          course: {
            select: { id: true, createdBy: true }
          }
        }
      });

      if (!targetModule) {
        throw new AppError('Target module not found', 404);
      }

      if (targetModule.course.createdBy !== userId) {
        throw new AppError('You do not have permission to add materials to the target module', 403);
      }

      // Get the next order index
      const maxOrder = await prisma.courseMaterial.findFirst({
        where: { moduleId },
        orderBy: { orderIndex: 'desc' },
        select: { orderIndex: true }
      });

      const nextOrderIndex = (maxOrder?.orderIndex || 0) + 1;

      // Create duplicated material
      const duplicatedMaterial = await prisma.courseMaterial.create({
        data: {
          moduleId,
          title: `${originalMaterial.title} (Copy)`,
          description: originalMaterial.description,
          type: originalMaterial.type,
          fileUrl: originalMaterial.fileUrl,
          fileName: originalMaterial.fileName,
          fileSize: originalMaterial.fileSize,
          fileFormat: originalMaterial.fileFormat,
          durationSeconds: originalMaterial.durationSeconds,
          downloadUrl: originalMaterial.downloadUrl,
          embedCode: originalMaterial.embedCode,
          orderIndex: nextOrderIndex,
          isDownloadable: originalMaterial.isDownloadable,
          isMandatory: originalMaterial.isMandatory,
          status: originalMaterial.status,
          metadata: originalMaterial.metadata
        },
        include: {
          module: {
            select: {
              id: true,
              title: true,
              course: {
                select: {
                  id: true,
                  title: true,
                  code: true
                }
              }
            }
          }
        }
      });

      logger.info(`Material duplicated: ${duplicatedMaterial.id} from original: ${id}`);
      return duplicatedMaterial as CourseMaterial;
    } catch (error) {
      logger.error(`Error duplicating material ${id}:`, error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to duplicate material', 500);
    }
  }

  /**
   * Get material analytics
   */
  async getMaterialAnalytics(id: bigint): Promise<MaterialAnalytics> {
    try {
      const material = await prisma.courseMaterial.findUnique({
        where: { id },
        include: {
          learningProgress: {
            include: {
              user: {
                select: { id: true, username: true }
              }
            }
          }
        }
      });

      if (!material) {
        throw new AppError('Material not found', 404);
      }

      const totalViews = material.learningProgress.length;
      const uniqueViews = new Set(material.learningProgress.map(p => p.userId)).size;

      const totalTimeSpent = material.learningProgress.reduce((sum, p) => sum + p.timeSpentSeconds, 0);
      const averageWatchTime = totalViews > 0 ? totalTimeSpent / totalViews : 0;

      const completedViews = material.learningProgress.filter(p => p.status === 'COMPLETED').length;
      const completionRate = totalViews > 0 ? (completedViews / totalViews) * 100 : 0;

      // Count downloads for downloadable materials
      const downloadCount = material.isDownloadable
        ? material.learningProgress.filter(p => p.progressPercentage >= 90).length
        : 0;

      const analytics: MaterialAnalytics = {
        materialId: id,
        totalViews,
        uniqueViews,
        averageWatchTime,
        completionRate,
        downloadCount
      };

      return analytics;
    } catch (error) {
      logger.error(`Error fetching analytics for material ${id}:`, error);
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Failed to fetch material analytics', 500);
    }
  }

  /**
   * Get all materials for a module (no pagination)
   */
  async getModuleMaterials(moduleId: bigint): Promise<CourseMaterial[]> {
    try {
      const materials = await prisma.courseMaterial.findMany({
        where: { moduleId },
        include: {
          learningProgress: {
            select: {
              userId: true,
              status: true,
              progressPercentage: true
            }
          }
        },
        orderBy: { orderIndex: 'asc' }
      });

      return materials as CourseMaterial[];
    } catch (error) {
      logger.error(`Error fetching materials for module ${moduleId}:`, error);
      throw new AppError('Failed to fetch module materials', 500);
    }
  }

  /**
   * Track material access (for analytics)
   */
  async trackMaterialAccess(materialId: bigint, userId: bigint): Promise<void> {
    try {
      await prisma.learningProgress.upsert({
        where: {
          userId_materialId: {
            userId,
            materialId
          }
        },
        update: {
          lastAccessedAt: new Date(),
          status: {
            set: 'IN_PROGRESS'
          }
        },
        create: {
          userId,
          materialId,
          status: 'IN_PROGRESS',
          progressPercentage: 0,
          timeSpentSeconds: 0,
          lastPosition: 0
        }
      });

      logger.debug(`Material access tracked: materialId=${materialId}, userId=${userId}`);
    } catch (error) {
      logger.error(`Error tracking material access:`, error);
      // Don't throw error as this is non-critical analytics data
    }
  }

  /**
   * Update material progress
   */
  async updateMaterialProgress(
    materialId: bigint,
    userId: bigint,
    progress: {
      progressPercentage: number;
      timeSpentSeconds: number;
      lastPosition: number;
      status?: 'IN_PROGRESS' | 'COMPLETED';
    }
  ): Promise<void> {
    try {
      const updateData: any = {
        progressPercentage: progress.progressPercentage,
        timeSpentSeconds: progress.timeSpentSeconds,
        lastPosition: progress.lastPosition,
        lastAccessedAt: new Date()
      };

      if (progress.status) {
        updateData.status = progress.status;
        if (progress.status === 'COMPLETED') {
          updateData.completionDate = new Date();
          updateData.progressPercentage = 100;
        }
      }

      await prisma.learningProgress.upsert({
        where: {
          userId_materialId: {
            userId,
            materialId
          }
        },
        update: updateData,
        create: {
          userId,
          materialId,
          status: progress.status || 'IN_PROGRESS',
          progressPercentage: progress.progressPercentage,
          timeSpentSeconds: progress.timeSpentSeconds,
          lastPosition: progress.lastPosition,
          completionDate: progress.status === 'COMPLETED' ? new Date() : undefined
        }
      });

      logger.debug(`Material progress updated: materialId=${materialId}, userId=${userId}, progress=${progress.progressPercentage}%`);
    } catch (error) {
      logger.error(`Error updating material progress:`, error);
      // Don't throw error as this is non-critical analytics data
    }
  }

  /**
   * Bulk update material status
   */
  async bulkUpdateStatus(materialIds: bigint[], status: EntityStatus, userId: bigint): Promise<{ success: bigint[]; failed: bigint[] }> {
    const success: bigint[] = [];
    const failed: bigint[] = [];

    try {
      for (const materialId of materialIds) {
        try {
          // Verify user permission
          const material = await prisma.courseMaterial.findUnique({
            where: { id: materialId },
            include: {
              module: {
                include: {
                  course: {
                    select: { createdBy: true }
                  }
                }
              }
            }
          });

          if (!material) {
            failed.push(materialId);
            continue;
          }

          if (material.module.course.createdBy !== userId) {
            failed.push(materialId);
            continue;
          }

          await prisma.courseMaterial.update({
            where: { id: materialId },
            data: { status }
          });

          success.push(materialId);
        } catch (error) {
          logger.error(`Failed to update status for material ${materialId}:`, error);
          failed.push(materialId);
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
   * Get materials by type
   */
  async getMaterialsByType(type: MaterialType, limit = 20): Promise<CourseMaterial[]> {
    try {
      const materials = await prisma.courseMaterial.findMany({
        where: {
          type,
          status: EntityStatus.ACTIVE
        },
        include: {
          module: {
            select: {
              id: true,
              title: true,
              course: {
                select: {
                  id: true,
                  title: true,
                  code: true,
                  isPublic: true,
                  status: 'PUBLISHED' as const
                }
              }
            }
          },
          learningProgress: {
            select: {
              userId: true,
              status: true
            }
          }
        },
        orderBy: { createdAt: 'desc' },
        take: limit
      });

      // Filter to only include materials from published public courses
      return materials.filter(m =>
        m.module.course.isPublic &&
        m.module.course.status === 'PUBLISHED'
      ) as CourseMaterial[];
    } catch (error) {
      logger.error(`Error fetching materials by type ${type}:`, error);
      throw new AppError('Failed to fetch materials by type', 500);
    }
  }
}

export const courseMaterialService = new CourseMaterialService();