import { PrismaClient } from '@prisma/client';
import OpenAI from 'openai';
import { VectorStoreService, VectorSearchResult } from './vectorStore.service';
import logger from '../utils/logger';

export interface RAGContext {
  content: string;
  source: {
    type: string;
    id: string;
    title?: string;
    chunkIndex: number;
    similarity: number;
  };
}

export interface RAGResponse {
  answer: string;
  context: RAGContext[];
  sources: Array<{
    type: string;
    id: string;
    title?: string;
    relevanceScore: number;
  }>;
  metadata: {
    model: string;
    tokensUsed: number;
    contextRetrieved: number;
    processingTime: number;
  };
}

export interface RAGOptions {
  maxContextItems?: number;
  similarityThreshold?: number;
  maxContextTokens?: number;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  includeSources?: boolean;
  conversationHistory?: Array<{
    role: 'user' | 'assistant';
    content: string;
  }>;
  systemPrompt?: string;
}

export class RAGService {
  private prisma: PrismaClient;
  private openai: OpenAI;
  private vectorStore: VectorStoreService;

  constructor(
    prisma: PrismaClient,
    openaiApiKey: string,
    vectorStore: VectorStoreService
  ) {
    this.prisma = prisma;
    this.openai = new OpenAI({ apiKey: openaiApiKey });
    this.vectorStore = vectorStore;
  }

  /**
   * Default system prompt for AI assistant
   */
  private getDefaultSystemPrompt(): string {
    return `你是一个专业的AI学习助手，专门帮助学生理解课程内容、回答问题并提供学习建议。

你的职责：
1. 基于提供的课程内容准确回答学生的问题
2. 提供清晰、详细且易于理解的解释
3. 使用生动的例子帮助理解复杂概念
4. 识别学生的学习难点并建议相应的学习方法
5. 保持专业、友好、鼓励的语气

回答准则：
- 必须基于提供的上下文信息回答
- 如果上下文中没有相关信息，诚实地说明并提供一般性指导
- 使用结构化的回答格式（如列表、步骤等）
- 在适当的地方引用信息来源
- 根据问题的复杂性调整回答的详细程度
- 主动提供相关的补充信息和深入学习建议`;
  }

  /**
   * Truncate context to fit within token limits
   */
  private truncateContext(context: RAGContext[], maxTokens: number): RAGContext[] {
    // Rough estimation: 1 token ≈ 4 characters for Chinese/English mixed content
    const avgCharsPerToken = 4;
    const maxChars = maxTokens * avgCharsPerToken;

    let totalChars = 0;
    const truncatedContext: RAGContext[] = [];

    for (const item of context) {
      if (totalChars + item.content.length > maxChars) {
        break;
      }
      truncatedContext.push(item);
      totalChars += item.content.length;
    }

    return truncatedContext;
  }

  /**
   * Build context string from search results
   */
  private buildContextString(context: RAGContext[]): string {
    if (context.length === 0) {
      return '没有找到相关的课程内容。';
    }

    let contextString = '基于以下课程内容回答问题：\n\n';

    context.forEach((item, index) => {
      contextString += `[来源 ${index + 1}] ${item.content}\n\n`;
    });

    return contextString;
  }

  /**
   * Extract unique sources from context
   */
  private extractUniqueSources(context: RAGContext[]): Array<{
    type: string;
    id: string;
    title?: string;
    relevanceScore: number;
  }> {
    const sourceMap = new Map();

    context.forEach(item => {
      const key = `${item.source.type}:${item.source.id}`;
      if (!sourceMap.has(key) || item.source.similarity > sourceMap.get(key).relevanceScore) {
        sourceMap.set(key, {
          type: item.source.type,
          id: item.source.id,
          title: item.source.title,
          relevanceScore: item.source.similarity,
        });
      }
    });

    return Array.from(sourceMap.values());
  }

  /**
   * Generate response using RAG
   */
  async generateResponse(
    query: string,
    options: RAGOptions = {}
  ): Promise<RAGResponse> {
    const startTime = Date.now();

    const {
      maxContextItems = 5,
      similarityThreshold = 0.6,
      maxContextTokens = 4000,
      model = 'gpt-4o-mini',
      temperature = 0.7,
      maxTokens = 2000,
      includeSources = true,
      conversationHistory = [],
      systemPrompt,
    } = options;

    try {
      logger.info(`Generating RAG response for query: ${query.substring(0, 100)}...`);

      // Step 1: Retrieve relevant context
      const searchResults = await this.vectorStore.searchSimilar(query, {
        limit: maxContextItems,
        threshold: similarityThreshold,
        includeMetadata: true,
      });

      // Convert search results to context format
      let context: RAGContext[] = searchResults.map(result => ({
        content: result.content,
        source: {
          type: result.sourceType,
          id: result.sourceId || 'unknown',
          title: result.metadata?.documentTitle,
          chunkIndex: result.chunkIndex,
          similarity: result.similarity,
        },
      }));

      // Truncate context if too long
      context = this.truncateContext(context, maxContextTokens);

      // Step 2: Build context string
      const contextString = this.buildContextString(context);

      // Step 3: Build messages for OpenAI
      const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [];

      // Add system prompt
      messages.push({
        role: 'system',
        content: systemPrompt || this.getDefaultSystemPrompt(),
      });

      // Add context
      messages.push({
        role: 'system',
        content: contextString,
      });

      // Add conversation history (limit to last 10 messages)
      const recentHistory = conversationHistory.slice(-10);
      messages.push(...recentHistory.map(msg => ({
        role: msg.role,
        content: msg.content,
      })));

      // Add current query
      messages.push({
        role: 'user',
        content: query,
      });

      // Step 4: Generate response
      const completion = await this.openai.chat.completions.create({
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
        stream: false,
      });

      const answer = completion.choices[0].message.content || '抱歉，我无法回答这个问题。';
      const tokensUsed = completion.usage?.total_tokens || 0;

      // Step 5: Build response
      const sources = includeSources ? this.extractUniqueSources(context) : [];
      const processingTime = Date.now() - startTime;

      const response: RAGResponse = {
        answer,
        context,
        sources,
        metadata: {
          model,
          tokensUsed,
          contextRetrieved: context.length,
          processingTime,
        },
      };

      logger.info(`RAG response generated in ${processingTime}ms, used ${tokensUsed} tokens`);
      return response;
    } catch (error) {
      logger.error('Error generating RAG response:', error);
      throw new Error('Failed to generate response');
    }
  }

  /**
   * Generate streaming response using RAG
   */
  async *generateStreamingResponse(
    query: string,
    options: RAGOptions = {}
  ): AsyncGenerator<{
    type: 'context' | 'content' | 'metadata' | 'error';
    data: any;
  }> {
    const startTime = Date.now();

    try {
      const {
        maxContextItems = 5,
        similarityThreshold = 0.6,
        maxContextTokens = 4000,
        model = 'gpt-4o-mini',
        temperature = 0.7,
        maxTokens = 2000,
        conversationHistory = [],
        systemPrompt,
      } = options;

      // Yield context information first
      const searchResults = await this.vectorStore.searchSimilar(query, {
        limit: maxContextItems,
        threshold: similarityThreshold,
        includeMetadata: true,
      });

      let context: RAGContext[] = searchResults.map(result => ({
        content: result.content,
        source: {
          type: result.sourceType,
          id: result.sourceId || 'unknown',
          title: result.metadata?.documentTitle,
          chunkIndex: result.chunkIndex,
          similarity: result.similarity,
        },
      }));

      context = this.truncateContext(context, maxContextTokens);

      yield {
        type: 'context',
        data: {
          context,
          sources: this.extractUniqueSources(context),
        },
      };

      // Build messages for streaming
      const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [];

      messages.push({
        role: 'system',
        content: systemPrompt || this.getDefaultSystemPrompt(),
      });

      messages.push({
        role: 'system',
        content: this.buildContextString(context),
      });

      const recentHistory = conversationHistory.slice(-10);
      messages.push(...recentHistory.map(msg => ({
        role: msg.role,
        content: msg.content,
      })));

      messages.push({
        role: 'user',
        content: query,
      });

      // Generate streaming response
      const stream = await this.openai.chat.completions.create({
        model,
        messages,
        temperature,
        max_tokens: maxTokens,
        stream: true,
      });

      let fullContent = '';
      let tokensUsed = 0;

      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content || '';
        if (content) {
          fullContent += content;
          yield {
            type: 'content',
            data: content,
          };
        }

        if (chunk.usage) {
          tokensUsed = chunk.usage.total_tokens || 0;
        }
      }

      // Yield final metadata
      yield {
        type: 'metadata',
        data: {
          model,
          tokensUsed,
          contextRetrieved: context.length,
          processingTime: Date.now() - startTime,
        },
      };
    } catch (error) {
      logger.error('Error in streaming RAG response:', error);
      yield {
        type: 'error',
        data: {
          message: error instanceof Error ? error.message : 'Unknown error occurred',
        },
      };
    }
  }

  /**
   * Summarize document content
   */
  async summarizeContent(
    content: string,
    options: {
      maxLength?: number;
      style?: 'concise' | 'detailed' | 'bullet-points';
      targetAudience?: 'beginner' | 'intermediate' | 'advanced';
    } = {}
  ): Promise<{
    summary: string;
    keyPoints: string[];
    concepts: string[];
    difficulty: 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';
    estimatedReadTime: number;
  }> {
    const { maxLength = 500, style = 'detailed', targetAudience = 'intermediate' } = options;

    try {
      const systemPrompt = `你是一个专业的内容总结专家。请根据以下要求总结文档内容：

1. 总结风格：${style === 'concise' ? '简洁明了' : style === 'bullet-points' ? '要点列表' : '详细说明'}
2. 目标受众：${targetAudience === 'beginner' ? '初学者' : targetAudience === 'intermediate' ? '中级学习者' : '高级学习者'}
3. 最大长度：${maxLength}字

请提供：
1. 内容摘要
2. 关键要点（3-5个）
3. 重要概念
4. 内容难度评估
5. 预估阅读时间（分钟）`;

      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: content },
        ],
        temperature: 0.3,
        max_tokens: 1000,
      });

      const result = response.choices[0].message.content || '';

      // Parse the structured response
      const summaryMatch = result.match(/摘要[：:]\s*([\s\S]*?)(?=\n|$)/);
      const keyPointsMatch = result.match(/关键要点[：:]\s*([\s\S]*?)(?=\n|$)/);
      const conceptsMatch = result.match(/重要概念[：:]\s*([\s\S]*?)(?=\n|$)/);
      const difficultyMatch = result.match(/难度[：:]\s*([^\n]+)/);
      const readTimeMatch = result.match(/阅读时间[：:]\s*(\d+)/);

      return {
        summary: summaryMatch?.[1]?.trim() || result.substring(0, maxLength),
        keyPoints: keyPointsMatch?.[1]?.split(/[,，、]/).map(p => p.trim()).filter(Boolean) || [],
        concepts: conceptsMatch?.[1]?.split(/[,，、]/).map(c => c.trim()).filter(Boolean) || [],
        difficulty: this.mapDifficulty(difficultyMatch?.[1]?.trim()),
        estimatedReadTime: parseInt(readTimeMatch?.[1] || '5'),
      };
    } catch (error) {
      logger.error('Error summarizing content:', error);
      throw new Error('Failed to summarize content');
    }
  }

  private mapDifficulty(difficulty?: string): 'BEGINNER' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT' {
    if (!difficulty) return 'INTERMEDIATE';

    const lower = difficulty.toLowerCase();
    if (lower.includes('初级') || lower.includes('beginner') || lower.includes('简单')) return 'BEGINNER';
    if (lower.includes('高级') || lower.includes('advanced') || lower.includes('困难')) return 'ADVANCED';
    if (lower.includes('专家') || lower.includes('expert') || lower.includes('专业')) return 'EXPERT';
    return 'INTERMEDIATE';
  }
}