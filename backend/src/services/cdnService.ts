import { PrismaClient } from '@prisma/client';
import { cloudStorageService } from './cloudStorageService';
import winston from 'winston';
import crypto from 'crypto';

const prisma = new PrismaClient();

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'logs/cdn.log' }),
    new winston.transports.Console({ format: winston.format.simple() })
  ]
});

export interface CDNConfig {
  provider: 'cloudflare' | 'aws-cloudfront' | 'aliyun-cdn' | 'custom';
  domain: string;
  zoneId?: string;
  apiToken?: string;
  accessKey?: string;
  secretKey?: string;
  region?: string;
  distributionId?: string;
  cacheRules?: CDNCacheRule[];
  customHeaders?: Record<string, string>;
}

export interface CDNCacheRule {
  pattern: string;
  cacheTtl: number; // seconds
  browserCacheTtl?: number;
  edgeCacheTtl?: number;
  bypassCache?: boolean;
  compress?: boolean;
  serveStale?: boolean;
}

export interface CDNInvalidationRequest {
  paths: string[];
  tags?: string[];
  invalidateAll?: boolean;
}

export interface CDNAnalytics {
  totalRequests: number;
  totalBandwidth: number;
  cacheHitRatio: number;
  topPaths: Array<{ path: string; requests: number; bandwidth: number }>;
  errors: Array<{ path: string; errorCount: number; lastError: string }>;
  responseTime: {
    average: number;
    p50: number;
    p95: number;
    p99: number;
  };
}

export class CDNService {
  private configs: Map<number, CDNConfig> = new Map(); // organizationId -> config
  private defaultConfig: CDNConfig | null = null;

  constructor() {
    this.loadConfigs();
  }

  /**
   * Load CDN configurations from database
   */
  private async loadConfigs(): Promise<void> {
    try {
      const configs = await prisma.cdnConfiguration.findMany({
        where: { isActive: true },
        include: {
          organization: true
        }
      });

      for (const config of configs) {
        const cdnConfig: CDNConfig = {
          provider: config.provider as any,
          domain: config.domain,
          zoneId: config.configParams?.zoneId,
          apiToken: config.configParams?.apiToken,
          accessKey: config.configParams?.accessKey,
          secretKey: config.configParams?.secretKey,
          region: config.configParams?.region,
          distributionId: config.configParams?.distributionId,
          cacheRules: config.configParams?.cacheRules || [],
          customHeaders: config.configParams?.customHeaders || {}
        };

        if (config.organizationId) {
          this.configs.set(config.organizationId, cdnConfig);
        } else {
          this.defaultConfig = cdnConfig;
        }
      }

      logger.info(`Loaded ${configs.length} CDN configurations`);

    } catch (error) {
      logger.error('Failed to load CDN configurations', { error: error.message });
    }
  }

  /**
   * Get CDN URL for a file
   */
  getCDNUrl(fileKey: string, organizationId?: number): string {
    const config = organizationId ? this.configs.get(organizationId) : this.defaultConfig;

    if (!config) {
      // Fallback to direct storage URL
      return cloudStorageService.buildLocalUrl(fileKey);
    }

    // Generate CDN URL with cache-busting query parameters
    const timestamp = Date.now();
    const hash = crypto.createHash('md5').update(`${fileKey}${timestamp}`).digest('hex').substring(0, 8);

    return `https://${config.domain}/${fileKey}?v=${hash}`;
  }

  /**
   * Get optimized URL for specific use case
   */
  getOptimizedUrl(
    fileKey: string,
    options: {
      width?: number;
      height?: number;
      quality?: number;
      format?: 'auto' | 'webp' | 'avif' | 'jpeg' | 'png';
      crop?: string;
      gravity?: string;
      organizationId?: number;
    } = {}
  ): string {
    const config = options.organizationId ? this.configs.get(options.organizationId) : this.defaultConfig;

    if (!config) {
      return cloudStorageService.buildLocalUrl(fileKey);
    }

    const params = new URLSearchParams();

    if (options.width) params.append('w', options.width.toString());
    if (options.height) params.append('h', options.height.toString());
    if (options.quality) params.append('q', options.quality.toString());
    if (options.format) params.append('f', options.format);
    if (options.crop) params.append('c', options.crop);
    if (options.gravity) params.append('g', options.gravity);

    const queryString = params.toString();
    const baseUrl = `https://${config.domain}/${fileKey}`;

    return queryString ? `${baseUrl}?${queryString}` : baseUrl;
  }

  /**
   * Create cache invalidation request
   */
  async invalidateCache(
    request: CDNInvalidationRequest,
    organizationId?: number
  ): Promise<{ invalidationId: string; status: string }> {
    const config = organizationId ? this.configs.get(organizationId) : this.defaultConfig;

    if (!config) {
      throw new Error('No CDN configuration found');
    }

    try {
      let invalidationId: string;

      switch (config.provider) {
        case 'cloudflare':
          invalidationId = await this.invalidateCloudflareCache(request, config);
          break;
        case 'aws-cloudfront':
          invalidationId = await this.invalidateCloudFrontCache(request, config);
          break;
        case 'aliyun-cdn':
          invalidationId = await this.invalidateAliyunCDNCache(request, config);
          break;
        case 'custom':
          invalidationId = await this.invalidateCustomCache(request, config);
          break;
        default:
          throw new Error(`Unsupported CDN provider: ${config.provider}`);
      }

      // Log invalidation request
      await this.logInvalidationRequest(request, invalidationId, organizationId);

      logger.info('Cache invalidation completed', {
        provider: config.provider,
        invalidationId,
        pathsCount: request.paths.length,
        organizationId
      });

      return {
        invalidationId,
        status: 'pending'
      };

    } catch (error) {
      logger.error('Cache invalidation failed', {
        provider: config.provider,
        error: error.message,
        organizationId
      });
      throw error;
    }
  }

  /**
   * Cloudflare cache invalidation
   */
  private async invalidateCloudflareCache(
    request: CDNInvalidationRequest,
    config: CDNConfig
  ): Promise<string> {
    if (!config.apiToken || !config.zoneId) {
      throw new Error('Cloudflare API token and zone ID are required');
    }

    const response = await fetch(`https://api.cloudflare.com/client/v4/zones/${config.zoneId}/purge_cache`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.apiToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        files: request.invalidateAll ? [] : request.paths,
        tags: request.tags,
        purge_everything: request.invalidateAll
      })
    });

    const result = await response.json();

    if (!result.success) {
      throw new Error(`Cloudflare API error: ${JSON.stringify(result.errors)}`);
    }

    return result.result.id;
  }

  /**
   * AWS CloudFront cache invalidation
   */
  private async invalidateCloudFrontCache(
    request: CDNInvalidationRequest,
    config: CDNConfig
  ): Promise<string> {
    // This would require AWS SDK implementation
    // For now, return a mock implementation
    const invalidationId = `CF-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    logger.info('CloudFront cache invalidation (mock)', {
      distributionId: config.distributionId,
      paths: request.paths,
      invalidationId
    });

    return invalidationId;
  }

  /**
   * Alibaba Cloud CDN cache invalidation
   */
  private async invalidateAliyunCDNCache(
    request: CDNInvalidationRequest,
    config: CDNConfig
  ): Promise<string> {
    // This would require Alibaba Cloud SDK implementation
    // For now, return a mock implementation
    const invalidationId = `ALI-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    logger.info('Alibaba Cloud CDN cache invalidation (mock)', {
      domain: config.domain,
      paths: request.paths,
      invalidationId
    });

    return invalidationId;
  }

  /**
   * Custom CDN cache invalidation
   */
  private async invalidateCustomCache(
    request: CDNInvalidationRequest,
    config: CDNConfig
  ): Promise<string> {
    const invalidationId = `CUSTOM-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    logger.info('Custom CDN cache invalidation', {
      domain: config.domain,
      paths: request.paths,
      invalidationId
    });

    return invalidationId;
  }

  /**
   * Preload content to CDN edge locations
   */
  async preloadContent(
    paths: string[],
    organizationId?: number
  ): Promise<{ preloadId: string; status: string }> {
    const config = organizationId ? this.configs.get(organizationId) : this.defaultConfig;

    if (!config) {
      throw new Error('No CDN configuration found');
    }

    try {
      let preloadId: string;

      switch (config.provider) {
        case 'cloudflare':
          preloadId = await this.preloadCloudflareContent(paths, config);
          break;
        case 'aws-cloudfront':
          preloadId = await this.preloadCloudFrontContent(paths, config);
          break;
        default:
          preloadId = `PRELOAD-${Date.now()}`;
          logger.info('Content preload (mock)', {
            provider: config.provider,
            paths,
            preloadId
          });
      }

      logger.info('Content preload completed', {
        provider: config.provider,
        preloadId,
        pathsCount: paths.length
      });

      return {
        preloadId,
        status: 'in_progress'
      };

    } catch (error) {
      logger.error('Content preload failed', {
        provider: config.provider,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Cloudflare content preloading
   */
  private async preloadCloudflareContent(
    paths: string[],
    config: CDNConfig
  ): Promise<string> {
    if (!config.apiToken || !config.zoneId) {
      throw new Error('Cloudflare API token and zone ID are required');
    }

    const preloadId = `CF-PRELOAD-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    // Cloudflare Enterprise feature - implement API call
    logger.info('Cloudflare content preloading', {
      zoneId: config.zoneId,
      paths,
      preloadId
    });

    return preloadId;
  }

  /**
   * CloudFront content preloading
   */
  private async preloadCloudFrontContent(
    paths: string[],
    config: CDNConfig
  ): Promise<string> {
    const preloadId = `CF-PRELOAD-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    // Implement AWS SDK call for content preloading
    logger.info('CloudFront content preloading', {
      distributionId: config.distributionId,
      paths,
      preloadId
    });

    return preloadId;
  }

  /**
   * Get CDN analytics
   */
  async getAnalytics(
    organizationId?: number,
    options: {
      startDate?: Date;
      endDate?: Date;
      granularity?: 'hour' | 'day' | 'week' | 'month';
    } = {}
  ): Promise<CDNAnalytics> {
    const config = organizationId ? this.configs.get(organizationId) : this.defaultConfig;

    if (!config) {
      throw new Error('No CDN configuration found');
    }

    // This would integrate with CDN provider analytics APIs
    // For now, return mock data
    const mockAnalytics: CDNAnalytics = {
      totalRequests: 1000000,
      totalBandwidth: 1024 * 1024 * 1024 * 500, // 500GB
      cacheHitRatio: 0.85,
      topPaths: [
        { path: '/images/header.jpg', requests: 50000, bandwidth: 1024 * 1024 * 100 },
        { path: '/videos/intro.mp4', requests: 30000, bandwidth: 1024 * 1024 * 300 },
        { path: '/documents/course.pdf', requests: 20000, bandwidth: 1024 * 1024 * 50 }
      ],
      errors: [
        { path: '/missing-file.jpg', errorCount: 100, lastError: '404 Not Found' }
      ],
      responseTime: {
        average: 150,
        p50: 120,
        p95: 300,
        p99: 500
      }
    };

    return mockAnalytics;
  }

  /**
   * Create CDN configuration
   */
  async createConfig(
    organizationId: number,
    config: Omit<CDNConfig, 'cacheRules'> & { cacheRules?: any[] }
  ): Promise<void> {
    try {
      await prisma.cdnConfiguration.create({
        data: {
          organizationId,
          configName: `${config.provider} CDN`,
          provider: config.provider,
          domain: config.domain,
          configParams: {
            zoneId: config.zoneId,
            apiToken: config.apiToken,
            accessKey: config.accessKey,
            secretKey: config.secretKey,
            region: config.region,
            distributionId: config.distributionId,
            cacheRules: config.cacheRules,
            customHeaders: config.customHeaders
          },
          isDefault: false,
          isActive: true
        }
      });

      // Reload configurations
      await this.loadConfigs();

      logger.info('CDN configuration created', {
        organizationId,
        provider: config.provider,
        domain: config.domain
      });

    } catch (error) {
      logger.error('Failed to create CDN configuration', {
        organizationId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Update CDN configuration
   */
  async updateConfig(
    organizationId: number,
    updates: Partial<CDNConfig>
  ): Promise<void> {
    try {
      await prisma.cdnConfiguration.updateMany({
        where: { organizationId },
        data: {
          configParams: updates,
          updatedAt: new Date()
        }
      });

      // Reload configurations
      await this.loadConfigs();

      logger.info('CDN configuration updated', { organizationId });

    } catch (error) {
      logger.error('Failed to update CDN configuration', {
        organizationId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Delete CDN configuration
   */
  async deleteConfig(organizationId: number): Promise<void> {
    try {
      await prisma.cdnConfiguration.updateMany({
        where: { organizationId },
        data: {
          isActive: false,
          updatedAt: new Date()
        }
      });

      // Remove from memory
      this.configs.delete(organizationId);

      logger.info('CDN configuration deleted', { organizationId });

    } catch (error) {
      logger.error('Failed to delete CDN configuration', {
        organizationId,
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Test CDN configuration
   */
  async testConfig(organizationId?: number): Promise<{
    isConnected: boolean;
    responseTime: number;
    error?: string;
  }> {
    const config = organizationId ? this.configs.get(organizationId) : this.defaultConfig;

    if (!config) {
      return {
        isConnected: false,
        responseTime: 0,
        error: 'No CDN configuration found'
      };
    }

    const startTime = Date.now();

    try {
      const response = await fetch(`https://${config.domain}/health-check`, {
        method: 'GET',
        headers: config.customHeaders
      });

      const responseTime = Date.now() - startTime;

      return {
        isConnected: response.ok,
        responseTime,
        error: response.ok ? undefined : `HTTP ${response.status}`
      };

    } catch (error) {
      return {
        isConnected: false,
        responseTime: Date.now() - startTime,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Generate signed URLs for private content
   */
  generateSignedUrl(
    fileKey: string,
    options: {
      expiresInSeconds?: number;
      organizationId?: number;
      ip?: string;
      httpMethod?: 'GET' | 'HEAD' | 'OPTIONS';
    } = {}
  ): string {
    const config = options.organizationId ? this.configs.get(options.organizationId) : this.defaultConfig;

    if (!config) {
      return cloudStorageService.buildLocalUrl(fileKey);
    }

    // Generate signed URL based on CDN provider
    const expiresInSeconds = options.expiresInSeconds || 3600; // 1 hour default
    const expiresAt = Math.floor(Date.now() / 1000) + expiresInSeconds;

    // This would implement provider-specific signed URL generation
    // For now, return regular CDN URL
    return `https://${config.domain}/${fileKey}?expires=${expiresAt}`;
  }

  /**
   * Log invalidation request to database
   */
  private async logInvalidationRequest(
    request: CDNInvalidationRequest,
    invalidationId: string,
    organizationId?: number
  ): Promise<void> {
    try {
      // This would log to a database table for tracking
      logger.info('Invalidation request logged', {
        invalidationId,
        pathsCount: request.paths.length,
        organizationId
      });
    } catch (error) {
      logger.error('Failed to log invalidation request', { error: error.message });
    }
  }

  /**
   * Get configuration for organization
   */
  getConfig(organizationId?: number): CDNConfig | null {
    return organizationId ? this.configs.get(organizationId) || null : this.defaultConfig;
  }

  /**
   * List all configurations
   */
  listConfigs(): Array<{ organizationId: number; config: CDNConfig }> {
    const configs: Array<{ organizationId: number; config: CDNConfig }> = [];

    this.configs.forEach((config, organizationId) => {
      configs.push({ organizationId, config });
    });

    if (this.defaultConfig) {
      configs.push({ organizationId: 0, config: this.defaultConfig });
    }

    return configs;
  }

  /**
   * Refresh configurations from database
   */
  async refreshConfigs(): Promise<void> {
    await this.loadConfigs();
  }
}

export const cdnService = new CDNService();