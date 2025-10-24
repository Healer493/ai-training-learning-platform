import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';
import { storage } from './utils';
import { ApiResponse } from '@/types';

// API base URL
const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';

// Create axios instance
const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config: AxiosRequestConfig) => {
    const token = storage.get<string>('token');

    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle common errors
api.interceptors.response.use(
  (response: AxiosResponse) => {
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    // Handle 401 Unauthorized - token refresh
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      try {
        const refreshToken = storage.get<string>('refreshToken');

        if (refreshToken) {
          const response = await axios.post(`${API_BASE_URL}/auth/refresh`, {
            refreshToken,
          });

          const { token } = response.data.data;
          storage.set('token', token);

          // Retry the original request
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return api(originalRequest);
        }
      } catch (refreshError) {
        // Refresh token failed, logout user
        storage.remove('token');
        storage.remove('refreshToken');
        storage.remove('user');

        // Redirect to login page
        if (typeof window !== 'undefined') {
          window.location.href = '/auth/signin';
        }
      }
    }

    return Promise.reject(error);
  }
);

// API wrapper functions
export const apiClient = {
  // GET request
  get: async <T>(url: string, config?: AxiosRequestConfig): Promise<T> => {
    try {
      const response = await api.get<ApiResponse<T>>(url, config);
      return response.data.data as T;
    } catch (error) {
      throw handleApiError(error);
    }
  },

  // POST request
  post: async <T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> => {
    try {
      const response = await api.post<ApiResponse<T>>(url, data, config);
      return response.data.data as T;
    } catch (error) {
      throw handleApiError(error);
    }
  },

  // PUT request
  put: async <T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> => {
    try {
      const response = await api.put<ApiResponse<T>>(url, data, config);
      return response.data.data as T;
    } catch (error) {
      throw handleApiError(error);
    }
  },

  // PATCH request
  patch: async <T>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> => {
    try {
      const response = await api.patch<ApiResponse<T>>(url, data, config);
      return response.data.data as T;
    } catch (error) {
      throw handleApiError(error);
    }
  },

  // DELETE request
  delete: async <T>(url: string, config?: AxiosRequestConfig): Promise<T> => {
    try {
      const response = await api.delete<ApiResponse<T>>(url, config);
      return response.data.data as T;
    } catch (error) {
      throw handleApiError(error);
    }
  },

  // Upload file
  upload: async <T>(url: string, file: File, onProgress?: (progress: number) => void): Promise<T> => {
    try {
      const formData = new FormData();
      formData.append('file', file);

      const config: AxiosRequestConfig = {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        onUploadProgress: (progressEvent) => {
          if (onProgress && progressEvent.total) {
            const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            onProgress(progress);
          }
        },
      };

      const response = await api.post<ApiResponse<T>>(url, formData, config);
      return response.data.data as T;
    } catch (error) {
      throw handleApiError(error);
    }
  },
};

// Error handling utility
function handleApiError(error: any): Error {
  if (error.response?.data?.message) {
    return new Error(error.response.data.message);
  } else if (error.response?.data?.error) {
    return new Error(error.response.data.error);
  } else if (error.message) {
    return new Error(error.message);
  } else if (error.code === 'ECONNABORTED') {
    return new Error('Request timeout. Please try again.');
  } else if (error.response?.status === 500) {
    return new Error('Internal server error. Please try again later.');
  } else if (error.response?.status === 404) {
    return new Error('Resource not found.');
  } else if (error.response?.status === 403) {
    return new Error('You do not have permission to perform this action.');
  } else if (error.response?.status === 429) {
    return new Error('Too many requests. Please try again later.');
  } else {
    return new Error('An unexpected error occurred. Please try again.');
  }
}

// API endpoints
export const endpoints = {
  // Auth endpoints
  auth: {
    signin: '/auth/signin',
    signup: '/auth/signup',
    signout: '/auth/signout',
    refresh: '/auth/refresh',
    me: '/auth/me',
    forgotPassword: '/auth/forgot-password',
    resetPassword: '/auth/reset-password',
    changePassword: '/auth/change-password',
  },

  // User endpoints
  users: {
    profile: '/users/profile',
    updateProfile: '/users/profile',
    avatar: '/users/avatar',
    password: '/users/password',
    preferences: '/users/preferences',
  },

  // Course endpoints
  courses: {
    list: '/courses',
    detail: (id: string) => `/courses/${id}`,
    create: '/courses',
    update: (id: string) => `/courses/${id}`,
    delete: (id: string) => `/courses/${id}`,
    publish: (id: string) => `/courses/${id}/publish`,
    unpublish: (id: string) => `/courses/${id}/unpublish`,
    enroll: (id: string) => `/courses/${id}/enroll`,
    unenroll: (id: string) => `/courses/${id}/unenroll`,
    progress: (id: string) => `/courses/${id}/progress`,
    lessons: (id: string) => `/courses/${id}/lessons`,
    students: (id: string) => `/courses/${id}/students`,
  },

  // Lesson endpoints
  lessons: {
    create: '/lessons',
    detail: (id: string) => `/lessons/${id}`,
    update: (id: string) => `/lessons/${id}`,
    delete: (id: string) => `/lessons/${id}`,
    progress: (id: string) => `/lessons/${id}/progress`,
    complete: (id: string) => `/lessons/${id}/complete`,
    resources: (id: string) => `/lessons/${id}/resources`,
  },

  // Quiz endpoints
  quizzes: {
    list: '/quizzes',
    detail: (id: string) => `/quizzes/${id}`,
    create: '/quizzes',
    update: (id: string) => `/quizzes/${id}`,
    delete: (id: string) => `/quizzes/${id}`,
    submit: (id: string) => `/quizzes/${id}/submit`,
    results: (id: string) => `/quizzes/${id}/results`,
  },

  // AI Chat endpoints
  chat: {
    sessions: '/chat/sessions',
    session: (id: string) => `/chat/sessions/${id}`,
    messages: (id: string) => `/chat/sessions/${id}/messages`,
    send: '/chat/send',
  },

  // Progress endpoints
  progress: {
    overview: '/progress',
    courses: '/progress/courses',
    lessons: '/progress/lessons',
    certificates: '/progress/certificates',
  },

  // File upload endpoints
  upload: {
    image: '/upload/image',
    video: '/upload/video',
    document: '/upload/document',
    avatar: '/upload/avatar',
  },
};

export default api;