import rateLimit from 'express-rate-limit';
import { Request, Response, NextFunction } from 'express';
import { config } from '../config/config';
import { logger } from '../utils/logger';

// Custom rate limiter with IP-based limiting
export const createRateLimiter = (options: {
  windowMs: number;
  max: number;
  message?: string;
  skipSuccessfulRequests?: boolean;
  skipFailedRequests?: boolean;
  keyGenerator?: (req: Request) => string;
}) => {
  return rateLimit({
    windowMs: options.windowMs,
    max: options.max,
    message: options.message || {
      error: 'Too many requests, please try again later.',
      retryAfter: Math.ceil(options.windowMs / 1000),
    },
    standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
    legacyHeaders: false, // Disable the `X-RateLimit-*` headers
    skipSuccessfulRequests: options.skipSuccessfulRequests || false,
    skipFailedRequests: options.skipFailedRequests || false,
    keyGenerator: options.keyGenerator || ((req) => req.ip || req.connection.remoteAddress || 'unknown'),
    handler: (req: Request, res: Response) => {
      logger.warn(`Rate limit exceeded for IP: ${req.ip}, Path: ${req.path}, User-Agent: ${req.get('User-Agent')}`);

      res.status(429).json({
        error: options.message || 'Too many requests, please try again later.',
        retryAfter: Math.ceil(options.windowMs / 1000),
        timestamp: new Date().toISOString(),
      });
    },
  });
};

// General rate limiter for all endpoints
export const generalRateLimiter = createRateLimiter({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  message: config.rateLimit.message,
});

// Strict rate limiter for authentication endpoints
export const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 attempts per 15 minutes
  message: {
    error: 'Too many authentication attempts, please try again later.',
    retryAfter: 900, // 15 minutes
  },
});

// Rate limiter for password reset requests
export const passwordResetRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // 3 password reset requests per hour
  message: {
    error: 'Too many password reset attempts, please try again later.',
    retryAfter: 3600, // 1 hour
  },
});

// Rate limiter for email verification requests
export const emailVerificationRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5, // 5 email verification requests per hour
  message: {
    error: 'Too many email verification attempts, please try again later.',
    retryAfter: 3600, // 1 hour
  },
});

// Rate limiter for registration attempts
export const registrationRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3, // 3 registration attempts per hour per IP
  message: {
    error: 'Too many registration attempts, please try again later.',
    retryAfter: 3600, // 1 hour
  },
  keyGenerator: (req: Request) => {
    return `registration:${req.ip || 'unknown'}`;
  },
});

// Rate limiter for file uploads
export const uploadRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10, // 10 uploads per hour per user
  message: {
    error: 'Too many upload attempts, please try again later.',
    retryAfter: 3600, // 1 hour
  },
  keyGenerator: (req: Request) => {
    const userId = (req as any).user?.userId || req.ip || 'unknown';
    return `upload:${userId}`;
  },
});

// Rate limiter for API calls (user-specific)
export const userApiRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // 100 API calls per 15 minutes per user
  message: {
    error: 'API rate limit exceeded, please try again later.',
    retryAfter: 900, // 15 minutes
  },
  keyGenerator: (req: Request) => {
    const userId = (req as any).user?.userId || req.ip || 'unknown';
    return `api:${userId}`;
  },
});

// Rate limiter for admin endpoints
export const adminRateLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000, // 5 minutes
  max: 50, // 50 admin actions per 5 minutes
  message: {
    error: 'Admin rate limit exceeded, please try again later.',
    retryAfter: 300, // 5 minutes
  },
  keyGenerator: (req: Request) => {
    const userId = (req as any).user?.userId || req.ip || 'unknown';
    return `admin:${userId}`;
  },
});

// Adaptive rate limiter that adjusts based on user behavior
export const adaptiveRateLimiter = (req: Request, res: Response, next: NextFunction) => {
  const user = (req as any).user;
  const path = req.path;

  // Different limits based on user role and endpoint
  let windowMs = 15 * 60 * 1000; // 15 minutes default
  let max = 100; // 100 requests default

  if (user) {
    // Adjust limits based on user role
    switch (user.role) {
      case 'ADMIN':
        max = 200;
        break;
      case 'INSTRUCTOR':
        max = 150;
        break;
      case 'STUDENT':
        max = 100;
        break;
      default:
        max = 50;
    }
  }

  // Adjust limits based on endpoint type
  if (path.includes('/auth/')) {
    max = Math.min(max, 10); // Stricter limits for auth endpoints
  } else if (path.includes('/admin/')) {
    max = Math.min(max, 50); // Stricter limits for admin endpoints
  } else if (path.includes('/upload')) {
    max = Math.min(max, 20); // Stricter limits for upload endpoints
  }

  const limiter = createRateLimiter({
    windowMs,
    max,
    keyGenerator: (req) => {
      const userId = user?.userId || req.ip || 'unknown';
      return `adaptive:${userId}:${path}`;
    },
  });

  return limiter(req, res, next);
};

// Rate limiter for sensitive operations (password change, email change, etc.)
export const sensitiveOperationRateLimiter = createRateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 5, // 5 sensitive operations per hour
  message: {
    error: 'Too many sensitive operations attempted, please try again later.',
    retryAfter: 3600, // 1 hour
  },
  keyGenerator: (req: Request) => {
    const userId = (req as any).user?.userId || req.ip || 'unknown';
    return `sensitive:${userId}`;
  },
});

// Middleware to log rate limit violations
export const rateLimitLogger = (req: Request, res: Response, next: NextFunction) => {
  const originalSend = res.send;

  res.send = function(data) {
    if (res.statusCode === 429) {
      logger.warn('Rate limit exceeded', {
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        path: req.path,
        method: req.method,
        userId: (req as any).user?.userId,
        timestamp: new Date().toISOString(),
      });
    }
    return originalSend.call(this, data);
  };

  next();
};

// Middleware to add rate limit headers to all responses
export const addRateLimitHeaders = (req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-RateLimit-Limit', '100');
  res.setHeader('X-RateLimit-Window', '15m');
  next();
};

// Export all rate limiters
export const rateLimiters = {
  general: generalRateLimiter,
  auth: authRateLimiter,
  passwordReset: passwordResetRateLimiter,
  emailVerification: emailVerificationRateLimiter,
  registration: registrationRateLimiter,
  upload: uploadRateLimiter,
  userApi: userApiRateLimiter,
  admin: adminRateLimiter,
  sensitive: sensitiveOperationRateLimiter,
};

export default rateLimiters;