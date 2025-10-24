import { PrismaClient } from '@prisma/client';
import { format, subDays, startOfDay, endOfDay } from 'date-fns';
import * as ExcelJS from 'exceljs';
import * as PDFDocument from 'pdfkit';
import { AnalyticsService } from './analyticsService';

export interface ExportConfig {
  type: 'user_behavior' | 'course_performance' | 'learning_effectiveness' | 'ai_usage' | 'financial' | 'dashboard';
  format: 'excel' | 'csv' | 'json' | 'pdf';
  filters: {
    startDate?: Date;
    endDate?: Date;
    userId?: string;
    courseId?: string;
    roleId?: string;
    timeRange?: 'today' | 'week' | 'month' | 'quarter' | 'year';
    includeCharts?: boolean;
    includeRawData?: boolean;
    compression?: boolean;
  };
  options?: {
    fileName?: string;
    includeMetadata?: boolean;
    customFields?: string[];
    chartOptions?: {
      width?: number;
      height?: number;
      format?: 'png' | 'svg';
    };
  };
}

export interface ShareConfig {
  type: 'link' | 'email' | 'embed';
  recipients?: string[];
  permissions: {
    canDownload: boolean;
    canShare: boolean;
    expiresAt?: Date;
    password?: string;
  };
  message?: string;
}

export interface ExportResult {
  id: string;
  fileName: string;
  filePath: string;
  fileSize: number;
  format: string;
  downloadUrl: string;
  shareUrl?: string;
  expiresAt?: Date;
  createdAt: Date;
}

class ExportService {
  private prisma: PrismaClient;
  private analyticsService: AnalyticsService;

  constructor() {
    this.prisma = new PrismaClient();
    this.analyticsService = new AnalyticsService();
  }

  // 导出数据
  async exportData(config: ExportConfig, userId: string): Promise<ExportResult> {
    const exportId = `export_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const timestamp = format(new Date(), 'yyyyMMdd_HHmmss');
    const fileName = config.options?.fileName || `${config.type}_${timestamp}`;
    const filePath = `exports/${fileName}.${config.format}`;

    try {
      // 收集数据
      const data = await this.collectExportData(config);

      // 生成文件
      const buffer = await this.generateExportFile(config, data);

      // 保存文件
      const savedPath = await this.saveExportFile(filePath, buffer);

      // 计算文件大小
      const fileSize = buffer.length;

      // 生成下载链接
      const downloadUrl = `/api/exports/download/${exportId}`;

      // 保存导出记录
      await this.saveExportRecord({
        id: exportId,
        userId,
        config,
        fileName,
        filePath: savedPath,
        fileSize,
        format: config.format
      });

      return {
        id: exportId,
        fileName,
        filePath: savedPath,
        fileSize,
        format: config.format,
        downloadUrl,
        createdAt: new Date()
      };

    } catch (error) {
      console.error('Export failed:', error);
      throw new Error(`Export failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  // 收集导出数据
  private async collectExportData(config: ExportConfig): Promise<any> {
    const { filters } = config;
    const analyticsFilter = {
      startDate: filters.startDate,
      endDate: filters.endDate,
      userId: filters.userId,
      courseId: filters.courseId,
      roleId: filters.roleId,
      timeRange: filters.timeRange
    };

    const data: any = {
      metadata: {
        exportedAt: new Date(),
        exportType: config.type,
        format: config.format,
        filters,
        version: '1.0'
      }
    };

    switch (config.type) {
      case 'user_behavior':
        data.userBehavior = await this.analyticsService.getUserBehaviorMetrics(analyticsFilter);
        if (filters.includeRawData) {
          data.rawData = await this.getRawUserData(analyticsFilter);
        }
        break;

      case 'course_performance':
        data.coursePerformance = await this.analyticsService.getCoursePerformanceMetrics(analyticsFilter);
        if (filters.includeRawData) {
          data.rawData = await this.getRawCourseData(analyticsFilter);
        }
        break;

      case 'learning_effectiveness':
        data.learningEffectiveness = await this.analyticsService.getLearningEffectivenessMetrics(analyticsFilter);
        if (filters.includeRawData) {
          data.rawData = await this.getRawLearningData(analyticsFilter);
        }
        break;

      case 'ai_usage':
        data.aiUsage = await this.analyticsService.getAIUsageMetrics(analyticsFilter);
        if (filters.includeRawData) {
          data.rawData = await this.getRawAIData(analyticsFilter);
        }
        break;

      case 'financial':
        data.financial = await this.analyticsService.getFinancialMetrics(analyticsFilter);
        if (filters.includeRawData) {
          data.rawData = await this.getRawFinancialData(analyticsFilter);
        }
        break;

      case 'dashboard':
        // 收集所有数据
        data.userBehavior = await this.analyticsService.getUserBehaviorMetrics(analyticsFilter);
        data.coursePerformance = await this.analyticsService.getCoursePerformanceMetrics(analyticsFilter);
        data.learningEffectiveness = await this.analyticsService.getLearningEffectivenessMetrics(analyticsFilter);
        data.aiUsage = await this.analyticsService.getAIUsageMetrics(analyticsFilter);
        data.financial = await this.analyticsService.getFinancialMetrics(analyticsFilter);
        data.realtime = await this.analyticsService.getRealtimeMetrics();
        break;

      default:
        throw new Error(`Unsupported export type: ${config.type}`);
    }

    return data;
  }

  // 生成导出文件
  private async generateExportFile(config: ExportConfig, data: any): Promise<Buffer> {
    switch (config.format) {
      case 'excel':
        return await this.generateExcelFile(config, data);
      case 'csv':
        return await this.generateCSVFile(config, data);
      case 'json':
        return await this.generateJSONFile(config, data);
      case 'pdf':
        return await this.generatePDFFile(config, data);
      default:
        throw new Error(`Unsupported format: ${config.format}`);
    }
  }

  // 生成 Excel 文件
  private async generateExcelFile(config: ExportConfig, data: any): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'AI Training Platform';
    workbook.created = new Date();
    workbook.modified = new Date();

    // 添加元数据工作表
    if (config.options?.includeMetadata !== false) {
      this.addMetadataSheet(workbook, data.metadata);
    }

    // 根据数据类型添加工作表
    if (data.userBehavior) {
      this.addUserBehaviorSheet(workbook, data.userBehavior, data.rawData);
    }

    if (data.coursePerformance) {
      this.addCoursePerformanceSheet(workbook, data.coursePerformance, data.rawData);
    }

    if (data.learningEffectiveness) {
      this.addLearningEffectivenessSheet(workbook, data.learningEffectiveness, data.rawData);
    }

    if (data.aiUsage) {
      this.addAIUsageSheet(workbook, data.aiUsage, data.rawData);
    }

    if (data.financial) {
      this.addFinancialSheet(workbook, data.financial, data.rawData);
    }

    if (data.realtime) {
      this.addRealtimeSheet(workbook, data.realtime);
    }

    const buffer = await workbook.xlsx.writeBuffer();
    return buffer as Buffer;
  }

  // 生成 CSV 文件
  private async generateCSVFile(config: ExportConfig, data: any): Promise<Buffer> {
    let csvContent = '';

    // 添加元数据
    if (config.options?.includeMetadata !== false) {
      csvContent += '# 元数据\n';
      csvContent += `导出时间,${format(data.metadata.exportedAt, 'yyyy-MM-dd HH:mm:ss')}\n`;
      csvContent += `导出类型,${data.metadata.exportType}\n`;
      csvContent += `数据范围,${this.getDateRangeDescription(data.metadata.filters)}\n\n`;
    }

    // 根据数据类型添加内容
    if (data.userBehavior) {
      csvContent += '# 用户行为分析\n';
      csvContent += this.convertDataToCSV(data.userBehavior);
      csvContent += '\n\n';
    }

    if (data.coursePerformance) {
      csvContent += '# 课程表现分析\n';
      csvContent += this.convertDataToCSV(data.coursePerformance);
      csvContent += '\n\n';
    }

    if (data.learningEffectiveness) {
      csvContent += '# 学习效果分析\n';
      csvContent += this.convertDataToCSV(data.learningEffectiveness);
      csvContent += '\n\n';
    }

    if (data.aiUsage) {
      csvContent += '# AI使用统计\n';
      csvContent += this.convertDataToCSV(data.aiUsage);
      csvContent += '\n\n';
    }

    if (data.financial) {
      csvContent += '# 财务数据\n';
      csvContent += this.convertDataToCSV(data.financial);
      csvContent += '\n\n';
    }

    return Buffer.from(csvContent, 'utf-8');
  }

  // 生成 JSON 文件
  private async generateJSONFile(config: ExportConfig, data: any): Promise<Buffer> {
    const jsonString = JSON.stringify(data, null, 2);
    return Buffer.from(jsonString, 'utf-8');
  }

  // 生成 PDF 文件
  private async generatePDFFile(config: ExportConfig, data: any): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument();
        const chunks: Buffer[] = [];

        doc.on('data', (chunk) => chunks.push(chunk));
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);

        // 添加标题
        doc.fontSize(20).text('数据分析导出报告', { align: 'center' });
        doc.moveDown();

        // 添加元数据
        if (config.options?.includeMetadata !== false) {
          doc.fontSize(12).text(`导出时间: ${format(data.metadata.exportedAt, 'yyyy-MM-dd HH:mm:ss')}`);
          doc.text(`导出类型: ${data.metadata.exportType}`);
          doc.text(`数据范围: ${this.getDateRangeDescription(data.metadata.filters)}`);
          doc.moveDown();
        }

        // 添加数据摘要
        if (data.userBehavior) {
          doc.fontSize(14).text('用户行为分析', { underline: true });
          doc.fontSize(10).text(`总用户数: ${data.userBehavior.totalUsers}`);
          doc.text(`活跃用户数: ${data.userBehavior.activeUsers}`);
          doc.text(`新增用户数: ${data.userBehavior.newUsers}`);
          doc.moveDown();
        }

        if (data.coursePerformance) {
          doc.fontSize(14).text('课程表现分析', { underline: true });
          doc.fontSize(10).text(`总课程数: ${data.coursePerformance.totalCourses}`);
          doc.text(`已发布课程数: ${data.coursePerformance.publishedCourses}`);
          doc.text(`平均注册人数: ${data.coursePerformance.averageEnrollment}`);
          doc.moveDown();
        }

        if (data.financial) {
          doc.fontSize(14).text('财务数据', { underline: true });
          doc.fontSize(10).text(`总收入: ¥${data.financial.totalRevenue}`);
          doc.text(`交易数量: ${data.financial.transactionCount}`);
          doc.text(`平均交易金额: ¥${data.financial.averageTransactionValue}`);
          doc.moveDown();
        }

        doc.end();

      } catch (error) {
        reject(error);
      }
    });
  }

  // 分享导出文件
  async shareExport(exportId: string, shareConfig: ShareConfig, userId: string): Promise<{ shareUrl: string }> {
    // 验证权限
    const exportRecord = await this.getExportRecord(exportId, userId);
    if (!exportRecord) {
      throw new Error('Export not found or access denied');
    }

    const shareId = `share_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const shareUrl = `/api/shared/${shareId}`;

    // 保存分享记录
    await this.saveShareRecord({
      id: shareId,
      exportId,
      userId,
      config: shareConfig,
      createdAt: new Date()
    });

    // 如果是邮件分享，发送邮件
    if (shareConfig.type === 'email' && shareConfig.recipients) {
      await this.sendShareEmail(shareUrl, shareConfig, exportRecord);
    }

    return { shareUrl };
  }

  // 获取分享的文件
  async getSharedFile(shareId: string, password?: string): Promise<{ data: Buffer; fileName: string }> {
    const shareRecord = await this.getShareRecord(shareId);
    if (!shareRecord) {
      throw new Error('Share not found');
    }

    // 检查权限和过期时间
    const permissions = shareRecord.config.permissions;
    if (permissions.expiresAt && new Date() > permissions.expiresAt) {
      throw new Error('Share link has expired');
    }

    if (permissions.password && permissions.password !== password) {
      throw new Error('Invalid password');
    }

    // 获取文件
    const exportRecord = await this.getExportRecord(shareRecord.exportId);
    if (!exportRecord) {
      throw new Error('Export file not found');
    }

    const data = await this.readExportFile(exportRecord.filePath);

    return {
      data,
      fileName: exportRecord.fileName
    };
  }

  // 获取导出历史
  async getExportHistory(userId: string, page = 1, limit = 20): Promise<{
    data: any[];
    pagination: { page: number; limit: number; total: number; totalPages: number };
  }> {
    // 这里应该从数据库获取记录
    // 简化实现，返回模拟数据
    const mockData = [
      {
        id: 'export_1',
        fileName: 'user_behavior_20240115.xlsx',
        type: 'user_behavior',
        format: 'excel',
        fileSize: 2048576,
        status: 'completed',
        createdAt: '2024-01-15T10:30:00Z',
        expiresAt: '2024-02-15T10:30:00Z'
      },
      {
        id: 'export_2',
        fileName: 'course_performance_20240114.xlsx',
        type: 'course_performance',
        format: 'excel',
        fileSize: 1536789,
        status: 'completed',
        createdAt: '2024-01-14T15:45:00Z',
        expiresAt: '2024-02-14T15:45:00Z'
      }
    ];

    return {
      data: mockData,
      pagination: {
        page,
        limit,
        total: mockData.length,
        totalPages: 1
      }
    };
  }

  // 删除导出文件
  async deleteExport(exportId: string, userId: string): Promise<void> {
    const exportRecord = await this.getExportRecord(exportId, userId);
    if (!exportRecord) {
      throw new Error('Export not found or access denied');
    }

    // 删除文件
    await this.deleteExportFile(exportRecord.filePath);

    // 删除记录
    await this.deleteExportRecord(exportId);
  }

  // 私有辅助方法

  private addMetadataSheet(workbook: ExcelJS.Workbook, metadata: any): void {
    const sheet = workbook.addWorksheet('元数据');

    sheet.getCell('A1').value = '属性';
    sheet.getCell('B1').value = '值';

    const metadataFields = [
      ['导出时间', format(metadata.exportedAt, 'yyyy-MM-dd HH:mm:ss')],
      ['导出类型', metadata.exportType],
      ['格式', metadata.format],
      ['版本', metadata.version],
      ['数据范围', this.getDateRangeDescription(metadata.filters)]
    ];

    metadataFields.forEach((field, index) => {
      const row = index + 2;
      sheet.getCell(`A${row}`).value = field[0];
      sheet.getCell(`B${row}`).value = field[1];
    });
  }

  private addUserBehaviorSheet(workbook: ExcelJS.Workbook, data: any, rawData?: any): void {
    const sheet = workbook.addWorksheet('用户行为分析');

    // 基本指标
    this.addMetricsTable(sheet, '基本指标', [
      ['总用户数', data.totalUsers],
      ['活跃用户数', data.activeUsers],
      ['新增用户数', data.newUsers],
      ['平均会话时间(秒)', data.averageSessionTime],
      ['留存率(%)', data.retentionRate]
    ]);

    // 用户增长趋势
    if (data.userGrowth && data.userGrowth.length > 0) {
      this.addDataTable(sheet, '用户增长趋势', ['日期', '新增用户数'],
        data.userGrowth.map((item: any) => [item.period, item.count]),
        8
      );
    }
  }

  private addCoursePerformanceSheet(workbook: ExcelJS.Workbook, data: any, rawData?: any): void {
    const sheet = workbook.addWorksheet('课程表现分析');

    // 基本指标
    this.addMetricsTable(sheet, '课程统计', [
      ['总课程数', data.totalCourses],
      ['已发布课程数', data.publishedCourses],
      ['平均注册人数', data.averageEnrollment],
      ['平均完成率(%)', data.averageCompletion],
      ['平均评分', data.averageRating]
    ]);

    // 热门课程
    if (data.topCourses && data.topCourses.length > 0) {
      this.addDataTable(sheet, '热门课程', ['课程名称', '注册人数', '完成率(%)', '平均评分'],
        data.topCourses.map((course: any) => [
          course.title,
          course.enrollmentCount,
          course.completionRate,
          course.averageRating
        ]),
        8
      );
    }
  }

  private addLearningEffectivenessSheet(workbook: ExcelJS.Workbook, data: any, rawData?: any): void {
    const sheet = workbook.addWorksheet('学习效果分析');

    this.addMetricsTable(sheet, '学习统计', [
      ['总进度记录数', data.totalProgressRecords],
      ['平均完成率(%)', data.averageCompletionRate],
      ['平均学习时间(秒)', data.averageLearningTime]
    ]);

    if (data.masteryDistribution && data.masteryDistribution.length > 0) {
      this.addDataTable(sheet, '掌握程度分布', ['掌握级别', '人数', '百分比(%)'],
        data.masteryDistribution.map((dist: any) => [dist.level, dist.count, dist.percentage]),
        8
      );
    }
  }

  private addAIUsageSheet(workbook: ExcelJS.Workbook, data: any, rawData?: any): void {
    const sheet = workbook.addWorksheet('AI使用统计');

    this.addMetricsTable(sheet, '使用统计', [
      ['总对话数', data.totalConversations],
      ['平均响应时间(毫秒)', data.averageResponseTime],
      ['总Token使用量', data.totalTokensUsed],
      ['平均评分', data.averageRating]
    ]);

    if (data.questionTypeDistribution && data.questionTypeDistribution.length > 0) {
      this.addDataTable(sheet, '问题类型分布', ['问题类型', '数量', '百分比(%)'],
        data.questionTypeDistribution.map((dist: any) => [dist.type, dist.count, dist.percentage]),
        8
      );
    }
  }

  private addFinancialSheet(workbook: ExcelJS.Workbook, data: any, rawData?: any): void {
    const sheet = workbook.addWorksheet('财务分析');

    this.addMetricsTable(sheet, '财务统计', [
      ['总收入', data.totalRevenue],
      ['收入增长率(%)', data.revenueGrowth],
      ['平均交易金额', data.averageTransactionValue],
      ['交易数量', data.transactionCount]
    ]);

    if (data.revenueByCourse && data.revenueByCourse.length > 0) {
      this.addDataTable(sheet, '课程收入分布', ['课程名称', '收入', '注册人数'],
        data.revenueByCourse.map((course: any) => [course.courseName, course.revenue, course.enrollmentCount]),
        8
      );
    }
  }

  private addRealtimeSheet(workbook: ExcelJS.Workbook, data: any): void {
    const sheet = workbook.addWorksheet('实时监控');

    this.addMetricsTable(sheet, '实时指标', [
      ['在线用户数', data.onlineUsers],
      ['活跃会话数', data.activeSessions],
      ['当前考试人数', data.currentQuizTakers]
    ]);

    if (data.systemLoad) {
      this.addMetricsTable(sheet, '系统负载', [
        ['CPU使用率(%)', data.systemLoad.cpu],
        ['内存使用率(%)', data.systemLoad.memory],
        ['磁盘使用率(%)', data.systemLoad.disk]
      ], 6);
    }
  }

  private addMetricsTable(sheet: any, title: string, metrics: [string, any][], startRow = 1): void {
    sheet.getCell(`A${startRow}`).value = title;
    sheet.getCell(`A${startRow}`).font = { bold: true };

    metrics.forEach((metric, index) => {
      const row = startRow + 2 + index;
      sheet.getCell(`A${row}`).value = metric[0];
      sheet.getCell(`B${row}`).value = metric[1];
    });
  }

  private addDataTable(sheet: any, title: string, headers: string[], data: any[][], startRow: number): void {
    sheet.getCell(`A${startRow}`).value = title;
    sheet.getCell(`A${startRow}`).font = { bold: true };

    // 添加表头
    headers.forEach((header, index) => {
      const col = String.fromCharCode(65 + index); // A, B, C, ...
      sheet.getCell(`${col}${startRow + 1}`).value = header;
      sheet.getCell(`${col}${startRow + 1}`).font = { bold: true };
    });

    // 添加数据
    data.forEach((row, rowIndex) => {
      const rowNum = startRow + 2 + rowIndex;
      row.forEach((cell, colIndex) => {
        const col = String.fromCharCode(65 + colIndex);
        sheet.getCell(`${col}${rowNum}`).value = cell;
      });
    });
  }

  private convertDataToCSV(data: any): string {
    let csv = '';

    // 简化的数据转换
    const flattenObject = (obj: any, prefix = ''): string[] => {
      const result: string[] = [];
      for (const key in obj) {
        if (typeof obj[key] === 'object' && obj[key] !== null && !Array.isArray(obj[key])) {
          result.push(...flattenObject(obj[key], `${prefix}${key}.`));
        } else {
          result.push(`${prefix}${key},${obj[key]}`);
        }
      }
      return result;
    };

    csv += flattenObject(data).join('\n');
    return csv;
  }

  private getDateRangeDescription(filters: any): string {
    if (filters.timeRange) {
      const timeRangeMap = {
        'today': '今天',
        'week': '本周',
        'month': '本月',
        'quarter': '本季度',
        'year': '本年'
      };
      return timeRangeMap[filters.timeRange] || '自定义';
    }

    if (filters.startDate && filters.endDate) {
      return `${format(filters.startDate, 'yyyy-MM-dd')} 至 ${format(filters.endDate, 'yyyy-MM-dd')}`;
    }

    return '全部时间';
  }

  // 模拟方法 - 实际实现需要文件系统操作
  private async saveExportFile(filePath: string, buffer: Buffer): Promise<string> {
    console.log(`Saving export file: ${filePath} (${buffer.length} bytes)`);
    return filePath;
  }

  private async saveExportRecord(record: any): Promise<void> {
    console.log('Saving export record:', record);
  }

  private async saveShareRecord(record: any): Promise<void> {
    console.log('Saving share record:', record);
  }

  private async getExportRecord(id: string, userId?: string): Promise<any> {
    console.log(`Getting export record: ${id} for user: ${userId}`);
    return { id, fileName: 'test.xlsx', filePath: 'exports/test.xlsx' };
  }

  private async getShareRecord(id: string): Promise<any> {
    console.log(`Getting share record: ${id}`);
    return { id, exportId: 'export_1', config: { permissions: {} } };
  }

  private async readExportFile(filePath: string): Promise<Buffer> {
    console.log(`Reading export file: ${filePath}`);
    return Buffer.from('test file content');
  }

  private async deleteExportFile(filePath: string): Promise<void> {
    console.log(`Deleting export file: ${filePath}`);
  }

  private async deleteExportRecord(id: string): Promise<void> {
    console.log(`Deleting export record: ${id}`);
  }

  private async sendShareEmail(shareUrl: string, shareConfig: ShareConfig, exportRecord: any): Promise<void> {
    console.log(`Sending share email to: ${shareConfig.recipients?.join(', ')}`);
    // 实际实现需要邮件服务
  }

  // 获取原始数据的方法
  private async getRawUserData(filter: any): Promise<any[]> {
    // 实现从数据库获取原始用户数据
    return [];
  }

  private async getRawCourseData(filter: any): Promise<any[]> {
    // 实现从数据库获取原始课程数据
    return [];
  }

  private async getRawLearningData(filter: any): Promise<any[]> {
    // 实现从数据库获取原始学习数据
    return [];
  }

  private async getRawAIData(filter: any): Promise<any[]> {
    // 实现从数据库获取原始AI数据
    return [];
  }

  private async getRawFinancialData(filter: any): Promise<any[]> {
    // 实现从数据库获取原始财务数据
    return [];
  }
}

export default ExportService;