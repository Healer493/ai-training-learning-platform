import { PrismaClient } from '@prisma/client';
import OpenAI from 'openai';
import { v4 as uuidv4 } from 'uuid';
import logger from '../utils/logger';

export interface VectorSearchResult {
  id: string;
  content: string;
  metadata: any;
  similarity: number;
  sourceType: string;
  sourceId?: string;
  chunkIndex: number;
}

export interface DocumentChunk {
  content: string;
  metadata: any;
  sourceType: string;
  sourceId: string;
  chunkIndex: number;
}

export class VectorStoreService {
  private prisma: PrismaClient;
  private openai: OpenAI;
  private embeddingDimension: number = 1536; // OpenAI text-embedding-ada-002 dimension

  constructor(prisma: PrismaClient, openaiApiKey: string) {
    this.prisma = prisma;
    this.openai = new OpenAI({
      apiKey: openaiApiKey,
    });
  }

  /**
   * Generate embedding for text using OpenAI
   */
  async generateEmbedding(text: string): Promise<number[]> {
    try {
      const response = await this.openai.embeddings.create({
        model: 'text-embedding-3-large',
        input: text,
      });

      return response.data[0].embedding;
    } catch (error) {
      logger.error('Error generating embedding:', error);
      throw new Error('Failed to generate embedding');
    }
  }

  /**
   * Split document into chunks for embedding
   */
  chunkDocument(
    content: string,
    maxChunkSize: number = 1000,
    overlap: number = 200
  ): string[] {
    const chunks: string[] = [];
    const sentences = content.split(/[.!?]+/).filter(s => s.trim().length > 0);

    let currentChunk = '';

    for (const sentence of sentences) {
      const trimmedSentence = sentence.trim();

      if (currentChunk.length + trimmedSentence.length + 1 <= maxChunkSize) {
        currentChunk += (currentChunk ? '. ' : '') + trimmedSentence;
      } else {
        if (currentChunk.trim()) {
          chunks.push(currentChunk.trim());
        }

        // Start new chunk with overlap if possible
        const words = currentChunk.split(' ');
        const overlapWords = words.slice(-Math.floor(overlap / 5));
        currentChunk = overlapWords.join(' ') + '. ' + trimmedSentence;
      }
    }

    if (currentChunk.trim()) {
      chunks.push(currentChunk.trim());
    }

    return chunks.length > 0 ? chunks : [content];
  }

  /**
   * Store document chunks with embeddings
   */
  async storeDocument(
    document: {
      title: string;
      content: string;
      sourceType: string;
      sourceId: string;
      metadata?: any;
    },
    options: {
      maxChunkSize?: number;
      overlap?: number;
    } = {}
  ): Promise<string[]> {
    const { maxChunkSize = 1000, overlap = 200 } = options;
    const chunks = this.chunkDocument(document.content, maxChunkSize, overlap);
    const storedIds: string[] = [];

    logger.info(`Storing ${chunks.length} chunks for document: ${document.title}`);

    try {
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        const embedding = await this.generateEmbedding(chunk);

        const vectorStore = await this.prisma.aIVectorStore.create({
          data: {
            id: uuidv4(),
            content: chunk,
            embedding: embedding,
            metadata: {
              ...document.metadata,
              documentTitle: document.title,
              totalChunks: chunks.length,
              chunkIndex: i,
            },
            sourceType: document.sourceType as any,
            sourceId: document.sourceId,
            chunkIndex: i,
          },
        });

        storedIds.push(vectorStore.id);
      }

      logger.info(`Successfully stored ${storedIds.length} document chunks`);
      return storedIds;
    } catch (error) {
      logger.error('Error storing document chunks:', error);
      throw new Error('Failed to store document chunks');
    }
  }

  /**
   * Search for similar documents using vector similarity
   */
  async searchSimilar(
    query: string,
    options: {
      limit?: number;
      threshold?: number;
      sourceType?: string;
      sourceId?: string;
      includeMetadata?: boolean;
    } = {}
  ): Promise<VectorSearchResult[]> {
    const {
      limit = 10,
      threshold = 0.7,
      sourceType,
      sourceId,
      includeMetadata = true,
    } = options;

    try {
      const queryEmbedding = await this.generateEmbedding(query);

      // Convert embedding to string format for PostgreSQL pgvector
      const embeddingString = `[${queryEmbedding.join(',')}]`;

      const whereClause: any = {};
      if (sourceType) whereClause.sourceType = sourceType as any;
      if (sourceId) whereClause.sourceId = sourceId;

      // Use raw SQL for vector similarity search with pgvector
      const results = await this.prisma.$queryRaw`
        SELECT
          id,
          content,
          metadata,
          source_type as "sourceType",
          source_id as "sourceId",
          chunk_index as "chunkIndex",
          1 - (embedding <=> ${embeddingString}::vector) as similarity
        FROM ai_vector_store
        WHERE
          1 - (embedding <=> ${embeddingString}::vector) > ${threshold}
          ${sourceType ? `AND source_type = ${sourceType}` : ''}
          ${sourceId ? `AND source_id = ${sourceId}` : ''}
        ORDER BY similarity DESC
        LIMIT ${limit}
      `;

      return results.map((result: any) => ({
        id: result.id,
        content: result.content,
        metadata: includeMetadata ? result.metadata : null,
        similarity: parseFloat(result.similarity),
        sourceType: result.sourceType,
        sourceId: result.sourceId,
        chunkIndex: result.chunkIndex,
      }));
    } catch (error) {
      logger.error('Error searching similar documents:', error);
      throw new Error('Failed to search similar documents');
    }
  }

  /**
   * Delete document chunks from vector store
   */
  async deleteDocument(sourceType: string, sourceId: string): Promise<number> {
    try {
      const result = await this.prisma.aIVectorStore.deleteMany({
        where: {
          sourceType: sourceType as any,
          sourceId: sourceId,
        },
      });

      logger.info(`Deleted ${result.count} document chunks for ${sourceType}:${sourceId}`);
      return result.count;
    } catch (error) {
      logger.error('Error deleting document chunks:', error);
      throw new Error('Failed to delete document chunks');
    }
  }

  /**
   * Update document chunks
   */
  async updateDocument(
    sourceType: string,
    sourceId: string,
    updates: {
      title?: string;
      content?: string;
      metadata?: any;
    }
  ): Promise<string[]> {
    // First delete existing chunks
    await this.deleteDocument(sourceType, sourceId);

    // If content is provided, store new chunks
    if (updates.content) {
      return await this.storeDocument({
        title: updates.title || 'Untitled Document',
        content: updates.content,
        sourceType,
        sourceId,
        metadata: updates.metadata,
      });
    }

    return [];
  }

  /**
   * Get document chunks by source
   */
  async getDocumentChunks(
    sourceType: string,
    sourceId: string,
    orderBy: 'chunkIndex' | 'createdAt' = 'chunkIndex'
  ): Promise<VectorSearchResult[]> {
    try {
      const chunks = await this.prisma.aIVectorStore.findMany({
        where: {
          sourceType: sourceType as any,
          sourceId: sourceId,
        },
        orderBy: {
          [orderBy]: 'asc',
        },
      });

      return chunks.map(chunk => ({
        id: chunk.id,
        content: chunk.content,
        metadata: chunk.metadata,
        similarity: 1.0,
        sourceType: chunk.sourceType,
        sourceId: chunk.sourceId,
        chunkIndex: chunk.chunkIndex,
      }));
    } catch (error) {
      logger.error('Error getting document chunks:', error);
      throw new Error('Failed to get document chunks');
    }
  }

  /**
   * Get vector store statistics
   */
  async getStatistics(): Promise<{
    totalDocuments: number;
    totalChunks: number;
    sourceTypeStats: Array<{ sourceType: string; count: number }>;
  }> {
    try {
      const [totalChunks, sourceTypeStats] = await Promise.all([
        this.prisma.aIVectorStore.count(),
        this.prisma.$queryRaw`
          SELECT
            source_type as "sourceType",
            COUNT(*) as count
          FROM ai_vector_store
          GROUP BY source_type
          ORDER BY count DESC
        `,
      ]);

      return {
        totalDocuments: new Set(
          (await this.prisma.aIVectorStore.findMany({
            select: { sourceId: true, sourceType: true },
          })).map(doc => `${doc.sourceType}:${doc.sourceId}`)
        ).size,
        totalChunks,
        sourceTypeStats: sourceTypeStats as Array<{ sourceType: string; count: number }>,
      };
    } catch (error) {
      logger.error('Error getting vector store statistics:', error);
      throw new Error('Failed to get vector store statistics');
    }
  }
}