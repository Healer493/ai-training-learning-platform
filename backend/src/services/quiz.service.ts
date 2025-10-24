import { PrismaClient, QuizType, EntityStatus, AttemptStatus, QuestionType } from '@prisma/client';
import { logger } from '@/utils/logger';
import { WrongAnswerService } from '@/services/wrongAnswer.service';

export interface QuizQuery {
  page: number;
  limit: number;
  courseId?: bigint;
  type?: QuizType;
  status?: EntityStatus;
  search?: string;
}

export interface CreateQuizDto {
  title: string;
  description?: string;
  type: QuizType;
  courseId?: bigint;
  moduleId?: bigint;
  timeLimitMinutes?: number;
  maxAttempts?: number;
  passingScore?: number;
  randomizeQuestions?: boolean;
  randomizeAnswers?: boolean;
  showAnswersAfter?: boolean;
  allowReview?: boolean;
  status: EntityStatus;
  createdBy: bigint;
}

export interface QuizAnswerDto {
  questionId: bigint;
  answerId?: bigint;
  answerText?: string;
}

export class QuizService {
  constructor(private prisma: PrismaClient) {
    this.wrongAnswerService = new WrongAnswerService(prisma);
  }

  private wrongAnswerService: WrongAnswerService;

  /**
   * 创建测验
   */
  async createQuiz(data: CreateQuizDto) {
    try {
      const quiz = await this.prisma.quiz.create({
        data,
        include: {
          creator: {
            select: {
              id: true,
              username: true,
              displayName: true,
            },
          },
          course: {
            select: {
              id: true,
              title: true,
              code: true,
            },
          },
          module: {
            select: {
              id: true,
              title: true,
            },
          },
        },
      });

      return quiz;
    } catch (error) {
      logger.error('Error creating quiz', { error, data });
      throw error;
    }
  }

  /**
   * 获取测验列表
   */
  async getQuizzes(query: QuizQuery) {
    const { page, limit, courseId, type, status, search } = query;
    const skip = (page - 1) * limit;
    const where: any = {};

    if (courseId) {
      where.courseId = courseId;
    }

    if (type) {
      where.type = type;
    }

    if (status) {
      where.status = status;
    }

    if (search) {
      where.OR = [
        { title: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }

    const [quizzes, total] = await Promise.all([
      this.prisma.quiz.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          creator: {
            select: {
              id: true,
              username: true,
              displayName: true,
            },
          },
          course: {
            select: {
              id: true,
              title: true,
              code: true,
            },
          },
          module: {
            select: {
              id: true,
              title: true,
            },
          },
          _count: {
            select: {
              questions: true,
              attempts: true,
            },
          },
        },
      }),
      this.prisma.quiz.count({ where }),
    ]);

    return {
      quizzes,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * 根据ID获取测验
   */
  async getQuizById(id: bigint, userId: bigint, includeAnswers = false) {
    const quiz = await this.prisma.quiz.findUnique({
      where: { id },
      include: {
        creator: {
          select: {
            id: true,
            username: true,
            displayName: true,
          },
        },
        course: {
          select: {
            id: true,
            title: true,
            code: true,
          },
        },
        module: {
          select: {
            id: true,
            title: true,
          },
        },
        questions: {
          include: {
            answers: includeAnswers,
            _count: {
              select: {
                attemptAnswers: true,
              },
            },
          },
          orderBy: { orderIndex: 'asc' },
        },
      },
    });

    if (!quiz) {
      throw new Error('Quiz not found');
    }

    // 如果不是创建者且测验已发布，检查是否有访问权限
    if (quiz.createdBy !== userId && quiz.status === EntityStatus.PUBLISHED) {
      // 检查用户是否注册了相关课程
      if (quiz.courseId) {
        const enrollment = await this.prisma.courseEnrollment.findUnique({
          where: {
            userId_courseId: {
              userId,
              courseId: quiz.courseId,
            },
          },
        });

        if (!enrollment) {
          throw new Error('Access denied');
        }
      }
    } else if (quiz.createdBy !== userId && quiz.status !== EntityStatus.PUBLISHED) {
      throw new Error('Access denied');
    }

    // 如果不包含答案，移除答案的正确性信息
    if (!includeAnswers) {
      quiz.questions.forEach(question => {
        if (question.answers) {
          question.answers.forEach(answer => {
            (answer as any).isCorrect = undefined;
          });
        }
        (question as any).correctAnswer = undefined;
      });
    }

    return quiz;
  }

  /**
   * 更新测验
   */
  async updateQuiz(id: bigint, data: any, userId: bigint) {
    const quiz = await this.prisma.quiz.findUnique({
      where: { id },
    });

    if (!quiz) {
      throw new Error('Quiz not found');
    }

    if (quiz.createdBy !== userId) {
      throw new Error('Permission denied');
    }

    const updatedQuiz = await this.prisma.quiz.update({
      where: { id },
      data,
      include: {
        creator: {
          select: {
            id: true,
            username: true,
            displayName: true,
          },
        },
        course: {
          select: {
            id: true,
            title: true,
            code: true,
          },
        },
        module: {
          select: {
            id: true,
            title: true,
          },
        },
      },
    });

    return updatedQuiz;
  }

  /**
   * 删除测验
   */
  async deleteQuiz(id: bigint, userId: bigint) {
    const quiz = await this.prisma.quiz.findUnique({
      where: { id },
    });

    if (!quiz) {
      throw new Error('Quiz not found');
    }

    if (quiz.createdBy !== userId) {
      throw new Error('Permission denied');
    }

    await this.prisma.quiz.update({
      where: { id },
      data: { status: EntityStatus.DELETED },
    });
  }

  /**
   * 开始测验
   */
  async startQuiz(quizId: bigint, userId: bigint) {
    const quiz = await this.prisma.quiz.findUnique({
      where: { id: quizId, status: EntityStatus.PUBLISHED },
      include: {
        questions: {
          include: {
            answers: true,
          },
        },
      },
    });

    if (!quiz) {
      throw new Error('Quiz not found or not published');
    }

    // 检查最大尝试次数
    const attemptCount = await this.prisma.quizAttempt.count({
      where: {
        quizId,
        userId,
      },
    });

    if (attemptCount >= quiz.maxAttempts) {
      throw new Error('Max attempts reached');
    }

    // 计算总分
    const totalPoints = quiz.questions.reduce((sum, question) => {
      return sum + Number(question.points);
    }, 0);

    // 创建新的尝试记录
    const attemptNumber = attemptCount + 1;
    const attempt = await this.prisma.quizAttempt.create({
      data: {
        quizId,
        userId,
        attemptNumber,
        startedAt: new Date(),
        timeTakenSeconds: quiz.timeLimitMinutes ? quiz.timeLimitMinutes * 60 : undefined,
        totalPoints,
        status: AttemptStatus.IN_PROGRESS,
      },
      include: {
        quiz: {
          select: {
            title: true,
            timeLimitMinutes: true,
            randomizeQuestions: true,
            randomizeAnswers: true,
          },
        },
      },
    });

    // 准备题目数据（考虑随机化）
    let questions = [...quiz.questions];

    if (quiz.randomizeQuestions) {
      questions = this.shuffleArray(questions);
    }

    if (quiz.randomizeAnswers) {
      questions = questions.map(question => ({
        ...question,
        answers: this.shuffleArray(question.answers),
      }));
    }

    return {
      ...attempt,
      questions: questions.map(q => ({
        id: q.id,
        questionText: q.questionText,
        questionType: q.questionType,
        points: q.points,
        timeLimitSeconds: q.timeLimitSeconds,
        hasMedia: q.hasMedia,
        mediaUrl: q.mediaUrl,
        mediaType: q.mediaType,
        orderIndex: q.orderIndex,
        answers: q.answers.map(a => ({
          id: a.id,
          answerText: a.answerText,
          orderIndex: a.orderIndex,
        })),
      })),
    };
  }

  /**
   * 提交测验答案
   */
  async submitQuiz(quizId: bigint, userId: bigint, answers: QuizAnswerDto[]) {
    const attempt = await this.prisma.quizAttempt.findFirst({
      where: {
        quizId,
        userId,
        status: AttemptStatus.IN_PROGRESS,
      },
      include: {
        quiz: {
          include: {
            questions: {
              include: {
                answers: true,
              },
            },
          },
        },
      },
    });

    if (!attempt) {
      throw new Error('Attempt not found');
    }

    const now = new Date();
    const timeTaken = Math.floor((now.getTime() - attempt.startedAt.getTime()) / 1000);

    // 批量处理答案
    const answerResults = await this.prisma.$transaction(
      answers.map(answer =>
        this.prisma.quizAttemptAnswer.upsert({
          where: {
            attemptId_questionId: {
              attemptId: attempt.id,
              questionId: answer.questionId,
            },
          },
          update: {
            answerId: answer.answerId,
            answerText: answer.answerText,
            answeredAt: now,
          },
          create: {
            attemptId: attempt.id,
            questionId: answer.questionId,
            answerId: answer.answerId,
            answerText: answer.answerText,
            answeredAt: now,
          },
        })
      )
    );

    // 批改答案并计算得分
    let earnedPoints = 0;
    const gradedAnswers = [];

    for (const answer of answerResults) {
      const question = attempt.quiz.questions.find(q => q.id === answer.questionId);
      if (!question) continue;

      const isCorrect = await this.gradeAnswer(question, answer);
      const pointsEarned = isCorrect ? Number(question.points) : 0;
      earnedPoints += pointsEarned;

      // 更新答案的得分信息
      const updatedAnswer = await this.prisma.quizAttemptAnswer.update({
        where: { id: answer.id },
        data: {
          isCorrect,
          pointsEarned,
        },
      });

      gradedAnswers.push(updatedAnswer);

      // 记录错题
      if (!isCorrect) {
        await this.wrongAnswerService.recordWrongAnswer({
          userId,
          questionId: answer.questionId,
          attemptId: attempt.id,
          userAnswer: answer.answerText || answer.answerId?.toString() || '',
          correctAnswer: this.getCorrectAnswer(question),
          isCorrect: false,
        });
      }
    }

    const scorePercentage = (earnedPoints / Number(attempt.totalPoints)) * 100;

    // 更新尝试记录
    const completedAttempt = await this.prisma.quizAttempt.update({
      where: { id: attempt.id },
      data: {
        completedAt: now,
        timeTakenSeconds: timeTaken,
        earnedPoints,
        scorePercentage,
        status: AttemptStatus.COMPLETED,
        answersData: answers,
        feedbackData: {
          gradedAnswers,
          totalPoints: attempt.totalPoints,
          earnedPoints,
          scorePercentage,
        },
      },
    });

    return {
      attempt: completedAttempt,
      gradedAnswers,
      summary: {
        totalQuestions: attempt.quiz.questions.length,
        correctAnswers: gradedAnswers.filter(a => a.isCorrect).length,
        totalPoints: attempt.totalPoints,
        earnedPoints,
        scorePercentage,
        timeTaken,
      },
    };
  }

  /**
   * 批改答案
   */
  private async gradeAnswer(question: any, userAnswer: any): Promise<boolean> {
    switch (question.questionType) {
      case QuestionType.SINGLE_CHOICE:
        return userAnswer.answerId === question.answers.find((a: any) => a.isCorrect)?.id;

      case QuestionType.MULTIPLE_CHOICE:
        // 多选题需要更复杂的逻辑
        return this.gradeMultipleChoice(question, userAnswer);

      case QuestionType.TRUE_FALSE:
        return userAnswer.answerText?.toLowerCase() ===
          question.correctAnswer?.toLowerCase();

      case QuestionType.FILL_BLANK:
        return this.gradeFillBlank(question, userAnswer);

      case QuestionType.SHORT_ANSWER:
        return this.gradeShortAnswer(question, userAnswer);

      case QuestionType.PROGRAMMING:
        return this.gradeProgramming(question, userAnswer);

      default:
        return false;
    }
  }

  /**
   * 批改多选题
   */
  private gradeMultipleChoice(question: any, userAnswer: any): boolean {
    const correctAnswerIds = question.answers
      .filter((a: any) => a.isCorrect)
      .map((a: any) => a.id);

    if (!userAnswer.answerId) return false;

    const userAnswerIds = Array.isArray(userAnswer.answerId)
      ? userAnswer.answerId
      : [userAnswer.answerId];

    // 答案数量必须相同且完全匹配
    if (correctAnswerIds.length !== userAnswerIds.length) {
      return false;
    }

    return correctAnswerIds.every((id: bigint) => userAnswerIds.includes(id));
  }

  /**
   * 批改填空题
   */
  private gradeFillBlank(question: any, userAnswer: any): boolean {
    if (!userAnswer.answerText) return false;

    const userAnswers = userAnswer.answerText
      .split(',')
      .map((ans: string) => ans.trim().toLowerCase());

    const correctAnswers = question.correctAnswer
      .split(',')
      .map((ans: string) => ans.trim().toLowerCase());

    return userAnswers.every((userAns: string, index: number) =>
      userAns === correctAnswers[index]
    );
  }

  /**
   * 批改简答题
   */
  private gradeShortAnswer(question: any, userAnswer: any): boolean {
    if (!userAnswer.answerText) return false;

    // 简单的关键词匹配，实际应用中可以使用更复杂的NLP
    const keywords = question.correctAnswer
      .toLowerCase()
      .split(/[,\s，、]+/)
      .filter((word: string) => word.length > 1);

    const userText = userAnswer.answerText.toLowerCase();

    // 至少包含60%的关键词
    const matchedKeywords = keywords.filter((keyword: string) =>
      userText.includes(keyword)
    );

    return matchedKeywords.length >= Math.ceil(keywords.length * 0.6);
  }

  /**
   * 批改编程题
   */
  private async gradeProgramming(question: any, userAnswer: any): Promise<boolean> {
    if (!userAnswer.answerText) return false;

    try {
      // 这里应该集成代码执行引擎
      // 暂时返回true作为占位符
      return true;
    } catch (error) {
      logger.error('Error grading programming question', { error, questionId: question.id });
      return false;
    }
  }

  /**
   * 获取正确答案
   */
  private getCorrectAnswer(question: any): string {
    switch (question.questionType) {
      case QuestionType.SINGLE_CHOICE:
      case QuestionType.MULTIPLE_CHOICE:
        return question.answers
          .filter((a: any) => a.isCorrect)
          .map((a: any) => a.answerText)
          .join(', ');

      default:
        return question.correctAnswer || '';
    }
  }

  /**
   * 获取测验结果
   */
  async getQuizResults(quizId: bigint, userId: bigint, attemptId?: bigint) {
    const whereClause: any = {
      quizId,
      userId,
    };

    if (attemptId) {
      whereClause.id = attemptId;
    }

    const attempts = await this.prisma.quizAttempt.findMany({
      where: whereClause,
      include: {
        quiz: {
          select: {
            title: true,
            passingScore: true,
            showAnswersAfter: true,
          },
        },
        answers: {
          include: {
            question: {
              include: {
                answers: true,
              },
            },
            answer: true,
          },
        },
      },
      orderBy: { attemptNumber: 'desc' },
    });

    if (attempts.length === 0) {
      throw new Error('Results not found');
    }

    // 移除答案的正确性信息（如果测验配置不显示答案）
    if (!attempts[0].quiz.showAnswersAfter) {
      attempts.forEach(attempt => {
        attempt.answers.forEach(answer => {
          if (answer.question) {
            answer.question.answers.forEach((qAnswer: any) => {
              qAnswer.isCorrect = undefined;
            });
          }
        });
      });
    }

    return {
      attempts,
      summary: {
        totalAttempts: attempts.length,
        bestScore: Math.max(...attempts.map(a => Number(a.scorePercentage) || 0)),
        averageScore: attempts.reduce((sum, a) => sum + (Number(a.scorePercentage) || 0), 0) / attempts.length,
        passed: attempts.some(a =>
          a.scorePercentage && a.quiz.passingScore &&
          Number(a.scorePercentage) >= Number(a.quiz.passingScore)
        ),
      },
    };
  }

  /**
   * 获取测验尝试记录
   */
  async getQuizAttempts(quizId: bigint, userId: bigint, page: number, limit: number) {
    const skip = (page - 1) * limit;

    const [attempts, total] = await Promise.all([
      this.prisma.quizAttempt.findMany({
        where: {
          quizId,
          userId,
        },
        skip,
        take: limit,
        orderBy: { attemptNumber: 'desc' },
        include: {
          quiz: {
            select: {
              title: true,
              passingScore: true,
            },
          },
        },
      }),
      this.prisma.quizAttempt.count({
        where: {
          quizId,
          userId,
        },
      }),
    ]);

    return {
      attempts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * Fisher-Yates 洗牌算法
   */
  private shuffleArray<T>(array: T[]): T[] {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }
}