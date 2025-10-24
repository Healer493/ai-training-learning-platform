import { PrismaClient, QuestionType } from '@prisma/client';
import { logger } from '@/utils/logger';
import { WrongAnswerService } from './wrongAnswer.service';

export interface GradingRequest {
  questionId: bigint;
  questionType: QuestionType;
  userAnswer: string;
  correctAnswer: string;
  testCases?: any[];
  maxPoints: number;
  gradingCriteria?: GradingCriteria;
}

export interface GradingCriteria {
  keywords?: string[];
  keywordWeight?: number;
  similarityThreshold?: number;
  partialCreditRules?: PartialCreditRule[];
  programmingGradingRules?: ProgrammingGradingRules;
}

export interface PartialCreditRule {
  condition: string;
  points: number;
  description: string;
}

export interface ProgrammingGradingRules {
  testResults?: TestResult[];
  codeQuality?: CodeQualityMetrics;
  performanceMetrics?: PerformanceMetrics;
}

export interface TestResult {
  passed: boolean;
  input: string;
  expectedOutput: string;
  actualOutput: string;
  points: number;
}

export interface CodeQualityMetrics {
  complexity?: number;
  maintainability?: number;
  styleScore?: number;
  commentCoverage?: number;
}

export interface PerformanceMetrics {
  timeComplexity?: string;
  spaceComplexity?: string;
  executionTime?: number;
  memoryUsage?: number;
}

export interface GradingResult {
  questionId: bigint;
  isCorrect: boolean;
  pointsEarned: number;
  maxPoints: number;
  feedback: string;
  detailedFeedback?: DetailedFeedback;
  autoGradingConfidence: number;
  needsManualReview: boolean;
}

export interface DetailedFeedback {
  strengths: string[];
  weaknesses: string[];
  suggestions: string[];
  rubricScores?: RubricScore[];
}

export interface RubricScore {
  criterion: string;
  score: number;
  maxScore: number;
  feedback: string;
}

export class AutoGradingService {
  constructor(private prisma: PrismaClient) {
    this.wrongAnswerService = new WrongAnswerService(prisma);
  }

  private wrongAnswerService: WrongAnswerService;

  /**
   * 自动批改单个题目
   */
  async gradeQuestion(request: GradingRequest): Promise<GradingResult> {
    try {
      switch (request.questionType) {
        case QuestionType.SINGLE_CHOICE:
          return await this.gradeSingleChoice(request);
        case QuestionType.MULTIPLE_CHOICE:
          return await this.gradeMultipleChoice(request);
        case QuestionType.TRUE_FALSE:
          return await this.gradeTrueFalse(request);
        case QuestionType.FILL_BLANK:
          return await this.gradeFillBlank(request);
        case QuestionType.SHORT_ANSWER:
          return await this.gradeShortAnswer(request);
        case QuestionType.PROGRAMMING:
          return await this.gradeProgramming(request);
        default:
          return this.createDefaultResult(request);
      }
    } catch (error) {
      logger.error('Error grading question', { error, questionId: request.questionId });
      return this.createErrorResult(request, error);
    }
  }

  /**
   * 批量自动批改
   */
  async batchGrade(requests: GradingRequest[]): Promise<GradingResult[]> {
    try {
      const results = await Promise.all(
        requests.map(request => this.gradeQuestion(request))
      );

      logger.info('Batch grading completed', {
        totalQuestions: requests.length,
        correctAnswers: results.filter(r => r.isCorrect).length,
        averageScore: results.reduce((sum, r) => sum + r.pointsEarned, 0) / results.length,
      });

      return results;
    } catch (error) {
      logger.error('Error in batch grading', { error, totalQuestions: requests.length });
      throw error;
    }
  }

  /**
   * 批改单选题
   */
  private async gradeSingleChoice(request: GradingRequest): Promise<GradingResult> {
    const isCorrect = request.userAnswer.trim().toLowerCase() ===
                     request.correctAnswer.trim().toLowerCase();
    const pointsEarned = isCorrect ? request.maxPoints : 0;

    return {
      questionId: request.questionId,
      isCorrect,
      pointsEarned,
      maxPoints: request.maxPoints,
      feedback: isCorrect ? '回答正确！' : '回答错误，请仔细检查答案。',
      autoGradingConfidence: 1.0,
      needsManualReview: false,
    };
  }

  /**
   * 批改多选题
   */
  private async gradeMultipleChoice(request: GradingRequest): Promise<GradingResult> {
    const userAnswers = request.userAnswer.split(',').map(a => a.trim().toLowerCase());
    const correctAnswers = request.correctAnswer.split(',').map(a => a.trim().toLowerCase());

    // 完全正确
    const isFullyCorrect = userAnswers.length === correctAnswers.length &&
                          userAnswers.every(answer => correctAnswers.includes(answer));

    if (isFullyCorrect) {
      return {
        questionId: request.questionId,
        isCorrect: true,
        pointsEarned: request.maxPoints,
        maxPoints: request.maxPoints,
        feedback: '回答完全正确！所有选项都选择正确。',
        autoGradingConfidence: 1.0,
        needsManualReview: false,
      };
    }

    // 部分正确
    const correctSelected = userAnswers.filter(answer => correctAnswers.includes(answer));
    const incorrectSelected = userAnswers.filter(answer => !correctAnswers.includes(answer));
    const missedCorrect = correctAnswers.filter(answer => !userAnswers.includes(answer));

    const partialPoints = Math.max(0, (correctSelected.length / correctAnswers.length -
                                      incorrectSelected.length * 0.2)) * request.maxPoints;

    const feedback = this.generateMultipleChoiceFeedback(
      correctSelected,
      incorrectSelected,
      missedCorrect
    );

    return {
      questionId: request.questionId,
      isCorrect: false,
      pointsEarned: Math.round(partialPoints * 100) / 100,
      maxPoints: request.maxPoints,
      feedback,
      autoGradingConfidence: 0.9,
      needsManualReview: incorrectSelected.length > 0 || missedCorrect.length > 0,
    };
  }

  /**
   * 批改判断题
   */
  private async gradeTrueFalse(request: GradingRequest): Promise<GradingResult> {
    const isCorrect = request.userAnswer.trim().toLowerCase() ===
                     request.correctAnswer.trim().toLowerCase();
    const pointsEarned = isCorrect ? request.maxPoints : 0;

    return {
      questionId: request.questionId,
      isCorrect,
      pointsEarned,
      maxPoints: request.maxPoints,
      feedback: isCorrect ? '判断正确！' : '判断错误，请重新理解题目要求。',
      autoGradingConfidence: 1.0,
      needsManualReview: false,
    };
  }

  /**
   * 批改填空题
   */
  private async gradeFillBlank(request: GradingRequest): Promise<GradingResult> {
    const userAnswers = request.userAnswer.split(/[,，、;；]/).map(a => a.trim());
    const correctAnswers = request.correctAnswer.split(/[,，、;；]/).map(a => a.trim());

    let totalPoints = 0;
    let allCorrect = true;

    for (let i = 0; i < Math.max(userAnswers.length, correctAnswers.length); i++) {
      const userAnswer = userAnswers[i] || '';
      const correctAnswer = correctAnswers[i] || '';

      const similarity = this.calculateSimilarity(userAnswer, correctAnswer);
      const pointsPerBlank = request.maxPoints / correctAnswers.length;

      if (similarity >= 0.8) {
        totalPoints += pointsPerBlank;
      } else if (similarity >= 0.5) {
        totalPoints += pointsPerBlank * 0.5;
        allCorrect = false;
      } else {
        allCorrect = false;
      }
    }

    const feedback = this.generateFillBlankFeedback(userAnswers, correctAnswers);

    return {
      questionId: request.questionId,
      isCorrect: allCorrect,
      pointsEarned: Math.round(totalPoints * 100) / 100,
      maxPoints: request.maxPoints,
      feedback,
      autoGradingConfidence: 0.85,
      needsManualReview: !allCorrect,
    };
  }

  /**
   * 批改简答题（使用NLP）
   */
  private async gradeShortAnswer(request: GradingRequest): Promise<GradingResult> {
    const criteria = request.gradingCriteria || {};
    const keywords = criteria.keywords || [];
    const keywordWeight = criteria.keywordWeight || 0.6;
    const similarityThreshold = criteria.similarityThreshold || 0.6;

    // 基于关键词的评分
    const keywordScore = this.calculateKeywordScore(request.userAnswer, keywords);

    // 基于相似度的评分
    const similarityScore = this.calculateSimilarity(
      request.userAnswer.toLowerCase(),
      request.correctAnswer.toLowerCase()
    );

    // 综合评分
    const finalScore = keywordScore * keywordWeight + similarityScore * (1 - keywordWeight);
    const pointsEarned = finalScore * request.maxPoints;

    const detailedFeedback = this.generateDetailedShortAnswerFeedback(
      request.userAnswer,
      request.correctAnswer,
      keywords,
      { keywordScore, similarityScore }
    );

    return {
      questionId: request.questionId,
      isCorrect: finalScore >= similarityThreshold,
      pointsEarned: Math.round(pointsEarned * 100) / 100,
      maxPoints: request.maxPoints,
      feedback: detailedFeedback.summary,
      detailedFeedback,
      autoGradingConfidence: 0.75,
      needsManualReview: finalScore < 0.9 || finalScore > 0.3,
    };
  }

  /**
   * 批改编程题
   */
  private async gradeProgramming(request: GradingRequest): Promise<GradingResult> {
    try {
      const programmingRules = request.gradingCriteria?.programmingGradingRules;

      // 执行测试用例
      const testResults = await this.executeTestCases(
        request.userAnswer,
        request.testCases || []
      );

      // 代码质量分析
      const codeQuality = await this.analyzeCodeQuality(request.userAnswer);

      // 性能分析
      const performanceMetrics = await this.analyzePerformance(request.userAnswer, testResults);

      // 综合评分
      const gradingResult = this.calculateProgrammingScore(
        testResults,
        codeQuality,
        performanceMetrics,
        request.maxPoints,
        programmingRules
      );

      const detailedFeedback = this.generateProgrammingFeedback(
        testResults,
        codeQuality,
        performanceMetrics
      );

      return {
        questionId: request.questionId,
        isCorrect: gradingResult.isCorrect,
        pointsEarned: gradingResult.pointsEarned,
        maxPoints: request.maxPoints,
        feedback: gradingResult.feedback,
        detailedFeedback,
        autoGradingConfidence: gradingResult.confidence,
        needsManualReview: gradingResult.needsManualReview,
      };
    } catch (error) {
      logger.error('Error grading programming question', { error, questionId: request.questionId });
      return {
        questionId: request.questionId,
        isCorrect: false,
        pointsEarned: 0,
        maxPoints: request.maxPoints,
        feedback: '代码执行失败，请检查语法错误。',
        autoGradingConfidence: 0.5,
        needsManualReview: true,
      };
    }
  }

  /**
   * 执行测试用例
   */
  private async executeTestCases(code: string, testCases: any[]): Promise<TestResult[]> {
    // 这里应该集成一个安全的代码执行环境
    // 暂时返回模拟结果
    return testCases.map((testCase, index) => ({
      passed: Math.random() > 0.3, // 模拟通过率
      input: testCase.input,
      expectedOutput: testCase.expectedOutput,
      actualOutput: testCase.expectedOutput, // 模拟输出
      points: 10,
    }));
  }

  /**
   * 代码质量分析
   */
  private async analyzeCodeQuality(code: string): Promise<CodeQualityMetrics> {
    // 简单的代码质量分析
    const lines = code.split('\n').length;
    const commentLines = (code.match(/\/\/.*$|\/\*[\s\S]*?\*\//gm) || []).length;
    const commentCoverage = lines > 0 ? commentLines / lines : 0;

    // 复杂度分析（简化版）
    const complexity = this.calculateComplexity(code);

    return {
      complexity,
      maintainability: Math.max(0, 100 - complexity * 5),
      styleScore: this.calculateStyleScore(code),
      commentCoverage,
    };
  }

  /**
   * 性能分析
   */
  private async analyzePerformance(code: string, testResults: TestResult[]): Promise<PerformanceMetrics> {
    // 简化的性能分析
    const avgExecutionTime = testResults.reduce((sum, test) => sum + (test.executionTime || 0), 0) / testResults.length;

    return {
      timeComplexity: this.estimateTimeComplexity(code),
      spaceComplexity: this.estimateSpaceComplexity(code),
      executionTime: avgExecutionTime,
      memoryUsage: Math.random() * 1024, // 模拟内存使用
    };
  }

  /**
   * 计算编程题得分
   */
  private calculateProgrammingScore(
    testResults: TestResult[],
    codeQuality: CodeQualityMetrics,
    performance: PerformanceMetrics,
    maxPoints: number,
    rules?: ProgrammingGradingRules
  ): {
    isCorrect: boolean;
    pointsEarned: number;
    feedback: string;
    confidence: number;
    needsManualReview: boolean;
  } {
    // 测试用例权重 60%
    const testScore = testResults.filter(test => test.passed).length / testResults.length;
    const testPoints = testScore * 0.6 * maxPoints;

    // 代码质量权重 25%
    const qualityScore = (codeQuality.maintainability + codeQuality.styleScore) / 200;
    const qualityPoints = qualityScore * 0.25 * maxPoints;

    // 性能权重 15%
    const performanceScore = this.calculatePerformanceScore(performance);
    const performancePoints = performanceScore * 0.15 * maxPoints;

    const totalPoints = testPoints + qualityPoints + performancePoints;
    const isCorrect = testScore >= 0.8; // 80%测试用例通过算正确

    const feedback = this.generateProgrammingScoreFeedback(testScore, qualityScore, performanceScore);

    return {
      isCorrect,
      pointsEarned: Math.round(totalPoints * 100) / 100,
      feedback,
      confidence: 0.8,
      needsManualReview: !isCorrect || codeQuality.complexity > 10,
    };
  }

  // 辅助方法
  private calculateSimilarity(str1: string, str2: string): number {
    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;

    if (longer.length === 0) return 1.0;

    const editDistance = this.levenshteinDistance(longer, shorter);
    return (longer.length - editDistance) / longer.length;
  }

  private levenshteinDistance(str1: string, str2: string): number {
    const matrix = [];

    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }

    return matrix[str2.length][str1.length];
  }

  private calculateKeywordScore(text: string, keywords: string[]): number {
    if (keywords.length === 0) return 0.5;

    const textLower = text.toLowerCase();
    const matchedKeywords = keywords.filter(keyword =>
      textLower.includes(keyword.toLowerCase())
    );

    return matchedKeywords.length / keywords.length;
  }

  private calculateComplexity(code: string): number {
    // 简化的复杂度计算
    const complexityKeywords = ['if', 'else', 'for', 'while', 'switch', 'case', 'catch', '&&', '||'];
    let complexity = 1;

    complexityKeywords.forEach(keyword => {
      const regex = new RegExp(`\\b${keyword}\\b`, 'g');
      const matches = code.match(regex);
      if (matches) {
        complexity += matches.length;
      }
    });

    return complexity;
  }

  private calculateStyleScore(code: string): number {
    // 简化的代码风格评分
    let score = 100;

    // 检查缩进
    const lines = code.split('\n');
    let consistentIndentation = true;
    const indentPattern = lines.find(line => line.trim())?.match(/^(\s*)/)?.[1]?.length || 0;

    lines.forEach(line => {
      if (line.trim()) {
        const currentIndent = line.match(/^(\s*)/)?.[1]?.length || 0;
        if (currentIndent % (indentPattern || 2) !== 0) {
          consistentIndentation = false;
        }
      }
    });

    if (!consistentIndentation) score -= 10;

    // 检查空行使用
    const hasEmptyLines = lines.some(line => line.trim() === '');
    if (!hasEmptyLines && lines.length > 10) score -= 5;

    return Math.max(0, score);
  }

  private estimateTimeComplexity(code: string): string {
    // 简化的时间复杂度估算
    if (code.includes('nested') || code.includes('for.*for')) return 'O(n²)';
    if (code.includes('for') || code.includes('while')) return 'O(n)';
    if (code.includes('log') || code.includes('binary')) return 'O(log n)';
    return 'O(1)';
  }

  private estimateSpaceComplexity(code: string): string {
    // 简化的空间复杂度估算
    if (code.includes('array') || code.includes('list')) return 'O(n)';
    if (code.includes('matrix') || code.includes('2d')) return 'O(n²)';
    return 'O(1)';
  }

  private calculatePerformanceScore(performance: PerformanceMetrics): number {
    // 简化的性能评分
    let score = 1.0;

    if (performance.executionTime && performance.executionTime > 1000) {
      score -= 0.2;
    }

    if (performance.memoryUsage && performance.memoryUsage > 512) {
      score -= 0.1;
    }

    return Math.max(0, score);
  }

  // 反馈生成方法
  private generateMultipleChoiceFeedback(
    correctSelected: string[],
    incorrectSelected: string[],
    missedCorrect: string[]
  ): string {
    const feedback = [];

    if (correctSelected.length > 0) {
      feedback.push(`您正确选择了 ${correctSelected.join(', ')}。`);
    }

    if (incorrectSelected.length > 0) {
      feedback.push(`错误地选择了 ${incorrectSelected.join(', ')}。`);
    }

    if (missedCorrect.length > 0) {
      feedback.push(`遗漏了正确选项 ${missedCorrect.join(', ')}。`);
    }

    return feedback.join(' ');
  }

  private generateFillBlankFeedback(userAnswers: string[], correctAnswers: string[]): string {
    const feedback = [];
    let correctCount = 0;

    for (let i = 0; i < correctAnswers.length; i++) {
      const userAnswer = userAnswers[i] || '';
      const similarity = this.calculateSimilarity(userAnswer, correctAnswers[i]);

      if (similarity >= 0.8) {
        correctCount++;
      } else {
        feedback.push(`第 ${i + 1} 个空：正确答案是 "${correctAnswers[i]}"`);
      }
    }

    const prefix = correctCount === correctAnswers.length
      ? '全部回答正确！'
      : `回答了 ${correctCount}/${correctAnswers.length} 个空。`;

    return prefix + (feedback.length > 0 ? ' ' + feedback.join('；') : '');
  }

  private generateDetailedShortAnswerFeedback(
    userAnswer: string,
    correctAnswer: string,
    keywords: string[],
    scores: { keywordScore: number; similarityScore: number }
  ): DetailedFeedback {
    const strengths = [];
    const weaknesses = [];
    const suggestions = [];

    if (scores.keywordScore >= 0.8) {
      strengths.push('涵盖了大部分关键词');
    } else if (scores.keywordScore < 0.4) {
      weaknesses.push('缺少重要关键词');
      suggestions.push(`建议包含以下关键词：${keywords.join(', ')}`);
    }

    if (scores.similarityScore >= 0.7) {
      strengths.push('答案与标准答案相似度较高');
    } else if (scores.similarityScore < 0.5) {
      weaknesses.push('答案与标准答案差异较大');
      suggestions.push('请重新理解题目要求，参考标准答案的思路');
    }

    const matchedKeywords = keywords.filter(keyword =>
      userAnswer.toLowerCase().includes(keyword.toLowerCase())
    );

    return {
      strengths,
      weaknesses,
      suggestions,
      rubricScores: [
        {
          criterion: '关键词覆盖',
          score: scores.keywordScore * 100,
          maxScore: 100,
          feedback: `匹配了 ${matchedKeywords.length}/${keywords.length} 个关键词`,
        },
        {
          criterion: '内容相似度',
          score: scores.similarityScore * 100,
          maxScore: 100,
          feedback: `与标准答案相似度 ${(scores.similarityScore * 100).toFixed(1)}%`,
        },
      ],
    };
  }

  private generateProgrammingFeedback(
    testResults: TestResult[],
    codeQuality: CodeQualityMetrics,
    performance: PerformanceMetrics
  ): DetailedFeedback {
    const strengths = [];
    const weaknesses = [];
    const suggestions = [];

    const passedTests = testResults.filter(test => test.passed).length;
    const totalTests = testResults.length;

    if (passedTests === totalTests) {
      strengths.push('所有测试用例都通过了');
    } else {
      weaknesses.push(`${totalTests - passedTests} 个测试用例失败`);
      suggestions.push('请检查算法逻辑，确保所有边界情况都得到处理');
    }

    if (codeQuality.maintainability >= 80) {
      strengths.push('代码可维护性良好');
    } else {
      weaknesses.push('代码复杂度较高，可读性有待提升');
      suggestions.push('建议简化逻辑，增加注释，提高代码可读性');
    }

    if (codeQuality.commentCoverage >= 0.3) {
      strengths.push('注释覆盖率良好');
    } else {
      weaknesses.push('缺少必要的注释');
      suggestions.push('建议添加关键逻辑的注释说明');
    }

    return {
      strengths,
      weaknesses,
      suggestions,
      rubricScores: [
        {
          criterion: '功能正确性',
          score: (passedTests / totalTests) * 100,
          maxScore: 100,
          feedback: `通过 ${passedTests}/${totalTests} 个测试用例`,
        },
        {
          criterion: '代码质量',
          score: codeQuality.maintainability,
          maxScore: 100,
          feedback: `可维护性评分 ${codeQuality.maintainability.toFixed(1)}`,
        },
        {
          criterion: '代码风格',
          score: codeQuality.styleScore,
          maxScore: 100,
          feedback: `代码风格评分 ${codeQuality.styleScore.toFixed(1)}`,
        },
      ],
    };
  }

  private generateProgrammingScoreFeedback(
    testScore: number,
    qualityScore: number,
    performanceScore: number
  ): string {
    const feedback = [];

    feedback.push(`测试用例通过率 ${(testScore * 100).toFixed(1)}%`);
    feedback.push(`代码质量评分 ${(qualityScore * 100).toFixed(1)}分`);
    feedback.push(`性能评分 ${(performanceScore * 100).toFixed(1)}分`);

    return feedback.join('；');
  }

  private createDefaultResult(request: GradingRequest): GradingResult {
    return {
      questionId: request.questionId,
      isCorrect: false,
      pointsEarned: 0,
      maxPoints: request.maxPoints,
      feedback: '该题型暂不支持自动批改，将由教师手动批改。',
      autoGradingConfidence: 0,
      needsManualReview: true,
    };
  }

  private createErrorResult(request: GradingRequest, error: any): GradingResult {
    return {
      questionId: request.questionId,
      isCorrect: false,
      pointsEarned: 0,
      maxPoints: request.maxPoints,
      feedback: '批改过程中出现错误，将由教师手动批改。',
      autoGradingConfidence: 0,
      needsManualReview: true,
    };
  }
}