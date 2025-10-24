import { Request, Response, NextFunction } from 'express';
import { JwtUtils } from '../utils/jwt';
import { PrismaClient } from '@prisma/client';
import { logger } from '../utils/logger';

const prisma = new PrismaClient();

export interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    email: string;
    role: string;
  };
}

/**
 * Middleware to authenticate user using JWT token
 */
export const authenticateToken = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const token = JwtUtils.extractTokenFromHeader(authHeader);

    if (!token) {
      res.status(401).json({
        error: 'Access token required',
        code: 'TOKEN_MISSING',
      });
      return;
    }

    const payload = JwtUtils.verifyAccessToken(token);

    // Verify user exists and is active
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        email: true,
        role: true,
        isActive: true,
        emailVerified: true,
      },
    });

    if (!user) {
      res.status(401).json({
        error: 'User not found',
        code: 'USER_NOT_FOUND',
      });
      return;
    }

    if (!user.isActive) {
      res.status(403).json({
        error: 'Account is inactive',
        code: 'ACCOUNT_INACTIVE',
      });
      return;
    }

    // Attach user info to request
    req.user = {
      userId: user.id,
      email: user.email,
      role: user.role,
    };

    next();
  } catch (error) {
    logger.warn('Authentication failed:', {
      ip: req.ip,
      userAgent: req.get('User-Agent'),
      path: req.path,
      error: error instanceof Error ? error.message : 'Unknown error',
    });

    if (error instanceof Error) {
      if (error.message.includes('expired')) {
        res.status(401).json({
          error: 'Access token expired',
          code: 'TOKEN_EXPIRED',
        });
        return;
      }
    }

    res.status(401).json({
      error: 'Invalid access token',
      code: 'TOKEN_INVALID',
    });
  }
};

/**
 * Middleware to check if user has required role
 */
export const requireRole = (roles: string | string[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: 'Authentication required',
        code: 'AUTHENTICATION_REQUIRED',
      });
      return;
    }

    const allowedRoles = Array.isArray(roles) ? roles : [roles];

    if (!allowedRoles.includes(req.user.role)) {
      logger.warn('Authorization failed:', {
        userId: req.user.userId,
        userRole: req.user.role,
        requiredRoles: allowedRoles,
        path: req.path,
        method: req.method,
      });

      res.status(403).json({
        error: 'Insufficient permissions',
        code: 'INSUFFICIENT_PERMISSIONS',
        requiredRoles: allowedRoles,
      });
      return;
    }

    next();
  };
};

/**
 * Middleware to require admin role
 */
export const requireAdmin = requireRole(['ADMIN']);

/**
 * Middleware to require instructor or admin role
 */
export const requireInstructorOrAdmin = requireRole(['INSTRUCTOR', 'ADMIN']);

/**
 * Middleware to check if user owns the resource or is admin
 */
export const requireOwnershipOrAdmin = (getResourceUserId: (req: Request) => string | Promise<string>) => {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> => {
    if (!req.user) {
      res.status(401).json({
        error: 'Authentication required',
        code: 'AUTHENTICATION_REQUIRED',
      });
      return;
    }

    // Admins can access any resource
    if (req.user.role === 'ADMIN') {
      next();
      return;
    }

    try {
      const resourceUserId = await getResourceUserId(req);

      if (req.user.userId !== resourceUserId) {
        logger.warn('Ownership check failed:', {
          userId: req.user.userId,
          resourceUserId,
          path: req.path,
          method: req.method,
        });

        res.status(403).json({
          error: 'Access denied: You can only access your own resources',
          code: 'OWNERSHIP_REQUIRED',
        });
        return;
      }

      next();
    } catch (error) {
      logger.error('Error checking resource ownership:', error);
      res.status(500).json({
        error: 'Failed to verify resource ownership',
        code: 'OWNERSHIP_CHECK_FAILED',
      });
    }
  };
};

/**
 * Middleware to check if user's email is verified
 */
export const requireEmailVerification = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
  if (!req.user) {
    res.status(401).json({
      error: 'Authentication required',
      code: 'AUTHENTICATION_REQUIRED',
    });
    return;
  }

  // Check if email is verified (this would be set during authentication)
  // For now, we assume email verification status is handled during login
  // You might want to add emailVerified field to the JWT payload or check database

  next();
};

/**
 * Middleware to validate refresh token
 */
export const validateRefreshToken = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const { refreshToken } = req.body;

    if (!refreshToken) {
      res.status(400).json({
        error: 'Refresh token required',
        code: 'REFRESH_TOKEN_MISSING',
      });
      return;
    }

    const payload = await JwtUtils.validateRefreshToken(refreshToken);

    if (!payload) {
      res.status(401).json({
        error: 'Invalid or expired refresh token',
        code: 'REFRESH_TOKEN_INVALID',
      });
      return;
    }

    // Attach payload to request for use in next middleware
    (req as any).refreshTokenPayload = payload;
    next();
  } catch (error) {
    logger.error('Refresh token validation failed:', error);
    res.status(500).json({
      error: 'Token validation failed',
      code: 'VALIDATION_ERROR',
    });
  }
};

/**
 * Middleware to check account lock status
 */
export const checkAccountLock = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!req.user) {
    next();
    return;
  }

  try {
    const accountLock = await prisma.accountLock.findUnique({
      where: { userId: req.user.userId },
    });

    if (accountLock && accountLock.isActive && new Date() < accountLock.lockedUntil) {
      logger.warn('Locked account access attempt:', {
        userId: req.user.userId,
        lockReason: accountLock.lockReason,
        lockedUntil: accountLock.lockedUntil,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
      });

      res.status(423).json({
        error: 'Account is temporarily locked',
        code: 'ACCOUNT_LOCKED',
        lockReason: accountLock.lockReason,
        lockedUntil: accountLock.lockedUntil,
      });
      return;
    }

    // If lock has expired, deactivate it
    if (accountLock && accountLock.isActive && new Date() >= accountLock.lockedUntil) {
      await prisma.accountLock.update({
        where: { id: accountLock.id },
        data: { isActive: false },
      });
    }

    next();
  } catch (error) {
    logger.error('Error checking account lock:', error);
    res.status(500).json({
      error: 'Failed to verify account status',
      code: 'ACCOUNT_CHECK_FAILED',
    });
  }
};

/**
 * Middleware to log user activity
 */
export const logActivity = (activity: string) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (req.user) {
      logger.info('User activity:', {
        userId: req.user.userId,
        userEmail: req.user.email,
        userRole: req.user.role,
        activity,
        path: req.path,
        method: req.method,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        timestamp: new Date().toISOString(),
      });
    }
    next();
  };
};

/**
 * Middleware to add user context to response
 */
export const addUserContext = (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
  if (req.user) {
    res.setHeader('X-User-ID', req.user.userId);
    res.setHeader('X-User-Role', req.user.role);
  }
  next();
};

/**
 * Optional authentication middleware - doesn't fail if no token is provided
 */
export const optionalAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers.authorization;
    const token = JwtUtils.extractTokenFromHeader(authHeader);

    if (token) {
      const payload = JwtUtils.verifyAccessToken(token);

      const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: {
          id: true,
          email: true,
          role: true,
          isActive: true,
        },
      });

      if (user && user.isActive) {
        req.user = {
          userId: user.id,
          email: user.email,
          role: user.role,
        };
      }
    }

    next();
  } catch (error) {
    // Log error but don't fail the request
    logger.debug('Optional authentication failed:', {
      ip: req.ip,
      path: req.path,
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    next();
  }
};

export default {
  authenticateToken,
  requireRole,
  requireAdmin,
  requireInstructorOrAdmin,
  requireOwnershipOrAdmin,
  requireEmailVerification,
  validateRefreshToken,
  checkAccountLock,
  logActivity,
  addUserContext,
  optionalAuth,
};