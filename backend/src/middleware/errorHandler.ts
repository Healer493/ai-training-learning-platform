import { Request, Response, NextFunction } from 'express';
import { logger } from '@/utils/logger';
import { config } from '@/config/config';

interface AppError extends Error {
  statusCode?: number;
  isOperational?: boolean;
  code?: string;
  details?: any;
}

export const errorHandler = (
  error: Error | AppError,
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  let statusCode = 500;
  let message = 'Internal Server Error';
  let errorCode = 'INTERNAL_SERVER_ERROR';
  let errorDetails: any = {};

  // Handle custom AppError
  if ('statusCode' in error) {
    statusCode = (error as AppError).statusCode || 500;
    message = error.message;
    errorCode = (error as AppError).code || 'APP_ERROR';
    if ((error as AppError).details) {
      errorDetails = (error as AppError).details;
    }
  }

  // Handle Prisma errors
  if (error.name === 'PrismaClientKnownRequestError') {
    const prismaError = error as any;
    switch (prismaError.code) {
      case 'P2002':
        statusCode = 409;
        message = 'Resource already exists';
        errorCode = 'RESOURCE_EXISTS';
        break;
      case 'P2025':
        statusCode = 404;
        message = 'Resource not found';
        errorCode = 'RESOURCE_NOT_FOUND';
        break;
      case 'P2003':
        statusCode = 400;
        message = 'Foreign key constraint violation';
        errorCode = 'FOREIGN_KEY_VIOLATION';
        break;
      case 'P2014':
        statusCode = 400;
        message = 'Invalid relationship data';
        errorCode = 'INVALID_RELATIONSHIP';
        break;
      case 'P2021':
        statusCode = 400;
        message = 'Table does not exist';
        errorCode = 'TABLE_NOT_FOUND';
        break;
      case 'P2022':
        statusCode = 400;
        message = 'Column does not exist';
        errorCode = 'COLUMN_NOT_FOUND';
        break;
      default:
        statusCode = 400;
        message = 'Database operation failed';
        errorCode = 'DATABASE_ERROR';
    }
  }

  // Handle Prisma validation errors
  if (error.name === 'PrismaClientValidationError') {
    statusCode = 400;
    message = 'Invalid database query';
    errorCode = 'INVALID_QUERY';
  }

  // Handle validation errors from express-validator
  if (error.name === 'ValidationError' || Array.isArray(error)) {
    statusCode = 400;
    message = 'Validation failed';
    errorCode = 'VALIDATION_FAILED';
    if (Array.isArray(error)) {
      errorDetails.details = error.map((err: any) => ({
        field: err.path || err.param,
        message: err.msg,
        value: err.value,
      }));
    }
  }

  // Handle JWT errors
  if (error.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authentication token';
    errorCode = 'INVALID_TOKEN';
  }

  if (error.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Authentication token has expired';
    errorCode = 'TOKEN_EXPIRED';
    errorDetails.expiredAt = (error as any).expiredAt;
  }

  if (error.name === 'NotBeforeError') {
    statusCode = 401;
    message = 'Authentication token is not active yet';
    errorCode = 'TOKEN_NOT_ACTIVE';
  }

  // Handle bcrypt errors
  if (error.message && error.message.includes('data and hash arguments required')) {
    statusCode = 500;
    message = 'Password processing error';
    errorCode = 'PASSWORD_PROCESSING_ERROR';
  }

  // Handle email service errors
  if (error.message && error.message.includes('Email service')) {
    statusCode = 503;
    message = 'Email service unavailable';
    errorCode = 'EMAIL_SERVICE_ERROR';
  }

  // Handle rate limiting errors
  if (error.message && error.message.includes('Too many requests')) {
    statusCode = 429;
    message = 'Rate limit exceeded';
    errorCode = 'RATE_LIMIT_EXCEEDED';
  }

  // Handle file upload errors
  if (error.name === 'MulterError') {
    const multerError = error as any;
    switch (multerError.code) {
      case 'LIMIT_FILE_SIZE':
        statusCode = 413;
        message = 'File size exceeds limit';
        errorCode = 'FILE_TOO_LARGE';
        errorDetails.maxSize = config.upload.maxFileSize;
        break;
      case 'LIMIT_FILE_COUNT':
        statusCode = 400;
        message = 'Too many files uploaded';
        errorCode = 'TOO_MANY_FILES';
        break;
      case 'LIMIT_UNEXPECTED_FILE':
        statusCode = 400;
        message = 'Unexpected file field';
        errorCode = 'UNEXPECTED_FILE_FIELD';
        break;
      case 'LIMIT_PART_COUNT':
        statusCode = 400;
        message = 'Too many form parts';
        errorCode = 'TOO_MANY_PARTS';
        break;
      case 'LIMIT_FIELD_KEY':
        statusCode = 400;
        message = 'Field name too long';
        errorCode = 'FIELD_NAME_TOO_LONG';
        break;
      case 'LIMIT_FIELD_VALUE':
        statusCode = 400;
        message = 'Field value too long';
        errorCode = 'FIELD_VALUE_TOO_LONG';
        break;
      case 'LIMIT_FIELD_COUNT':
        statusCode = 400;
        message = 'Too many fields';
        errorCode = 'TOO_MANY_FIELDS';
        break;
      default:
        statusCode = 400;
        message = 'File upload error';
        errorCode = 'FILE_UPLOAD_ERROR';
    }
  }

  // Handle syntax errors (invalid JSON)
  if (error instanceof SyntaxError && 'body' in error) {
    statusCode = 400;
    message = 'Invalid JSON in request body';
    errorCode = 'INVALID_JSON';
  }

  // Handle network/authentication errors
  if (error.message && error.message.includes('ECONNREFUSED')) {
    statusCode = 503;
    message = 'Service unavailable';
    errorCode = 'SERVICE_UNAVAILABLE';
  }

  // Handle timeout errors
  if (error.message && error.message.includes('timeout')) {
    statusCode = 504;
    message = 'Request timeout';
    errorCode = 'REQUEST_TIMEOUT';
  }

  // Determine error severity for logging
  const isClientError = statusCode >= 400 && statusCode < 500;
  const isServerError = statusCode >= 500;

  // Log the error with appropriate level
  const logData = {
    message: error.message,
    code: errorCode,
    statusCode,
    method: req.method,
    url: req.originalUrl || req.url,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    userId: (req as any).user?.userId,
    requestId: (req as any).requestId,
    timestamp: new Date().toISOString(),
  };

  if (isServerError) {
    logger.error('Server error occurred:', {
      ...logData,
      stack: error.stack,
      details: errorDetails,
    });
  } else if (isClientError) {
    logger.warn('Client error occurred:', logData);
  } else {
    logger.info('Request error occurred:', logData);
  }

  // Prepare error response
  const errorResponse: any = {
    success: false,
    error: message,
    code: errorCode,
    timestamp: new Date().toISOString(),
    path: req.originalUrl || req.url,
  };

  // Add retry information for rate limit errors
  if (statusCode === 429) {
    const retryAfter = (error as any).retryAfter || 60;
    errorResponse.retryAfter = retryAfter;
    res.setHeader('Retry-After', retryAfter);
  }

  // Add development details
  if (config.nodeEnv === 'development') {
    errorResponse.stack = error.stack;
    errorResponse.details = {
      ...errorDetails,
      originalError: error,
    };
  } else if (config.nodeEnv === 'test') {
    // In test environment, include minimal debugging info
    errorResponse.details = errorDetails;
  }

  // Add specific error information for certain error types
  if (errorCode === 'VALIDATION_FAILED' && errorDetails.details) {
    errorResponse.validationErrors = errorDetails.details;
  }

  if (errorCode === 'FILE_TOO_LARGE' && errorDetails.maxSize) {
    errorResponse.maxSize = `${errorDetails.maxSize / 1024 / 1024}MB`;
  }

  if (errorCode === 'TOKEN_EXPIRED' && errorDetails.expiredAt) {
    errorResponse.expiredAt = errorDetails.expiredAt;
  }

  // Send error response
  res.status(statusCode).json(errorResponse);
};

// Async error wrapper
export const asyncHandler = (fn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

// Create custom error
export const createError = (
  message: string,
  statusCode: number = 500,
  code?: string,
  details?: any
): AppError => {
  const error = new Error(message) as AppError;
  error.statusCode = statusCode;
  error.isOperational = true;
  error.code = code;
  error.details = details;
  return error;
};

// Create authentication error
export const createAuthError = (message: string, code?: string): AppError => {
  return createError(message, 401, code || 'AUTHENTICATION_ERROR');
};

// Create authorization error
export const createAuthzError = (message: string, code?: string): AppError => {
  return createError(message, 403, code || 'AUTHORIZATION_ERROR');
};

// Create validation error
export const createValidationError = (message: string, details?: any): AppError => {
  return createError(message, 400, 'VALIDATION_ERROR', details);
};

// Create not found error
export const createNotFoundError = (resource: string = 'Resource'): AppError => {
  return createError(`${resource} not found`, 404, 'NOT_FOUND');
};

// Create conflict error
export const createConflictError = (message: string, code?: string): AppError => {
  return createError(message, 409, code || 'CONFLICT_ERROR');
};

// Create rate limit error
export const createRateLimitError = (retryAfter?: number): AppError => {
  return createError(
    'Too many requests, please try again later',
    429,
    'RATE_LIMIT_EXCEEDED',
    { retryAfter }
  );
};

// Create service unavailable error
export const createServiceUnavailableError = (service: string): AppError => {
  return createError(`${service} is currently unavailable`, 503, 'SERVICE_UNAVAILABLE');
};