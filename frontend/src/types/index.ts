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

// Authentication types
export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  avatar?: string;
}

export interface AuthState {
  user: AuthUser | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
}

// Course types
export interface Course {
  id: string;
  title: string;
  description: string;
  content: string;
  instructorId: string;
  instructor: User;
  category: CourseCategory;
  level: CourseLevel;
  duration: number; // in minutes
  price: number;
  thumbnail?: string;
  tags: string[];
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export enum CourseCategory {
  PROGRAMMING = 'PROGRAMMING',
  DESIGN = 'DESIGN',
  BUSINESS = 'BUSINESS',
  MARKETING = 'MARKETING',
  DATA_SCIENCE = 'DATA_SCIENCE',
  AI_ML = 'AI_ML',
  LANGUAGE = 'LANGUAGE',
  OTHER = 'OTHER',
}

export enum CourseLevel {
  BEGINNER = 'BEGINNER',
  INTERMEDIATE = 'INTERMEDIATE',
  ADVANCED = 'ADVANCED',
}

// Lesson types
export interface Lesson {
  id: string;
  title: string;
  content: string;
  courseId: string;
  course: Course;
  order: number;
  duration: number; // in minutes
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

// Progress types
export interface CourseProgress {
  id: string;
  userId: string;
  user: User;
  courseId: string;
  course: Course;
  completedLessons: string[]; // lesson IDs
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
  watchTime: number; // in seconds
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

// Quiz types
export interface Quiz {
  id: string;
  title: string;
  description?: string;
  courseId: string;
  course: Course;
  questions: QuizQuestion[];
  timeLimit?: number; // in minutes
  passingScore: number; // percentage
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface QuizQuestion {
  id: string;
  question: string;
  type: QuestionType;
  options?: string[]; // for multiple choice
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

// Form types
export interface SignInForm {
  email: string;
  password: string;
}

export interface SignUpForm {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  role: UserRole;
}

export interface CourseForm {
  title: string;
  description: string;
  content: string;
  category: CourseCategory;
  level: CourseLevel;
  duration: number;
  price: number;
  tags: string[];
}

export interface LessonForm {
  title: string;
  content: string;
  duration: number;
  videoUrl?: string;
}

// UI State types
export interface LoadingState {
  isLoading: boolean;
  error?: string;
}

export interface ModalState {
  isOpen: boolean;
  data?: any;
}