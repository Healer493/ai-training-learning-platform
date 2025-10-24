import { PrismaClient, AIDocumentSummary, DifficultyLevel, VectorSourceType } from '@prisma/client';
import OpenAI from 'openai';
import { RAGService } from './rag.service';
import { VectorStoreService } from './vectorStore.service';
import logger from '../utils/logger';

export interface DocumentAnalysisOptions {
  targetAudience?: 'beginner' | 'intermediate' | 'advanced';
  style?: 'academic' | 'casual' | 'professional';
  language?: 'zh' | 'en' | 'auto';
  includeFlashcards?: boolean;
  includeKnowledgeGraph?: boolean;
  maxSummaryLength?: number;
}

export interface DocumentAnalysisResult {
  summary: AIDocumentSummary;
  concepts: Array<{
    name: string;
    definition: string;
    importance: number;
    category?: string;
  }>;
  relationships: Array<{
    source: string;
    target: string;
    type: string;
    strength: number;
  }>;
  flashcards?: Array<{
    front: string;
    back: string;
    difficulty: DifficultyLevel;
    category?: string;
    tags: string[];
  }>;
  metadata: {
    processingTime: number;
    tokenUsage: number;
    model: string;
  };
}

export interface AnalysisRequest {
  title: string;
  content: string;
  sourceType: VectorSourceType;
  sourceId: string;
  userId: string;
  options?: DocumentAnalysisOptions;
}

export class DocumentAnalysisService {
  private prisma: PrismaClient;
  private openai: OpenAI;
  private ragService: RAGService;
  private vectorStore: VectorStoreService;

  constructor(
    prisma: PrismaClient,
    openaiApiKey: string,
    ragService: RAGService,
    vectorStore: VectorStoreService
  ) {
    this.prisma = prisma;
    this.openai = new OpenAI({ apiKey: openaiApiKey });
    this.ragService = ragService;
    this.vectorStore = vectorStore;
  }

  /**
   * Analyze document and create comprehensive summary
   */
  async analyzeDocument(request: AnalysisRequest): Promise<DocumentAnalysisResult> {
    const startTime = Date.now();

    try {
      logger.info(`Starting document analysis for: ${request.title}`);

      // Check if summary already exists
      const existingSummary = await this.prisma.aIDocumentSummary.findUnique({
        where: {
          sourceType_sourceId: {
            sourceType: request.sourceType,
            sourceId: request.sourceId,
          },
        },
      });

      if (existingSummary) {
        logger.info(`Document summary already exists for: ${request.sourceId}`);
        return this.getDocumentAnalysis(existingSummary.id);
      }

      // Perform comprehensive analysis
      const [
        summaryResult,
        concepts,
        relationships,
        flashcards,
      ] = await Promise.all([
        this.generateSummary(request),
        this.extractConcepts(request),
        this.extractRelationships(request),
        request.options?.includeFlashcards ? this.generateFlashcards(request) : Promise.resolve([]),
      ]);

      // Store document summary
      const summary = await this.prisma.aIDocumentSummary.create({
        data: {
          title: request.title,
          summary: summaryResult.summary,
          keyPoints: summaryResult.keyPoints,
          concepts: {
            extracted: concepts,
            relationships: relationships,
          },
          difficulty: summaryResult.difficulty,
          readTime: summaryResult.estimatedReadTime,
          sourceType: request.sourceType,
          sourceId: request.sourceId,
          createdBy: request.userId,
        },
      });

      // Store flashcards if generated
      if (flashcards.length > 0) {
        await this.storeFlashcards(flashcards, summary.id, request.userId);
      }

      // Store knowledge graph if requested
      if (request.options?.includeKnowledgeGraph) {
        await this.storeKnowledgeGraph(concepts, relationships, request.userId);
      }

      const processingTime = Date.now() - startTime;

      logger.info(`Document analysis completed for: ${request.title} in ${processingTime}ms`);

      return {
        summary,
        concepts,
        relationships,
        flashcards: flashcards.length > 0 ? flashcards : undefined,
        metadata: {
          processingTime,
          tokenUsage: 0, // TODO: Track token usage
          model: 'gpt-4o-mini',
        },
      };
    } catch (error) {
      logger.error('Error analyzing document:', error);
      throw new Error('Failed to analyze document');
    }
  }

  /**
   * Generate document summary
   */
  private async generateSummary(request: AnalysisRequest): Promise<{
    summary: string;
    keyPoints: string[];
    difficulty: DifficultyLevel;
    estimatedReadTime: number;
  }> {
    const { content, options = {} } = request;
    const {
      targetAudience = 'intermediate',
      style = 'professional',
      language = 'zh',
      maxSummaryLength = 500,
    } = options;

    const systemPrompt = this.buildSummaryPrompt(targetAudience, style, language, maxSummaryLength);

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: content },
        ],
        temperature: 0.3,
        max_tokens: 1500,
      });

      const result = response.choices[0].message.content || '';

      // Parse structured response
      return this.parseSummaryResponse(result, maxSummaryLength);
    } catch (error) {
      logger.error('Error generating summary:', error);
      throw new Error('Failed to generate summary');
    }
  }

  /**
   * Extract key concepts from document
   */
  private async extractConcepts(request: AnalysisRequest): Promise<Array<{
    name: string;
    definition: string;
    importance: number;
    category?: string;
  }>> {
    const { content, options = {} } = request;
    const { targetAudience = 'intermediate', language = 'zh' } = options;

    const systemPrompt = `你是一个专业的概念提取专家。请从以下文档中提取关键概念，并提供简洁准确的定义。

要求：
1. 提取5-10个最重要的概念
2. 为每个概念提供1-2句话的定义
3. 评估概念的重要性（1-10分，10为最重要）
4. 为概念分类（如：术语、原理、方法、工具等）
5. 目标受众：${targetAudience === 'beginner' ? '初学者' : targetAudience === 'intermediate' ? '中级学习者' : '高级学习者'}

请以JSON格式返回结果：
{
  "concepts": [
    {
      "name": "概念名称",
      "definition": "概念定义",
      "importance": 8,
      "category": "术语"
    }
  ]
}`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: content },
        ],
        temperature: 0.2,
        max_tokens: 2000,
      });

      const result = response.choices[0].message.content || '{}';
      const parsed = JSON.parse(result);
      return parsed.concepts || [];
    } catch (error) {
      logger.error('Error extracting concepts:', error);
      return [];
    }
  }

  /**
   * Extract relationships between concepts
   */
  private async extractRelationships(request: AnalysisRequest): Promise<Array<{
    source: string;
    target: string;
    type: string;
    strength: number;
  }>> {
    const { content, options = {} } = request;
    const { language = 'zh' } = options;

    const systemPrompt = `你是一个专业的知识关系分析专家。请从以下文档中识别概念之间的关系。

关系类型包括：
- is_a: 是一种（继承关系）
- part_of: 是...的一部分（组成关系）
- related_to: 相关（相关关系）
- causes: 导致（因果关系）
- requires: 需要（依赖关系）
- contrasts_with: 对比（对比关系）
- example_of: 是...的例子（示例关系）

请以JSON格式返回结果：
{
  "relationships": [
    {
      "source": "源概念",
      "target": "目标概念",
      "type": "关系类型",
      "strength": 0.8
    }
  ]
}

强度范围：0.1-1.0，1.0为最强关系`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: content },
        ],
        temperature: 0.2,
        max_tokens: 1500,
      });

      const result = response.choices[0].message.content || '{}';
      const parsed = JSON.parse(result);
      return parsed.relationships || [];
    } catch (error) {
      logger.error('Error extracting relationships:', error);
      return [];
    }
  }

  /**
   * Generate flashcards from document
   */
  private async generateFlashcards(request: AnalysisRequest): Promise<Array<{
    front: string;
    back: string;
    difficulty: DifficultyLevel;
    category?: string;
    tags: string[];
  }>> {
    const { content, options = {} } = request;
    const { targetAudience = 'intermediate', language = 'zh' } = options;

    const systemPrompt = `你是一个专业的教育卡片制作专家。请从以下文档中生成学习闪卡。

要求：
1. 生成5-15张闪卡
2. 正面：问题或概念名称
3. 背面：详细答案或定义
4. 评估难度：BEGINNER（初级）、INTERMEDIATE（中级）、ADVANCED（高级）、EXPERT（专家）
5. 为闪卡分类（如：定义、原理、应用、例子等）
6. 添加相关标签

请以JSON格式返回结果：
{
  "flashcards": [
    {
      "front": "问题或概念",
      "back": "详细答案",
      "difficulty": "INTERMEDIATE",
      "category": "定义",
      "tags": ["标签1", "标签2"]
    }
  ]
}`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: content },
        ],
        temperature: 0.3,
        max_tokens: 2500,
      });

      const result = response.choices[0].message.content || '{}';
      const parsed = JSON.parse(result);
      return parsed.flashcards || [];
    } catch (error) {
      logger.error('Error generating flashcards:', error);
      return [];
    }
  }

  /**
   * Store generated flashcards
   */
  private async storeFlashcards(
    flashcards: Array<{
      front: string;
      back: string;
      difficulty: DifficultyLevel;
      category?: string;
      tags: string[];
    }>,
    summaryId: string,
    userId: string
  ): Promise<void> {
    try {
      await this.prisma.aIFlashcard.createMany({
        data: flashcards.map(card => ({
          front: card.front,
          back: card.back,
          difficulty: card.difficulty,
          category: card.category,
          tags: card.tags,
          summaryId,
          userId,
        })),
      });

      logger.info(`Stored ${flashcards.length} flashcards for summary: ${summaryId}`);
    } catch (error) {
      logger.error('Error storing flashcards:', error);
      // Don't throw error, just log it
    }
  }

  /**
   * Store knowledge graph concepts and relationships
   */
  private async storeKnowledgeGraph(
    concepts: Array<{
      name: string;
      definition: string;
      importance: number;
      category?: string;
    }>,
    relationships: Array<{
      source: string;
      target: string;
      type: string;
      strength: number;
    }>,
    userId: string
  ): Promise<void> {
    try {
      // Store concepts
      for (const concept of concepts) {
        // Generate embedding for concept
        const embedding = await this.vectorStore.generateEmbedding(
          `${concept.name}: ${concept.definition}`
        );

        await this.prisma.aIKnowledgeGraph.upsert({
          where: { concept: concept.name },
          update: {
            definition: concept.definition,
            category: concept.category,
            importance: concept.importance,
            embedding: embedding,
          },
          create: {
            concept: concept.name,
            definition: concept.definition,
            category: concept.category,
            importance: concept.importance,
            embedding: embedding,
          },
        });
      }

      // Store relationships
      for (const rel of relationships) {
        const sourceConcept = await this.prisma.aIKnowledgeGraph.findUnique({
          where: { concept: rel.source },
        });

        const targetConcept = await this.prisma.aIKnowledgeGraph.findUnique({
          where: { concept: rel.target },
        });

        if (sourceConcept && targetConcept) {
          await this.prisma.aIKnowledgeRelationship.upsert({
            where: {
              sourceConceptId_targetConceptId_relationshipType: {
                sourceConceptId: sourceConcept.id,
                targetConceptId: targetConcept.id,
                relationshipType: rel.type,
              },
            },
            update: {
              strength: rel.strength,
              confidence: 1.0,
            },
            create: {
              sourceConceptId: sourceConcept.id,
              targetConceptId: targetConcept.id,
              relationshipType: rel.type,
              strength: rel.strength,
              confidence: 1.0,
              userId,
            },
          });
        }
      }

      logger.info(`Stored knowledge graph: ${concepts.length} concepts, ${relationships.length} relationships`);
    } catch (error) {
      logger.error('Error storing knowledge graph:', error);
      // Don't throw error, just log it
    }
  }

  /**
   * Get document analysis by summary ID
   */
  async getDocumentAnalysis(summaryId: string): Promise<DocumentAnalysisResult> {
    try {
      const summary = await this.prisma.aIDocumentSummary.findUnique({
        where: { id: summaryId },
        include: {
          flashcards: true,
        },
      });

      if (!summary) {
        throw new Error('Document summary not found');
      }

      const concepts = (summary.concepts as any)?.extracted || [];
      const relationships = (summary.concepts as any)?.relationships || [];

      return {
        summary,
        concepts,
        relationships,
        flashcards: summary.flashcards.length > 0 ? summary.flashcards.map(card => ({
          front: card.front,
          back: card.back,
          difficulty: card.difficulty,
          category: card.category,
          tags: card.tags,
        })) : undefined,
        metadata: {
          processingTime: 0,
          tokenUsage: 0,
          model: 'gpt-4o-mini',
        },
      };
    } catch (error) {
      logger.error('Error getting document analysis:', error);
      throw new Error('Failed to get document analysis');
    }
  }

  /**
   * Build summary prompt based on options
   */
  private buildSummaryPrompt(
    targetAudience: string,
    style: string,
    language: string,
    maxLength: number
  ): string {
    const audienceMap = {
      beginner: '初学者',
      intermediate: '中级学习者',
      advanced: '高级学习者',
    };

    const styleMap = {
      academic: '学术性',
      casual: '口语化',
      professional: '专业性',
    };

    const langMap = {
      zh: '中文',
      en: 'English',
      auto: '自动检测',
    };

    return `你是一个专业的内容总结专家。请根据以下要求总结文档内容：

目标受众：${audienceMap[targetAudience as keyof typeof audienceMap]}
写作风格：${styleMap[style as keyof typeof styleMap]}
语言：${langMap[language as keyof typeof langMap]}
最大长度：${maxLength}字

请提供：
1. 内容摘要（${Math.floor(maxLength * 0.6)}字以内）
2. 关键要点（3-5个要点，每个要点不超过${Math.floor(maxLength * 0.08)}字）
3. 内容难度评估（BEGINNER/INTERMEDIATE/ADVANCED/EXPERT）
4. 预估阅读时间（分钟）

请以以下格式返回：
摘要：[内容摘要]
关键要点：
- [要点1]
- [要点2]
- [要点3]
难度：[难度等级]
阅读时间：[数字]分钟`;
  }

  /**
   * Parse summary response
   */
  private parseSummaryResponse(result: string, maxLength: number): {
    summary: string;
    keyPoints: string[];
    difficulty: DifficultyLevel;
    estimatedReadTime: number;
  } {
    // Extract summary
    const summaryMatch = result.match(/摘要[：:]\s*([\s\S]*?)(?=\n关键要点|\n难度|$)/);
    const summary = summaryMatch?.[1]?.trim() || result.substring(0, maxLength);

    // Extract key points
    const keyPointsMatch = result.match(/关键要点[：:]\s*([\s\S]*?)(?=\n难度|$)/);
    const keyPointsText = keyPointsMatch?.[1] || '';
    const keyPoints = keyPointsText
      .split(/[-*]\s*/)
      .map(point => point.trim())
      .filter(point => point.length > 0)
      .slice(0, 5);

    // Extract difficulty
    const difficultyMatch = result.match(/难度[：:]\s*([^\n]+)/);
    const difficultyText = difficultyMatch?.[1]?.trim()?.toUpperCase() || 'INTERMEDIATE';
    const difficulty = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'].includes(difficultyText)
      ? difficultyText as DifficultyLevel
      : 'INTERMEDIATE';

    // Extract read time
    const readTimeMatch = result.match(/阅读时间[：:]\s*(\d+)/);
    const readTime = parseInt(readTimeMatch?.[1] || '5');

    return {
      summary,
      keyPoints,
      difficulty,
      estimatedReadTime: readTime,
    };
  }

  /**
   * Delete document analysis
   */
  async deleteDocumentAnalysis(sourceType: VectorSourceType, sourceId: string): Promise<boolean> {
    try {
      // Delete summary (cascade will handle flashcards)
      const result = await this.prisma.aIDocumentSummary.deleteMany({
        where: {
          sourceType,
          sourceId,
        },
      });

      // Delete from vector store
      await this.vectorStore.deleteDocument(sourceType, sourceId);

      logger.info(`Deleted document analysis for ${sourceType}:${sourceId}`);
      return result.count > 0;
    } catch (error) {
      logger.error('Error deleting document analysis:', error);
      throw new Error('Failed to delete document analysis');
    }
  }

  /**
   * Get analysis statistics
   */
  async getAnalysisStats(userId?: string): Promise<{
    totalDocuments: number;
    totalSummaries: number;
    totalFlashcards: number;
    totalConcepts: number;
    difficultyDistribution: Record<DifficultyLevel, number>;
    sourceTypeDistribution: Record<VectorSourceType, number>;
  }> {
    try {
      const whereClause = userId ? { createdBy: userId } : {};

      const [
        totalSummaries,
        totalFlashcards,
        totalConcepts,
        summariesByDifficulty,
        summariesBySourceType,
      ] = await Promise.all([
        this.prisma.aIDocumentSummary.count({ where: whereClause }),
        this.prisma.aIFlashcard.count({ where: userId ? { userId } : {} }),
        this.prisma.aIKnowledgeGraph.count(),
        this.prisma.aIDocumentSummary.groupBy({
          by: ['difficulty'],
          where: whereClause,
          _count: true,
        }),
        this.prisma.aIDocumentSummary.groupBy({
          by: ['sourceType'],
          where: whereClause,
          _count: true,
        }),
      ]);

      const difficultyDistribution = summariesByDifficulty.reduce((acc, item) => {
        acc[item.difficulty] = item._count;
        return acc;
      }, {} as Record<DifficultyLevel, number>);

      const sourceTypeDistribution = summariesBySourceType.reduce((acc, item) => {
        acc[item.sourceType] = item._count;
        return acc;
      }, {} as Record<VectorSourceType, number>);

      return {
        totalDocuments: new Set(
          (await this.prisma.aIDocumentSummary.findMany({
            where: whereClause,
            select: { sourceId: true, sourceType: true },
          })).map(doc => `${doc.sourceType}:${doc.sourceId}`)
        ).size,
        totalSummaries,
        totalFlashcards,
        totalConcepts,
        difficultyDistribution,
        sourceTypeDistribution,
      };
    } catch (error) {
      logger.error('Error getting analysis stats:', error);
      throw new Error('Failed to get analysis stats');
    }
  }
}