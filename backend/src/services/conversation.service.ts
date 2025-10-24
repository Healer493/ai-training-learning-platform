import { PrismaClient, AIConversation, AIMessage, MessageRole } from '@prisma/client';
import { RAGService, RAGOptions } from './rag.service';
import logger from '../utils/logger';

export interface ConversationCreateData {
  title: string;
  userId: string;
  courseId?: string;
  context?: any;
}

export interface MessageCreateData {
  content: string;
  role: MessageRole;
  conversationId: string;
  userId: string;
  metadata?: any;
}

export interface ConversationWithMessages extends AIConversation {
  messages: AIMessage[];
}

export interface ConversationOptions {
  includeMessages?: boolean;
  limit?: number;
  offset?: number;
  archived?: boolean;
}

export class ConversationService {
  private prisma: PrismaClient;
  private ragService: RAGService;

  constructor(prisma: PrismaClient, ragService: RAGService) {
    this.prisma = prisma;
    this.ragService = ragService;
  }

  /**
   * Create a new conversation
   */
  async createConversation(data: ConversationCreateData): Promise<AIConversation> {
    try {
      const conversation = await this.prisma.aIConversation.create({
        data: {
          title: data.title,
          userId: data.userId,
          courseId: data.courseId,
          context: data.context || {},
        },
      });

      logger.info(`Created new conversation: ${conversation.id} for user: ${data.userId}`);
      return conversation;
    } catch (error) {
      logger.error('Error creating conversation:', error);
      throw new Error('Failed to create conversation');
    }
  }

  /**
   * Get conversation by ID with optional messages
   */
  async getConversation(
    conversationId: string,
    userId: string,
    options: ConversationOptions = {}
  ): Promise<ConversationWithMessages | AIConversation | null> {
    try {
      const { includeMessages = true } = options;

      const conversation = await this.prisma.aIConversation.findFirst({
        where: {
          id: conversationId,
          userId: userId,
        },
        include: {
          messages: includeMessages ? {
            orderBy: {
              createdAt: 'asc',
            },
          } : false,
        },
      });

      if (!conversation) {
        logger.warn(`Conversation not found: ${conversationId} for user: ${userId}`);
        return null;
      }

      return conversation as ConversationWithMessages | AIConversation;
    } catch (error) {
      logger.error('Error getting conversation:', error);
      throw new Error('Failed to get conversation');
    }
  }

  /**
   * Get user conversations with pagination
   */
  async getUserConversations(
    userId: string,
    options: ConversationOptions = {}
  ): Promise<{
    conversations: AIConversation[];
    total: number;
    hasMore: boolean;
  }> {
    const {
      includeMessages = false,
      limit = 20,
      offset = 0,
      archived = false,
    } = options;

    try {
      const whereClause = {
        userId,
        isArchived: archived,
      };

      const [conversations, total] = await Promise.all([
        this.prisma.aIConversation.findMany({
          where: whereClause,
          include: {
            messages: includeMessages ? {
              orderBy: {
                createdAt: 'asc',
              },
              take: 1, // Only get first message for preview
            } : false,
          },
          orderBy: {
            lastMessageAt: 'desc',
          },
          take: limit,
          skip: offset,
        }),
        this.prisma.aIConversation.count({
          where: whereClause,
        }),
      ]);

      return {
        conversations,
        total,
        hasMore: offset + conversations.length < total,
      };
    } catch (error) {
      logger.error('Error getting user conversations:', error);
      throw new Error('Failed to get user conversations');
    }
  }

  /**
   * Add message to conversation and generate AI response
   */
  async addMessageAndGenerateResponse(
    conversationId: string,
    userId: string,
    content: string,
    ragOptions?: RAGOptions
  ): Promise<{
    userMessage: AIMessage;
    aiMessage: AIMessage;
    response: any; // RAG response
  }> {
    try {
      // Get conversation with recent messages for context
      const conversation = await this.getConversation(conversationId, userId, {
        includeMessages: true,
      }) as ConversationWithMessages;

      if (!conversation) {
        throw new Error('Conversation not found');
      }

      // Create user message
      const userMessage = await this.prisma.aIMessage.create({
        data: {
          content,
          role: 'USER',
          conversationId,
          userId,
        },
      });

      // Update conversation last message time
      await this.prisma.aIConversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: new Date() },
      });

      // Prepare conversation history for RAG
      const conversationHistory = conversation.messages.slice(-10).map(msg => ({
        role: msg.role.toLowerCase() as 'user' | 'assistant',
        content: msg.content,
      }));

      // Generate AI response using RAG
      const ragResponse = await this.ragService.generateResponse(content, {
        ...ragOptions,
        conversationHistory,
      });

      // Create AI message
      const aiMessage = await this.prisma.aIMessage.create({
        data: {
          content: ragResponse.answer,
          role: 'ASSISTANT',
          conversationId,
          userId,
          metadata: {
            ragMetadata: ragResponse.metadata,
            sources: ragResponse.sources,
            contextCount: ragResponse.context.length,
          },
        },
      });

      // Update conversation title if it's the first exchange
      if (conversation.messages.length === 0) {
        await this.generateConversationTitle(conversationId, content);
      }

      logger.info(`Added message pair to conversation: ${conversationId}`);

      return {
        userMessage,
        aiMessage,
        response: ragResponse,
      };
    } catch (error) {
      logger.error('Error adding message and generating response:', error);
      throw new Error('Failed to add message and generate response');
    }
  }

  /**
   * Generate streaming response for a message
   */
  async *generateStreamingResponse(
    conversationId: string,
    userId: string,
    content: string,
    ragOptions?: RAGOptions
  ): AsyncGenerator<{
    type: 'start' | 'context' | 'content' | 'metadata' | 'complete' | 'error';
    data: any;
  }> {
    try {
      // Get conversation with recent messages
      const conversation = await this.getConversation(conversationId, userId, {
        includeMessages: true,
      }) as ConversationWithMessages;

      if (!conversation) {
        throw new Error('Conversation not found');
      }

      // Create user message
      const userMessage = await this.prisma.aIMessage.create({
        data: {
          content,
          role: 'USER',
          conversationId,
          userId,
        },
      });

      yield {
        type: 'start',
        data: {
          userMessage,
        },
      };

      // Update conversation last message time
      await this.prisma.aIConversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: new Date() },
      });

      // Prepare conversation history
      const conversationHistory = conversation.messages.slice(-10).map(msg => ({
        role: msg.role.toLowerCase() as 'user' | 'assistant',
        content: msg.content,
      }));

      // Generate streaming response
      let fullContent = '';
      let finalMetadata: any = {};
      let sources: any[] = [];

      const stream = this.ragService.generateStreamingResponse(content, {
        ...ragOptions,
        conversationHistory,
      });

      for await (const chunk of stream) {
        switch (chunk.type) {
          case 'context':
            sources = chunk.data.sources;
            yield {
              type: 'context',
              data: chunk.data,
            };
            break;

          case 'content':
            fullContent += chunk.data;
            yield {
              type: 'content',
              data: chunk.data,
            };
            break;

          case 'metadata':
            finalMetadata = chunk.data;
            yield {
              type: 'metadata',
              data: chunk.data,
            };
            break;

          case 'error':
            yield {
              type: 'error',
              data: chunk.data,
            };
            return;
        }
      }

      // Create AI message with complete content
      const aiMessage = await this.prisma.aIMessage.create({
        data: {
          content: fullContent,
          role: 'ASSISTANT',
          conversationId,
          userId,
          metadata: {
            ragMetadata: finalMetadata,
            sources,
            contextCount: sources.length,
          },
        },
      });

      // Update conversation title if it's the first exchange
      if (conversation.messages.length === 0) {
        await this.generateConversationTitle(conversationId, content);
      }

      yield {
        type: 'complete',
        data: {
          aiMessage,
          fullContent,
        },
      };
    } catch (error) {
      logger.error('Error in streaming response:', error);
      yield {
        type: 'error',
        data: {
          message: error instanceof Error ? error.message : 'Unknown error occurred',
        },
      };
    }
  }

  /**
   * Generate conversation title based on first message
   */
  private async generateConversationTitle(conversationId: string, firstMessage: string): Promise<void> {
    try {
      // Extract first 50 characters as title
      const title = firstMessage.length > 50
        ? firstMessage.substring(0, 47) + '...'
        : firstMessage;

      await this.prisma.aIConversation.update({
        where: { id: conversationId },
        data: { title },
      });
    } catch (error) {
      logger.error('Error generating conversation title:', error);
      // Don't throw error, just log it
    }
  }

  /**
   * Update conversation
   */
  async updateConversation(
    conversationId: string,
    userId: string,
    data: Partial<{
      title: string;
      context: any;
      isArchived: boolean;
    }>
  ): Promise<AIConversation> {
    try {
      const conversation = await this.prisma.aIConversation.updateMany({
        where: {
          id: conversationId,
          userId: userId,
        },
        data,
      });

      if (conversation.count === 0) {
        throw new Error('Conversation not found or unauthorized');
      }

      const updatedConversation = await this.prisma.aIConversation.findUnique({
        where: { id: conversationId },
      });

      if (!updatedConversation) {
        throw new Error('Failed to retrieve updated conversation');
      }

      logger.info(`Updated conversation: ${conversationId}`);
      return updatedConversation;
    } catch (error) {
      logger.error('Error updating conversation:', error);
      throw new Error('Failed to update conversation');
    }
  }

  /**
   * Delete conversation
   */
  async deleteConversation(conversationId: string, userId: string): Promise<boolean> {
    try {
      const result = await this.prisma.aIConversation.deleteMany({
        where: {
          id: conversationId,
          userId: userId,
        },
      });

      if (result.count === 0) {
        logger.warn(`Conversation not found for deletion: ${conversationId}`);
        return false;
      }

      logger.info(`Deleted conversation: ${conversationId}`);
      return true;
    } catch (error) {
      logger.error('Error deleting conversation:', error);
      throw new Error('Failed to delete conversation');
    }
  }

  /**
   * Archive/unarchive conversation
   */
  async archiveConversation(
    conversationId: string,
    userId: string,
    archived: boolean = true
  ): Promise<AIConversation> {
    return this.updateConversation(conversationId, userId, { isArchived: archived });
  }

  /**
   * Search conversations by content
   */
  async searchConversations(
    userId: string,
    query: string,
    options: {
      limit?: number;
      offset?: number;
      includeArchived?: boolean;
    } = {}
  ): Promise<{
    conversations: (AIConversation & { _matchScore?: number })[];
    total: number;
  }> {
    const { limit = 20, offset = 0, includeArchived = false } = options;

    try {
      // This is a simplified search - in production, you might want to use full-text search
      const conversations = await this.prisma.aIConversation.findMany({
        where: {
          userId,
          isArchived: includeArchived ? undefined : false,
          OR: [
            {
              title: {
                contains: query,
                mode: 'insensitive',
              },
            },
            {
              messages: {
                some: {
                  content: {
                    contains: query,
                    mode: 'insensitive',
                  },
                },
              },
            },
          ],
        },
        include: {
          messages: {
            where: {
              content: {
                contains: query,
                mode: 'insensitive',
              },
            },
            take: 1,
          },
        },
        orderBy: {
          lastMessageAt: 'desc',
        },
        take: limit,
        skip: offset,
      });

      // Simple match score calculation
      const conversationsWithScore = conversations.map(conv => ({
        ...conv,
        _matchScore: conv.messages.length > 0 ? 1 : 0.5,
      }));

      const total = await this.prisma.aIConversation.count({
        where: {
          userId,
          isArchived: includeArchived ? undefined : false,
          OR: [
            {
              title: {
                contains: query,
                mode: 'insensitive',
              },
            },
            {
              messages: {
                some: {
                  content: {
                    contains: query,
                    mode: 'insensitive',
                  },
                },
              },
            },
          ],
        },
      });

      return {
        conversations: conversationsWithScore,
        total,
      };
    } catch (error) {
      logger.error('Error searching conversations:', error);
      throw new Error('Failed to search conversations');
    }
  }

  /**
   * Get conversation statistics
   */
  async getConversationStats(userId: string): Promise<{
    totalConversations: number;
    activeConversations: number;
    archivedConversations: number;
    totalMessages: number;
    averageMessagesPerConversation: number;
  }> {
    try {
      const [totalConversations, activeConversations, archivedConversations, totalMessages] =
        await Promise.all([
          this.prisma.aIConversation.count({
            where: { userId },
          }),
          this.prisma.aIConversation.count({
            where: { userId, isArchived: false },
          }),
          this.prisma.aIConversation.count({
            where: { userId, isArchived: true },
          }),
          this.prisma.aIMessage.count({
            where: {
              conversation: {
                userId,
              },
            },
          }),
        ]);

      return {
        totalConversations,
        activeConversations,
        archivedConversations,
        totalMessages,
        averageMessagesPerConversation: totalConversations > 0
          ? Math.round(totalMessages / totalConversations * 100) / 100
          : 0,
      };
    } catch (error) {
      logger.error('Error getting conversation stats:', error);
      throw new Error('Failed to get conversation stats');
    }
  }
}