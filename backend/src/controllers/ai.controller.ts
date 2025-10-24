import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { VectorStoreService } from '../services/vectorStore.service';
import { RAGService } from '../services/rag.service';
import { ConversationService } from '../services/conversation.service';
import { DocumentAnalysisService } from '../services/documentAnalysis.service';
import { KnowledgeGraphService } from '../services/knowledgeGraph.service';
import { FlashcardService } from '../services/flashcard.service';
import { RecommendationService } from '../services/recommendation.service';
import { VoiceService } from '../services/voice.service';
import { LearningAnalyticsService } from '../services/learningAnalytics.service';
import logger from '../utils/logger';

export class AIController {
  private prisma: PrismaClient;
  private vectorStore: VectorStoreService;
  private ragService: RAGService;
  private conversationService: ConversationService;
  private documentAnalysisService: DocumentAnalysisService;
  private knowledgeGraphService: KnowledgeGraphService;
  private flashcardService: FlashcardService;
  private recommendationService: RecommendationService;
  private voiceService: VoiceService;
  private learningAnalyticsService: LearningAnalyticsService;

  constructor() {
    this.prisma = new PrismaClient();

    // Initialize services
    const openaiApiKey = process.env.OPENAI_API_KEY || '';
    const audioStoragePath = process.env.AUDIO_STORAGE_PATH || './uploads/audio';
    this.vectorStore = new VectorStoreService(this.prisma, openaiApiKey);
    this.ragService = new RAGService(this.prisma, openaiApiKey, this.vectorStore);
    this.conversationService = new ConversationService(this.prisma, this.ragService);
    this.documentAnalysisService = new DocumentAnalysisService(
      this.prisma,
      openaiApiKey,
      this.ragService,
      this.vectorStore
    );
    this.knowledgeGraphService = new KnowledgeGraphService(
      this.prisma,
      this.vectorStore,
      openaiApiKey
    );
    this.flashcardService = new FlashcardService(this.prisma);
    this.recommendationService = new RecommendationService(
      this.prisma,
      openaiApiKey,
      this.vectorStore,
      this.knowledgeGraphService,
      this.flashcardService
    );
    this.voiceService = new VoiceService(this.prisma, openaiApiKey, audioStoragePath);
    this.learningAnalyticsService = new LearningAnalyticsService(
      this.prisma,
      openaiApiKey,
      this.flashcardService,
      this.conversationService
    );
  }

  /**
   * Chat with AI assistant
   */
  async chat(req: Request, res: Response): Promise<void> {
    try {
      const { message, conversationId, courseId } = req.body;
      const userId = req.user?.id;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      if (!message || typeof message !== 'string') {
        res.status(400).json({ error: 'Message is required' });
        return;
      }

      let targetConversationId = conversationId;

      // Create new conversation if none provided
      if (!targetConversationId) {
        const conversation = await this.conversationService.createConversation({
          title: message.substring(0, 50) + (message.length > 50 ? '...' : ''),
          userId,
          courseId,
        });
        targetConversationId = conversation.id;
      }

      // Generate response
      const result = await this.conversationService.addMessageAndGenerateResponse(
        targetConversationId,
        userId,
        message
      );

      res.json({
        success: true,
        data: {
          conversationId: targetConversationId,
          userMessage: result.userMessage,
          aiMessage: result.aiMessage,
          context: result.response.context,
          sources: result.response.sources,
          metadata: result.response.metadata,
        },
      });
    } catch (error) {
      logger.error('Error in chat endpoint:', error);
      res.status(500).json({ error: 'Failed to process chat message' });
    }
  }

  /**
   * Streaming chat endpoint
   */
  async chatStream(req: Request, res: Response): Promise<void> {
    try {
      const { message, conversationId, courseId } = req.body;
      const userId = req.user?.id;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      if (!message || typeof message !== 'string') {
        res.status(400).json({ error: 'Message is required' });
        return;
      }

      // Set up Server-Sent Events
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Cache-Control',
      });

      let targetConversationId = conversationId;

      // Create new conversation if none provided
      if (!targetConversationId) {
        const conversation = await this.conversationService.createConversation({
          title: message.substring(0, 50) + (message.length > 50 ? '...' : ''),
          userId,
          courseId,
        });
        targetConversationId = conversation.id;
      }

      // Generate streaming response
      const stream = this.conversationService.generateStreamingResponse(
        targetConversationId,
        userId,
        message
      );

      for await (const chunk of stream) {
        res.write(`data: ${JSON.stringify(chunk)}\n\n`);
      }

      res.write('data: [DONE]\n\n');
      res.end();
    } catch (error) {
      logger.error('Error in chat stream endpoint:', error);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to process chat message' });
      } else {
        res.write(`data: ${JSON.stringify({ type: 'error', data: { message: 'Stream error' } })}\n\n`);
        res.end();
      }
    }
  }

  /**
   * Get user conversations
   */
  async getConversations(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const { page = 1, limit = 20, archived = false } = req.query;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const offset = (Number(page) - 1) * Number(limit);

      const result = await this.conversationService.getUserConversations(userId, {
        limit: Number(limit),
        offset,
        archived: archived === 'true',
      });

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error('Error getting conversations:', error);
      res.status(500).json({ error: 'Failed to get conversations' });
    }
  }

  /**
   * Get conversation details
   */
  async getConversation(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const { conversationId } = req.params;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const conversation = await this.conversationService.getConversation(
        conversationId,
        userId,
        { includeMessages: true }
      );

      if (!conversation) {
        res.status(404).json({ error: 'Conversation not found' });
        return;
      }

      res.json({
        success: true,
        data: conversation,
      });
    } catch (error) {
      logger.error('Error getting conversation:', error);
      res.status(500).json({ error: 'Failed to get conversation' });
    }
  }

  /**
   * Analyze document
   */
  async analyzeDocument(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const { title, content, sourceType, sourceId, options } = req.body;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      if (!title || !content || !sourceType || !sourceId) {
        res.status(400).json({ error: 'Title, content, sourceType, and sourceId are required' });
        return;
      }

      // First store document in vector store
      await this.vectorStore.storeDocument({
        title,
        content,
        sourceType,
        sourceId,
      });

      // Then analyze document
      const analysis = await this.documentAnalysisService.analyzeDocument({
        title,
        content,
        sourceType,
        sourceId,
        userId,
        options,
      });

      res.json({
        success: true,
        data: analysis,
      });
    } catch (error) {
      logger.error('Error analyzing document:', error);
      res.status(500).json({ error: 'Failed to analyze document' });
    }
  }

  /**
   * Get document analysis
   */
  async getDocumentAnalysis(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const { summaryId } = req.params;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const analysis = await this.documentAnalysisService.getDocumentAnalysis(summaryId);

      // Verify user has access to this analysis
      if (analysis.summary.createdBy !== userId) {
        res.status(403).json({ error: 'Access denied' });
        return;
      }

      res.json({
        success: true,
        data: analysis,
      });
    } catch (error) {
      logger.error('Error getting document analysis:', error);
      res.status(500).json({ error: 'Failed to get document analysis' });
    }
  }

  /**
   * Get knowledge graph
   */
  async getKnowledgeGraph(req: Request, res: Response): Promise<void> {
    try {
      const { maxConcepts = 100, minImportance = 1.0 } = req.query;

      const graphData = await this.knowledgeGraphService.getKnowledgeGraph({
        maxConcepts: Number(maxConcepts),
        minImportance: Number(minImportance),
      });

      res.json({
        success: true,
        data: graphData,
      });
    } catch (error) {
      logger.error('Error getting knowledge graph:', error);
      res.status(500).json({ error: 'Failed to get knowledge graph' });
    }
  }

  /**
   * Search concepts
   */
  async searchConcepts(req: Request, res: Response): Promise<void> {
    try {
      const { query, limit = 10 } = req.query;

      if (!query || typeof query !== 'string') {
        res.status(400).json({ error: 'Query is required' });
        return;
      }

      const concepts = await this.knowledgeGraphService.semanticSearchConcepts(
        query,
        Number(limit)
      );

      res.json({
        success: true,
        data: concepts,
      });
    } catch (error) {
      logger.error('Error searching concepts:', error);
      res.status(500).json({ error: 'Failed to search concepts' });
    }
  }

  /**
   * Get flashcards
   */
  async getFlashcards(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const { type = 'due', page = 1, limit = 20 } = req.query;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      let flashcards;
      const offset = (Number(page) - 1) * Number(limit);

      switch (type) {
        case 'due':
          flashcards = await this.flashcardService.getDueFlashcards(userId, {
            maxReviewCardsPerDay: Number(limit),
          });
          break;
        case 'new':
          flashcards = await this.flashcardService.getNewFlashcards(userId, Number(limit));
          break;
        case 'all':
          const searchResult = await this.flashcardService.searchFlashcards(userId, '', {
            limit: Number(limit),
            offset,
          });
          flashcards = searchResult.flashcards;
          break;
        default:
          res.status(400).json({ error: 'Invalid flashcard type' });
          return;
      }

      res.json({
        success: true,
        data: flashcards,
      });
    } catch (error) {
      logger.error('Error getting flashcards:', error);
      res.status(500).json({ error: 'Failed to get flashcards' });
    }
  }

  /**
   * Submit flashcard review
   */
  async submitFlashcardReview(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const { flashcardId, quality, timeSpent } = req.body;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      if (!flashcardId || quality === undefined || timeSpent === undefined) {
        res.status(400).json({ error: 'FlashcardId, quality, and timeSpent are required' });
        return;
      }

      const result = await this.flashcardService.submitReview({
        flashcardId,
        quality: Number(quality),
        timeSpent: Number(timeSpent),
        userId,
      });

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error('Error submitting flashcard review:', error);
      res.status(500).json({ error: 'Failed to submit review' });
    }
  }

  /**
   * Create flashcard
   */
  async createFlashcard(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const { front, back, difficulty, category, tags, summaryId } = req.body;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      if (!front || !back || !difficulty) {
        res.status(400).json({ error: 'Front, back, and difficulty are required' });
        return;
      }

      const flashcard = await this.flashcardService.createFlashcard({
        front,
        back,
        difficulty,
        category,
        tags,
        summaryId,
        userId,
      });

      res.json({
        success: true,
        data: flashcard,
      });
    } catch (error) {
      logger.error('Error creating flashcard:', error);
      res.status(500).json({ error: 'Failed to create flashcard' });
    }
  }

  /**
   * Get flashcard statistics
   */
  async getFlashcardStats(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const stats = await this.flashcardService.getUserStats(userId);

      res.json({
        success: true,
        data: stats,
      });
    } catch (error) {
      logger.error('Error getting flashcard stats:', error);
      res.status(500).json({ error: 'Failed to get flashcard stats' });
    }
  }

  /**
   * Get recommendations
   */
  async getRecommendations(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const { context, options } = req.body;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const recommendations = await this.recommendationService.generateRecommendations({
        userId,
        context,
        options,
      });

      res.json({
        success: true,
        data: recommendations,
      });
    } catch (error) {
      logger.error('Error getting recommendations:', error);
      res.status(500).json({ error: 'Failed to get recommendations' });
    }
  }

  /**
   * Get AI statistics
   */
  async getAIStats(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const [
        conversationStats,
        flashcardStats,
        documentStats,
        vectorStoreStats,
        knowledgeGraphStats,
      ] = await Promise.all([
        this.conversationService.getConversationStats(userId),
        this.flashcardService.getUserStats(userId),
        this.documentAnalysisService.getAnalysisStats(userId),
        this.vectorStore.getStatistics(),
        this.knowledgeGraphService.getStatistics(),
      ]);

      res.json({
        success: true,
        data: {
          conversations: conversationStats,
          flashcards: flashcardStats,
          documents: documentStats,
          vectorStore: vectorStoreStats,
          knowledgeGraph: knowledgeGraphStats,
        },
      });
    } catch (error) {
      logger.error('Error getting AI stats:', error);
      res.status(500).json({ error: 'Failed to get AI statistics' });
    }
  }

  /**
   * Search vector store
   */
  async searchVectorStore(req: Request, res: Response): Promise<void> {
    try {
      const { query, limit = 10, threshold = 0.7, sourceType, sourceId } = req.query;

      if (!query || typeof query !== 'string') {
        res.status(400).json({ error: 'Query is required' });
        return;
      }

      const results = await this.vectorStore.searchSimilar(query, {
        limit: Number(limit),
        threshold: Number(threshold),
        sourceType: sourceType as string,
        sourceId: sourceId as string,
      });

      res.json({
        success: true,
        data: results,
      });
    } catch (error) {
      logger.error('Error searching vector store:', error);
      res.status(500).json({ error: 'Failed to search vector store' });
    }
  }

  /**
   * Extract knowledge from text
   */
  async extractKnowledge(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const { text, options } = req.body;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      if (!text || typeof text !== 'string') {
        res.status(400).json({ error: 'Text is required' });
        return;
      }

      const result = await this.knowledgeGraphService.extractKnowledgeFromText(text, {
        ...options,
        userId,
      });

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error('Error extracting knowledge:', error);
      res.status(500).json({ error: 'Failed to extract knowledge' });
    }
  }

  /**
   * Generate flashcards from content
   */
  async generateFlashcards(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const { content, options } = req.body;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      if (!content || typeof content !== 'string') {
        res.status(400).json({ error: 'Content is required' });
        return;
      }

      // Analyze document to generate flashcards
      const analysis = await this.documentAnalysisService.analyzeDocument({
        title: 'Generated Flashcards',
        content,
        sourceType: 'USER_NOTE',
        sourceId: `user_${Date.now()}`,
        userId,
        options: {
          ...options,
          includeFlashcards: true,
        },
      });

      res.json({
        success: true,
        data: analysis.flashcards,
      });
    } catch (error) {
      logger.error('Error generating flashcards:', error);
      res.status(500).json({ error: 'Failed to generate flashcards' });
    }
  }

  /**
   * Synthesize speech from text
   */
  async synthesizeSpeech(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const { text, options } = req.body;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      if (!text || typeof text !== 'string') {
        res.status(400).json({ error: 'Text is required' });
        return;
      }

      const result = await this.voiceService.synthesizeSpeech(text, userId, options);

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error('Error synthesizing speech:', error);
      res.status(500).json({ error: 'Failed to synthesize speech' });
    }
  }

  /**
   * Transcribe audio to text
   */
  async transcribeAudio(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      if (!req.file) {
        res.status(400).json({ error: 'Audio file is required' });
        return;
      }

      const { options } = req.body;
      const recognitionOptions = {
        language: 'zh',
        ...options,
      };

      const result = await this.voiceService.transcribeAudio(
        req.file.buffer,
        userId,
        recognitionOptions
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error('Error transcribing audio:', error);
      res.status(500).json({ error: 'Failed to transcribe audio' });
    }
  }

  /**
   * Process complete voice interaction
   */
  async processVoiceInteraction(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const { recognitionOptions, synthesisOptions, conversationId, aiResponse } = req.body;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      if (!req.file) {
        res.status(400).json({ error: 'Audio file is required' });
        return;
      }

      const result = await this.voiceService.processVoiceInteraction(
        userId,
        req.file.buffer,
        recognitionOptions || { language: 'zh' },
        synthesisOptions,
        conversationId,
        aiResponse
      );

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error('Error processing voice interaction:', error);
      res.status(500).json({ error: 'Failed to process voice interaction' });
    }
  }

  /**
   * Get voice interactions
   */
  async getVoiceInteractions(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const { page = 1, limit = 20, conversationId, startDate, endDate } = req.query;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const offset = (Number(page) - 1) * Number(limit);

      const options: any = {
        limit: Number(limit),
        offset,
      };

      if (conversationId) options.conversationId = conversationId;
      if (startDate) options.startDate = new Date(startDate as string);
      if (endDate) options.endDate = new Date(endDate as string);

      const result = await this.voiceService.getVoiceInteractions(userId, options);

      res.json({
        success: true,
        data: result,
      });
    } catch (error) {
      logger.error('Error getting voice interactions:', error);
      res.status(500).json({ error: 'Failed to get voice interactions' });
    }
  }

  /**
   * Get voice analytics
   */
  async getVoiceAnalytics(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const { startDate, endDate } = req.query;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      if (!startDate || !endDate) {
        res.status(400).json({ error: 'Start date and end date are required' });
        return;
      }

      const period = {
        start: new Date(startDate as string),
        end: new Date(endDate as string),
      };

      const analytics = await this.voiceService.getVoiceAnalytics(userId, period);

      res.json({
        success: true,
        data: analytics,
      });
    } catch (error) {
      logger.error('Error getting voice analytics:', error);
      res.status(500).json({ error: 'Failed to get voice analytics' });
    }
  }

  /**
   * Delete voice interaction
   */
  async deleteVoiceInteraction(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const { interactionId } = req.params;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      const success = await this.voiceService.deleteVoiceInteraction(interactionId, userId);

      if (!success) {
        res.status(404).json({ error: 'Voice interaction not found' });
        return;
      }

      res.json({
        success: true,
        message: 'Voice interaction deleted successfully',
      });
    } catch (error) {
      logger.error('Error deleting voice interaction:', error);
      res.status(500).json({ error: 'Failed to delete voice interaction' });
    }
  }

  /**
   * Get supported voices
   */
  async getSupportedVoices(req: Request, res: Response): Promise<void> {
    try {
      const voices = this.voiceService.getSupportedVoices();

      res.json({
        success: true,
        data: voices,
      });
    } catch (error) {
      logger.error('Error getting supported voices:', error);
      res.status(500).json({ error: 'Failed to get supported voices' });
    }
  }

  /**
   * Get supported languages
   */
  async getSupportedLanguages(req: Request, res: Response): Promise<void> {
    try {
      const languages = this.voiceService.getSupportedLanguages();

      res.json({
        success: true,
        data: languages,
      });
    } catch (error) {
      logger.error('Error getting supported languages:', error);
      res.status(500).json({ error: 'Failed to get supported languages' });
    }
  }

  /**
   * Generate learning report
   */
  async generateLearningReport(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      const { startDate, endDate, type = 'weekly' } = req.body;

      if (!userId) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      if (!startDate || !endDate) {
        res.status(400).json({ error: 'Start date and end date are required' });
        return;
      }

      const period = {
        start: new Date(startDate),
        end: new Date(endDate),
        type: type as 'daily' | 'weekly' | 'monthly' | 'custom',
      };

      const report = await this.learningAnalyticsService.generateLearningReport(userId, period);

      res.json({
        success: true,
        data: report,
      });
    } catch (error) {
      logger.error('Error generating learning report:', error);
      res.status(500).json({ error: 'Failed to generate learning report' });
    }
  }
}