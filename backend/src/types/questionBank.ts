import { QuestionType, EntityStatus } from '@prisma/client';

// 题库题目相关类型
export interface CreateQuestionBankDto {
  name: string;
  description?: string;
  categoryId?: bigint;
  difficulty: number;
  questionType: QuestionType;
  questionText: string;
  explanation?: string;
  correctAnswer: string;
  testCases?: any[];
  templateCode?: string;
  language?: string;
  points?: number;
  tags?: string[];
  knowledgePoints?: string[];
  hasMedia?: boolean;
  mediaUrl?: string;
  mediaType?: string;
}

export interface UpdateQuestionBankDto {
  name?: string;
  description?: string;
  categoryId?: bigint;
  difficulty?: number;
  questionType?: QuestionType;
  questionText?: string;
  explanation?: string;
  correctAnswer?: string;
  testCases?: any[];
  templateCode?: string;
  language?: string;
  points?: number;
  tags?: string[];
  knowledgePoints?: string[];
  hasMedia?: boolean;
  mediaUrl?: string;
  mediaType?: string;
  status?: EntityStatus;
}

export interface QuestionBankQueryDto {
  page?: number;
  limit?: number;
  questionType?: QuestionType;
  difficulty?: number;
  tags?: string[];
  knowledgePoints?: string[];
  search?: string;
  status?: EntityStatus;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  createdBy?: bigint;
}

// 批量导入类型
export interface BulkImportQuestionDto extends CreateQuestionBankDto {
  rowNumber?: number;
}

export interface BulkImportResult {
  total: number;
  success: number;
  failed: number;
  errors: Array<{
    row: number;
    error: string;
    data?: any;
  }>;
  imported: any[];
}

// 智能组卷相关类型
export interface PaperGenerationRequest {
  name: string;
  description?: string;
  totalPoints: number;
  timeLimitMinutes: number;
  questionDistribution: Record<QuestionType, number>;
  difficultyDistribution: Record<number, number>;
  knowledgePointDistribution: Record<string, number>;
  randomSeed?: string;
}

export interface PaperGenerationStrategyDto {
  id: bigint;
  name: string;
  description?: string;
  totalPoints: number;
  timeLimitMinutes: number;
  questionDistribution: Record<string, number>;
  difficultyDistribution: Record<string, number>;
  knowledgePointDistribution: Record<string, number>;
  randomSeed?: string;
  status: EntityStatus;
  createdBy: bigint;
  createdAt: Date;
  updatedAt: Date;
}

export interface GeneratedPaperDto {
  id: bigint;
  strategyId: bigint;
  title: string;
  description?: string;
  questionIds: bigint[];
  configData: any;
  createdAt: Date;
  questions?: any[];
}

// 错题本相关类型
export interface WrongAnswerDto {
  id: bigint;
  userId: bigint;
  questionId: bigint;
  attemptId: bigint;
  userAnswer: string;
  correctAnswer: string;
  isCorrect: boolean;
  reviewStatus: ReviewStatus;
  reviewNote?: string;
  masteredAt?: Date;
  reviewCount: number;
  lastReviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  question?: {
    id: bigint;
    questionText: string;
    questionType: QuestionType;
    difficulty: number;
    points: number;
  };
}

export enum ReviewStatus {
  NOT_REVIEWED = 'NOT_REVIEWED',
  REVIEWING = 'REVIEWING',
  MASTERED = 'MASTERED',
  NEED_PRACTICE = 'NEED_PRACTICE',
}

export interface WrongAnswerQueryDto {
  page?: number;
  limit?: number;
  reviewStatus?: ReviewStatus;
  questionType?: QuestionType;
  difficulty?: number;
  tags?: string[];
  knowledgePoints?: string[];
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

// 考试监控相关类型
export interface MonitoringEventDto {
  id: bigint;
  attemptId: bigint;
  eventType: MonitoringEventType;
  eventDescription?: string;
  eventData: any;
  ipAddress?: string;
  userAgent?: string;
  timestamp: Date;
  severity: LogSeverity;
}

export enum MonitoringEventType {
  EXAM_START = 'EXAM_START',
  EXAM_END = 'EXAM_END',
  TAB_SWITCH = 'TAB_SWITCH',
  COPY_ATTEMPT = 'COPY_ATTEMPT',
  PASTE_ATTEMPT = 'PASTE_ATTEMPT',
  RIGHT_CLICK = 'RIGHT_CLICK',
  KEYBOARD_SHORTCUT = 'KEYBOARD_SHORTCUT',
  WINDOW_BLUR = 'WINDOW_BLUR',
  WINDOW_FOCUS = 'WINDOW_FOCUS',
  FULLSCREEN_EXIT = 'FULLSCREEN_EXIT',
  SUSPICIOUS_ACTIVITY = 'SUSPICIOUS_ACTIVITY',
  NETWORK_DISCONNECT = 'NETWORK_DISCONNECT',
  RECONNECT = 'RECONNECT',
  ANSWER_CHANGE = 'ANSWER_CHANGE',
  TIME_WARNING = 'TIME_WARNING',
  AUTO_SUBMIT = 'AUTO_SUBMIT',
}

export enum LogSeverity {
  INFO = 'INFO',
  WARNING = 'WARNING',
  ERROR = 'ERROR',
  CRITICAL = 'CRITICAL',
}

// 统计分析类型
export interface QuestionBankStatistics {
  totalQuestions: number;
  questionsByType: Array<{
    questionType: QuestionType;
    _count: number;
  }>;
  questionsByDifficulty: Array<{
    difficulty: number;
    _count: number;
  }>;
  averageCorrectRate: number;
  recentlyAdded: Array<{
    id: bigint;
    name: string;
    questionType: QuestionType;
    difficulty: number;
    createdAt: Date;
    creator: {
      displayName: string;
    };
  }>;
}

export interface PopularTagDto {
  tag: string;
  count: number;
}

export interface KnowledgePointDto {
  knowledgePoint: string;
  count: number;
}

// 题目验证规则
export interface QuestionValidationRule {
  type: QuestionType;
  required: string[];
  optional?: string[];
  validation: {
    [key: string]: (value: any) => boolean | string;
  };
}

// 题目导出格式
export interface QuestionExportFormat {
  id: bigint;
  name: string;
  description?: string;
  difficulty: number;
  questionType: QuestionType;
  questionText: string;
  explanation?: string;
  correctAnswer: string;
  points: number;
  tags: string[];
  knowledgePoints: string[];
  createdAt: Date;
}