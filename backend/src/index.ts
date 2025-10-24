import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';

import { errorHandler } from '@/middleware/errorHandler';
import { notFound } from '@/middleware/notFound';
import { logger } from '@/utils/logger';
import { connectDatabase } from '@/config/database';
import { config } from '@/config/config';

// Services initialization
import { EmailService } from '@/services/email.service';

// Routes
import authRoutes from '@/routes/auth.routes';
import userRoutes from '@/routes/user.routes';
import adminRoutes from '@/routes/admin.routes';
import aiRoutes from '@/routes/ai.routes';

// Course Management Routes
import courseCategoryRoutes from '@/routes/courseCategory.routes';
import courseRoutes from '@/routes/course.routes';

// Quiz and Exam System Routes
import questionBankRoutes from '@/routes/questionBank.routes';
import quizRoutes from '@/routes/quiz.routes';
import paperGenerationRoutes from '@/routes/paperGeneration.routes';

// Legacy routes (to be replaced)
// import courseRoutes from '@/routes/courses';
// import lessonRoutes from '@/routes/lessons';
// import quizRoutes from '@/routes/quizzes';
// import chatRoutes from '@/routes/chat';
// import progressRoutes from '@/routes/progress';
// import uploadRoutes from '@/routes/upload';

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
}));

// CORS configuration
app.use(cors({
  origin: config.email.frontendUrl,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: {
    error: 'Too many requests from this IP, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/', limiter);

// General middleware
app.use(compression());
app.use(morgan('combined', { stream: { write: (message) => logger.info(message.trim()) } }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Health check endpoint
app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'OK',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV,
  });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/ai', aiRoutes);

// Course Management API routes
app.use('/api/course-categories', courseCategoryRoutes);
app.use('/api/courses', courseRoutes);

// Quiz and Exam System API routes
app.use('/api/question-bank', questionBankRoutes);
app.use('/api/quizzes', quizRoutes);
app.use('/api/paper-generation', paperGenerationRoutes);

// Legacy routes (to be replaced)
// app.use('/api/courses', courseRoutes);
// app.use('/api/lessons', lessonRoutes);
// app.use('/api/quizzes', quizRoutes);
// app.use('/api/chat', chatRoutes);
// app.use('/api/progress', progressRoutes);
// app.use('/api/upload', uploadRoutes);

// API documentation endpoint
app.get('/api', (req, res) => {
  res.json({
    message: 'AI Training Platform API',
    version: '1.0.0',
    documentation: '/api/docs',
    endpoints: {
      auth: {
        path: '/api/auth',
        description: 'Authentication endpoints (login, register, password reset, etc.)',
        methods: ['GET', 'POST'],
      },
      users: {
        path: '/api/users',
        description: 'User management endpoints (profile, preferences, avatar, etc.)',
        methods: ['GET', 'POST', 'PUT', 'DELETE'],
      },
      admin: {
        path: '/api/admin',
        description: 'Admin-only endpoints (user management, system stats, etc.)',
        methods: ['GET', 'POST', 'PUT', 'DELETE'],
      },
      ai: {
        path: '/api/ai',
        description: 'AI Learning Assistant endpoints (chat, flashcards, analytics, voice, etc.)',
        methods: ['GET', 'POST', 'PUT', 'DELETE'],
      },
      courseCategories: {
        path: '/api/course-categories',
        description: 'Course category management endpoints (CRUD operations, hierarchy management)',
        methods: ['GET', 'POST', 'PUT', 'DELETE'],
      },
      courses: {
        path: '/api/courses',
        description: 'Course management endpoints (CRUD operations, search, analytics, enrollments)',
        methods: ['GET', 'POST', 'PUT', 'DELETE'],
      },
      questionBank: {
        path: '/api/question-bank',
        description: 'Question bank management endpoints (CRUD operations, bulk import, statistics, random selection)',
        methods: ['GET', 'POST', 'PUT', 'DELETE'],
      },
      quizzes: {
        path: '/api/quizzes',
        description: 'Quiz and exam management endpoints (creation, attempts, grading, analytics)',
        methods: ['GET', 'POST', 'PUT', 'DELETE'],
      },
      paperGeneration: {
        path: '/api/paper-generation',
        description: 'Intelligent paper generation endpoints (strategies, smart generation, preview, export)',
        methods: ['GET', 'POST', 'PUT', 'DELETE'],
      },
    },
  });
});

// Error handling middleware
app.use(notFound);
app.use(errorHandler);

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  process.exit(0);
});

// Start server
async function startServer() {
  try {
    // Connect to database
    await connectDatabase();

    // Initialize email service
    try {
      await EmailService.initialize();
      logger.info('Email service initialized successfully');
    } catch (emailError) {
      logger.warn('Email service initialization failed:', emailError);
      logger.warn('The server will continue running, but email features may not work');
    }

    app.listen(PORT, () => {
      logger.info(`Server running on port ${PORT} in ${process.env.NODE_ENV} mode`);
      logger.info(`API documentation available at http://localhost:${PORT}/api`);
      logger.info('Authentication system is ready');
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
}

startServer();

export default app;