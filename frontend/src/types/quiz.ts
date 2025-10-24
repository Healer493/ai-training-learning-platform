export interface Quiz {
  id: string;
  title: string;
  description?: string;
  type: QuizType;
  courseId?: string;
  moduleId?: string;
  timeLimitMinutes?: number;
  maxAttempts: number;
  passingScore?: number;
  randomizeQuestions: boolean;
  randomizeAnswers: boolean;
  showAnswersAfter: boolean;
  allowReview: boolean;
  status: EntityStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  creator?: {
    id: string;
    username: string;
    displayName: string;
  };
  course?: {
    id: string;
    title: string;
    code: string;
  };
  module?: {
    id: string;
    title: string;
  };
  questions?: QuizQuestion[];
  _count?: {
    questions: number;
    attempts: number;
  };
}

export interface QuizQuestion {
  id: string;
  quizId: string;
  questionText: string;
  questionType: QuestionType;
  explanation?: string;
  difficultyLevel: number;
  points: number;
  orderIndex?: number;
  timeLimitSeconds?: number;
  hasMedia: boolean;
  mediaUrl?: string;
  mediaType?: string;
  tags: string[];
  knowledgePoints: string[];
  correctAnswer?: string;
  testCases?: any[];
  templateCode?: string;
  language?: string;
  createdAt: string;
  updatedAt: string;
  answers?: QuizAnswer[];
}

export interface QuizAnswer {
  id: string;
  questionId: string;
  answerText: string;
  isCorrect?: boolean;
  orderIndex?: number;
  explanation?: string;
  feedback?: string;
  createdAt: string;
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  userId: string;
  attemptNumber: number;
  startedAt: string;
  completedAt?: string;
  timeTakenSeconds?: number;
  totalPoints?: number;
  earnedPoints?: number;
  scorePercentage?: number;
  status: AttemptStatus;
  answersData: any;
  feedbackData: any;
  createdAt: string;
  updatedAt: string;
  quiz?: {
    title: string;
    timeLimitMinutes?: number;
    randomizeQuestions: boolean;
    randomizeAnswers: boolean;
  };
  questions?: QuizQuestion[];
}

export interface QuizAttemptAnswer {
  id: string;
  attemptId: string;
  questionId: string;
  answerId?: string;
  answerText?: string;
  isCorrect?: boolean;
  pointsEarned: number;
  timeTakenSeconds?: number;
  answeredAt: string;
  question?: QuizQuestion;
  answer?: QuizAnswer;
}

export interface QuizSubmissionRequest {
  answers: Array<{
    questionId: string;
    answerId?: string;
    answerText?: string;
  }>;
}

export interface QuizResult {
  attempt: QuizAttempt;
  gradedAnswers: QuizAttemptAnswer[];
  summary: {
    totalQuestions: number;
    correctAnswers: number;
    totalPoints: number;
    earnedPoints: number;
    scorePercentage: number;
    timeTaken: number;
  };
}

export interface QuizStatistics {
  totalAttempts: number;
  bestScore: number;
  averageScore: number;
  passed: boolean;
  attempts: QuizAttempt[];
}

export enum QuizType {
  PRACTICE = 'PRACTICE',
  EXAM = 'EXAM',
  SURVEY = 'SURVEY',
}

export enum QuestionType {
  SINGLE_CHOICE = 'SINGLE_CHOICE',
  MULTIPLE_CHOICE = 'MULTIPLE_CHOICE',
  TRUE_FALSE = 'TRUE_FALSE',
  FILL_BLANK = 'FILL_BLANK',
  SHORT_ANSWER = 'SHORT_ANSWER',
  ESSAY = 'ESSAY',
  PROGRAMMING = 'PROGRAMMING',
  MATCHING = 'MATCHING',
  DRAG_DROP = 'DRAG_DROP',
}

export enum AttemptStatus {
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  TIMEOUT = 'TIMEOUT',
  ABANDONED = 'ABANDONED',
}

export enum EntityStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED',
  DELETED = 'DELETED',
}

// 考试界面相关状态
export interface ExamState {
  attempt: QuizAttempt | null;
  currentQuestionIndex: number;
  answers: Record<string, string | string[]>;
  timeRemaining: number;
  isFullscreen: boolean;
  isPaused: boolean;
  warnings: ExamWarning[];
  submittedAt?: Date;
}

export interface ExamWarning {
  id: string;
  type: 'TIME_WARNING' | 'SUSPICIOUS_ACTIVITY' | 'CONNECTION_LOST';
  message: string;
  timestamp: Date;
  severity: 'info' | 'warning' | 'error';
}

export interface QuestionBankQuestion {
  id: string;
  name: string;
  description?: string;
  categoryId?: string;
  difficulty: number;
  questionType: QuestionType;
  questionText: string;
  explanation?: string;
  correctAnswer: string;
  testCases?: any[];
  templateCode?: string;
  language?: string;
  points: number;
  tags: string[];
  knowledgePoints: string[];
  hasMedia: boolean;
  mediaUrl?: string;
  mediaType?: string;
  usageCount: number;
  correctRate: number;
  status: EntityStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  creator?: {
    id: string;
    username: string;
    displayName: string;
  };
}

export interface PaperGenerationStrategy {
  id: string;
  name: string;
  description?: string;
  totalPoints: number;
  timeLimitMinutes: number;
  questionDistribution: Record<QuestionType, number>;
  difficultyDistribution: Record<number, number>;
  knowledgePointDistribution: Record<string, number>;
  randomSeed?: string;
  status: EntityStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface GeneratedPaper {
  id: string;
  strategyId: string;
  title: string;
  description?: string;
  questionIds: string[];
  configData: any;
  createdAt: string;
  questions?: QuestionBankQuestion[];
  statistics?: {
    totalQuestions: number;
    totalPoints: number;
    averageDifficulty: number;
    difficultyDistribution: Record<number, number>;
    questionTypeDistribution: Record<QuestionType, number>;
    knowledgePointCoverage: Record<string, number>;
  };
}