import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';
import { config } from '../config/config';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

export interface SecurityRequest extends Request {
  securityContext?: {
    loginAttempts?: number;
    isAccountLocked?: boolean;
    lockReason?: string;
    lockedUntil?: Date;
  };
}

/**
 * Middleware to check and handle failed login attempts
 */
export const handleFailedLogin = async (
  req: SecurityRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const { email } = req.body;
  const ipAddress = req.ip || req.connection.remoteAddress || 'unknown';

  if (!email) {
    next();
    return;
  }

  try {
    // Find user by email
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: { accountLock: true },
    });

    if (!user) {
      next();
      return;
    }

    // Check if account is already locked
    if (user.accountLock && user.accountLock.isActive && new Date() < user.accountLock.lockedUntil) {
      req.securityContext = {
        isAccountLocked: true,
        lockReason: user.accountLock.lockReason,
        lockedUntil: user.accountLock.lockedUntil,
        loginAttempts: user.accountLock.failedAttempts,
      };

      res.status(423).json({
        error: 'Account is temporarily locked due to multiple failed login attempts',
        code: 'ACCOUNT_LOCKED',
        lockReason: user.accountLock.lockReason,
        lockedUntil: user.accountLock.lockedUntil,
        retryAfter: Math.ceil((user.accountLock.lockedUntil.getTime() - Date.now()) / 1000),
      });
      return;
    }

    next();
  } catch (error) {
    logger.error('Error in failed login handler:', error);
    next();
  }
};

/**
 * Middleware to record failed login attempt
 */
export const recordFailedLogin = async (
  req: SecurityRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const { email } = req.body;
  const ipAddress = req.ip || req.connection.remoteAddress || 'unknown';
  const userAgent = req.get('User-Agent') || 'unknown';

  if (!email) {
    next();
    return;
  }

  try {
    // Find user by email
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: { accountLock: true },
    });

    if (!user) {
      // Still record the attempt for security monitoring
      await prisma.loginLog.create({
        data: {
          userId: 'anonymous',
          ipAddress,
          userAgent,
          success: false,
          failureReason: 'User not found',
        },
      });
      next();
      return;
    }

    // Record failed login attempt
    await prisma.loginLog.create({
      data: {
        userId: user.id,
        ipAddress,
        userAgent,
        success: false,
        failureReason: 'Invalid credentials',
      },
    });

    // Update or create account lock record
    const maxAttempts = config.security.maxLoginAttempts;
    const lockoutDuration = config.security.lockoutDurationMinutes;

    let accountLock = user.accountLock;

    if (!accountLock) {
      // Create new account lock record
      accountLock = await prisma.accountLock.create({
        data: {
          userId: user.id,
          lockReason: 'Multiple failed login attempts',
          failedAttempts: 1,
          lockedUntil: new Date(Date.now() + lockoutDuration * 60 * 1000),
          isActive: false,
        },
      });
    } else {
      // Update existing account lock record
      const newFailedAttempts = accountLock.failedAttempts + 1;
      const shouldLock = newFailedAttempts >= maxAttempts;

      accountLock = await prisma.accountLock.update({
        where: { id: accountLock.id },
        data: {
          failedAttempts: newFailedAttempts,
          isActive: shouldLock,
          lockedUntil: shouldLock ? new Date(Date.now() + lockoutDuration * 60 * 1000) : accountLock.lockedUntil,
          updatedAt: new Date(),
        },
      });

      // Lock account if max attempts reached
      if (shouldLock) {
        logger.warn('Account locked due to failed login attempts:', {
          userId: user.id,
          userEmail: user.email,
          failedAttempts: newFailedAttempts,
          ipAddress,
          userAgent,
        });

        // Send account locked email notification
        try {
          const EmailService = require('../services/email.service').default;
          await EmailService.sendAccountLocked(
            user.email,
            user.name,
            'Multiple failed login attempts',
            accountLock.lockedUntil
          );
        } catch (emailError) {
          logger.error('Failed to send account lock email:', emailError);
        }
      }
    }

    req.securityContext = {
      loginAttempts: accountLock.failedAttempts,
      isAccountLocked: accountLock.isActive,
      lockReason: accountLock.lockReason,
      lockedUntil: accountLock.lockedUntil,
    };

    next();
  } catch (error) {
    logger.error('Error recording failed login:', error);
    next();
  }
};

/**
 * Middleware to record successful login
 */
export const recordSuccessfulLogin = async (
  req: SecurityRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const { email } = req.body;
  const ipAddress = req.ip || req.connection.remoteAddress || 'unknown';
  const userAgent = req.get('User-Agent') || 'unknown';

  if (!email) {
    next();
    return;
  }

  try {
    // Find user by email
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      include: { accountLock: true },
    });

    if (!user) {
      next();
      return;
    }

    // Record successful login
    await prisma.loginLog.create({
      data: {
        userId: user.id,
        ipAddress,
        userAgent,
        success: true,
      },
    });

    // Reset failed login attempts if account was locked
    if (user.accountLock) {
      await prisma.accountLock.update({
        where: { id: user.accountLock.id },
        data: {
          failedAttempts: 0,
          isActive: false,
          updatedAt: new Date(),
        },
      });
    }

    logger.info('User logged in successfully:', {
      userId: user.id,
      userEmail: user.email,
      ipAddress,
      userAgent,
    });

    next();
  } catch (error) {
    logger.error('Error recording successful login:', error);
    next();
  }
};

/**
 * Middleware to check for suspicious activity patterns
 */
export const checkSuspiciousActivity = async (
  req: SecurityRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const ipAddress = req.ip || req.connection.remoteAddress || 'unknown';
  const userAgent = req.get('User-Agent') || 'unknown';

  try {
    // Check for multiple failed attempts from same IP in last hour
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const recentFailures = await prisma.loginLog.count({
      where: {
        ipAddress,
        success: false,
        createdAt: {
          gte: oneHourAgo,
        },
      },
    });

    // If more than 20 failed attempts from same IP in last hour, block
    if (recentFailures > 20) {
      logger.warn('Suspicious activity detected - multiple failed attempts from IP:', {
        ipAddress,
        userAgent,
        recentFailures,
        path: req.path,
      });

      res.status(429).json({
        error: 'Too many failed attempts from your location. Please try again later.',
        code: 'SUSPICIOUS_ACTIVITY',
        retryAfter: 3600, // 1 hour
      });
      return;
    }

    // Check for login attempts from multiple user accounts from same IP
    const uniqueUsers = await prisma.loginLog.groupBy({
      by: ['userId'],
      where: {
        ipAddress,
        success: false,
        createdAt: {
          gte: oneHourAgo,
        },
      },
    });

    // If failed attempts from more than 10 different accounts from same IP
    if (uniqueUsers.length > 10) {
      logger.warn('Suspicious activity detected - attempts on multiple accounts from IP:', {
        ipAddress,
        userAgent,
        uniqueAccounts: uniqueUsers.length,
        path: req.path,
      });

      res.status(429).json({
        error: 'Suspicious activity detected. Please try again later.',
        code: 'SUSPICIOUS_ACTIVITY',
        retryAfter: 3600, // 1 hour
      });
      return;
    }

    next();
  } catch (error) {
    logger.error('Error checking suspicious activity:', error);
    next();
  }
};

/**
 * Middleware to sanitize and validate input
 */
export const sanitizeInput = (req: Request, res: Response, next: NextFunction): void => {
  // Remove potentially dangerous characters from string inputs
  const sanitizeString = (str: string): string => {
    return str
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '') // Remove script tags
      .replace(/javascript:/gi, '') // Remove javascript: protocol
      .replace(/on\w+\s*=/gi, '') // Remove event handlers
      .trim();
  };

  // Sanitize request body
  if (req.body && typeof req.body === 'object') {
    const sanitizeObject = (obj: any): any => {
      if (typeof obj === 'string') {
        return sanitizeString(obj);
      } else if (Array.isArray(obj)) {
        return obj.map(sanitizeObject);
      } else if (obj && typeof obj === 'object') {
        const sanitized: any = {};
        for (const [key, value] of Object.entries(obj)) {
          sanitized[key] = sanitizeObject(value);
        }
        return sanitized;
      }
      return obj;
    };

    req.body = sanitizeObject(req.body);
  }

  // Sanitize query parameters
  if (req.query && typeof req.query === 'object') {
    const sanitizedQuery: any = {};
    for (const [key, value] of Object.entries(req.query)) {
      if (typeof value === 'string') {
        sanitizedQuery[key] = sanitizeString(value);
      } else {
        sanitizedQuery[key] = value;
      }
    }
    req.query = sanitizedQuery;
  }

  next();
};

/**
 * Middleware to add security headers
 */
export const addSecurityHeaders = (req: Request, res: Response, next: NextFunction): void => {
  // Prevent clickjacking
  res.setHeader('X-Frame-Options', 'DENY');

  // Prevent MIME type sniffing
  res.setHeader('X-Content-Type-Options', 'nosniff');

  // Enable XSS protection
  res.setHeader('X-XSS-Protection', '1; mode=block');

  // Content Security Policy
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none';"
  );

  // Strict Transport Security (only in production)
  if (process.env.NODE_ENV === 'production') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  }

  // Referrer Policy
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  // Permissions Policy
  res.setHeader(
    'Permissions-Policy',
    'geolocation=(), microphone=(), camera=(), payment=(), usb=(), magnetometer=(), gyroscope=()'
  );

  next();
};

/**
 * Middleware to validate request size
 */
export const validateRequestSize = (maxSize: number = 10 * 1024 * 1024) => { // 10MB default
  return (req: Request, res: Response, next: NextFunction): void => {
    const contentLength = req.get('Content-Length');

    if (contentLength && parseInt(contentLength, 10) > maxSize) {
      res.status(413).json({
        error: 'Request entity too large',
        code: 'PAYLOAD_TOO_LARGE',
        maxSize: `${maxSize / 1024 / 1024}MB`,
      });
      return;
    }

    next();
  };
};

/**
 * Middleware to detect and prevent brute force attacks
 */
export const preventBruteForce = async (
  req: SecurityRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const ipAddress = req.ip || req.connection.remoteAddress || 'unknown';
  const endpoint = `${req.method}:${req.path}`;

  try {
    // Count requests from same IP to same endpoint in last minute
    const oneMinuteAgo = new Date(Date.now() - 60 * 1000);
    const recentRequests = await prisma.loginLog.count({
      where: {
        ipAddress,
        success: false,
        createdAt: {
          gte: oneMinuteAgo,
        },
      },
    });

    // If more than 30 failed requests in last minute to same endpoint, block
    if (recentRequests > 30) {
      logger.warn('Brute force attack detected:', {
        ipAddress,
        endpoint,
        recentRequests,
        userAgent: req.get('User-Agent'),
      });

      res.status(429).json({
        error: 'Too many requests. Please slow down.',
        code: 'BRUTE_FORCE_DETECTED',
        retryAfter: 300, // 5 minutes
      });
      return;
    }

    next();
  } catch (error) {
    logger.error('Error in brute force prevention:', error);
    next();
  }
};

export default {
  handleFailedLogin,
  recordFailedLogin,
  recordSuccessfulLogin,
  checkSuspiciousActivity,
  sanitizeInput,
  addSecurityHeaders,
  validateRequestSize,
  preventBruteForce,
};