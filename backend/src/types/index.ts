// User types
export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatar?: string;
  createdAt: Date;
  updatedAt: Date;
}

export enum UserRole {
  ADMIN = 'ADMIN',
  INSTRUCTOR = 'INSTRUCTOR',
  STUDENT = 'STUDENT',
}

export interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

export interface UpdateUserInput {
  name?: string;
  avatar?: string;
  preferences?: Record<string, any>;
}

// Authentication types
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatar?: string;
}

export interface SignInInput {
  email: string;
  password: string;
}

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
}

export interface AuthResponse {
  user: AuthUser;
  token: string;
  refreshToken: string;
}

export interface JwtPayload {
  userId: string;
  email: string;
  role: UserRole;
  iat: number;
  exp: number;
}

// Course Management Types (aligned with Prisma schema)

export enum UserRole {
  ADMIN = 'ADMIN',
  INSTRUCTOR = 'INSTRUCTOR',
  STUDENT = 'STUDENT',
}

export enum UserStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  SUSPENDED = 'SUSPENDED',
  DELETED = 'DELETED',
}

export enum EntityStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED',
  DELETED = 'DELETED',
}

export enum CourseStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED',
  DELETED = 'DELETED',
}

export enum EnrollmentType {
  OPEN = 'OPEN',
  INVITATION = 'INVITATION',
  PAYMENT = 'PAYMENT',
}

export enum MaterialType {
  DOCUMENT = 'DOCUMENT',
  VIDEO = 'VIDEO',
  AUDIO = 'AUDIO',
  IMAGE = 'IMAGE',
  QUIZ = 'QUIZ',
  ASSIGNMENT = 'ASSIGNMENT',
  LINK = 'LINK',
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
}

export enum AttemptStatus {
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  TIMEOUT = 'TIMEOUT',
  ABANDONED = 'ABANDONED',
}

export enum LearningStatus {
  NOT_STARTED = 'NOT_STARTED',
  IN_PROGRESS = 'IN_PROGRESS',
  COMPLETED = 'COMPLETED',
  SKIPPED = 'SKIPPED',
}

// Course Category
export interface CourseCategory {
  id: bigint;
  name: string;
  code: string;
  description?: string;
  parentId?: bigint;
  parent?: CourseCategory;
  children?: CourseCategory[];
  iconUrl?: string;
  sortOrder: number;
  status: EntityStatus;
  createdAt: Date;
  courses?: Course[];
}

export interface CreateCourseCategoryInput {
  name: string;
  code: string;
  description?: string;
  parentId?: bigint;
  iconUrl?: string;
  sortOrder?: number;
}

export interface UpdateCourseCategoryInput {
  name?: string;
  description?: string;
  parentId?: bigint;
  iconUrl?: string;
  sortOrder?: number;
  status?: EntityStatus;
}

// Course
export interface Course {
  id: bigint;
  title: string;
  description?: string;
  code: string;
  categoryId?: bigint;
  category?: CourseCategory;
  tags: string[];
  difficultyLevel: number;
  estimatedHours?: number;
  thumbnailUrl?: string;
  status: CourseStatus;
  isPublic: boolean;
  enrollmentType: EnrollmentType;
  price: number;
  currency: string;
  maxEnrollments?: number;
  currentEnrollments: number;
  ratingAvg: number;
  ratingCount: number;
  viewCount: number;
  createdBy: bigint;
  creator: User;
  publishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
  modules?: CourseModule[];
  enrollments?: CourseEnrollment[];
  quizzes?: Quiz[];
  certificates?: Certificate[];
}

export interface CreateCourseInput {
  title: string;
  description?: string;
  code: string;
  categoryId?: bigint;
  tags?: string[];
  difficultyLevel?: number;
  estimatedHours?: number;
  thumbnailUrl?: string;
  isPublic?: boolean;
  enrollmentType?: EnrollmentType;
  price?: number;
  currency?: string;
  maxEnrollments?: number;
}

export interface UpdateCourseInput {
  title?: string;
  description?: string;
  categoryId?: bigint;
  tags?: string[];
  difficultyLevel?: number;
  estimatedHours?: number;
  thumbnailUrl?: string;
  status?: CourseStatus;
  isPublic?: boolean;
  enrollmentType?: EnrollmentType;
  price?: number;
  currency?: string;
  maxEnrollments?: number;
}

// Course Module
export interface CourseModule {
  id: bigint;
  courseId: bigint;
  course: Course;
  title: string;
  description?: string;
  orderIndex: number;
  estimatedMinutes?: number;
  isMandatory: boolean;
  status: EntityStatus;
  createdAt: Date;
  updatedAt: Date;
  materials?: CourseMaterial[];
  quizzes?: Quiz[];
  learningProgress?: LearningProgress[];
}

export interface CreateCourseModuleInput {
  courseId: bigint;
  title: string;
  description?: string;
  orderIndex: number;
  estimatedMinutes?: number;
  isMandatory?: boolean;
}

export interface UpdateCourseModuleInput {
  title?: string;
  description?: string;
  orderIndex?: number;
  estimatedMinutes?: number;
  isMandatory?: boolean;
  status?: EntityStatus;
}

// Course Material
export interface CourseMaterial {
  id: bigint;
  moduleId: bigint;
  module: CourseModule;
  title: string;
  description?: string;
  type: MaterialType;
  fileUrl?: string;
  fileName?: string;
  fileSize?: bigint;
  fileFormat?: string;
  durationSeconds?: number;
  downloadUrl?: string;
  embedCode?: string;
  orderIndex: number;
  isDownloadable: boolean;
  isMandatory: boolean;
  version: number;
  status: EntityStatus;
  metadata: any;
  createdAt: Date;
  updatedAt: Date;
  learningProgress?: LearningProgress[];
}

export interface CreateCourseMaterialInput {
  moduleId: bigint;
  title: string;
  description?: string;
  type: MaterialType;
  fileUrl?: string;
  fileName?: string;
  fileSize?: bigint;
  fileFormat?: string;
  durationSeconds?: number;
  downloadUrl?: string;
  embedCode?: string;
  orderIndex: number;
  isDownloadable?: boolean;
  isMandatory?: boolean;
  metadata?: any;
}

export interface UpdateCourseMaterialInput {
  title?: string;
  description?: string;
  fileUrl?: string;
  fileName?: string;
  fileSize?: bigint;
  fileFormat?: string;
  durationSeconds?: number;
  downloadUrl?: string;
  embedCode?: string;
  orderIndex?: number;
  isDownloadable?: boolean;
  isMandatory?: boolean;
  status?: EntityStatus;
  metadata?: any;
}

// Course Enrollment
export interface CourseEnrollment {
  id: bigint;
  userId: bigint;
  user: User;
  courseId: bigint;
  course: Course;
  enrolledAt: Date;
  completedAt?: Date;
  progressPercentage: number;
  status: LearningStatus;
  certificateUrl?: string;
  lastAccessedAt: Date;
  certificates?: Certificate[];
}

export interface CreateCourseEnrollmentInput {
  userId: bigint;
  courseId: bigint;
}

export interface UpdateCourseEnrollmentInput {
  progressPercentage?: number;
  status?: LearningStatus;
  certificateUrl?: string;
}

// Quiz
export interface Quiz {
  id: bigint;
  title: string;
  description?: string;
  type: QuizType;
  courseId?: bigint;
  course?: Course;
  moduleId?: bigint;
  module?: CourseModule;
  timeLimitMinutes?: number;
  maxAttempts: number;
  passingScore?: number;
  randomizeQuestions: boolean;
  randomizeAnswers: boolean;
  showAnswersAfter: boolean;
  allowReview: boolean;
  status: EntityStatus;
  createdBy: bigint;
  creator: User;
  createdAt: Date;
  updatedAt: Date;
  questions?: QuizQuestion[];
  attempts?: QuizAttempt[];
}

export interface CreateQuizInput {
  title: string;
  description?: string;
  type?: QuizType;
  courseId?: bigint;
  moduleId?: bigint;
  timeLimitMinutes?: number;
  maxAttempts?: number;
  passingScore?: number;
  randomizeQuestions?: boolean;
  randomizeAnswers?: boolean;
  showAnswersAfter?: boolean;
  allowReview?: boolean;
}

export interface UpdateQuizInput {
  title?: string;
  description?: string;
  type?: QuizType;
  timeLimitMinutes?: number;
  maxAttempts?: number;
  passingScore?: number;
  randomizeQuestions?: boolean;
  randomizeAnswers?: boolean;
  showAnswersAfter?: boolean;
  allowReview?: boolean;
  status?: EntityStatus;
}

// Quiz Question
export interface QuizQuestion {
  id: bigint;
  quizId: bigint;
  quiz: Quiz;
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
  metadata: any;
  createdAt: Date;
  updatedAt: Date;
  answers?: QuizAnswer[];
  attemptAnswers?: QuizAttemptAnswer[];
}

export interface CreateQuizQuestionInput {
  quizId: bigint;
  questionText: string;
  questionType: QuestionType;
  explanation?: string;
  difficultyLevel?: number;
  points?: number;
  orderIndex?: number;
  timeLimitSeconds?: number;
  mediaUrl?: string;
  mediaType?: string;
  tags?: string[];
  metadata?: any;
  answers?: CreateQuizAnswerInput[];
}

export interface UpdateQuizQuestionInput {
  questionText?: string;
  explanation?: string;
  difficultyLevel?: number;
  points?: number;
  orderIndex?: number;
  timeLimitSeconds?: number;
  hasMedia?: boolean;
  mediaUrl?: string;
  mediaType?: string;
  tags?: string[];
  metadata?: any;
}

// Quiz Answer
export interface QuizAnswer {
  id: bigint;
  questionId: bigint;
  question: QuizQuestion;
  answerText: string;
  isCorrect: boolean;
  orderIndex?: number;
  explanation?: string;
  feedback?: string;
  createdAt: Date;
  attemptAnswers?: QuizAttemptAnswer[];
}

export interface CreateQuizAnswerInput {
  answerText: string;
  isCorrect: boolean;
  orderIndex?: number;
  explanation?: string;
  feedback?: string;
}

// Quiz Attempt
export interface QuizAttempt {
  id: bigint;
  quizId: bigint;
  quiz: Quiz;
  userId: bigint;
  user: User;
  attemptNumber: number;
  startedAt: Date;
  completedAt?: Date;
  timeTakenSeconds?: number;
  totalPoints?: number;
  earnedPoints?: number;
  scorePercentage?: number;
  status: AttemptStatus;
  answersData: any;
  feedbackData: any;
  createdAt: Date;
  updatedAt: Date;
  answers?: QuizAttemptAnswer[];
}

export interface CreateQuizAttemptInput {
  quizId: bigint;
  userId: bigint;
  attemptNumber: number;
}

export interface UpdateQuizAttemptInput {
  completedAt?: Date;
  timeTakenSeconds?: number;
  totalPoints?: number;
  earnedPoints?: number;
  scorePercentage?: number;
  status?: AttemptStatus;
  answersData?: any;
  feedbackData?: any;
}

// Quiz Attempt Answer
export interface QuizAttemptAnswer {
  id: bigint;
  attemptId: bigint;
  attempt: QuizAttempt;
  questionId: bigint;
  question: QuizQuestion;
  answerId?: bigint;
  answer?: QuizAnswer;
  answerText?: string;
  isCorrect?: boolean;
  pointsEarned: number;
  timeTakenSeconds?: number;
  answeredAt: Date;
}

// Learning Progress
export interface LearningProgress {
  id: bigint;
  userId: bigint;
  user: User;
  courseId?: bigint;
  course?: Course;
  moduleId?: bigint;
  module?: CourseModule;
  materialId?: bigint;
  material?: CourseMaterial;
  status: LearningStatus;
  progressPercentage: number;
  timeSpentSeconds: number;
  lastPosition: number;
  completionDate?: Date;
  lastAccessedAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateLearningProgressInput {
  userId: bigint;
  courseId?: bigint;
  moduleId?: bigint;
  materialId?: bigint;
  status?: LearningStatus;
  progressPercentage?: number;
  timeSpentSeconds?: number;
  lastPosition?: number;
}

export interface UpdateLearningProgressInput {
  status?: LearningStatus;
  progressPercentage?: number;
  timeSpentSeconds?: number;
  lastPosition?: number;
  completionDate?: Date;
}

// Certificate
export interface Certificate {
  id: bigint;
  userId: bigint;
  user: User;
  courseId: bigint;
  course: Course;
  certificateUrl: string;
  issuedAt: Date;
  verifiedAt?: Date;
  verificationCode: string;
  enrollment?: CourseEnrollment;
}

export interface CreateCertificateInput {
  userId: bigint;
  courseId: bigint;
  certificateUrl: string;
  verificationCode: string;
}

// Query and Filter Types
export interface CourseQuery extends PaginationQuery {
  categoryId?: bigint;
  difficultyLevel?: number;
  isPublic?: boolean;
  status?: CourseStatus;
  enrollmentType?: EnrollmentType;
  minPrice?: number;
  maxPrice?: number;
  tags?: string[];
  createdBy?: bigint;
}

export interface ModuleQuery extends PaginationQuery {
  courseId: bigint;
  status?: EntityStatus;
}

export interface MaterialQuery extends PaginationQuery {
  moduleId: bigint;
  type?: MaterialType;
  status?: EntityStatus;
}

export interface EnrollmentQuery extends PaginationQuery {
  userId?: bigint;
  courseId?: bigint;
  status?: LearningStatus;
}

export interface QuizQuery extends PaginationQuery {
  courseId?: bigint;
  moduleId?: bigint;
  type?: QuizType;
  status?: EntityStatus;
  createdBy?: bigint;
}

// Bulk Operations
export interface BulkOperationInput {
  ids: bigint[];
  action: 'publish' | 'archive' | 'delete' | 'activate' | 'deactivate';
}

export interface BulkOperationResult {
  success: bigint[];
  failed: bigint[];
  errors: string[];
}

// Analytics Types
export interface CourseAnalytics {
  courseId: bigint;
  totalEnrollments: number;
  activeEnrollments: number;
  completedEnrollments: number;
  averageProgress: number;
  averageCompletionTime: number;
  totalRevenue: number;
  averageRating: number;
  recentActivity: number;
}

export interface ModuleAnalytics {
  moduleId: bigint;
  totalStudents: number;
  completionRate: number;
  averageTimeSpent: number;
  dropOffPoints: number[];
}

export interface MaterialAnalytics {
  materialId: bigint;
  totalViews: number;
  uniqueViews: number;
  averageWatchTime: number;
  completionRate: number;
  downloadCount: number;
}

// Lesson types
export interface Lesson {
  id: string;
  title: string;
  content: string;
  courseId: string;
  course: Course;
  order: number;
  duration: number;
  videoUrl?: string;
  resources: LessonResource[];
  createdAt: Date;
  updatedAt: Date;
}

export interface LessonResource {
  id: string;
  name: string;
  type: ResourceType;
  url: string;
  size?: number;
  lessonId: string;
  lesson: Lesson;
}

export enum ResourceType {
  PDF = 'PDF',
  VIDEO = 'VIDEO',
  AUDIO = 'AUDIO',
  IMAGE = 'IMAGE',
  LINK = 'LINK',
  DOCUMENT = 'DOCUMENT',
}

export interface CreateLessonInput {
  title: string;
  content: string;
  courseId: string;
  order: number;
  duration: number;
  videoUrl?: string;
}

// Progress types
export interface CourseProgress {
  id: string;
  userId: string;
  user: User;
  courseId: string;
  course: Course;
  completedLessons: string[];
  progressPercentage: number;
  startedAt: Date;
  completedAt?: Date;
  lastAccessedAt: Date;
}

export interface LessonProgress {
  id: string;
  userId: string;
  user: User;
  lessonId: string;
  lesson: Lesson;
  isCompleted: boolean;
  watchTime: number;
  completedAt?: Date;
}

// AI Chat types
export interface ChatMessage {
  id: string;
  content: string;
  role: MessageRole;
  userId: string;
  user: User;
  courseId?: string;
  course?: Course;
  createdAt: Date;
}

export enum MessageRole {
  USER = 'USER',
  ASSISTANT = 'ASSISTANT',
  SYSTEM = 'SYSTEM',
}

export interface ChatSession {
  id: string;
  title: string;
  userId: string;
  user: User;
  courseId?: string;
  course?: Course;
  messages: ChatMessage[];
  createdAt: Date;
  updatedAt: Date;
}

export interface SendMessageInput {
  sessionId?: string;
  content: string;
  courseId?: string;
}

// Quiz types
export interface Quiz {
  id: string;
  title: string;
  description?: string;
  courseId: string;
  course: Course;
  questions: QuizQuestion[];
  timeLimit?: number;
  passingScore: number;
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface QuizQuestion {
  id: string;
  question: string;
  type: QuestionType;
  options?: string[];
  correctAnswer: string;
  explanation?: string;
  quizId: string;
  quiz: Quiz;
  order: number;
}

export enum QuestionType {
  MULTIPLE_CHOICE = 'MULTIPLE_CHOICE',
  TRUE_FALSE = 'TRUE_FALSE',
  SHORT_ANSWER = 'SHORT_ANSWER',
  ESSAY = 'ESSAY',
}

export interface QuizSubmission {
  id: string;
  quizId: string;
  quiz: Quiz;
  userId: string;
  user: User;
  answers: QuizAnswer[];
  score: number;
  percentage: number;
  passed: boolean;
  startedAt: Date;
  completedAt: Date;
}

export interface QuizAnswer {
  id: string;
  questionId: string;
  question: QuizQuestion;
  answer: string;
  isCorrect: boolean;
  submissionId: string;
  submission: QuizSubmission;
}

// Certificate types
export interface Certificate {
  id: string;
  userId: string;
  user: User;
  courseId: string;
  course: Course;
  certificateUrl: string;
  issuedAt: Date;
  verifiedAt?: Date;
}

// API Response types
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface PaginationQuery {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
  search?: string;
}

// Error types
export interface AppError extends Error {
  statusCode: number;
  isOperational: boolean;
}

export interface ValidationError {
  field: string;
  message: string;
}

// File upload types
export interface FileUpload {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  size: number;
  destination: string;
  filename: string;
  path: string;
  buffer?: Buffer;
}

export interface UploadResult {
  url: string;
  filename: string;
  size: number;
  mimetype: string;
}

// Database types
export interface DatabaseConfig {
  url: string;
  ssl?: boolean;
  maxConnections?: number;
  connectionTimeoutMillis?: number;
}

// Email types
export interface EmailOptions {
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  template?: string;
  templateData?: Record<string, any>;
}

// Logging types
export interface LogInfo {
  message: string;
  level: 'error' | 'warn' | 'info' | 'debug';
  timestamp?: Date;
  userId?: string;
  requestId?: string;
  metadata?: Record<string, any>;
}

// Cache types
export interface CacheOptions {
  ttl?: number; // time to live in seconds
  tags?: string[];
}

// Rate limiting types
export interface RateLimitConfig {
  windowMs: number;
  max: number;
  message?: string;
  standardHeaders?: boolean;
  legacyHeaders?: boolean;
}