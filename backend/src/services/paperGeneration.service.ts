import { PrismaClient, QuestionType, EntityStatus } from '@prisma/client';
import { logger } from '@/utils/logger';

export interface PaperGenerationRequest {
  name: string;
  description?: string;
  totalPoints: number;
  timeLimitMinutes: number;
  questionDistribution: Record<QuestionType, number>;
  difficultyDistribution: Record<number, number>;
  knowledgePointDistribution: Record<string, number>;
  randomSeed?: string;
  tags?: string[];
  excludeQuestionIds?: bigint[];
  maxQuestionsPerType?: Record<QuestionType, number>;
  minQuestionsPerType?: Record<QuestionType, number>;
}

export interface PaperGenerationStrategyDto {
  id: bigint;
  name: string;
  description?: string;
  totalPoints: number;
  timeLimitMinutes: number;
  questionDistribution: Record<QuestionType, number>;
  difficultyDistribution: Record<number, number>;
  knowledgePointDistribution: Record<string, number>;
  randomSeed?: string;
  status: EntityStatus;
  createdBy: bigint;
  createdAt: Date;
  updatedAt: Date;
}

export interface GeneratedPaperDto {
  id: bigint;
  strategyId: bigint;
  title: string;
  description?: string;
  questionIds: bigint[];
  configData: any;
  createdAt: Date;
  questions?: any[];
  statistics?: {
    totalQuestions: number;
    totalPoints: number;
    averageDifficulty: number;
    difficultyDistribution: Record<number, number>;
    questionTypeDistribution: Record<QuestionType, number>;
    knowledgePointCoverage: Record<string, number>;
  };
}

export interface QuestionSelectionCriteria {
  questionType?: QuestionType;
  difficulty?: number;
  knowledgePoints?: string[];
  tags?: string[];
  excludeIds?: bigint[];
  minPoints?: number;
  maxPoints?: number;
}

export class PaperGenerationService {
  constructor(private prisma: PrismaClient) {}

  /**
   * 创建组卷策略
   */
  async createGenerationStrategy(data: PaperGenerationRequest, createdBy: bigint): Promise<PaperGenerationStrategyDto> {
    try {
      // 验证组卷参数
      this.validateGenerationRequest(data);

      const strategy = await this.prisma.paperGenerationStrategy.create({
        data: {
          name: data.name,
          description: data.description,
          totalPoints: data.totalPoints,
          timeLimitMinutes: data.timeLimitMinutes,
          questionDistribution: data.questionDistribution,
          difficultyDistribution: data.difficultyDistribution,
          knowledgePointDistribution: data.knowledgePointDistribution,
          randomSeed: data.randomSeed,
          status: EntityStatus.ACTIVE,
          createdBy,
        },
        include: {
          creator: {
            select: {
              id: true,
              username: true,
              displayName: true,
            },
          },
        },
      });

      logger.info('Paper generation strategy created', { strategyId: strategy.id, createdBy });
      return strategy;
    } catch (error) {
      logger.error('Error creating paper generation strategy', { error, data, createdBy });
      throw error;
    }
  }

  /**
   * 生成试卷
   */
  async generatePaper(strategyId: bigint, userId?: bigint): Promise<GeneratedPaperDto> {
    try {
      const strategy = await this.prisma.paperGenerationStrategy.findUnique({
        where: { id: strategyId },
      });

      if (!strategy) {
        throw new Error('Generation strategy not found');
      }

      if (strategy.status !== EntityStatus.ACTIVE) {
        throw new Error('Strategy is not active');
      }

      // 使用种子值确保可重现性
      const seed = strategy.randomSeed || Math.random().toString(36);
      this.setRandomSeed(seed);

      // 分阶段选择题目
      const selectedQuestions = await this.selectQuestionsByStrategy(strategy);

      if (selectedQuestions.length === 0) {
        throw new Error('No questions found matching the criteria');
      }

      // 计算试卷统计信息
      const statistics = this.calculatePaperStatistics(selectedQuestions, strategy);

      // 创建生成记录
      const generatedPaper = await this.prisma.generatedExam.create({
        data: {
          strategyId,
          title: `${strategy.name} - ${new Date().toLocaleDateString()}`,
          description: strategy.description,
          questionIds: selectedQuestions.map(q => q.id),
          configData: {
            strategy,
            statistics,
            generatedAt: new Date().toISOString(),
            generatedBy: userId,
          },
        },
      });

      logger.info('Paper generated successfully', {
        strategyId,
        paperId: generatedPaper.id,
        questionCount: selectedQuestions.length,
      });

      return {
        ...generatedPaper,
        questions: selectedQuestions,
        statistics,
      };
    } catch (error) {
      logger.error('Error generating paper', { error, strategyId, userId });
      throw error;
    }
  }

  /**
   * 根据策略选择题目
   */
  private async selectQuestionsByStrategy(strategy: any): Promise<any[]> {
    const selectedQuestions: any[] = [];
    const usedQuestionIds = new Set<bigint>();

    // 第一阶段：按题目类型选择
    for (const [questionType, targetCount] of Object.entries(strategy.questionDistribution)) {
      const count = parseInt(targetCount as string);
      if (count <= 0) continue;

      const questions = await this.selectQuestionsByType(
        questionType as QuestionType,
        count,
        strategy,
        usedQuestionIds
      );

      selectedQuestions.push(...questions);
      questions.forEach(q => usedQuestionIds.add(q.id));
    }

    // 第二阶段：调整难度分布
    const adjustedQuestions = await this.adjustDifficultyDistribution(
      selectedQuestions,
      strategy.difficultyDistribution,
      strategy
    );

    // 第三阶段：确保知识点覆盖
    const finalQuestions = await this.ensureKnowledgePointCoverage(
      adjustedQuestions,
      strategy.knowledgePointDistribution,
      strategy
    );

    return finalQuestions;
  }

  /**
   * 按题目类型选择题目
   */
  private async selectQuestionsByType(
    questionType: QuestionType,
    count: number,
    strategy: any,
    excludeIds: Set<bigint>
  ): Promise<any[]> {
    const where: any = {
      questionType,
      status: EntityStatus.ACTIVE,
    };

    // 排除已使用的题目
    if (excludeIds.size > 0) {
      where.id = { notIn: Array.from(excludeIds) };
    }

    // 按难度分布选择
    const difficultyTargets = strategy.difficultyDistribution;
    const questions: any[] = [];

    for (const [difficulty, percentage] of Object.entries(difficultyTargets)) {
      const targetCount = Math.round(count * (parseFloat(percentage as string) / 100));
      if (targetCount <= 0) continue;

      const difficultyQuestions = await this.prisma.questionBank.findMany({
        where: {
          ...where,
          difficulty: parseInt(difficulty),
        },
        orderBy: [
          { correctRate: 'desc' }, // 优先选择正确率适中的题目
          { usageCount: 'asc' },   // 优先选择使用次数少的题目
          { createdAt: 'desc' },   // 优先选择较新的题目
        ],
        take: targetCount * 2, // 获取更多候选题目
      });

      // 随机选择目标数量的题目
      const selected = this.randomSelect(difficultyQuestions, targetCount);
      questions.push(...selected);
    }

    // 如果题目不足，放宽限制
    if (questions.length < count) {
      const additionalQuestions = await this.prisma.questionBank.findMany({
        where: {
          ...where,
          id: { notIn: [...Array.from(excludeIds), ...questions.map(q => q.id)] },
        },
        orderBy: { correctRate: 'desc' },
        take: count - questions.length,
      });

      questions.push(...additionalQuestions);
    }

    return questions.slice(0, count);
  }

  /**
   * 调整难度分布
   */
  private async adjustDifficultyDistribution(
    questions: any[],
    targetDistribution: Record<number, number>,
    strategy: any
  ): Promise<any[]> {
    const currentDistribution = this.calculateCurrentDistribution(questions, 'difficulty');
    const adjustedQuestions = [...questions];

    // 计算需要调整的数量
    for (const [difficulty, targetPercentage] of Object.entries(targetDistribution)) {
      const diff = parseInt(difficulty);
      const targetCount = Math.round(questions.length * (parseFloat(targetPercentage) / 100));
      const currentCount = currentDistribution[diff] || 0;
      const adjustment = targetCount - currentCount;

      if (adjustment > 0) {
        // 需要添加该难度的题目
        const additionalQuestions = await this.prisma.questionBank.findMany({
          where: {
            difficulty: diff,
            status: EntityStatus.ACTIVE,
            id: { notIn: adjustedQuestions.map(q => q.id) },
          },
          orderBy: { correctRate: 'desc' },
          take: adjustment,
        });

        adjustedQuestions.push(...additionalQuestions);
      } else if (adjustment < 0) {
        // 需要移除该难度的题目
        const toRemove = Math.abs(adjustment);
        for (let i = 0; i < toRemove; i++) {
          const index = adjustedQuestions.findIndex(q => q.difficulty === diff);
          if (index !== -1) {
            adjustedQuestions.splice(index, 1);
          }
        }
      }
    }

    return adjustedQuestions;
  }

  /**
   * 确保知识点覆盖
   */
  private async ensureKnowledgePointCoverage(
    questions: any[],
    targetDistribution: Record<string, number>,
    strategy: any
  ): Promise<any[]> {
    const currentKnowledgePoints = this.getCurrentKnowledgePoints(questions);
    const adjustedQuestions = [...questions];

    for (const [knowledgePoint, targetCount] of Object.entries(targetDistribution)) {
      const currentCount = currentKnowledgePoints[knowledgePoint] || 0;
      const needed = parseInt(targetCount) - currentCount;

      if (needed > 0) {
        // 查找包含该知识点的题目
        const additionalQuestions = await this.prisma.questionBank.findMany({
          where: {
            knowledgePoints: {
              hasSome: [knowledgePoint],
            },
            status: EntityStatus.ACTIVE,
            id: { notIn: adjustedQuestions.map(q => q.id) },
          },
          orderBy: { correctRate: 'desc' },
          take: needed,
        });

        adjustedQuestions.push(...additionalQuestions);
      }
    }

    return adjustedQuestions;
  }

  /**
   * 智能选题（基于AI推荐）
   */
  async generateSmartPaper(criteria: {
    subject: string;
    difficulty: number;
    questionCount: number;
    timeLimitMinutes?: number;
    knowledgePoints?: string[];
    avoidRepetition?: boolean;
    previousAttempts?: bigint[];
  }): Promise<GeneratedPaperDto> {
    try {
      const {
        subject,
        difficulty,
        questionCount,
        timeLimitMinutes = 60,
        knowledgePoints = [],
        avoidRepetition = true,
        previousAttempts = [],
      } = criteria;

      // 构建查询条件
      const where: any = {
        status: EntityStatus.ACTIVE,
        difficulty: {
          gte: Math.max(1, difficulty - 1),
          lte: Math.min(5, difficulty + 1),
        },
      };

      if (knowledgePoints.length > 0) {
        where.knowledgePoints = { hasSome: knowledgePoints };
      }

      // 排除最近使用的题目
      if (avoidRepetition && previousAttempts.length > 0) {
        const recentQuestions = await this.prisma.quizAttemptAnswer.findMany({
          where: {
            attempt: {
              id: { in: previousAttempts },
            },
          },
          select: { questionId: true },
          distinct: ['questionId'],
        });

        where.id = {
          notIn: recentQuestions.map(q => q.questionId),
        };
      }

      // 获取候选题目
      const candidateQuestions = await this.prisma.questionBank.findMany({
        where,
        orderBy: [
          { correctRate: 'desc' },
          { usageCount: 'asc' },
          { updatedAt: 'desc' },
        ],
        take: questionCount * 3, // 获取3倍数量的候选题目
      });

      if (candidateQuestions.length === 0) {
        throw new Error('No questions found matching the criteria');
      }

      // 使用遗传算法优化选题
      const optimizedQuestions = this.optimizeQuestionSelection(
        candidateQuestions,
        questionCount,
        {
          targetDifficulty: difficulty,
          knowledgePoints,
          balanceTypes: true,
        }
      );

      // 创建生成记录
      const generatedPaper = await this.prisma.generatedExam.create({
        data: {
          strategyId: BigInt(0), // 智能生成没有固定策略
          title: `智能生成试卷 - ${subject}`,
          description: `基于AI的智能选题，难度等级：${difficulty}`,
          questionIds: optimizedQuestions.map(q => q.id),
          configData: {
            criteria,
            generatedAt: new Date().toISOString(),
            optimizationMethod: 'genetic_algorithm',
          },
        },
      });

      const statistics = this.calculatePaperStatistics(optimizedQuestions);

      logger.info('Smart paper generated', {
        paperId: generatedPaper.id,
        questionCount: optimizedQuestions.length,
        criteria,
      });

      return {
        ...generatedPaper,
        questions: optimizedQuestions,
        statistics,
      };
    } catch (error) {
      logger.error('Error generating smart paper', { error, criteria });
      throw error;
    }
  }

  /**
   * 使用遗传算法优化选题
   */
  private optimizeQuestionSelection(
    candidates: any[],
    targetCount: number,
    options: {
      targetDifficulty: number;
      knowledgePoints: string[];
      balanceTypes: boolean;
    }
  ): any[] {
    const populationSize = 50;
    const generations = 100;
    const mutationRate = 0.1;

    // 初始化种群
    let population = this.initializePopulation(candidates, targetCount, populationSize);

    // 进化过程
    for (let generation = 0; generation < generations; generation++) {
      // 评估适应度
      const fitnessScores = population.map(individual =>
        this.calculateFitness(individual, options)
      );

      // 选择
      const selected = this.selection(population, fitnessScores);

      // 交叉
      const offspring = this.crossover(selected);

      // 变异
      population = this.mutation(offspring, candidates, mutationRate);
    }

    // 返回最优解
    const finalFitnessScores = population.map(individual =>
      this.calculateFitness(individual, options)
    );

    const bestIndex = finalFitnessScores.indexOf(Math.max(...finalFitnessScores));
    return population[bestIndex];
  }

  /**
   * 计算试卷统计信息
   */
  private calculatePaperStatistics(questions: any[], strategy?: any) {
    const totalQuestions = questions.length;
    const totalPoints = questions.reduce((sum, q) => sum + Number(q.points), 0);
    const averageDifficulty = questions.reduce((sum, q) => sum + q.difficulty, 0) / totalQuestions;

    // 难度分布
    const difficultyDistribution: Record<number, number> = {};
    questions.forEach(q => {
      difficultyDistribution[q.difficulty] = (difficultyDistribution[q.difficulty] || 0) + 1;
    });

    // 题型分布
    const questionTypeDistribution: Record<QuestionType, number> = {};
    questions.forEach(q => {
      questionTypeDistribution[q.questionType] = (questionTypeDistribution[q.questionType] || 0) + 1;
    });

    // 知识点覆盖
    const knowledgePointCoverage: Record<string, number> = {};
    questions.forEach(q => {
      q.knowledgePoints?.forEach((kp: string) => {
        knowledgePointCoverage[kp] = (knowledgePointCoverage[kp] || 0) + 1;
      });
    });

    return {
      totalQuestions,
      totalPoints,
      averageDifficulty: Math.round(averageDifficulty * 100) / 100,
      difficultyDistribution,
      questionTypeDistribution,
      knowledgePointCoverage,
    };
  }

  /**
   * 验证组卷请求
   */
  private validateGenerationRequest(data: PaperGenerationRequest) {
    if (data.totalPoints <= 0) {
      throw new Error('Total points must be greater than 0');
    }

    if (data.timeLimitMinutes <= 0) {
      throw new Error('Time limit must be greater than 0');
    }

    const totalDistribution = Object.values(data.questionDistribution).reduce((sum, count) => sum + count, 0);
    if (totalDistribution === 0) {
      throw new Error('At least one question type must be specified');
    }

    const totalDifficulty = Object.values(data.difficultyDistribution).reduce((sum, percentage) => sum + percentage, 0);
    if (Math.abs(totalDifficulty - 100) > 0.1) {
      throw new Error('Difficulty distribution must sum to 100%');
    }
  }

  // 遗传算法辅助方法
  private initializePopulation(candidates: any[], targetCount: number, populationSize: number): any[][] {
    const population: any[][] = [];
    for (let i = 0; i < populationSize; i++) {
      const individual = this.randomSelect(candidates, targetCount);
      population.push(individual);
    }
    return population;
  }

  private calculateFitness(individual: any[], options: any): number {
    let fitness = 0;

    // 难度匹配度
    const avgDifficulty = individual.reduce((sum, q) => sum + q.difficulty, 0) / individual.length;
    const difficultyScore = 1 - Math.abs(avgDifficulty - options.targetDifficulty) / 5;
    fitness += difficultyScore * 0.4;

    // 知识点覆盖度
    const coveredPoints = new Set();
    individual.forEach(q => {
      q.knowledgePoints?.forEach((kp: string) => coveredPoints.add(kp));
    });
    const coverageScore = coveredPoints.size / Math.max(options.knowledgePoints.length, 1);
    fitness += coverageScore * 0.3;

    // 题型平衡度
    if (options.balanceTypes) {
      const typeCounts: Record<string, number> = {};
      individual.forEach(q => {
        typeCounts[q.questionType] = (typeCounts[q.questionType] || 0) + 1;
      });
      const balanceScore = 1 - (Object.values(typeCounts).reduce((sum: number, count: any) => sum + Math.abs(count - individual.length / Object.keys(typeCounts).length), 0) / individual.length);
      fitness += balanceScore * 0.3;
    }

    return fitness;
  }

  private selection(population: any[][], fitnessScores: number[]): any[][] {
    // 轮盘赌选择
    const totalFitness = fitnessScores.reduce((sum, score) => sum + score, 0);
    const selected: any[][] = [];

    for (let i = 0; i < population.length / 2; i++) {
      const random = Math.random() * totalFitness;
      let accumulator = 0;
      for (let j = 0; j < population.length; j++) {
        accumulator += fitnessScores[j];
        if (accumulator >= random) {
          selected.push([...population[j]]);
          break;
        }
      }
    }

    return selected;
  }

  private crossover(parents: any[][]): any[][] {
    const offspring: any[][] = [];
    for (let i = 0; i < parents.length - 1; i += 2) {
      const parent1 = parents[i];
      const parent2 = parents[i + 1];
      const crossoverPoint = Math.floor(Math.random() * parent1.length);

      const child1 = [...parent1.slice(0, crossoverPoint), ...parent2.slice(crossoverPoint)];
      const child2 = [...parent2.slice(0, crossoverPoint), ...parent1.slice(crossoverPoint)];

      offspring.push(child1, child2);
    }
    return offspring;
  }

  private mutation(offspring: any[][], candidates: any[], mutationRate: number): any[][] {
    return offspring.map(individual => {
      if (Math.random() < mutationRate) {
        const mutated = [...individual];
        const mutationPoint = Math.floor(Math.random() * mutated.length);
        const newQuestion = candidates[Math.floor(Math.random() * candidates.length)];
        mutated[mutationPoint] = newQuestion;
        return mutated;
      }
      return individual;
    });
  }

  private randomSelect(array: any[], count: number): any[] {
    const shuffled = [...array].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, Math.min(count, array.length));
  }

  private calculateCurrentDistribution(questions: any[], field: string): Record<number, number> {
    const distribution: Record<number, number> = {};
    questions.forEach(q => {
      const value = q[field];
      distribution[value] = (distribution[value] || 0) + 1;
    });
    return distribution;
  }

  private getCurrentKnowledgePoints(questions: any[]): Record<string, number> {
    const points: Record<string, number> = {};
    questions.forEach(q => {
      q.knowledgePoints?.forEach((kp: string) => {
        points[kp] = (points[kp] || 0) + 1;
      });
    });
    return points;
  }

  private setRandomSeed(seed: string) {
    // 简单的伪随机数生成器实现
    let hash = 0;
    for (let i = 0; i < seed.length; i++) {
      const char = seed.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }

    // 重写Math.random为确定性版本
    let currentSeed = hash;
    (Math as any).random = () => {
      currentSeed = (currentSeed * 9301 + 49297) % 233280;
      return currentSeed / 233280;
    };
  }
}