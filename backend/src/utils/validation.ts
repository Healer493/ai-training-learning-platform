import Joi from 'joi';
import { UserRole, CourseCategory, CourseLevel } from '@/types';

// Authentication validation schemas
export const signInSchema = Joi.object({
  email: Joi.string().email().required().messages({
    'string.email': 'Please enter a valid email address',
    'any.required': 'Email is required',
  }),
  password: Joi.string().min(6).required().messages({
    'string.min': 'Password must be at least 6 characters long',
    'any.required': 'Password is required',
  }),
});

export const signUpSchema = Joi.object({
  name: Joi.string().min(2).max(50).required().messages({
    'string.min': 'Name must be at least 2 characters long',
    'string.max': 'Name must not exceed 50 characters',
    'any.required': 'Name is required',
  }),
  email: Joi.string().email().required().messages({
    'string.email': 'Please enter a valid email address',
    'any.required': 'Email is required',
  }),
  password: Joi.string()
    .min(8)
    .pattern(new RegExp('^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&])[A-Za-z\\d@$!%*?&]'))
    .required()
    .messages({
      'string.min': 'Password must be at least 8 characters long',
      'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
      'any.required': 'Password is required',
    }),
  confirmPassword: Joi.string().valid(Joi.ref('password')).required().messages({
    'any.only': 'Passwords do not match',
    'any.required': 'Please confirm your password',
  }),
  role: Joi.string()
    .valid(...Object.values(UserRole))
    .default(UserRole.STUDENT),
});

export const forgotPasswordSchema = Joi.object({
  email: Joi.string().email().required().messages({
    'string.email': 'Please enter a valid email address',
    'any.required': 'Email is required',
  }),
});

export const resetPasswordSchema = Joi.object({
  token: Joi.string().required().messages({
    'any.required': 'Reset token is required',
  }),
  password: Joi.string()
    .min(8)
    .pattern(new RegExp('^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&])[A-Za-z\\d@$!%*?&]'))
    .required()
    .messages({
      'string.min': 'Password must be at least 8 characters long',
      'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
      'any.required': 'Password is required',
    }),
  confirmPassword: Joi.string().valid(Joi.ref('password')).required().messages({
    'any.only': 'Passwords do not match',
    'any.required': 'Please confirm your password',
  }),
});

export const changePasswordSchema = Joi.object({
  currentPassword: Joi.string().required().messages({
    'any.required': 'Current password is required',
  }),
  newPassword: Joi.string()
    .min(8)
    .pattern(new RegExp('^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[@$!%*?&])[A-Za-z\\d@$!%*?&]'))
    .required()
    .messages({
      'string.min': 'Password must be at least 8 characters long',
      'string.pattern.base': 'Password must contain at least one uppercase letter, one lowercase letter, one number, and one special character',
      'any.required': 'New password is required',
    }),
  confirmNewPassword: Joi.string().valid(Joi.ref('newPassword')).required().messages({
    'any.only': 'Passwords do not match',
    'any.required': 'Please confirm your new password',
  }),
});

// Course validation schemas
export const createCourseSchema = Joi.object({
  title: Joi.string().min(3).max(200).required().messages({
    'string.min': 'Title must be at least 3 characters long',
    'string.max': 'Title must not exceed 200 characters',
    'any.required': 'Title is required',
  }),
  description: Joi.string().min(10).max(1000).required().messages({
    'string.min': 'Description must be at least 10 characters long',
    'string.max': 'Description must not exceed 1000 characters',
    'any.required': 'Description is required',
  }),
  content: Joi.string().min(50).required().messages({
    'string.min': 'Content must be at least 50 characters long',
    'any.required': 'Content is required',
  }),
  category: Joi.string()
    .valid(...Object.values(CourseCategory))
    .required()
    .messages({
      'any.required': 'Category is required',
    }),
  level: Joi.string()
    .valid(...Object.values(CourseLevel))
    .required()
    .messages({
      'any.required': 'Level is required',
    }),
  duration: Joi.number().integer().min(1).required().messages({
    'number.base': 'Duration must be a number',
    'number.integer': 'Duration must be an integer',
    'number.min': 'Duration must be at least 1 minute',
    'any.required': 'Duration is required',
  }),
  price: Joi.number().min(0).default(0).messages({
    'number.base': 'Price must be a number',
    'number.min': 'Price cannot be negative',
  }),
  tags: Joi.array().items(Joi.string().min(1).max(50)).default([]).messages({
    'array.base': 'Tags must be an array',
  }),
});

export const updateCourseSchema = createCourseSchema.fork(
  ['title', 'description', 'content', 'category', 'level', 'duration'],
  (schema) => schema.optional()
);

// Lesson validation schemas
export const createLessonSchema = Joi.object({
  title: Joi.string().min(3).max(200).required().messages({
    'string.min': 'Title must be at least 3 characters long',
    'string.max': 'Title must not exceed 200 characters',
    'any.required': 'Title is required',
  }),
  content: Joi.string().min(50).required().messages({
    'string.min': 'Content must be at least 50 characters long',
    'any.required': 'Content is required',
  }),
  courseId: Joi.string().required().messages({
    'any.required': 'Course ID is required',
  }),
  order: Joi.number().integer().min(1).required().messages({
    'number.base': 'Order must be a number',
    'number.integer': 'Order must be an integer',
    'number.min': 'Order must be at least 1',
    'any.required': 'Order is required',
  }),
  duration: Joi.number().integer().min(1).required().messages({
    'number.base': 'Duration must be a number',
    'number.integer': 'Duration must be an integer',
    'number.min': 'Duration must be at least 1 minute',
    'any.required': 'Duration is required',
  }),
  videoUrl: Joi.string().uri().optional().allow('').messages({
    'string.uri': 'Video URL must be a valid URL',
  }),
});

// Quiz validation schemas
export const createQuizSchema = Joi.object({
  title: Joi.string().min(3).max(200).required().messages({
    'string.min': 'Title must be at least 3 characters long',
    'string.max': 'Title must not exceed 200 characters',
    'any.required': 'Title is required',
  }),
  description: Joi.string().max(1000).optional(),
  courseId: Joi.string().required().messages({
    'any.required': 'Course ID is required',
  }),
  timeLimit: Joi.number().integer().min(1).optional().messages({
    'number.base': 'Time limit must be a number',
    'number.integer': 'Time limit must be an integer',
    'number.min': 'Time limit must be at least 1 minute',
  }),
  passingScore: Joi.number().min(0).max(100).required().messages({
    'number.base': 'Passing score must be a number',
    'number.min': 'Passing score cannot be negative',
    'number.max': 'Passing score cannot exceed 100',
    'any.required': 'Passing score is required',
  }),
});

// Query parameter validation schemas
export const paginationSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1).messages({
    'number.base': 'Page must be a number',
    'number.integer': 'Page must be an integer',
    'number.min': 'Page must be at least 1',
  }),
  limit: Joi.number().integer().min(1).max(100).default(10).messages({
    'number.base': 'Limit must be a number',
    'number.integer': 'Limit must be an integer',
    'number.min': 'Limit must be at least 1',
    'number.max': 'Limit cannot exceed 100',
  }),
  search: Joi.string().max(100).optional().messages({
    'string.max': 'Search term must not exceed 100 characters',
  }),
  sortBy: Joi.string().optional(),
  sortOrder: Joi.string().valid('asc', 'desc').default('desc').messages({
    'any.only': 'Sort order must be either asc or desc',
  }),
});

// User profile validation schemas
export const updateProfileSchema = Joi.object({
  name: Joi.string().min(2).max(50).optional().messages({
    'string.min': 'Name must be at least 2 characters long',
    'string.max': 'Name must not exceed 50 characters',
  }),
  avatar: Joi.string().uri().optional().allow('').messages({
    'string.uri': 'Avatar must be a valid URL',
  }),
  preferences: Joi.object().optional(),
});

export default {
  signInSchema,
  signUpSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  changePasswordSchema,
  createCourseSchema,
  updateCourseSchema,
  createLessonSchema,
  createQuizSchema,
  paginationSchema,
  updateProfileSchema,
};