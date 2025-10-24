import { PrismaClient, AIFlashcard, AIFlashcardReview, DifficultyLevel } from '@prisma/client';
import logger from '../utils/logger';

export interface FlashcardCreateData {
  front: string;
  back: string;
  difficulty: DifficultyLevel;
  category?: string;
  tags?: string[];
  summaryId?: string;
  userId: string;
}

export interface FlashcardReviewData {
  flashcardId: string;
  quality: number; // 0-5 SM-2 algorithm quality
  timeSpent: number; // seconds
  userId: string;
}

export interface FlashcardWithStats extends AIFlashcard {
  reviewCount: number;
  correctCount: number;
  accuracy: number;
  lastReviewed?: Date;
  nextReview: Date;
  daysUntilReview: number;
  easeFactor: number;
  interval: number;
}

export interface StudySession {
  id: string;
  userId: string;
  flashcards: FlashcardWithStats[];
  startTime: Date;
  endTime?: Date;
  totalCards: number;
  studiedCards: number;
  correctAnswers: number;
  averageTimePerCard: number;
}

export interface SpacedRepetitionOptions {
  maxNewCardsPerDay?: number;
  maxReviewCardsPerDay?: number;
  difficultyFilter?: DifficultyLevel[];
  categoryFilter?: string[];
  tagFilter?: string[];
}

export class FlashcardService {
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  /**
   * Create new flashcard
   */
  async createFlashcard(data: FlashcardCreateData): Promise<AIFlashcard> {
    try {
      const flashcard = await this.prisma.aIFlashcard.create({
        data: {
          front: data.front,
          back: data.back,
          difficulty: data.difficulty,
          category: data.category,
          tags: data.tags || [],
          summaryId: data.summaryId,
          userId: data.userId,
          // SM-2 algorithm initial values
          interval: 1,
          easeFactor: 2.5,
          nextReview: new Date(), // Review immediately for new cards
        },
      });

      logger.info(`Created flashcard: ${flashcard.id} for user: ${data.userId}`);
      return flashcard;
    } catch (error) {
      logger.error('Error creating flashcard:', error);
      throw new Error('Failed to create flashcard');
    }
  }

  /**
   * Get flashcards due for review
   */
  async getDueFlashcards(
    userId: string,
    options: SpacedRepetitionOptions = {}
  ): Promise<FlashcardWithStats[]> {
    const {
      maxNewCardsPerDay = 10,
      maxReviewCardsPerDay = 20,
      difficultyFilter,
      categoryFilter,
      tagFilter,
    } = options;

    try {
      // Get today's study counts
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const todayReviews = await this.prisma.aIFlashcardReview.count({
        where: {
          userId,
          reviewedAt: { gte: today },
        },
      });

      const remainingReviewSlots = Math.max(0, maxReviewCardsPerDay - todayReviews);

      // Build where clause
      const whereClause: any = {
        userId,
        nextReview: { lte: new Date() },
      };

      if (difficultyFilter && difficultyFilter.length > 0) {
        whereClause.difficulty = { in: difficultyFilter };
      }

      if (categoryFilter && categoryFilter.length > 0) {
        whereClause.category = { in: categoryFilter };
      }

      if (tagFilter && tagFilter.length > 0) {
        whereClause.tags = { hasSome: tagFilter };
      }

      // Get flashcards with review statistics
      const flashcards = await this.prisma.aIFlashcard.findMany({
        where: whereClause,
        include: {
          reviews: {
            where: { userId },
            orderBy: { reviewedAt: 'desc' },
          },
        },
        orderBy: [
          { nextReview: 'asc' },
          { interval: 'asc' }, // Review cards with shorter intervals first
        ],
        take: remainingReviewSlots,
      });

      // Calculate statistics for each flashcard
      return flashcards.map(this.calculateFlashcardStats);
    } catch (error) {
      logger.error('Error getting due flashcards:', error);
      throw new Error('Failed to get due flashcards');
    }
  }

  /**
   * Get new flashcards (not yet reviewed)
   */
  async getNewFlashcards(
    userId: string,
    limit: number = 10,
    options: Omit<SpacedRepetitionOptions, 'maxNewCardsPerDay' | 'maxReviewCardsPerDay'> = {}
  ): Promise<FlashcardWithStats[]> {
    const { difficultyFilter, categoryFilter, tagFilter } = options;

    try {
      const whereClause: any = {
        userId,
        reviewCount: 0, // Not yet reviewed
      };

      if (difficultyFilter && difficultyFilter.length > 0) {
        whereClause.difficulty = { in: difficultyFilter };
      }

      if (categoryFilter && categoryFilter.length > 0) {
        whereClause.category = { in: categoryFilter };
      }

      if (tagFilter && tagFilter.length > 0) {
        whereClause.tags = { hasSome: tagFilter };
      }

      const flashcards = await this.prisma.aIFlashcard.findMany({
        where: whereClause,
        include: {
          reviews: true,
        },
        orderBy: { createdAt: 'asc' },
        take: limit,
      });

      return flashcards.map(this.calculateFlashcardStats);
    } catch (error) {
      logger.error('Error getting new flashcards:', error);
      throw new Error('Failed to get new flashcards');
    }
  }

  /**
   * Submit flashcard review and update spaced repetition schedule
   */
  async submitReview(data: FlashcardReviewData): Promise<{
    flashcard: FlashcardWithStats;
    review: AIFlashcardReview;
  }> {
    try {
      const { flashcardId, quality, timeSpent, userId } = data;

      // Get current flashcard
      const flashcard = await this.prisma.aIFlashcard.findUnique({
        where: { id: flashcardId },
        include: {
          reviews: {
            where: { userId },
            orderBy: { reviewedAt: 'desc' },
          },
        },
      });

      if (!flashcard) {
        throw new Error('Flashcard not found');
      }

      // Create review record
      const review = await this.prisma.aIFlashcardReview.create({
        data: {
          flashcardId,
          userId,
          quality,
          isCorrect: quality >= 3, // Quality 3-5 is considered correct
          timeSpent,
        },
      });

      // Calculate new spaced repetition parameters using SM-2 algorithm
      const newParams = this.calculateSpacedRepetition(
        flashcard.interval,
        flashcard.easeFactor,
        quality,
        flashcard.reviewCount
      );

      // Update flashcard
      const updatedFlashcard = await this.prisma.aIFlashcard.update({
        where: { id: flashcardId },
        data: {
          reviewCount: flashcard.reviewCount + 1,
          correctCount: flashcard.correctCount + (quality >= 3 ? 1 : 0),
          lastReviewed: new Date(),
          nextReview: newParams.nextReview,
          interval: newParams.interval,
          easeFactor: newParams.easeFactor,
        },
        include: {
          reviews: {
            where: { userId },
            orderBy: { reviewedAt: 'desc' },
          },
        },
      });

      logger.info(`Submitted review for flashcard: ${flashcardId}, quality: ${quality}`);

      return {
        flashcard: this.calculateFlashcardStats(updatedFlashcard),
        review,
      };
    } catch (error) {
      logger.error('Error submitting review:', error);
      throw new Error('Failed to submit review');
    }
  }

  /**
   * Calculate spaced repetition parameters using SM-2 algorithm
   */
  private calculateSpacedRepetition(
    currentInterval: number,
    currentEaseFactor: number,
    quality: number,
    reviewCount: number
  ): {
    interval: number;
    easeFactor: number;
    nextReview: Date;
  } {
    let newEaseFactor = currentEaseFactor;
    let newInterval = currentInterval;

    // Update ease factor
    newEaseFactor = currentEaseFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));

    // Ensure ease factor stays within reasonable bounds
    newEaseFactor = Math.max(1.3, newEaseFactor);

    // Calculate new interval
    if (quality < 3) {
      // Reset interval for poor performance
      newInterval = 1;
    } else if (reviewCount === 1) {
      newInterval = 1;
    } else if (reviewCount === 2) {
      newInterval = 6;
    } else {
      newInterval = Math.round(currentInterval * newEaseFactor);
    }

    // Calculate next review date
    const nextReview = new Date();
    nextReview.setDate(nextReview.getDate() + newInterval);

    return {
      interval: newInterval,
      easeFactor: Math.round(newEaseFactor * 100) / 100,
      nextReview,
    };
  }

  /**
   * Calculate flashcard statistics
   */
  private calculateFlashcardStats(flashcard: any): FlashcardWithStats {
    const accuracy = flashcard.reviewCount > 0
      ? Math.round((flashcard.correctCount / flashcard.reviewCount) * 100)
      : 0;

    const now = new Date();
    const daysUntilReview = Math.ceil(
      (flashcard.nextReview.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
    );

    return {
      ...flashcard,
      accuracy,
      daysUntilReview,
    };
  }

  /**
   * Get user's flashcard statistics
   */
  async getUserStats(userId: string): Promise<{
    totalFlashcards: number;
    newFlashcards: number;
    learningFlashcards: number;
    matureFlashcards: number;
    dueToday: number;
    overdue: number;
    averageAccuracy: number;
    difficultyDistribution: Record<DifficultyLevel, number>;
    categoryDistribution: Array<{ category: string; count: number }>;
    studyStreak: number;
    totalReviews: number;
  }> {
    try {
      const now = new Date();
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const [
        totalFlashcards,
        newFlashcards,
        learningFlashcards,
        matureFlashcards,
        dueToday,
        overdue,
        difficultyStats,
        categoryStats,
        totalReviews,
        recentReviews,
      ] = await Promise.all([
        this.prisma.aIFlashcard.count({ where: { userId } }),
        this.prisma.aIFlashcard.count({ where: { userId, reviewCount: 0 } }),
        this.prisma.aIFlashcard.count({
          where: { userId, reviewCount: { gt: 0 }, interval: { lt: 21 } },
        }),
        this.prisma.aIFlashcard.count({
          where: { userId, interval: { gte: 21 } },
        }),
        this.prisma.aIFlashcard.count({
          where: {
            userId,
            nextReview: { lte: now },
          },
        }),
        this.prisma.aIFlashcard.count({
          where: {
            userId,
            nextReview: { lt: today },
          },
        }),
        this.prisma.aIFlashcard.groupBy({
          by: ['difficulty'],
          where: { userId },
          _count: true,
        }),
        this.prisma.aIFlashcard.groupBy({
          by: ['category'],
          where: { userId, category: { not: null } },
          _count: true,
        }),
        this.prisma.aIFlashcardReview.count({ where: { userId } }),
        this.prisma.aIFlashcardReview.findMany({
          where: { userId },
          orderBy: { reviewedAt: 'desc' },
          take: 100,
        }),
      ]);

      // Calculate average accuracy
      const averageAccuracy = totalFlashcards > 0
        ? Math.round(
          (await this.prisma.aIFlashcard.aggregate({
            where: { userId, reviewCount: { gt: 0 } },
            _avg: { correctCount: true },
            _sum: { reviewCount: true },
          }).then(result => {
            const totalCorrect = result._avg.correctCount || 0;
            const totalReviews = result._sum.reviewCount || 0;
            return totalReviews > 0 ? (totalCorrect * totalFlashcards) / totalReviews : 0;
          }))
        )
        : 0;

      // Calculate study streak
      const studyStreak = this.calculateStudyStreak(recentReviews);

      // Build distribution objects
      const difficultyDistribution = difficultyStats.reduce((acc, item) => {
        acc[item.difficulty] = item._count;
        return acc;
      }, {} as Record<DifficultyLevel, number>);

      const categoryDistribution = categoryStats
        .map(item => ({ category: item.category!, count: item._count }))
        .sort((a, b) => b.count - a.count);

      return {
        totalFlashcards,
        newFlashcards,
        learningFlashcards,
        matureFlashcards,
        dueToday,
        overdue,
        averageAccuracy,
        difficultyDistribution,
        categoryDistribution,
        studyStreak,
        totalReviews,
      };
    } catch (error) {
      logger.error('Error getting user stats:', error);
      throw new Error('Failed to get user stats');
    }
  }

  /**
   * Calculate study streak based on recent reviews
   */
  private calculateStudyStreak(recentReviews: any[]): number {
    if (recentReviews.length === 0) return 0;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const studyDays = new Set<string>();
    recentReviews.forEach(review => {
      const studyDate = new Date(review.reviewedAt);
      studyDate.setHours(0, 0, 0, 0);
      studyDays.add(studyDate.toISOString());
    });

    let streak = 0;
    let currentDate = new Date(today);

    while (studyDays.has(currentDate.toISOString())) {
      streak++;
      currentDate.setDate(currentDate.getDate() - 1);
    }

    return streak;
  }

  /**
   * Search flashcards
   */
  async searchFlashcards(
    userId: string,
    query: string,
    options: {
      limit?: number;
      offset?: number;
      difficulty?: DifficultyLevel[];
      category?: string[];
      tags?: string[];
      sortBy?: 'created' | 'reviewed' | 'accuracy' | 'interval';
      sortOrder?: 'asc' | 'desc';
    } = {}
  ): Promise<{
    flashcards: FlashcardWithStats[];
    total: number;
    hasMore: boolean;
  }> {
    const {
      limit = 20,
      offset = 0,
      difficulty,
      category,
      tags,
      sortBy = 'created',
      sortOrder = 'desc',
    } = options;

    try {
      const whereClause: any = {
        userId,
        OR: [
          { front: { contains: query, mode: 'insensitive' } },
          { back: { contains: query, mode: 'insensitive' } },
        ],
      };

      if (difficulty && difficulty.length > 0) {
        whereClause.difficulty = { in: difficulty };
      }

      if (category && category.length > 0) {
        whereClause.category = { in: category };
      }

      if (tags && tags.length > 0) {
        whereClause.tags = { hasSome: tags };
      }

      const orderBy: any = {};
      switch (sortBy) {
        case 'created':
          orderBy.createdAt = sortOrder;
          break;
        case 'reviewed':
          orderBy.lastReviewed = sortOrder;
          break;
        case 'accuracy':
          orderBy.reviewCount = sortOrder; // Will be calculated after
          break;
        case 'interval':
          orderBy.interval = sortOrder;
          break;
      }

      const [flashcards, total] = await Promise.all([
        this.prisma.aIFlashcard.findMany({
          where: whereClause,
          include: {
            reviews: {
              where: { userId },
              orderBy: { reviewedAt: 'desc' },
            },
          },
          orderBy,
          take: limit,
          skip: offset,
        }),
        this.prisma.aIFlashcard.count({ where: whereClause }),
      ]);

      // If sorting by accuracy, sort after calculating stats
      let processedFlashcards = flashcards.map(this.calculateFlashcardStats);
      if (sortBy === 'accuracy') {
        processedFlashcards.sort((a, b) => {
          const comparison = a.accuracy - b.accuracy;
          return sortOrder === 'desc' ? -comparison : comparison;
        });
      }

      return {
        flashcards: processedFlashcards,
        total,
        hasMore: offset + flashcards.length < total,
      };
    } catch (error) {
      logger.error('Error searching flashcards:', error);
      throw new Error('Failed to search flashcards');
    }
  }

  /**
   * Update flashcard
   */
  async updateFlashcard(
    flashcardId: string,
    userId: string,
    data: Partial<{
      front: string;
      back: string;
      difficulty: DifficultyLevel;
      category: string;
      tags: string[];
    }>
  ): Promise<AIFlashcard> {
    try {
      const flashcard = await this.prisma.aIFlashcard.updateMany({
        where: {
          id: flashcardId,
          userId: userId,
        },
        data,
      });

      if (flashcard.count === 0) {
        throw new Error('Flashcard not found or unauthorized');
      }

      const updatedFlashcard = await this.prisma.aIFlashcard.findUnique({
        where: { id: flashcardId },
      });

      if (!updatedFlashcard) {
        throw new Error('Failed to retrieve updated flashcard');
      }

      logger.info(`Updated flashcard: ${flashcardId}`);
      return updatedFlashcard;
    } catch (error) {
      logger.error('Error updating flashcard:', error);
      throw new Error('Failed to update flashcard');
    }
  }

  /**
   * Delete flashcard
   */
  async deleteFlashcard(flashcardId: string, userId: string): Promise<boolean> {
    try {
      const result = await this.prisma.aIFlashcard.deleteMany({
        where: {
          id: flashcardId,
          userId: userId,
        },
      });

      if (result.count === 0) {
        logger.warn(`Flashcard not found for deletion: ${flashcardId}`);
        return false;
      }

      logger.info(`Deleted flashcard: ${flashcardId}`);
      return true;
    } catch (error) {
      logger.error('Error deleting flashcard:', error);
      throw new Error('Failed to delete flashcard');
    }
  }

  /**
   * Reset flashcard progress
   */
  async resetFlashcardProgress(flashcardId: string, userId: string): Promise<AIFlashcard> {
    try {
      const flashcard = await this.prisma.aIFlashcard.updateMany({
        where: {
          id: flashcardId,
          userId: userId,
        },
        data: {
          reviewCount: 0,
          correctCount: 0,
          lastReviewed: null,
          nextReview: new Date(),
          interval: 1,
          easeFactor: 2.5,
        },
      });

      if (flashcard.count === 0) {
        throw new Error('Flashcard not found or unauthorized');
      }

      // Delete all reviews for this flashcard
      await this.prisma.aIFlashcardReview.deleteMany({
        where: {
          flashcardId,
          userId,
        },
      });

      const updatedFlashcard = await this.prisma.aIFlashcard.findUnique({
        where: { id: flashcardId },
      });

      if (!updatedFlashcard) {
        throw new Error('Failed to retrieve updated flashcard');
      }

      logger.info(`Reset progress for flashcard: ${flashcardId}`);
      return updatedFlashcard;
    } catch (error) {
      logger.error('Error resetting flashcard progress:', error);
      throw new Error('Failed to reset flashcard progress');
    }
  }

  /**
   * Bulk import flashcards
   */
  async bulkImportFlashcards(
    flashcards: Omit<FlashcardCreateData, 'userId'>[],
    userId: string
  ): Promise<{
    imported: number;
    duplicates: number;
    errors: string[];
  }> {
    const result = {
      imported: 0,
      duplicates: 0,
      errors: [] as string[],
    };

    try {
      for (const [index, cardData] of flashcards.entries()) {
        try {
          // Check for duplicates
          const existing = await this.prisma.aIFlashcard.findFirst({
            where: {
              userId,
              front: cardData.front,
              back: cardData.back,
            },
          });

          if (existing) {
            result.duplicates++;
            continue;
          }

          await this.createFlashcard({
            ...cardData,
            userId,
          });
          result.imported++;
        } catch (error) {
          result.errors.push(`Card ${index + 1}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }

      logger.info(`Bulk import completed: ${result.imported} imported, ${result.duplicates} duplicates, ${result.errors.length} errors`);
      return result;
    } catch (error) {
      logger.error('Error in bulk import:', error);
      throw new Error('Failed to bulk import flashcards');
    }
  }

  /**
   * Export flashcards
   */
  async exportFlashcards(
    userId: string,
    format: 'json' | 'csv' = 'json',
    options: {
      difficulty?: DifficultyLevel[];
      category?: string[];
      includeReviews?: boolean;
    } = {}
  ): Promise<string | object> {
    try {
      const whereClause: any = { userId };

      if (options.difficulty && options.difficulty.length > 0) {
        whereClause.difficulty = { in: options.difficulty };
      }

      if (options.category && options.category.length > 0) {
        whereClause.category = { in: options.category };
      }

      const flashcards = await this.prisma.aIFlashcard.findMany({
        where: whereClause,
        include: options.includeReviews ? {
          reviews: {
            where: { userId },
            orderBy: { reviewedAt: 'desc' },
          },
        } : false,
      });

      if (format === 'csv') {
        // Generate CSV
        const headers = ['Front', 'Back', 'Difficulty', 'Category', 'Tags', 'Review Count', 'Correct Count', 'Interval', 'Ease Factor'];
        const rows = flashcards.map(card => [
          `"${card.front.replace(/"/g, '""')}"`,
          `"${card.back.replace(/"/g, '""')}"`,
          card.difficulty,
          card.category || '',
          `"${card.tags.join(';')}"`,
          card.reviewCount,
          card.correctCount,
          card.interval,
          card.easeFactor,
        ]);

        return [headers.join(','), ...rows.map(row => row.join(','))].join('\n');
      }

      // Return JSON
      return flashcards;
    } catch (error) {
      logger.error('Error exporting flashcards:', error);
      throw new Error('Failed to export flashcards');
    }
  }
}