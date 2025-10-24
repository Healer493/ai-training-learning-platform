import { Request, Response, NextFunction } from 'express';
import { PrismaClient, UserRole } from '@prisma/client';
import { ApiResponse } from '../utils/response';

const prisma = new PrismaClient();

export interface Permission {
  resource: string;
  action: string;
  conditions?: string[];
}

export interface RolePermissions {
  [key: string]: Permission[];
}

// 权限定义
const PERMISSIONS: RolePermissions = {
  ADMIN: [
    // 用户管理权限
    { resource: 'users', action: 'read' },
    { resource: 'users', action: 'create' },
    { resource: 'users', action: 'update' },
    { resource: 'users', action: 'delete' },

    // 课程管理权限
    { resource: 'courses', action: 'read' },
    { resource: 'courses', action: 'create' },
    { resource: 'courses', action: 'update' },
    { resource: 'courses', action: 'delete' },

    // 数据分析权限
    { resource: 'analytics', action: 'read' },
    { resource: 'analytics', action: 'export' },
    { resource: 'analytics', action: 'share' },

    // 报表权限
    { resource: 'reports', action: 'read' },
    { resource: 'reports', action: 'create' },
    { resource: 'reports', action: 'update' },
    { resource: 'reports', action: 'delete' },
    { resource: 'reports', action: 'schedule' },

    // 系统管理权限
    { resource: 'system', action: 'read' },
    { resource: 'system', action: 'update' },
    { resource: 'system', action: 'configure' },

    // 财务权限
    { resource: 'financial', action: 'read' },
    { resource: 'financial', action: 'export' },

    // AI助手管理权限
    { resource: 'ai', action: 'read' },
    { resource: 'ai', action: 'configure' },
    { resource: 'ai', action: 'export' }
  ],

  INSTRUCTOR: [
    // 用户管理权限（受限）
    { resource: 'users', action: 'read', conditions: ['own_courses'] },

    // 课程管理权限
    { resource: 'courses', action: 'read', conditions: ['own_courses'] },
    { resource: 'courses', action: 'create' },
    { resource: 'courses', action: 'update', conditions: ['own_courses'] },
    { resource: 'courses', action: 'delete', conditions: ['own_courses'] },

    // 数据分析权限（受限）
    { resource: 'analytics', action: 'read', conditions: ['own_courses'] },
    { resource: 'analytics', action: 'export', conditions: ['own_courses'] },
    { resource: 'analytics', action: 'share', conditions: ['own_courses'] },

    // 报表权限（受限）
    { resource: 'reports', action: 'read', conditions: ['own_courses'] },
    { resource: 'reports', action: 'create', conditions: ['own_courses'] },
    { resource: 'reports', action: 'update', conditions: ['own_reports'] },
    { resource: 'reports', action: 'delete', conditions: ['own_reports'] },

    // AI助手权限
    { resource: 'ai', action: 'read', conditions: ['own_courses'] },
    { resource: 'ai', action: 'export', conditions: ['own_courses'] }
  ],

  STUDENT: [
    // 基本学习权限
    { resource: 'courses', action: 'read', conditions: ['enrolled'] },
    { resource: 'learning', action: 'read' },
    { resource: 'learning', action: 'update' },

    // AI助手权限
    { resource: 'ai', action: 'read' },
    { resource: 'ai', action: 'create' }, // 发起对话
    { resource: 'ai', action: 'export', conditions: ['own_data'] }
  ]
};

// 数据资源所有者检查函数
const resourceOwnerChecks = {
  own_courses: async (userId: string, resourceId: string): Promise<boolean> => {
    try {
      const course = await prisma.course.findFirst({
        where: {
          id: BigInt(resourceId),
          createdBy: BigInt(userId)
        }
      });
      return !!course;
    } catch {
      return false;
    }
  },

  own_reports: async (userId: string, resourceId: string): Promise<boolean> => {
    try {
      const report = await prisma.reportConfig.findFirst({
        where: {
          id: BigInt(resourceId),
          createdBy: BigInt(userId)
        }
      });
      return !!report;
    } catch {
      return false;
    }
  },

  own_data: async (userId: string, resourceId: string): Promise<boolean> => {
    // 检查数据是否属于当前用户
    return resourceId === userId;
  },

  enrolled: async (userId: string, resourceId: string): Promise<boolean> => {
    try {
      const enrollment = await prisma.courseEnrollment.findFirst({
        where: {
          userId: BigInt(userId),
          courseId: BigInt(resourceId)
        }
      });
      return !!enrollment;
    } catch {
      return false;
    }
  }
};

// 权限检查中间件
export const requirePermission = (resource: string, action: string) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user;
      if (!user) {
        return ApiResponse.unauthorized(res, 'Authentication required');
      }

      const userRole = user.role as UserRole;
      const userPermissions = PERMISSIONS[userRole] || [];

      // 检查用户是否有该权限
      const hasPermission = userPermissions.some(permission =>
        permission.resource === resource && permission.action === action
      );

      if (!hasPermission) {
        return ApiResponse.forbidden(res, 'Insufficient permissions');
      }

      // 获取权限详情
      const permission = userPermissions.find(p =>
        p.resource === resource && p.action === action
      );

      // 如果有条件限制，检查条件
      if (permission?.conditions && permission.conditions.length > 0) {
        const resourceId = req.params.id || req.params.courseId || req.params.reportId;

        if (resourceId) {
          for (const condition of permission.conditions) {
            const checkFunction = resourceOwnerChecks[condition as keyof typeof resourceOwnerChecks];
            if (checkFunction) {
              const isValid = await checkFunction(user.id, resourceId);
              if (!isValid) {
                return ApiResponse.forbidden(res, 'Access denied: resource ownership check failed');
              }
            }
          }
        }
      }

      // 添加权限信息到请求对象
      req.permissions = {
        role: userRole,
        permissions: userPermissions,
        currentPermission: permission
      };

      next();
    } catch (error) {
      console.error('Permission check error:', error);
      ApiResponse.internalError(res, 'Permission check failed');
    }
  };
};

// 多权限检查中间件（用户需要拥有其中任一权限）
export const requireAnyPermission = (permissions: Array<{ resource: string; action: string }>) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user;
      if (!user) {
        return ApiResponse.unauthorized(res, 'Authentication required');
      }

      const userRole = user.role as UserRole;
      const userPermissions = PERMISSIONS[userRole] || [];

      // 检查用户是否有任一权限
      const hasAnyPermission = permissions.some(({ resource, action }) =>
        userPermissions.some(permission =>
          permission.resource === resource && permission.action === action
        )
      );

      if (!hasAnyPermission) {
        return ApiResponse.forbidden(res, 'Insufficient permissions');
      }

      next();
    } catch (error) {
      console.error('Permission check error:', error);
      ApiResponse.internalError(res, 'Permission check failed');
    }
  };
};

// 数据访问权限过滤器
export const filterDataByPermissions = async (userId: string, userRole: UserRole, data: any[], resource: string): Promise<any[]> => {
  if (userRole === 'ADMIN') {
    return data; // 管理员可以看到所有数据
  }

  const userPermissions = PERMISSIONS[userRole] || [];

  // 根据资源类型和权限过滤数据
  switch (resource) {
    case 'courses':
      if (userRole === 'INSTRUCTOR') {
        // 讲师只能看到自己的课程
        return data.filter(course => course.createdBy === userId);
      } else if (userRole === 'STUDENT') {
        // 学生只能看到已注册的课程
        const enrolledCourseIds = await getEnrolledCourseIds(userId);
        return data.filter(course => enrolledCourseIds.includes(course.id));
      }
      break;

    case 'reports':
      if (userRole === 'INSTRUCTOR') {
        // 讲师只能看到自己的报表
        return data.filter(report => report.createdBy === userId);
      }
      break;

    case 'users':
      if (userRole === 'INSTRUCTOR') {
        // 讲师只能看到自己课程的学生
        const studentIds = await getStudentIdsFromInstructorCourses(userId);
        return data.filter(user => studentIds.includes(user.id));
      }
      break;

    case 'analytics':
      if (userRole === 'INSTRUCTOR') {
        // 讲师只能看到自己课程的分析数据
        const instructorCourseIds = await getInstructorCourseIds(userId);
        return data.filter(item =>
          !item.courseId || instructorCourseIds.includes(item.courseId)
        );
      } else if (userRole === 'STUDENT') {
        // 学生只能看到自己的学习数据
        return data.filter(item => item.userId === userId);
      }
      break;
  }

  return data;
};

// 辅助函数
async function getEnrolledCourseIds(userId: string): Promise<string[]> {
  try {
    const enrollments = await prisma.courseEnrollment.findMany({
      where: { userId: BigInt(userId) },
      select: { courseId: true }
    });
    return enrollments.map(e => e.courseId.toString());
  } catch {
    return [];
  }
}

async function getInstructorCourseIds(userId: string): Promise<string[]> {
  try {
    const courses = await prisma.course.findMany({
      where: { createdBy: BigInt(userId) },
      select: { id: true }
    });
    return courses.map(c => c.id.toString());
  } catch {
    return [];
  }
}

async function getStudentIdsFromInstructorCourses(userId: string): Promise<string[]> {
  try {
    const enrollments = await prisma.courseEnrollment.findMany({
      where: {
        course: {
          createdBy: BigInt(userId)
        }
      },
      select: { userId: true },
      distinct: ['userId']
    });
    return enrollments.map(e => e.userId.toString());
  } catch {
    return [];
  }
}

// 权限装饰器（用于路由定义）
export const permissions = {
  // 用户权限
  canReadUsers: () => requirePermission('users', 'read'),
  canCreateUsers: () => requirePermission('users', 'create'),
  canUpdateUsers: () => requirePermission('users', 'update'),
  canDeleteUsers: () => requirePermission('users', 'delete'),

  // 课程权限
  canReadCourses: () => requirePermission('courses', 'read'),
  canCreateCourses: () => requirePermission('courses', 'create'),
  canUpdateCourses: () => requirePermission('courses', 'update'),
  canDeleteCourses: () => requirePermission('courses', 'delete'),

  // 分析权限
  canReadAnalytics: () => requirePermission('analytics', 'read'),
  canExportAnalytics: () => requirePermission('analytics', 'export'),
  canShareAnalytics: () => requirePermission('analytics', 'share'),

  // 报表权限
  canReadReports: () => requirePermission('reports', 'read'),
  canCreateReports: () => requirePermission('reports', 'create'),
  canUpdateReports: () => requirePermission('reports', 'update'),
  canDeleteReports: () => requirePermission('reports', 'delete'),
  canScheduleReports: () => requirePermission('reports', 'schedule'),

  // 财务权限
  canReadFinancial: () => requirePermission('financial', 'read'),
  canExportFinancial: () => requirePermission('financial', 'export'),

  // AI权限
  canReadAI: () => requirePermission('ai', 'read'),
  canConfigureAI: () => requirePermission('ai', 'configure'),
  canExportAI: () => requirePermission('ai', 'export'),

  // 系统权限
  canReadSystem: () => requirePermission('system', 'read'),
  canUpdateSystem: () => requirePermission('system', 'update'),
  canConfigureSystem: () => requirePermission('system', 'configure'),

  // 学习权限
  canReadLearning: () => requirePermission('learning', 'read'),
  canUpdateLearning: () => requirePermission('learning', 'update')
};

// 扩展Request接口
declare global {
  namespace Express {
    interface Request {
      permissions?: {
        role: UserRole;
        permissions: Permission[];
        currentPermission?: Permission;
      };
    }
  }
}

export default {
  requirePermission,
  requireAnyPermission,
  filterDataByPermissions,
  permissions,
  PERMISSIONS
};