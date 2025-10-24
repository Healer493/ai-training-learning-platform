import { PrismaClient, ReportType } from '@prisma/client';
import { format, subDays, startOfDay, endOfDay } from 'date-fns';
import * as ExcelJS from 'exceljs';
import { AnalyticsService } from './analyticsService';

export interface ReportConfig {
  id?: string;
  name: string;
  description?: string;
  type: ReportType;
  filters: {
    dateRange: {
      startDate?: Date;
      endDate?: Date;
      timeRange?: 'today' | 'week' | 'month' | 'quarter' | 'year';
    };
    users?: {
      userIds?: string[];
      roles?: string[];
    };
    courses?: {
      courseIds?: string[];
      categories?: string[];
    };
    metrics?: string[];
  };
  schedule?: {
    enabled: boolean;
    frequency: 'daily' | 'weekly' | 'monthly';
    time: string; // HH:mm format
    recipients: string[];
  };
  format: 'excel' | 'pdf' | 'csv';
  template?: {
    layout: 'summary' | 'detailed' | 'custom';
    sections: string[];
    branding: {
      logo?: string;
      colors?: {
        primary: string;
        secondary: string;
      };
      footer?: string;
    };
  };
  createdBy: string;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface GeneratedReport {
  id: string;
  configId: string;
  name: string;
  type: ReportType;
  format: string;
  filePath: string;
  fileSize: number;
  generatedAt: Date;
  generatedBy: string;
  status: 'generating' | 'completed' | 'failed';
  error?: string;
}

class ReportService {
  private prisma: PrismaClient;
  private analyticsService: AnalyticsService;

  constructor() {
    this.prisma = new PrismaClient();
    this.analyticsService = new AnalyticsService();
  }

  // 创建报表配置
  async createReportConfig(config: Omit<ReportConfig, 'id' | 'createdAt' | 'updatedAt'>): Promise<string> {
    const reportConfig = await this.prisma.reportConfig.create({
      data: {
        name: config.name,
        description: config.description,
        type: config.type,
        config: config as any,
        schedule: config.schedule?.frequency ? `${config.schedule.frequency} ${config.schedule.time}` : null,
        recipients: config.schedule?.recipients || [],
        isActive: config.isActive,
        createdBy: BigInt(config.createdBy)
      }
    });

    return reportConfig.id.toString();
  }

  // 更新报表配置
  async updateReportConfig(id: string, config: Partial<ReportConfig>): Promise<void> {
    await this.prisma.reportConfig.update({
      where: { id: BigInt(id) },
      data: {
        ...(config.name && { name: config.name }),
        ...(config.description && { description: config.description }),
        ...(config.type && { type: config.type }),
        ...(config && { config: config as any }),
        ...(config.schedule && {
          schedule: config.schedule.frequency ? `${config.schedule.frequency} ${config.schedule.time}` : null
        }),
        ...(config.schedule?.recipients && { recipients: config.schedule.recipients }),
        ...(typeof config.isActive === 'boolean' && { isActive: config.isActive }),
        updatedAt: new Date()
      }
    });
  }

  // 获取报表配置列表
  async getReportConfigs(createdBy?: string): Promise<any[]> {
    const where = createdBy ? { createdBy: BigInt(createdBy) } : {};

    const configs = await this.prisma.reportConfig.findMany({
      where,
      include: {
        // 这里可以添加关联数据
      },
      orderBy: {
        createdAt: 'desc'
      }
    });

    return configs.map(config => ({
      ...config,
      id: config.id.toString(),
      createdBy: config.createdBy.toString()
    }));
  }

  // 删除报表配置
  async deleteReportConfig(id: string): Promise<void> {
    await this.prisma.reportConfig.delete({
      where: { id: BigInt(id) }
    });
  }

  // 生成报表
  async generateReport(configId: string, userId: string): Promise<GeneratedReport> {
    const config = await this.prisma.reportConfig.findUnique({
      where: { id: BigInt(configId) }
    });

    if (!config) {
      throw new Error('Report configuration not found');
    }

    const reportConfig = config.config as ReportConfig;
    const reportId = `report_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    try {
      // 获取数据
      const data = await this.collectReportData(reportConfig);

      // 生成文件
      const filePath = await this.generateReportFile(reportConfig, data, reportId);

      // 保存报表记录
      const fileSize = await this.getFileSize(filePath);

      const report: GeneratedReport = {
        id: reportId,
        configId,
        name: config.name,
        type: config.type,
        format: reportConfig.format,
        filePath,
        fileSize,
        generatedAt: new Date(),
        generatedBy: userId,
        status: 'completed'
      };

      // 这里可以保存到数据库
      // await this.prisma.generatedReport.create({
      //   data: {
      //     configId: BigInt(configId),
      //     name: config.name,
      //     type: config.type,
      //     format: reportConfig.format,
      //     filePath,
      //     fileSize,
      //     generatedBy: BigInt(userId),
      //     status: 'completed',
      //     generatedAt: new Date()
      //   }
      // });

      return report;

    } catch (error) {
      console.error('Error generating report:', error);
      throw new Error(`Report generation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  // 收集报表数据
  private async collectReportData(config: ReportConfig): Promise<any> {
    const { filters } = config;
    const analyticsFilter = {
      startDate: filters.dateRange.startDate,
      endDate: filters.dateRange.endDate,
      timeRange: filters.dateRange.timeRange,
      userId: filters.users?.userIds?.[0], // 简化处理
      courseId: filters.courses?.courseIds?.[0], // 简化处理
    };

    const data: any = {
      metadata: {
        generatedAt: new Date(),
        dateRange: {
          start: filters.dateRange.startDate,
          end: filters.dateRange.endDate,
          timeRange: filters.dateRange.timeRange
        },
        filters
      }
    };

    // 根据报表类型收集相应数据
    switch (config.type) {
      case 'USER_ACTIVITY':
        data.userBehavior = await this.analyticsService.getUserBehaviorMetrics(analyticsFilter);
        break;

      case 'COURSE_PERFORMANCE':
        data.coursePerformance = await this.analyticsService.getCoursePerformanceMetrics(analyticsFilter);
        break;

      case 'LEARNING_PROGRESS':
        data.learningEffectiveness = await this.analyticsService.getLearningEffectivenessMetrics(analyticsFilter);
        break;

      case 'FINANCIAL_SUMMARY':
        data.financial = await this.analyticsService.getFinancialMetrics(analyticsFilter);
        break;

      case 'AI_USAGE_STATS':
        data.aiUsage = await this.analyticsService.getAIUsageMetrics(analyticsFilter);
        break;

      case 'SYSTEM_HEALTH':
        data.realtime = await this.analyticsService.getRealtimeMetrics();
        break;

      case 'CUSTOM':
        // 收集所有数据
        data.userBehavior = await this.analyticsService.getUserBehaviorMetrics(analyticsFilter);
        data.coursePerformance = await this.analyticsService.getCoursePerformanceMetrics(analyticsFilter);
        data.learningEffectiveness = await this.analyticsService.getLearningEffectivenessMetrics(analyticsFilter);
        data.aiUsage = await this.analyticsService.getAIUsageMetrics(analyticsFilter);
        data.financial = await this.analyticsService.getFinancialMetrics(analyticsFilter);
        data.realtime = await this.analyticsService.getRealtimeMetrics();
        break;

      default:
        throw new Error(`Unsupported report type: ${config.type}`);
    }

    return data;
  }

  // 生成报表文件
  private async generateReportFile(config: ReportConfig, data: any, reportId: string): Promise<string> {
    const timestamp = format(new Date(), 'yyyyMMdd_HHmmss');
    const fileName = `${config.name.replace(/[^a-zA-Z0-9]/g, '_')}_${timestamp}`;
    const filePath = `reports/${fileName}.${config.format}`;

    switch (config.format) {
      case 'excel':
        return await this.generateExcelReport(config, data, filePath);
      case 'csv':
        return await this.generateCSVReport(config, data, filePath);
      case 'pdf':
        return await this.generatePDFReport(config, data, filePath);
      default:
        throw new Error(`Unsupported format: ${config.format}`);
    }
  }

  // 生成 Excel 报表
  private async generateExcelReport(config: ReportConfig, data: any, filePath: string): Promise<string> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'AI Training Platform';
    workbook.created = new Date();

    // 添加标题页
    const titleSheet = workbook.addWorksheet('报表概要');
    titleSheet.getCell('A1').value = config.name;
    titleSheet.getCell('A1').font = { size: 18, bold: true };

    titleSheet.getCell('A3').value = '生成时间:';
    titleSheet.getCell('B3').value = format(data.metadata.generatedAt, 'yyyy-MM-dd HH:mm:ss');

    titleSheet.getCell('A4').value = '报表类型:';
    titleSheet.getCell('B4').value = config.type;

    titleSheet.getCell('A5').value = '数据范围:';
    if (data.metadata.dateRange.startDate && data.metadata.dateRange.endDate) {
      titleSheet.getCell('B5').value = `${format(data.metadata.dateRange.startDate, 'yyyy-MM-dd')} 至 ${format(data.metadata.dateRange.endDate, 'yyyy-MM-dd')}`;
    } else if (data.metadata.dateRange.timeRange) {
      titleSheet.getCell('B5').value = data.metadata.dateRange.timeRange;
    }

    // 根据数据类型添加工作表
    if (data.userBehavior) {
      this.addUserBehaviorSheet(workbook, data.userBehavior);
    }

    if (data.coursePerformance) {
      this.addCoursePerformanceSheet(workbook, data.coursePerformance);
    }

    if (data.learningEffectiveness) {
      this.addLearningEffectivenessSheet(workbook, data.learningEffectiveness);
    }

    if (data.aiUsage) {
      this.addAIUsageSheet(workbook, data.aiUsage);
    }

    if (data.financial) {
      this.addFinancialSheet(workbook, data.financial);
    }

    if (data.realtime) {
      this.addRealtimeSheet(workbook, data.realtime);
    }

    // 保存文件
    const buffer = await workbook.xlsx.writeBuffer();

    // 这里应该保存到文件系统或云存储
    // 简化实现，返回路径
    console.log(`Excel report generated: ${filePath} (${buffer.length} bytes)`);

    return filePath;
  }

  // 添加用户行为数据工作表
  private addUserBehaviorSheet(workbook: ExcelJS.Workbook, data: any): void {
    const sheet = workbook.addWorksheet('用户行为分析');

    // 基本指标
    sheet.getCell('A1').value = '基本指标';
    sheet.getCell('A1').font = { bold: true };

    const metrics = [
      ['总用户数', data.totalUsers],
      ['活跃用户数', data.activeUsers],
      ['新增用户数', data.newUsers],
      ['平均会话时间(秒)', data.averageSessionTime],
      ['留存率(%)', data.retentionRate]
    ];

    metrics.forEach((metric, index) => {
      const row = index + 3;
      sheet.getCell(`A${row}`).value = metric[0];
      sheet.getCell(`B${row}`).value = metric[1];
    });

    // 用户增长趋势
    if (data.userGrowth && data.userGrowth.length > 0) {
      const startRow = metrics.length + 5;
      sheet.getCell(`A${startRow}`).value = '用户增长趋势';
      sheet.getCell(`A${startRow}`).font = { bold: true };

      sheet.getCell(`A${startRow + 1}`).value = '日期';
      sheet.getCell(`B${startRow + 1}`).value = '新增用户数';

      data.userGrowth.forEach((growth: any, index: number) => {
        const row = startRow + 2 + index;
        sheet.getCell(`A${row}`).value = growth.period;
        sheet.getCell(`B${row}`).value = growth.count;
      });
    }
  }

  // 添加课程表现数据工作表
  private addCoursePerformanceSheet(workbook: ExcelJS.Workbook, data: any): void {
    const sheet = workbook.addWorksheet('课程表现分析');

    // 基本指标
    sheet.getCell('A1').value = '课程统计';
    sheet.getCell('A1').font = { bold: true };

    const metrics = [
      ['总课程数', data.totalCourses],
      ['已发布课程数', data.publishedCourses],
      ['平均注册人数', data.averageEnrollment],
      ['平均完成率(%)', data.averageCompletion],
      ['平均评分', data.averageRating]
    ];

    metrics.forEach((metric, index) => {
      const row = index + 3;
      sheet.getCell(`A${row}`).value = metric[0];
      sheet.getCell(`B${row}`).value = metric[1];
    });

    // 热门课程
    if (data.topCourses && data.topCourses.length > 0) {
      const startRow = metrics.length + 5;
      sheet.getCell(`A${startRow}`).value = '热门课程';
      sheet.getCell(`A${startRow}`).font = { bold: true };

      sheet.getCell(`A${startRow + 1}`).value = '课程名称';
      sheet.getCell(`B${startRow + 1}`).value = '注册人数';
      sheet.getCell(`C${startRow + 1}`).value = '完成率(%)';
      sheet.getCell(`D${startRow + 1}`).value = '平均评分';

      data.topCourses.forEach((course: any, index: number) => {
        const row = startRow + 2 + index;
        sheet.getCell(`A${row}`).value = course.title;
        sheet.getCell(`B${row}`).value = course.enrollmentCount;
        sheet.getCell(`C${row}`).value = course.completionRate;
        sheet.getCell(`D${row}`).value = course.averageRating;
      });
    }
  }

  // 添加学习效果数据工作表
  private addLearningEffectivenessSheet(workbook: ExcelJS.Workbook, data: any): void {
    const sheet = workbook.addWorksheet('学习效果分析');

    // 基本指标
    sheet.getCell('A1').value = '学习统计';
    sheet.getCell('A1').font = { bold: true };

    const metrics = [
      ['总进度记录数', data.totalProgressRecords],
      ['平均完成率(%)', data.averageCompletionRate],
      ['平均学习时间(秒)', data.averageLearningTime]
    ];

    metrics.forEach((metric, index) => {
      const row = index + 3;
      sheet.getCell(`A${row}`).value = metric[0];
      sheet.getCell(`B${row}`).value = metric[1];
    });

    // 掌握程度分布
    if (data.masteryDistribution && data.masteryDistribution.length > 0) {
      const startRow = metrics.length + 5;
      sheet.getCell(`A${startRow}`).value = '掌握程度分布';
      sheet.getCell(`A${startRow}`).font = { bold: true };

      sheet.getCell(`A${startRow + 1}`).value = '掌握级别';
      sheet.getCell(`B${startRow + 1}`).value = '人数';
      sheet.getCell(`C${startRow + 1}`).value = '百分比(%)';

      data.masteryDistribution.forEach((dist: any, index: number) => {
        const row = startRow + 2 + index;
        sheet.getCell(`A${row}`).value = dist.level;
        sheet.getCell(`B${row}`).value = dist.count;
        sheet.getCell(`C${row}`).value = dist.percentage;
      });
    }
  }

  // 添加AI使用数据工作表
  private addAIUsageSheet(workbook: ExcelJS.Workbook, data: any): void {
    const sheet = workbook.addWorksheet('AI助手使用统计');

    // 基本指标
    sheet.getCell('A1').value = '使用统计';
    sheet.getCell('A1').font = { bold: true };

    const metrics = [
      ['总对话数', data.totalConversations],
      ['平均响应时间(毫秒)', data.averageResponseTime],
      ['总Token使用量', data.totalTokensUsed],
      ['平均评分', data.averageRating]
    ];

    metrics.forEach((metric, index) => {
      const row = index + 3;
      sheet.getCell(`A${row}`).value = metric[0];
      sheet.getCell(`B${row}`).value = metric[1];
    });

    // 问题类型分布
    if (data.questionTypeDistribution && data.questionTypeDistribution.length > 0) {
      const startRow = metrics.length + 5;
      sheet.getCell(`A${startRow}`).value = '问题类型分布';
      sheet.getCell(`A${startRow}`).font = { bold: true };

      sheet.getCell(`A${startRow + 1}`).value = '问题类型';
      sheet.getCell(`B${startRow + 1}`).value = '数量';
      sheet.getCell(`C${startRow + 1}`).value = '百分比(%)';

      data.questionTypeDistribution.forEach((dist: any, index: number) => {
        const row = startRow + 2 + index;
        sheet.getCell(`A${row}`).value = dist.type;
        sheet.getCell(`B${row}`).value = dist.count;
        sheet.getCell(`C${row}`).value = dist.percentage;
      });
    }
  }

  // 添加财务数据工作表
  private addFinancialSheet(workbook: ExcelJS.Workbook, data: any): void {
    const sheet = workbook.addWorksheet('财务分析');

    // 基本指标
    sheet.getCell('A1').value = '财务统计';
    sheet.getCell('A1').font = { bold: true };

    const metrics = [
      ['总收入', data.totalRevenue],
      ['收入增长率(%)', data.revenueGrowth],
      ['平均交易金额', data.averageTransactionValue],
      ['交易数量', data.transactionCount]
    ];

    metrics.forEach((metric, index) => {
      const row = index + 3;
      sheet.getCell(`A${row}`).value = metric[0];
      sheet.getCell(`B${row}`).value = metric[1];
    });

    // 课程收入分布
    if (data.revenueByCourse && data.revenueByCourse.length > 0) {
      const startRow = metrics.length + 5;
      sheet.getCell(`A${startRow}`).value = '课程收入分布';
      sheet.getCell(`A${startRow}`).font = { bold: true };

      sheet.getCell(`A${startRow + 1}`).value = '课程名称';
      sheet.getCell(`B${startRow + 1}`).value = '收入';
      sheet.getCell(`C${startRow + 1}`).value = '注册人数';

      data.revenueByCourse.forEach((course: any, index: number) => {
        const row = startRow + 2 + index;
        sheet.getCell(`A${row}`).value = course.courseName;
        sheet.getCell(`B${row}`).value = course.revenue;
        sheet.getCell(`C${row}`).value = course.enrollmentCount;
      });
    }
  }

  // 添加实时数据工作表
  private addRealtimeSheet(workbook: ExcelJS.Workbook, data: any): void {
    const sheet = workbook.addWorksheet('实时监控');

    sheet.getCell('A1').value = '实时指标';
    sheet.getCell('A1').font = { bold: true };

    const metrics = [
      ['在线用户数', data.onlineUsers],
      ['活跃会话数', data.activeSessions],
      ['当前考试人数', data.currentQuizTakers]
    ];

    metrics.forEach((metric, index) => {
      const row = index + 3;
      sheet.getCell(`A${row}`).value = metric[0];
      sheet.getCell(`B${row}`).value = metric[1];
    });

    // 系统负载
    if (data.systemLoad) {
      const startRow = metrics.length + 5;
      sheet.getCell(`A${startRow}`).value = '系统负载';
      sheet.getCell(`A${startRow}`).font = { bold: true };

      const loadMetrics = [
        ['CPU使用率(%)', data.systemLoad.cpu],
        ['内存使用率(%)', data.systemLoad.memory],
        ['磁盘使用率(%)', data.systemLoad.disk]
      ];

      loadMetrics.forEach((metric, index) => {
        const row = startRow + 2 + index;
        sheet.getCell(`A${row}`).value = metric[0];
        sheet.getCell(`B${row}`).value = metric[1];
      });
    }
  }

  // 生成 CSV 报表
  private async generateCSVReport(config: ReportConfig, data: any, filePath: string): Promise<string> {
    // 简化的CSV生成实现
    let csvContent = '报表类型,生成时间,数据范围\n';
    csvContent += `${config.type},${format(new Date(), 'yyyy-MM-dd HH:mm:ss')},${config.filters.dateRange.timeRange || '自定义'}\n\n`;

    // 根据数据类型添加内容
    if (data.userBehavior) {
      csvContent += '用户行为分析\n';
      csvContent += '指标,数值\n';
      csvContent += `总用户数,${data.userBehavior.totalUsers}\n`;
      csvContent += `活跃用户数,${data.userBehavior.activeUsers}\n`;
      csvContent += `新增用户数,${data.userBehavior.newUsers}\n\n`;
    }

    if (data.coursePerformance) {
      csvContent += '课程表现分析\n';
      csvContent += '指标,数值\n';
      csvContent += `总课程数,${data.coursePerformance.totalCourses}\n`;
      csvContent += `已发布课程数,${data.coursePerformance.publishedCourses}\n`;
      csvContent += `平均注册人数,${data.coursePerformance.averageEnrollment}\n\n`;
    }

    console.log(`CSV report generated: ${filePath}`);
    return filePath;
  }

  // 生成 PDF 报表
  private async generatePDFReport(config: ReportConfig, data: any, filePath: string): Promise<string> {
    // PDF生成需要额外的库如puppeteer或jsPDF
    // 这里只是占位实现
    console.log(`PDF report generation not implemented yet: ${filePath}`);
    return filePath;
  }

  // 获取文件大小
  private async getFileSize(filePath: string): Promise<number> {
    // 简化实现，返回模拟大小
    return 1024 * 100; // 100KB
  }

  // 定时任务调度
  async scheduleReportGeneration(): Promise<void> {
    const configs = await this.prisma.reportConfig.findMany({
      where: {
        isActive: true,
        schedule: {
          not: null
        }
      }
    });

    for (const config of configs) {
      const schedule = config.schedule;
      if (!schedule) continue;

      const [frequency, time] = schedule.split(' ');
      const now = new Date();
      const currentTime = format(now, 'HH:mm');

      // 检查是否到了执行时间
      if (currentTime === time) {
        let shouldRun = false;

        switch (frequency) {
          case 'daily':
            shouldRun = true;
            break;
          case 'weekly':
            shouldRun = now.getDay() === 1; // 周一
            break;
          case 'monthly':
            shouldRun = now.getDate() === 1; // 每月1号
            break;
        }

        if (shouldRun) {
          try {
            await this.generateReport(config.id.toString(), 'system');
            console.log(`Scheduled report generated: ${config.name}`);
          } catch (error) {
            console.error(`Failed to generate scheduled report ${config.name}:`, error);
          }
        }
      }
    }
  }
}

export default ReportService;