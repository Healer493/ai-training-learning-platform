import { Request, Response, NextFunction } from 'express';
import { validationResult } from 'express-validator';
import { ApiResponse } from '@/types';

/**
 * Middleware to validate request using express-validator
 */
export const validateRequest = (req: Request, res: Response, next: NextFunction): void => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const response: ApiResponse<null> = {
      success: false,
      message: 'Validation failed',
      error: errors.array()[0]?.msg || 'Invalid request data'
    };

    res.status(400).json(response);
    return;
  }

  next();
};

/**
 * Middleware to validate query parameters using express-validator
 */
export const validateQuery = (req: Request, res: Response, next: NextFunction): void => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const response: ApiResponse<null> = {
      success: false,
      message: 'Query validation failed',
      error: errors.array()[0]?.msg || 'Invalid query parameters'
    };

    res.status(400).json(response);
    return;
  }

  next();
};

/**
 * Middleware to validate URL parameters using express-validator
 */
export const validateParams = (req: Request, res: Response, next: NextFunction): void => {
  const errors = validationResult(req);

  if (!errors.isEmpty()) {
    const response: ApiResponse<null> = {
      success: false,
      message: 'Parameter validation failed',
      error: errors.array()[0]?.msg || 'Invalid URL parameters'
    };

    res.status(400).json(response);
    return;
  }

  next();
};