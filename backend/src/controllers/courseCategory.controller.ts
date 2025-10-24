import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import { courseCategoryService } from '@/services/courseCategory.service';
import { logger } from '@/utils/logger';
import { ApiResponse, PaginatedResponse } from '@/types';

export class CourseCategoryController {
  /**
   * Get all course categories
   */
  static async getCategories(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          success: false,
          message: 'Validation failed',
          error: errors.array()[0]?.msg
        } as ApiResponse<null>);
        return;
      }

      const {
        page,
        limit,
        sortBy,
        sortOrder,
        search,
        parentId,
        status,
        includeChildren
      } = req.query;

      const result = await courseCategoryService.getCategories({
        page: page ? parseInt(page as string) : undefined,
        limit: limit ? parseInt(limit as string) : undefined,
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'asc' | 'desc',
        search: search as string,
        parentId: parentId ? BigInt(parentId as string) : undefined,
        status: status as any,
        includeChildren: includeChildren === 'true'
      });

      res.json({
        success: true,
        data: result.data,
        message: 'Categories retrieved successfully',
        pagination: result.pagination
      } as ApiResponse<any> & { pagination: any });
    } catch (error) {
      logger.error('Error in getCategories controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve categories',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Get category by ID
   */
  static async getCategoryById(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          success: false,
          message: 'Validation failed',
          error: errors.array()[0]?.msg
        } as ApiResponse<null>);
        return;
      }

      const { id } = req.params;
      const { includeChildren } = req.query;

      const category = await courseCategoryService.getCategoryById(
        BigInt(id),
        includeChildren === 'true'
      );

      if (!category) {
        res.status(404).json({
          success: false,
          message: 'Category not found'
        } as ApiResponse<null>);
        return;
      }

      res.json({
        success: true,
        data: category,
        message: 'Category retrieved successfully'
      } as ApiResponse<any>);
    } catch (error) {
      logger.error('Error in getCategoryById controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve category',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Create new course category
   */
  static async createCategory(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          success: false,
          message: 'Validation failed',
          error: errors.array()[0]?.msg
        } as ApiResponse<null>);
        return;
      }

      const categoryData = req.body;
      const category = await courseCategoryService.createCategory(categoryData);

      res.status(201).json({
        success: true,
        data: category,
        message: 'Category created successfully'
      } as ApiResponse<any>);
    } catch (error) {
      logger.error('Error in createCategory controller:', error);

      if (error instanceof Error && error.message.includes('already exists')) {
        res.status(409).json({
          success: false,
          message: error.message
        } as ApiResponse<null>);
        return;
      }

      res.status(500).json({
        success: false,
        message: 'Failed to create category',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Update course category
   */
  static async updateCategory(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          success: false,
          message: 'Validation failed',
          error: errors.array()[0]?.msg
        } as ApiResponse<null>);
        return;
      }

      const { id } = req.params;
      const updateData = req.body;

      const category = await courseCategoryService.updateCategory(
        BigInt(id),
        updateData
      );

      res.json({
        success: true,
        data: category,
        message: 'Category updated successfully'
      } as ApiResponse<any>);
    } catch (error) {
      logger.error('Error in updateCategory controller:', error);

      if (error instanceof Error && error.message.includes('not found')) {
        res.status(404).json({
          success: false,
          message: error.message
        } as ApiResponse<null>);
        return;
      }

      res.status(500).json({
        success: false,
        message: 'Failed to update category',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Delete course category
   */
  static async deleteCategory(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          success: false,
          message: 'Validation failed',
          error: errors.array()[0]?.msg
        } as ApiResponse<null>);
        return;
      }

      const { id } = req.params;

      await courseCategoryService.deleteCategory(BigInt(id));

      res.json({
        success: true,
        message: 'Category deleted successfully'
      } as ApiResponse<null>);
    } catch (error) {
      logger.error('Error in deleteCategory controller:', error);

      if (error instanceof Error) {
        if (error.message.includes('not found')) {
          res.status(404).json({
            success: false,
            message: error.message
          } as ApiResponse<null>);
          return;
        }

        if (error.message.includes('Cannot delete')) {
          res.status(400).json({
            success: false,
            message: error.message
          } as ApiResponse<null>);
          return;
        }
      }

      res.status(500).json({
        success: false,
        message: 'Failed to delete category',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Get category tree structure
   */
  static async getCategoryTree(req: Request, res: Response): Promise<void> {
    try {
      const { status } = req.query;

      const categories = await courseCategoryService.getCategoryTree(status as any);

      res.json({
        success: true,
        data: categories,
        message: 'Category tree retrieved successfully'
      } as ApiResponse<any>);
    } catch (error) {
      logger.error('Error in getCategoryTree controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve category tree',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Update category order
   */
  static async updateCategoryOrder(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          success: false,
          message: 'Validation failed',
          error: errors.array()[0]?.msg
        } as ApiResponse<null>);
        return;
      }

      const { updates } = req.body;

      if (!Array.isArray(updates) || updates.length === 0) {
        res.status(400).json({
          success: false,
          message: 'Invalid updates array'
        } as ApiResponse<null>);
        return;
      }

      await courseCategoryService.updateCategoryOrder(
        updates.map(u => ({
          id: BigInt(u.id),
          sortOrder: u.sortOrder
        }))
      );

      res.json({
        success: true,
        message: 'Category order updated successfully'
      } as ApiResponse<null>);
    } catch (error) {
      logger.error('Error in updateCategoryOrder controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to update category order',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Get popular categories
   */
  static async getPopularCategories(req: Request, res: Response): Promise<void> {
    try {
      const { limit } = req.query;

      const categories = await courseCategoryService.getPopularCategories(
        limit ? parseInt(limit as string) : undefined
      );

      res.json({
        success: true,
        data: categories,
        message: 'Popular categories retrieved successfully'
      } as ApiResponse<any>);
    } catch (error) {
      logger.error('Error in getPopularCategories controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve popular categories',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Bulk update category status
   */
  static async bulkUpdateStatus(req: Request, res: Response): Promise<void> {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) {
        res.status(400).json({
          success: false,
          message: 'Validation failed',
          error: errors.array()[0]?.msg
        } as ApiResponse<null>);
        return;
      }

      const { ids, status } = req.body;

      if (!Array.isArray(ids) || ids.length === 0) {
        res.status(400).json({
          success: false,
          message: 'Invalid ids array'
        } as ApiResponse<null>);
        return;
      }

      const result = await courseCategoryService.bulkUpdateStatus(
        ids.map(id => BigInt(id)),
        status
      );

      res.json({
        success: true,
        data: result,
        message: 'Bulk status update completed'
      } as ApiResponse<any>);
    } catch (error) {
      logger.error('Error in bulkUpdateStatus controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to perform bulk status update',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }
}