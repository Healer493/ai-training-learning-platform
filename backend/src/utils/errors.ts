/**
 * Custom application error class
 */
export class AppError extends Error {
  public statusCode: number;
  public isOperational: boolean;

  constructor(message: string, statusCode: number = 500) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;

    // Maintains proper stack trace for where our error was thrown (only available on V8)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, AppError);
    }
  }
}

/**
 * Create a new application error
 */
export const createError = (message: string, statusCode: number = 500): AppError => {
  return new AppError(message, statusCode);
};

/**
 * Common error messages
 */
export const ErrorMessages = {
  // Validation errors
  VALIDATION_FAILED: 'Validation failed',
  INVALID_INPUT: 'Invalid input provided',
  INVALID_ID: 'Invalid ID provided',
  INVALID_STATUS: 'Invalid status value',

  // Not found errors
  NOT_FOUND: 'Resource not found',
  USER_NOT_FOUND: 'User not found',
  COURSE_NOT_FOUND: 'Course not found',
  CATEGORY_NOT_FOUND: 'Category not found',
  MODULE_NOT_FOUND: 'Module not found',
  MATERIAL_NOT_FOUND: 'Material not found',
  ENROLLMENT_NOT_FOUND: 'Enrollment not found',

  // Permission errors
  UNAUTHORIZED: 'Unauthorized access',
  FORBIDDEN: 'Access forbidden',
  INSUFFICIENT_PERMISSIONS: 'Insufficient permissions',

  // Conflict errors
  ALREADY_EXISTS: 'Resource already exists',
  DUPLICATE_ENTRY: 'Duplicate entry',
  COURSE_CODE_EXISTS: 'Course code already exists',
  CATEGORY_CODE_EXISTS: 'Category code already exists',
  USER_ALREADY_ENROLLED: 'User is already enrolled in this course',

  // Business logic errors
  COURSE_NOT_PUBLISHED: 'Course is not available for enrollment',
  COURSE_NOT_PUBLIC: 'Course is not open for public enrollment',
  COURSE_FULL: 'Course has reached maximum enrollment capacity',
  CANNOT_DELETE_WITH_ENROLLMENTS: 'Cannot delete course with enrolled students',
  CANNOT_DELETE_CATEGORY_WITH_COURSES: 'Cannot delete category with associated courses',
  CANNOT_DELETE_CATEGORY_WITH_CHILDREN: 'Cannot delete category with child categories',
  CANNOT_DELETE_MODULE_WITH_CONTENT: 'Cannot delete module with materials or quizzes',
  CANNOT_UNENROLL_COMPLETED_COURSE: 'Cannot unenroll from a completed course',
  CANNOT_DELETE_WITH_PROGRESS: 'Cannot delete with progress data',

  // Database errors
  DATABASE_ERROR: 'Database operation failed',
  TRANSACTION_FAILED: 'Transaction failed',

  // External service errors
  FILE_UPLOAD_FAILED: 'File upload failed',
  EMAIL_SEND_FAILED: 'Failed to send email',
  PAYMENT_FAILED: 'Payment processing failed',

  // Rate limiting errors
  RATE_LIMIT_EXCEEDED: 'Rate limit exceeded',
  TOO_MANY_REQUESTS: 'Too many requests',

  // Server errors
  INTERNAL_SERVER_ERROR: 'Internal server error',
  SERVICE_UNAVAILABLE: 'Service temporarily unavailable'
} as const;

/**
 * Error status codes
 */
export const ErrorStatus = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503
} as const;

/**
 * Create specific error types
 */
export const createValidationError = (message: string = ErrorMessages.VALIDATION_FAILED): AppError => {
  return new AppError(message, ErrorStatus.BAD_REQUEST);
};

export const createNotFoundError = (resource: string = ErrorMessages.NOT_FOUND): AppError => {
  return new AppError(resource, ErrorStatus.NOT_FOUND);
};

export const createUnauthorizedError = (message: string = ErrorMessages.UNAUTHORIZED): AppError => {
  return new AppError(message, ErrorStatus.UNAUTHORIZED);
};

export const createForbiddenError = (message: string = ErrorMessages.FORBIDDEN): AppError => {
  return new AppError(message, ErrorStatus.FORBIDDEN);
};

export const createConflictError = (message: string = ErrorMessages.ALREADY_EXISTS): AppError => {
  return new AppError(message, ErrorStatus.CONFLICT);
};

export const createInternalServerError = (message: string = ErrorMessages.INTERNAL_SERVER_ERROR): AppError => {
  return new AppError(message, ErrorStatus.INTERNAL_SERVER_ERROR);
};

/**
 * Check if an error is an operational error
 */
export const isOperationalError = (error: Error): boolean => {
  if (error instanceof AppError) {
    return error.isOperational;
  }
  return false;
};

/**
 * Log error details
 */
export const logError = (error: Error, context?: string): void => {
  const errorInfo = {
    message: error.message,
    stack: error.stack,
    context,
    timestamp: new Date().toISOString(),
    isOperational: error instanceof AppError ? error.isOperational : false
  };

  console.error('Application Error:', errorInfo);
};