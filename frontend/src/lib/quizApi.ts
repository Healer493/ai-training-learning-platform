import { apiClient } from './api';
import {
  Quiz,
  QuizAttempt,
  QuizSubmissionRequest,
  QuizResult,
  QuizStatistics,
  QuestionBankQuestion,
  PaperGenerationStrategy,
  GeneratedPaper,
} from '@/types/quiz';

export const quizApi = {
  // 测验相关
  async getQuizzes(params?: {
    page?: number;
    limit?: number;
    courseId?: string;
    type?: string;
    status?: string;
    search?: string;
  }) {
    const response = await apiClient.get('/quizzes', { params });
    return response.data;
  },

  async getQuizById(id: string, includeAnswers = false) {
    const response = await apiClient.get(`/quizzes/${id}`, {
      params: { includeAnswers }
    });
    return response.data;
  },

  async createQuiz(data: Partial<Quiz>) {
    const response = await apiClient.post('/quizzes', data);
    return response.data;
  },

  async updateQuiz(id: string, data: Partial<Quiz>) {
    const response = await apiClient.put(`/quizzes/${id}`, data);
    return response.data;
  },

  async deleteQuiz(id: string) {
    const response = await apiClient.delete(`/quizzes/${id}`);
    return response.data;
  },

  // 考试尝试相关
  async startQuiz(quizId: string): Promise<QuizAttempt> {
    const response = await apiClient.post(`/quizzes/${quizId}/start`);
    return response.data;
  },

  async submitQuiz(quizId: string, data: QuizSubmissionRequest): Promise<QuizResult> {
    const response = await apiClient.post(`/quizzes/${quizId}/submit`, data);
    return response.data;
  },

  async getQuizResults(quizId: string, attemptId?: string): Promise<QuizResult> {
    const params = attemptId ? { attemptId } : {};
    const response = await apiClient.get(`/quizzes/${quizId}/results`, { params });
    return response.data;
  },

  async getQuizAttempts(quizId: string, params?: {
    page?: number;
    limit?: number;
  }) {
    const response = await apiClient.get(`/quizzes/${quizId}/attempts`, { params });
    return response.data;
  },

  // 保存进度
  async saveProgress(attemptId: string, answers: Record<string, string | string[]>) {
    const response = await apiClient.post(`/quizzes/attempts/${attemptId}/save-progress`, {
      answers,
    });
    return response.data;
  },

  // 监控事件
  async logMonitoringEvent(attemptId: string, data: {
    eventType: string;
    eventDescription?: string;
    eventData?: any;
  }) {
    const response = await apiClient.post(`/quizzes/attempts/${attemptId}/monitoring`, data);
    return response.data;
  },

  async getMonitoringLogs(attemptId: string) {
    const response = await apiClient.get(`/quizzes/attempts/${attemptId}/monitoring`);
    return response.data;
  },

  // 题库相关
  async getQuestionBank(params?: {
    page?: number;
    limit?: number;
    questionType?: string;
    difficulty?: number;
    tags?: string[];
    knowledgePoints?: string[];
    search?: string;
    status?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) {
    const response = await apiClient.get('/question-bank', { params });
    return response.data;
  },

  async getQuestionBankItem(id: string): Promise<QuestionBankQuestion> {
    const response = await apiClient.get(`/question-bank/${id}`);
    return response.data;
  },

  async createQuestionBankItem(data: Partial<QuestionBankQuestion>) {
    const response = await apiClient.post('/question-bank', data);
    return response.data;
  },

  async updateQuestionBankItem(id: string, data: Partial<QuestionBankQuestion>) {
    const response = await apiClient.put(`/question-bank/${id}`, data);
    return response.data;
  },

  async deleteQuestionBankItem(id: string) {
    const response = await apiClient.delete(`/question-bank/${id}`);
    return response.data;
  },

  async bulkImportQuestions(questions: Partial<QuestionBankQuestion>[]) {
    const response = await apiClient.post('/question-bank/bulk-import', {
      questions,
    });
    return response.data;
  },

  async exportQuestions(params?: {
    questionType?: string;
    difficulty?: number;
    tags?: string[];
    search?: string;
    status?: string;
  }) {
    const response = await apiClient.get('/question-bank/export', { params });
    return response.data;
  },

  async getRandomQuestions(params: {
    count: number;
    questionType?: string;
    difficulty?: number;
    tags?: string[];
    knowledgePoints?: string[];
  }) {
    const response = await apiClient.get('/question-bank/random', { params });
    return response.data;
  },

  async getQuestionBankStatistics() {
    const response = await apiClient.get('/question-bank/statistics');
    return response.data;
  },

  async getPopularTags(limit?: number) {
    const params = limit ? { limit } : {};
    const response = await apiClient.get('/question-bank/popular-tags', { params });
    return response.data;
  },

  async getKnowledgePoints() {
    const response = await apiClient.get('/question-bank/knowledge-points');
    return response.data;
  },

  // 智能组卷相关
  async getGenerationStrategies(params?: {
    page?: number;
    limit?: number;
  }) {
    const response = await apiClient.get('/paper-generation/strategies', { params });
    return response.data;
  },

  async createGenerationStrategy(data: Partial<PaperGenerationStrategy>) {
    const response = await apiClient.post('/paper-generation/strategies', data);
    return response.data;
  },

  async deleteGenerationStrategy(id: string) {
    const response = await apiClient.delete(`/paper-generation/strategies/${id}`);
    return response.data;
  },

  async generatePaper(strategyId: string): Promise<GeneratedPaper> {
    const response = await apiClient.post(`/paper-generation/strategies/${strategyId}/generate`);
    return response.data;
  },

  async generateSmartPaper(criteria: {
    subject: string;
    difficulty: number;
    questionCount: number;
    timeLimitMinutes?: number;
    knowledgePoints?: string[];
    avoidRepetition?: boolean;
    previousAttempts?: string[];
  }): Promise<GeneratedPaper> {
    const response = await apiClient.post('/paper-generation/smart', criteria);
    return response.data;
  },

  async previewPaper(data: Partial<PaperGenerationStrategy>) {
    const response = await apiClient.post('/paper-generation/preview', data);
    return response.data;
  },

  async getGeneratedPapers(params?: {
    page?: number;
    limit?: number;
    strategyId?: string;
  }) {
    const response = await apiClient.get('/paper-generation/papers', { params });
    return response.data;
  },

  async getGeneratedPaper(id: string): Promise<GeneratedPaper> {
    const response = await apiClient.get(`/paper-generation/papers/${id}`);
    return response.data;
  },

  async deleteGeneratedPaper(id: string) {
    const response = await apiClient.delete(`/paper-generation/papers/${id}`);
    return response.data;
  },

  async exportPaper(id: string, format?: string) {
    const params = format ? { format } : {};
    const response = await apiClient.get(`/paper-generation/papers/${id}/export`, {
      params,
      responseType: 'blob',
    });
    return response.data;
  },

  // 错题本相关
  async getWrongAnswers(params?: {
    page?: number;
    limit?: number;
    reviewStatus?: string;
    questionType?: string;
    difficulty?: number;
    tags?: string[];
    knowledgePoints?: string[];
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) {
    const response = await apiClient.get('/wrong-answers', { params });
    return response.data;
  },

  async updateWrongAnswerStatus(id: string, status: string, reviewNote?: string) {
    const response = await apiClient.put(`/wrong-answers/${id}/status`, {
      status,
      reviewNote,
    });
    return response.data;
  },

  async batchUpdateWrongAnswerStatus(ids: string[], status: string) {
    const response = await apiClient.put('/wrong-answers/batch-status', {
      ids,
      status,
    });
    return response.data;
  },

  async deleteWrongAnswer(id: string) {
    const response = await apiClient.delete(`/wrong-answers/${id}`);
    return response.data;
  },

  async clearMasteredWrongAnswers() {
    const response = await apiClient.delete('/wrong-answers/mastered');
    return response.data;
  },

  async getWrongAnswerStatistics() {
    const response = await apiClient.get('/wrong-answers/statistics');
    return response.data;
  },

  async getRecommendedReviewQuestions(limit?: number) {
    const params = limit ? { limit } : {};
    const response = await apiClient.get('/wrong-answers/recommended', { params });
    return response.data;
  },

  async exportWrongAnswers(format: 'json' | 'csv' = 'json') {
    const response = await apiClient.get('/wrong-answers/export', {
      params: { format },
    });
    return response.data;
  },
};