import { PrismaClient } from '@prisma/client';
import winston from 'winston';
import { EventEmitter } from 'events';

const prisma = new PrismaClient();

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'logs/storage-quota.log' }),
    new winston.transports.Console({ format: winston.format.simple() })
  ]
});

export interface QuotaConfig {
  userId?: number;
  organizationId?: number;
  quotaType: 'user' | 'organization';
  maxStorageSize: number; // bytes
  maxFileCount?: number;
  maxFileSize?: number; // bytes
  allowedFileTypes?: string[];
  blockedFileTypes?: string[];
  expiresAt?: Date;
  isActive: boolean;
}

export interface QuotaUsage {
  usedStorageSize: number;
  usedFileCount: number;
  availableStorageSize: number;
  availableFileCount: number;
  storageUsagePercentage: number;
  fileCountUsagePercentage: number;
  daysUntilExpiry?: number;
  isOverQuota: boolean;
  isNearQuota: boolean;
  warnings: string[];
}

export interface StorageAlert {
  id: string;
  type: 'quota_exceeded' | 'quota_warning' | 'quota_near_limit' | 'file_type_blocked' | 'quota_expired';
  severity: 'low' | 'medium' | 'high' | 'critical';
  userId?: number;
  organizationId?: number;
  message: string;
  metadata: Record<string, any>;
  createdAt: Date;
  isRead: boolean;
}

export interface StorageStatistics {
  totalUsers: number;
  totalOrganizations: number;
  totalStorageUsed: number;
  totalStorageAllocated: number;
  averageUsagePerUser: number;
  averageUsagePerOrganization: number;
  topUsersByUsage: Array<{
    userId: number;
    usedStorage: number;
    allocatedStorage: number;
    usagePercentage: number;
  }>;
  topOrganizationsByUsage: Array<{
    organizationId: number;
    usedStorage: number;
    allocatedStorage: number;
    usagePercentage: number;
  }>;
  fileTypeDistribution: Record<string, { count: number; size: number }>;
  storageGrowthTrend: Array<{
    date: string;
    totalUsage: number;
    newFiles: number;
    newUsers: number;
  }>;
}

export class StorageQuotaService extends EventEmitter {
  private quotaCache: Map<string, QuotaUsage> = new Map();
  private cacheTimeout = 5 * 60 * 1000; // 5 minutes

  constructor() {
    super();
    this.startMonitoringInterval();
  }

  /**
   * Create or update storage quota
   */
  async setQuota(config: QuotaConfig): Promise<void> {
    try {
      await prisma.storageQuota.upsert({
        where: {
          organizationId_userId_quotaType: {
            organizationId: config.organizationId || 0,
            userId: config.userId || 0,
            quotaType: config.quotaType
          }
        },
        update: {
          maxStorageSize: config.maxStorageSize,
          maxFileCount: config.maxFileCount,
          maxFileSize: config.maxFileSize,
          allowedFileTypes: config.allowedFileTypes,
          blockedFileTypes: config.blockedFileTypes,
          expiresAt: config.expiresAt,
          isActive: config.isActive,
          updatedAt: new Date()
        },
        create: {
          organizationId: config.organizationId || 0,
          userId: config.userId || 0,
          quotaType: config.quotaType,
          maxStorageSize: config.maxStorageSize,
          maxFileCount: config.maxFileCount || 1000,
          maxFileSize: config.maxFileSize || 1024 * 1024 * 1024, // 1GB default
          allowedFileTypes: config.allowedFileTypes || [],
          blockedFileTypes: config.blockedFileTypes || [],
          expiresAt: config.expiresAt,
          isActive: config.isActive,
          usedStorageSize: 0,
          usedFileCount: 0
        }
      });

      // Clear cache for affected quota
      const cacheKey = this.getCacheKey(config.userId, config.organizationId, config.quotaType);
      this.quotaCache.delete(cacheKey);

      logger.info('Storage quota updated', {
        userId: config.userId,
        organizationId: config.organizationId,
        quotaType: config.quotaType,
        maxStorageSize: config.maxStorageSize
      });

    } catch (error) {
      logger.error('Failed to set storage quota', {
        config,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Get storage quota usage
   */
  async getQuotaUsage(
    userId: number,
    organizationId?: number,
    quotaType: 'user' | 'organization' = 'user'
  ): Promise<QuotaUsage> {
    const cacheKey = this.getCacheKey(userId, organizationId, quotaType);

    // Check cache first
    const cached = this.quotaCache.get(cacheKey);
    if (cached && Date.now() - (cached as any).cachedAt < this.cacheTimeout) {
      return cached;
    }

    try {
      const quota = await prisma.storageQuota.findFirst({
        where: {
          userId: quotaType === 'user' ? userId : undefined,
          organizationId: quotaType === 'organization' ? organizationId : undefined,
          quotaType,
          isActive: true
        }
      });

      if (!quota) {
        // Create default quota if none exists
        const defaultQuota = await this.createDefaultQuota(userId, organizationId, quotaType);
        return this.calculateUsage(defaultQuota);
      }

      const usage = this.calculateUsage(quota);

      // Cache the result
      this.quotaCache.set(cacheKey, { ...usage, cachedAt: Date.now() });

      return usage;

    } catch (error) {
      logger.error('Failed to get quota usage', {
        userId,
        organizationId,
        quotaType,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Check if user can upload file
   */
  async canUploadFile(
    userId: number,
    fileSize: number,
    fileType: string,
    organizationId?: number
  ): Promise<{
    allowed: boolean;
    reason?: string;
    quotaUsage?: QuotaUsage;
  }> {
    try {
      // Check user quota
      const userQuotaUsage = await this.getQuotaUsage(userId, organizationId, 'user');

      if (!userQuotaUsage.isOverQuota && userQuotaUsage.availableStorageSize < fileSize) {
        return {
          allowed: false,
          reason: 'Insufficient storage space',
          quotaUsage: userQuotaUsage
        };
      }

      if (userQuotaUsage.maxFileCount && userQuotaUsage.usedFileCount >= userQuotaUsage.maxFileCount) {
        return {
          allowed: false,
          reason: 'File count limit exceeded',
          quotaUsage: userQuotaUsage
        };
      }

      // Check organization quota if applicable
      if (organizationId) {
        const orgQuotaUsage = await this.getQuotaUsage(0, organizationId, 'organization');

        if (!orgQuotaUsage.isOverQuota && orgQuotaUsage.availableStorageSize < fileSize) {
          return {
            allowed: false,
            reason: 'Organization storage quota exceeded',
            quotaUsage: orgQuotaUsage
          };
        }
      }

      // Check file type restrictions
      const quota = await prisma.storageQuota.findFirst({
        where: {
          userId,
          organizationId,
          quotaType: 'user',
          isActive: true
        }
      });

      if (quota) {
        const fileExtension = fileType.split('.').pop()?.toLowerCase();

        if (quota.allowedFileTypes && quota.allowedFileTypes.length > 0) {
          if (!quota.allowedFileTypes.includes(fileType) && !quota.allowedFileTypes.includes(fileExtension || '')) {
            return {
              allowed: false,
              reason: `File type not allowed. Allowed types: ${quota.allowedFileTypes.join(', ')}`
            };
          }
        }

        if (quota.blockedFileTypes && quota.blockedFileTypes.length > 0) {
          if (quota.blockedFileTypes.includes(fileType) || quota.blockedFileTypes.includes(fileExtension || '')) {
            return {
              allowed: false,
              reason: `File type blocked: ${fileType}`
            };
          }
        }

        if (quota.maxFileSize && fileSize > quota.maxFileSize) {
          return {
            allowed: false,
            reason: `File size exceeds maximum limit of ${this.formatBytes(quota.maxFileSize)}`
          };
        }
      }

      return { allowed: true };

    } catch (error) {
      logger.error('Failed to check upload permissions', {
        userId,
        fileSize,
        fileType,
        error: error.message
      });
      return {
        allowed: false,
        reason: 'Failed to verify upload permissions'
      };
    }
  }

  /**
   * Update usage after file upload/deletion
   */
  async updateUsage(
    userId: number,
    organizationId: number | undefined,
    fileSizeChange: number,
    fileCountChange: number,
    operation: 'upload' | 'delete'
  ): Promise<void> {
    try {
      // Update user quota
      await this.updateQuotaUsage(userId, undefined, 'user', fileSizeChange, fileCountChange);

      // Update organization quota if applicable
      if (organizationId) {
        await this.updateQuotaUsage(0, organizationId, 'organization', fileSizeChange, fileCountChange);
      }

      // Clear cache
      this.quotaCache.delete(this.getCacheKey(userId, undefined, 'user'));
      if (organizationId) {
        this.quotaCache.delete(this.getCacheKey(0, organizationId, 'organization'));
      }

      // Check for quota warnings
      await this.checkQuotaWarnings(userId, organizationId);

      logger.info('Storage usage updated', {
        userId,
        organizationId,
        fileSizeChange,
        fileCountChange,
        operation
      });

    } catch (error) {
      logger.error('Failed to update storage usage', {
        userId,
        organizationId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Get storage statistics
   */
  async getStatistics(
    organizationId?: number,
    dateFrom?: Date,
    dateTo?: Date
  ): Promise<StorageStatistics> {
    try {
      const whereClause: any = {};
      if (organizationId) whereClause.organizationId = organizationId;

      // Get user and organization counts
      const [userCount, orgCount] = await Promise.all([
        prisma.user.count({ where: organizationId ? { organizationId } : {} }),
        prisma.organization.count({ where: organizationId ? { id: organizationId } : {} })
      ]);

      // Get quota allocations
      const quotas = await prisma.storageQuota.findMany({
        where: {
          ...whereClause,
          isActive: true
        }
      });

      const totalAllocated = quotas.reduce((sum, quota) => sum + quota.maxStorageSize, 0);
      const totalUsed = quotas.reduce((sum, quota) => sum + quota.usedStorageSize, 0);

      // Get top users by usage
      const topUsers = await this.getTopUsersByUsage(organizationId);
      const topOrganizations = await this.getTopOrganizationsByUsage();

      // Get file type distribution
      const fileTypeDistribution = await this.getFileTypeDistribution(organizationId);

      // Get storage growth trend
      const growthTrend = await this.getStorageGrowthTrend(organizationId, dateFrom, dateTo);

      return {
        totalUsers: userCount,
        totalOrganizations: orgCount,
        totalStorageUsed: totalUsed,
        totalStorageAllocated: totalAllocated,
        averageUsagePerUser: userCount > 0 ? totalUsed / userCount : 0,
        averageUsagePerOrganization: orgCount > 0 ? totalUsed / orgCount : 0,
        topUsersByUsage: topUsers,
        topOrganizationsByUsage: topOrganizations,
        fileTypeDistribution,
        storageGrowthTrend: growthTrend
      };

    } catch (error) {
      logger.error('Failed to get storage statistics', {
        organizationId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Get storage alerts
   */
  async getAlerts(
    userId?: number,
    organizationId?: number,
    unreadOnly: boolean = false
  ): Promise<StorageAlert[]> {
    // This would query a storage alerts table
    // For now, return mock data
    const mockAlerts: StorageAlert[] = [
      {
        id: '1',
        type: 'quota_warning',
        severity: 'medium',
        userId,
        organizationId,
        message: 'Storage usage is at 80% of quota',
        metadata: { usagePercentage: 80 },
        createdAt: new Date(),
        isRead: false
      }
    ];

    return unreadOnly ? mockAlerts.filter(alert => !alert.isRead) : mockAlerts;
  }

  /**
   * Create storage alert
   */
  async createAlert(alert: Omit<StorageAlert, 'id' | 'createdAt' | 'isRead'>): Promise<void> {
    const storageAlert: StorageAlert = {
      ...alert,
      id: `alert-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      createdAt: new Date(),
      isRead: false
    };

    // This would save to database
    logger.warn('Storage alert created', storageAlert);

    // Emit event for real-time notifications
    this.emit('storageAlert', storageAlert);
  }

  /**
   * Private helper methods
   */
  private getCacheKey(userId?: number, organizationId?: number, quotaType?: string): string {
    return `${userId || 0}-${organizationId || 0}-${quotaType || 'user'}`;
  }

  private async createDefaultQuota(
    userId: number,
    organizationId?: number,
    quotaType: 'user' | 'organization' = 'user'
  ): Promise<any> {
    const defaultStorage = quotaType === 'organization' ? 10 * 1024 * 1024 * 1024 : 1024 * 1024 * 1024; // 10GB for org, 1GB for user

    return await prisma.storageQuota.create({
      data: {
        userId: quotaType === 'user' ? userId : undefined,
        organizationId: quotaType === 'organization' ? organizationId : undefined,
        quotaType,
        maxStorageSize: defaultStorage,
        maxFileCount: quotaType === 'organization' ? 10000 : 1000,
        maxFileSize: 1024 * 1024 * 1024, // 1GB
        usedStorageSize: 0,
        usedFileCount: 0,
        isActive: true
      }
    });
  }

  private calculateUsage(quota: any): QuotaUsage {
    const usedStorageSize = quota.usedStorageSize || 0;
    const usedFileCount = quota.usedFileCount || 0;
    const maxStorageSize = quota.maxStorageSize;
    const maxFileCount = quota.maxFileCount || 1000;

    const availableStorageSize = Math.max(0, maxStorageSize - usedStorageSize);
    const availableFileCount = Math.max(0, maxFileCount - usedFileCount);

    const storageUsagePercentage = maxStorageSize > 0 ? (usedStorageSize / maxStorageSize) * 100 : 0;
    const fileCountUsagePercentage = maxFileCount > 0 ? (usedFileCount / maxFileCount) * 100 : 0;

    const warnings: string[] = [];
    const isOverQuota = storageUsagePercentage >= 100;
    const isNearQuota = storageUsagePercentage >= 80;

    if (isOverQuota) {
      warnings.push('Storage quota exceeded');
    }
    if (isNearQuota) {
      warnings.push('Storage quota nearly full');
    }
    if (quota.expiresAt && quota.expiresAt < new Date()) {
      warnings.push('Storage quota has expired');
    }

    let daysUntilExpiry;
    if (quota.expiresAt) {
      const now = new Date();
      daysUntilExpiry = Math.ceil((quota.expiresAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
      if (daysUntilExpiry <= 7 && daysUntilExpiry > 0) {
        warnings.push(`Quota expires in ${daysUntilExpiry} days`);
      }
    }

    return {
      usedStorageSize,
      usedFileCount,
      availableStorageSize,
      availableFileCount,
      storageUsagePercentage,
      fileCountUsagePercentage,
      daysUntilExpiry,
      isOverQuota,
      isNearQuota,
      warnings
    };
  }

  private async updateQuotaUsage(
    userId: number,
    organizationId: number | undefined,
    quotaType: 'user' | 'organization',
    fileSizeChange: number,
    fileCountChange: number
  ): Promise<void> {
    await prisma.storageQuota.updateMany({
      where: {
        userId: quotaType === 'user' ? userId : undefined,
        organizationId: quotaType === 'organization' ? organizationId : undefined,
        quotaType,
        isActive: true
      },
      data: {
        usedStorageSize: {
          increment: fileSizeChange
        },
        usedFileCount: {
          increment: fileCountChange
        }
      }
    });
  }

  private async checkQuotaWarnings(userId: number, organizationId?: number): Promise<void> {
    try {
      const usage = await this.getQuotaUsage(userId, organizationId, 'user');

      // Check for quota warnings and create alerts
      if (usage.isOverQuota) {
        await this.createAlert({
          type: 'quota_exceeded',
          severity: 'critical',
          userId,
          organizationId,
          message: 'Storage quota exceeded',
          metadata: {
            usedStorage: usage.usedStorageSize,
            maxStorage: usage.usedStorageSize + usage.availableStorageSize,
            usagePercentage: usage.storageUsagePercentage
          }
        });
      } else if (usage.isNearQuota) {
        await this.createAlert({
          type: 'quota_warning',
          severity: 'medium',
          userId,
          organizationId,
          message: `Storage usage at ${Math.round(usage.storageUsagePercentage)}%`,
          metadata: {
            usedStorage: usage.usedStorageSize,
            maxStorage: usage.usedStorageSize + usage.availableStorageSize,
            usagePercentage: usage.storageUsagePercentage
          }
        });
      }
    } catch (error) {
      logger.error('Failed to check quota warnings', {
        userId,
        organizationId,
        error: error.message
      });
    }
  }

  private async getTopUsersByUsage(organizationId?: number): Promise<Array<{
    userId: number;
    usedStorage: number;
    allocatedStorage: number;
    usagePercentage: number;
  }>> {
    // This would query the database for top users
    return [];
  }

  private async getTopOrganizationsByUsage(): Promise<Array<{
    organizationId: number;
    usedStorage: number;
    allocatedStorage: number;
    usagePercentage: number;
  }>> {
    // This would query the database for top organizations
    return [];
  }

  private async getFileTypeDistribution(organizationId?: number): Promise<Record<string, { count: number; size: number }>> {
    // This would query the database for file type distribution
    return {};
  }

  private async getStorageGrowthTrend(
    organizationId?: number,
    dateFrom?: Date,
    dateTo?: Date
  ): Promise<Array<{ date: string; totalUsage: number; newFiles: number; newUsers: number }>> {
    // This would query the database for growth trends
    return [];
  }

  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  private startMonitoringInterval(): void {
    // Check quotas and send warnings every hour
    setInterval(async () => {
      try {
        // This would scan all quotas and send warnings
        logger.debug('Running quota monitoring check');
      } catch (error) {
        logger.error('Quota monitoring check failed', { error: error.message });
      }
    }, 60 * 60 * 1000); // Every hour
  }

  /**
   * Clean up expired quotas
   */
  async cleanupExpiredQuotas(): Promise<number> {
    try {
      const result = await prisma.storageQuota.updateMany({
        where: {
          expiresAt: {
            lt: new Date()
          },
          isActive: true
        },
        data: {
          isActive: false
        }
      });

      logger.info('Cleaned up expired quotas', { count: result.count });
      return result.count;

    } catch (error) {
      logger.error('Failed to cleanup expired quotas', { error: error.message });
      throw error;
    }
  }
}

export const storageQuotaService = new StorageQuotaService();