// 课程管理相关类型定义

export interface Course {
  id: string;
  title: string;
  description: string;
  shortDescription: string;
  instructorId: string;
  instructor: User;
  categoryId: string;
  category: CourseCategory;
  thumbnail: string | null;
  price: number;
  originalPrice?: number;
  currency: string;
  language: string;
  level: CourseLevel;
  status: CourseStatus;
  duration: number; // 总时长（分钟）
  totalLessons: number;
  totalStudents: number;
  rating: number;
  reviewCount: number;
  tags: string[];
  requirements: string[];
  objectives: string[];
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
  chapters?: Chapter[];
  enrollments?: Enrollment[];
  reviews?: Review[];
}

export interface Chapter {
  id: string;
  courseId: string;
  title: string;
  description?: string;
  orderIndex: number;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
  lessons?: Lesson[];
}

export interface Lesson {
  id: string;
  chapterId: string;
  title: string;
  description?: string;
  contentType: LessonContentType;
  contentUrl?: string;
  duration: number; // 时长（分钟）
  orderIndex: number;
  isPreview: boolean;
  isPublished: boolean;
  resources?: LessonResource[];
  createdAt: string;
  updatedAt: string;
  progress?: LessonProgress;
}

export interface LessonResource {
  id: string;
  lessonId: string;
  name: string;
  type: ResourceType;
  url: string;
  size?: number;
  createdAt: string;
}

export interface Enrollment {
  id: string;
  userId: string;
  courseId: string;
  enrolledAt: string;
  completedAt?: string;
  progress: number; // 0-100
  lastAccessedAt?: string;
  status: EnrollmentStatus;
  certificate?: Certificate;
  lessonProgresses?: LessonProgress[];
}

export interface LessonProgress {
  id: string;
  userId: string;
  lessonId: string;
  isCompleted: boolean;
  completedAt?: string;
  watchTime: number; // 观看时长（秒）
  lastPosition: number; // 最后观看位置（秒）
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  userId: string;
  courseId: string;
  rating: number; // 1-5
  comment: string;
  isPublic: boolean;
  helpfulCount: number;
  createdAt: string;
  updatedAt: string;
  user: User;
}

export interface Certificate {
  id: string;
  userId: string;
  courseId: string;
  certificateUrl: string;
  issuedAt: string;
  verificationCode: string;
}

export interface CourseCategory {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  parentId?: string;
  orderIndex: number;
  isActive: boolean;
  children?: CourseCategory[];
  courseCount?: number;
}

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  avatar?: string;
  bio?: string;
  role: UserRole;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

// 枚举类型
export enum CourseLevel {
  BEGINNER = 'beginner',
  INTERMEDIATE = 'intermediate',
  ADVANCED = 'advanced',
  ALL_LEVELS = 'all_levels'
}

export enum CourseStatus {
  DRAFT = 'draft',
  PUBLISHED = 'published',
  ARCHIVED = 'archived',
  UNDER_REVIEW = 'under_review'
}

export enum LessonContentType {
  VIDEO = 'video',
  TEXT = 'text',
  QUIZ = 'quiz',
  ASSIGNMENT = 'assignment',
  DOCUMENT = 'document',
  AUDIO = 'audio'
}

export enum ResourceType {
  PDF = 'pdf',
  DOC = 'doc',
  LINK = 'link',
  CODE = 'code',
  IMAGE = 'image',
  VIDEO = 'video'
}

export enum EnrollmentStatus {
  ACTIVE = 'active',
  COMPLETED = 'completed',
  DROPPED = 'dropped',
  SUSPENDED = 'suspended'
}

export enum UserRole {
  STUDENT = 'student',
  INSTRUCTOR = 'instructor',
  ADMIN = 'admin'
}

// API 请求/响应类型
export interface CourseListRequest {
  page?: number;
  limit?: number;
  categoryId?: string;
  instructorId?: string;
  level?: CourseLevel;
  status?: CourseStatus;
  search?: string;
  sortBy?: 'title' | 'createdAt' | 'rating' | 'students' | 'price';
  sortOrder?: 'asc' | 'desc';
  minPrice?: number;
  maxPrice?: number;
  language?: string;
  tags?: string[];
}

export interface CourseListResponse {
  courses: Course[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  filters: {
    categories: CourseCategory[];
    instructors: User[];
    levels: CourseLevel[];
    languages: string[];
  };
}

export interface CreateCourseRequest {
  title: string;
  description: string;
  shortDescription: string;
  categoryId: string;
  price: number;
  originalPrice?: number;
  currency: string;
  language: string;
  level: CourseLevel;
  tags: string[];
  requirements: string[];
  objectives: string[];
  thumbnail?: File;
}

export interface UpdateCourseRequest extends Partial<CreateCourseRequest> {
  status?: CourseStatus;
}

export interface ChapterRequest {
  title: string;
  description?: string;
  orderIndex: number;
  isPublished: boolean;
}

export interface LessonRequest {
  chapterId: string;
  title: string;
  description?: string;
  contentType: LessonContentType;
  contentUrl?: string;
  duration: number;
  orderIndex: number;
  isPreview: boolean;
  isPublished: boolean;
  resources?: Omit<LessonResource, 'id' | 'lessonId' | 'createdAt'>[];
}

export interface ReviewRequest {
  rating: number;
  comment: string;
  isPublic: boolean;
}

export interface SearchFilters {
  query: string;
  categories: string[];
  levels: CourseLevel[];
  priceRange: [number, number];
  languages: string[];
  rating: number;
  duration: [number, number];
  hasCertificate: boolean;
  sortBy: string;
}

export interface CourseStats {
  totalCourses: number;
  publishedCourses: number;
  draftCourses: number;
  totalStudents: number;
  totalRevenue: number;
  averageRating: number;
  completionRate: number;
  recentEnrollments: Enrollment[];
  popularCourses: Course[];
}

export interface InstructorDashboard {
  stats: CourseStats;
  recentCourses: Course[];
  pendingReviews: Review[];
  revenueChart: Array<{
    date: string;
    revenue: number;
    enrollments: number;
  }>;
}

export interface StudentDashboard {
  enrolledCourses: Course[];
  inProgressCourses: Course[];
  completedCourses: Course[];
  recentProgress: LessonProgress[];
  achievements: Achievement[];
  learningStats: {
    totalHours: number;
    completedLessons: number;
    certificates: number;
    streak: number;
  };
}

export interface Achievement {
  id: string;
  name: string;
  description: string;
  icon: string;
  earnedAt: string;
}

// 文件上传相关类型
export interface FileUploadResponse {
  url: string;
  filename: string;
  size: number;
  mimeType: string;
}

export interface UploadProgress {
  loaded: number;
  total: number;
  percentage: number;
}

// 表单验证类型
export interface CourseFormErrors {
  title?: string;
  description?: string;
  shortDescription?: string;
  categoryId?: string;
  price?: string;
  language?: string;
  level?: string;
  requirements?: string;
  objectives?: string;
  thumbnail?: string;
}

export interface ChapterFormErrors {
  title?: string;
  description?: string;
}

export interface LessonFormErrors {
  title?: string;
  description?: string;
  contentUrl?: string;
  duration?: string;
  resources?: string;
}