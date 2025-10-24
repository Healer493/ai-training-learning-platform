import { Request, Response } from 'express';
import { validationResult } from 'express-validator';
import { courseService } from '@/services/course.service';
import { logger } from '@/utils/logger';
import { ApiResponse } from '@/types';
import { JwtUtils } from '@/utils/jwt';

export class CourseController {
  /**
   * Get all courses
   */
  static async getCourses(req: Request, res: Response): Promise<void> {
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
        categoryId,
        difficultyLevel,
        isPublic,
        status,
        enrollmentType,
        minPrice,
        maxPrice,
        tags,
        createdBy
      } = req.query;

      const result = await courseService.getCourses({
        page: page ? parseInt(page as string) : undefined,
        limit: limit ? parseInt(limit as string) : undefined,
        sortBy: sortBy as string,
        sortOrder: sortOrder as 'asc' | 'desc',
        search: search as string,
        categoryId: categoryId ? BigInt(categoryId as string) : undefined,
        difficultyLevel: difficultyLevel ? parseInt(difficultyLevel as string) : undefined,
        isPublic: isPublic ? isPublic === 'true' : undefined,
        status: status as any,
        enrollmentType: enrollmentType as any,
        minPrice: minPrice ? parseFloat(minPrice as string) : undefined,
        maxPrice: maxPrice ? parseFloat(maxPrice as string) : undefined,
        tags: tags ? (tags as string).split(',').map(t => t.trim()) : undefined,
        createdBy: createdBy ? BigInt(createdBy as string) : undefined
      });

      res.json({
        success: true,
        data: result.data,
        message: 'Courses retrieved successfully',
        pagination: result.pagination
      } as ApiResponse<any> & { pagination: any });
    } catch (error) {
      logger.error('Error in getCourses controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve courses',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Get course by ID
   */
  static async getCourseById(req: Request, res: Response): Promise<void> {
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
      const { includeModules, includeContent } = req.query;

      const course = await courseService.getCourseById(
        BigInt(id),
        includeModules === 'true',
        includeContent === 'true'
      );

      if (!course) {
        res.status(404).json({
          success: false,
          message: 'Course not found'
        } as ApiResponse<null>);
        return;
      }

      res.json({
        success: true,
        data: course,
        message: 'Course retrieved successfully'
      } as ApiResponse<any>);
    } catch (error) {
      logger.error('Error in getCourseById controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve course',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Create new course
   */
  static async createCourse(req: Request, res: Response): Promise<void> {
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

      const courseData = req.body;
      const token = req.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        } as ApiResponse<null>);
        return;
      }

      const decoded = JwtUtils.verifyToken(token);
      const course = await courseService.createCourse(courseData, BigInt(decoded.userId));

      res.status(201).json({
        success: true,
        data: course,
        message: 'Course created successfully'
      } as ApiResponse<any>);
    } catch (error) {
      logger.error('Error in createCourse controller:', error);

      if (error instanceof Error && error.message.includes('already exists')) {
        res.status(409).json({
          success: false,
          message: error.message
        } as ApiResponse<null>);
        return;
      }

      if (error instanceof Error && error.message.includes('not found')) {
        res.status(404).json({
          success: false,
          message: error.message
        } as ApiResponse<null>);
        return;
      }

      res.status(500).json({
        success: false,
        message: 'Failed to create course',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Update course
   */
  static async updateCourse(req: Request, res: Response): Promise<void> {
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
      const token = req.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        } as ApiResponse<null>);
        return;
      }

      const decoded = JwtUtils.verifyToken(token);
      const course = await courseService.updateCourse(
        BigInt(id),
        updateData,
        BigInt(decoded.userId)
      );

      res.json({
        success: true,
        data: course,
        message: 'Course updated successfully'
      } as ApiResponse<any>);
    } catch (error) {
      logger.error('Error in updateCourse controller:', error);

      if (error instanceof Error) {
        if (error.message.includes('not found')) {
          res.status(404).json({
            success: false,
            message: error.message
          } as ApiResponse<null>);
          return;
        }

        if (error.message.includes('permission')) {
          res.status(403).json({
            success: false,
            message: error.message
          } as ApiResponse<null>);
          return;
        }
      }

      res.status(500).json({
        success: false,
        message: 'Failed to update course',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Delete course
   */
  static async deleteCourse(req: Request, res: Response): Promise<void> {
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
      const token = req.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        } as ApiResponse<null>);
        return;
      }

      const decoded = JwtUtils.verifyToken(token);
      await courseService.deleteCourse(BigInt(id), BigInt(decoded.userId));

      res.json({
        success: true,
        message: 'Course deleted successfully'
      } as ApiResponse<null>);
    } catch (error) {
      logger.error('Error in deleteCourse controller:', error);

      if (error instanceof Error) {
        if (error.message.includes('not found')) {
          res.status(404).json({
            success: false,
            message: error.message
          } as ApiResponse<null>);
          return;
        }

        if (error.message.includes('permission')) {
          res.status(403).json({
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
        message: 'Failed to delete course',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Duplicate course
   */
  static async duplicateCourse(req: Request, res: Response): Promise<void> {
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
      const { newTitle } = req.body;
      const token = req.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        } as ApiResponse<null>);
        return;
      }

      const decoded = JwtUtils.verifyToken(token);
      const course = await courseService.duplicateCourse(
        BigInt(id),
        BigInt(decoded.userId),
        newTitle
      );

      res.status(201).json({
        success: true,
        data: course,
        message: 'Course duplicated successfully'
      } as ApiResponse<any>);
    } catch (error) {
      logger.error('Error in duplicateCourse controller:', error);

      if (error instanceof Error) {
        if (error.message.includes('not found')) {
          res.status(404).json({
            success: false,
            message: error.message
          } as ApiResponse<null>);
          return;
        }

        if (error.message.includes('permission')) {
          res.status(403).json({
            success: false,
            message: error.message
          } as ApiResponse<null>);
          return;
        }
      }

      res.status(500).json({
        success: false,
        message: 'Failed to duplicate course',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Get course analytics
   */
  static async getCourseAnalytics(req: Request, res: Response): Promise<void> {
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
      const analytics = await courseService.getCourseAnalytics(BigInt(id));

      res.json({
        success: true,
        data: analytics,
        message: 'Course analytics retrieved successfully'
      } as ApiResponse<any>);
    } catch (error) {
      logger.error('Error in getCourseAnalytics controller:', error);

      if (error instanceof Error && error.message.includes('not found')) {
        res.status(404).json({
          success: false,
          message: error.message
        } as ApiResponse<null>);
        return;
      }

      res.status(500).json({
        success: false,
        message: 'Failed to retrieve course analytics',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Bulk operations on courses
   */
  static async bulkOperation(req: Request, res: Response): Promise<void> {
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

      const { ids, action } = req.body;
      const token = req.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        } as ApiResponse<null>);
        return;
      }

      if (!Array.isArray(ids) || ids.length === 0) {
        res.status(400).json({
          success: false,
          message: 'Invalid ids array'
        } as ApiResponse<null>);
        return;
      }

      const decoded = JwtUtils.verifyToken(token);
      const result = await courseService.bulkOperation(
        {
          ids: ids.map(id => BigInt(id)),
          action
        },
        BigInt(decoded.userId)
      );

      res.json({
        success: true,
        data: result,
        message: `Bulk ${action} operation completed`
      } as ApiResponse<any>);
    } catch (error) {
      logger.error('Error in bulkOperation controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to perform bulk operation',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Get featured courses
   */
  static async getFeaturedCourses(req: Request, res: Response): Promise<void> {
    try {
      const { limit } = req.query;

      const courses = await courseService.getFeaturedCourses(
        limit ? parseInt(limit as string) : undefined
      );

      res.json({
        success: true,
        data: courses,
        message: 'Featured courses retrieved successfully'
      } as ApiResponse<any>);
    } catch (error) {
      logger.error('Error in getFeaturedCourses controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve featured courses',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Get user's enrolled courses
   */
  static async getUserEnrolledCourses(req: Request, res: Response): Promise<void> {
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

      const token = req.headers.authorization?.replace('Bearer ', '');

      if (!token) {
        res.status(401).json({
          success: false,
          message: 'Authentication required'
        } as ApiResponse<null>);
        return;
      }

      const decoded = JwtUtils.verifyToken(token);
      const {
        page,
        limit,
        status,
        sortBy,
        sortOrder
      } = req.query;

      const result = await courseService.getUserEnrolledCourses(
        BigInt(decoded.userId),
        {
          page: page ? parseInt(page as string) : undefined,
          limit: limit ? parseInt(limit as string) : undefined,
          status: status as any,
          sortBy: sortBy as string,
          sortOrder: sortOrder as 'asc' | 'desc'
        }
      );

      res.json({
        success: true,
        data: result.data,
        message: 'Enrolled courses retrieved successfully',
        pagination: result.pagination
      } as ApiResponse<any> & { pagination: any });
    } catch (error) {
      logger.error('Error in getUserEnrolledCourses controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve enrolled courses',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }

  /**
   * Search courses with advanced filtering
   */
  static async searchCourses(req: Request, res: Response): Promise<void> {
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
        q,
        categories,
        difficultyLevels,
        priceRange,
        durationRange,
        tags,
        rating,
        page,
        limit
      } = req.query;

      const searchQuery = {
        q: q as string,
        categories: categories ? (categories as string).split(',').map(c => BigInt(c.trim())) : undefined,
        difficultyLevels: difficultyLevels ? (difficultyLevels as string).split(',').map(d => parseInt(d.trim())) : undefined,
        priceRange: priceRange ? {
          min: parseFloat((priceRange as string).split('-')[0]),
          max: parseFloat((priceRange as string).split('-')[1])
        } : undefined,
        durationRange: durationRange ? {
          min: parseFloat((durationRange as string).split('-')[0]),
          max: parseFloat((durationRange as string).split('-')[1])
        } : undefined,
        tags: tags ? (tags as string).split(',').map(t => t.trim()) : undefined,
        rating: rating ? parseFloat(rating as string) : undefined,
        page: page ? parseInt(page as string) : undefined,
        limit: limit ? parseInt(limit as string) : undefined
      };

      const result = await courseService.searchCourses(searchQuery);

      res.json({
        success: true,
        data: result.data,
        message: 'Course search completed successfully',
        pagination: result.pagination
      } as ApiResponse<any> & { pagination: any });
    } catch (error) {
      logger.error('Error in searchCourses controller:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to search courses',
        error: error instanceof Error ? error.message : 'Unknown error'
      } as ApiResponse<null>);
    }
  }
}