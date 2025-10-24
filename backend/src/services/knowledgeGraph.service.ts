import { PrismaClient, AIKnowledgeGraph, AIKnowledgeRelationship } from '@prisma/client';
import { VectorStoreService } from './vectorStore.service';
import OpenAI from 'openai';
import logger from '../utils/logger';

export interface ConceptNode {
  id: string;
  concept: string;
  definition: string;
  category?: string;
  importance: number;
  confidence: number;
  embedding: number[];
  connections: number;
}

export interface RelationshipEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  strength: number;
  confidence: number;
}

export interface KnowledgeGraphData {
  nodes: ConceptNode[];
  edges: RelationshipEdge[];
  metadata: {
    totalConcepts: number;
    totalRelationships: number;
    averageConnections: number;
    lastUpdated: Date;
  };
}

export interface GraphSearchResult {
  concept: ConceptNode;
  relatedConcepts: Array<{
    concept: ConceptNode;
    relationship: RelationshipEdge;
    distance: number;
  }>;
  paths: Array<{
    concepts: string[];
    relationships: string[];
    strength: number;
  }>;
}

export interface GraphBuildOptions {
  maxConcepts?: number;
  minImportance?: number;
  maxRelationshipsPerConcept?: number;
  relationshipTypes?: string[];
  includeUserGenerated?: boolean;
}

export class KnowledgeGraphService {
  private prisma: PrismaClient;
  private vectorStore: VectorStoreService;
  private openai: OpenAI;

  constructor(
    prisma: PrismaClient,
    vectorStore: VectorStoreService,
    openaiApiKey: string
  ) {
    this.prisma = prisma;
    this.vectorStore = vectorStore;
    this.openai = new OpenAI({ apiKey: openaiApiKey });
  }

  /**
   * Get knowledge graph data
   */
  async getKnowledgeGraph(
    options: GraphBuildOptions = {}
  ): Promise<KnowledgeGraphData> {
    const {
      maxConcepts = 100,
      minImportance = 1.0,
      includeUserGenerated = true,
    } = options;

    try {
      // Get concepts with relationships count
      const concepts = await this.prisma.aIKnowledgeGraph.findMany({
        where: {
          importance: { gte: minImportance },
        },
        orderBy: {
          importance: 'desc',
        },
        take: maxConcepts,
      });

      // Get relationships
      const conceptIds = concepts.map(c => c.id);
      const relationships = await this.prisma.aIKnowledgeRelationship.findMany({
        where: {
          sourceConceptId: { in: conceptIds },
          targetConceptId: { in: conceptIds },
        },
      });

      // Calculate connections for each concept
      const connectionCounts = relationships.reduce((acc, rel) => {
        acc[rel.sourceConceptId] = (acc[rel.sourceConceptId] || 0) + 1;
        acc[rel.targetConceptId] = (acc[rel.targetConceptId] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      // Build nodes with connection counts
      const nodes: ConceptNode[] = concepts.map(concept => ({
        id: concept.id,
        concept: concept.concept,
        definition: concept.definition,
        category: concept.category,
        importance: concept.importance,
        confidence: concept.confidence,
        embedding: concept.embedding,
        connections: connectionCounts[concept.id] || 0,
      }));

      // Build edges
      const edges: RelationshipEdge[] = relationships.map(rel => ({
        id: rel.id,
        source: rel.sourceConceptId,
        target: rel.targetConceptId,
        type: rel.relationshipType,
        strength: rel.strength,
        confidence: rel.confidence,
      }));

      const averageConnections = nodes.length > 0
        ? nodes.reduce((sum, node) => sum + node.connections, 0) / nodes.length
        : 0;

      return {
        nodes,
        edges,
        metadata: {
          totalConcepts: nodes.length,
          totalRelationships: edges.length,
          averageConnections: Math.round(averageConnections * 100) / 100,
          lastUpdated: new Date(),
        },
      };
    } catch (error) {
      logger.error('Error getting knowledge graph:', error);
      throw new Error('Failed to get knowledge graph');
    }
  }

  /**
   * Search for concept and related knowledge
   */
  async searchConcept(
    query: string,
    options: {
      maxDepth?: number;
      maxRelatedConcepts?: number;
      includePaths?: boolean;
    } = {}
  ): Promise<GraphSearchResult | null> {
    const {
      maxDepth = 2,
      maxRelatedConcepts = 10,
      includePaths = true,
    } = options;

    try {
      // First, try exact match
      let concept = await this.prisma.aIKnowledgeGraph.findUnique({
        where: { concept: query },
      });

      // If not found, try semantic search
      if (!concept) {
        const similarConcepts = await this.semanticSearchConcepts(query, 1);
        if (similarConcepts.length > 0) {
          concept = similarConcepts[0];
        }
      }

      if (!concept) {
        return null;
      }

      // Get related concepts through relationships
      const relationships = await this.prisma.aIKnowledgeRelationship.findMany({
        where: {
          OR: [
            { sourceConceptId: concept.id },
            { targetConceptId: concept.id },
          ],
        },
      });

      const relatedConceptIds = new Set<string>();
      relationships.forEach(rel => {
        relatedConceptIds.add(rel.sourceConceptId);
        relatedConceptIds.add(rel.targetConceptId);
      });
      relatedConceptIds.delete(concept.id); // Remove the main concept

      const relatedConceptsData = await this.prisma.aIKnowledgeGraph.findMany({
        where: {
          id: { in: Array.from(relatedConceptIds) },
        },
      });

      // Build related concepts with relationship info
      const relatedConcepts: Array<{
        concept: ConceptNode;
        relationship: RelationshipEdge;
        distance: number;
      }> = [];

      relationships.forEach(rel => {
        const isSource = rel.sourceConceptId === concept.id;
        const relatedConceptId = isSource ? rel.targetConceptId : rel.sourceConceptId;
        const relatedConcept = relatedConceptsData.find(c => c.id === relatedConceptId);

        if (relatedConcept) {
          relatedConcepts.push({
            concept: {
              id: relatedConcept.id,
              concept: relatedConcept.concept,
              definition: relatedConcept.definition,
              category: relatedConcept.category,
              importance: relatedConcept.importance,
              confidence: relatedConcept.confidence,
              embedding: relatedConcept.embedding,
              connections: 0, // TODO: Calculate connections
            },
            relationship: {
              id: rel.id,
              source: rel.sourceConceptId,
              target: rel.targetConceptId,
              type: rel.relationshipType,
              strength: rel.strength,
              confidence: rel.confidence,
            },
            distance: 1 / rel.strength, // Inverse strength as distance
          });
        }
      });

      // Sort by distance (closer concepts first)
      relatedConcepts.sort((a, b) => a.distance - b.distance);
      relatedConcepts.splice(maxRelatedConcepts);

      // Find paths between concepts
      let paths: Array<{
        concepts: string[];
        relationships: string[];
        strength: number;
      }> = [];

      if (includePaths && relatedConcepts.length > 0) {
        paths = await this.findPaths(concept.id, relatedConcepts.slice(0, 3).map(r => r.concept.id), maxDepth);
      }

      return {
        concept: {
          id: concept.id,
          concept: concept.concept,
          definition: concept.definition,
          category: concept.category,
          importance: concept.importance,
          confidence: concept.confidence,
          embedding: concept.embedding,
          connections: relationships.length,
        },
        relatedConcepts,
        paths,
      };
    } catch (error) {
      logger.error('Error searching concept:', error);
      throw new Error('Failed to search concept');
    }
  }

  /**
   * Semantic search for concepts
   */
  async semanticSearchConcepts(
    query: string,
    limit: number = 10,
    threshold: number = 0.6
  ): Promise<ConceptNode[]> {
    try {
      const queryEmbedding = await this.vectorStore.generateEmbedding(query);
      const embeddingString = `[${queryEmbedding.join(',')}]`;

      const results = await this.prisma.$queryRaw`
        SELECT
          id,
          concept,
          definition,
          category,
          importance,
          confidence,
          embedding,
          (
            SELECT COUNT(*)
            FROM ai_knowledge_relationships r
            WHERE r.source_concept_id = ai_knowledge_graph.id
               OR r.target_concept_id = ai_knowledge_graph.id
          ) as connections
        FROM ai_knowledge_graph
        WHERE 1 - (embedding <=> ${embeddingString}::vector) > ${threshold}
        ORDER BY 1 - (embedding <=> ${embeddingString}::vector) DESC
        LIMIT ${limit}
      `;

      return (results as any[]).map((row: any) => ({
        id: row.id,
        concept: row.concept,
        definition: row.definition,
        category: row.category,
        importance: row.importance,
        confidence: row.confidence,
        embedding: row.embedding,
        connections: parseInt(row.connections) || 0,
      }));
    } catch (error) {
      logger.error('Error in semantic search:', error);
      return [];
    }
  }

  /**
   * Add new concept to knowledge graph
   */
  async addConcept(
    concept: string,
    definition: string,
    category?: string,
    userId?: string
  ): Promise<ConceptNode> {
    try {
      // Generate embedding
      const embedding = await this.vectorStore.generateEmbedding(`${concept}: ${definition}`);

      // Create or update concept
      const conceptData = await this.prisma.aIKnowledgeGraph.upsert({
        where: { concept },
        update: {
          definition,
          category,
          embedding,
        },
        create: {
          concept,
          definition,
          category,
          embedding,
        },
      });

      logger.info(`Added/updated concept: ${concept}`);

      return {
        id: conceptData.id,
        concept: conceptData.concept,
        definition: conceptData.definition,
        category: conceptData.category,
        importance: conceptData.importance,
        confidence: conceptData.confidence,
        embedding: conceptData.embedding,
        connections: 0,
      };
    } catch (error) {
      logger.error('Error adding concept:', error);
      throw new Error('Failed to add concept');
    }
  }

  /**
   * Add relationship between concepts
   */
  async addRelationship(
    sourceConcept: string,
    targetConcept: string,
    relationshipType: string,
    strength: number = 1.0,
    userId?: string
  ): Promise<RelationshipEdge | null> {
    try {
      // Get concept IDs
      const [source, target] = await Promise.all([
        this.prisma.aIKnowledgeGraph.findUnique({ where: { concept: sourceConcept } }),
        this.prisma.aIKnowledgeGraph.findUnique({ where: { concept: targetConcept } }),
      ]);

      if (!source || !target) {
        logger.warn(`Concept not found: ${!source ? sourceConcept : targetConcept}`);
        return null;
      }

      // Create relationship
      const relationship = await this.prisma.aIKnowledgeRelationship.upsert({
        where: {
          sourceConceptId_targetConceptId_relationshipType: {
            sourceConceptId: source.id,
            targetConceptId: target.id,
            relationshipType,
          },
        },
        update: {
          strength,
          confidence: 1.0,
        },
        create: {
          sourceConceptId: source.id,
          targetConceptId: target.id,
          relationshipType,
          strength,
          confidence: 1.0,
          userId: userId || 'system',
        },
      });

      logger.info(`Added relationship: ${sourceConcept} -> ${targetConcept} (${relationshipType})`);

      return {
        id: relationship.id,
        source: relationship.sourceConceptId,
        target: relationship.targetConceptId,
        type: relationship.relationshipType,
        strength: relationship.strength,
        confidence: relationship.confidence,
      };
    } catch (error) {
      logger.error('Error adding relationship:', error);
      throw new Error('Failed to add relationship');
    }
  }

  /**
   * Extract concepts and relationships from text
   */
  async extractKnowledgeFromText(
    text: string,
    options: {
      maxConcepts?: number;
      maxRelationships?: number;
      userId?: string;
    } = {}
  ): Promise<{
    concepts: string[];
    relationships: Array<{
      source: string;
      target: string;
      type: string;
      strength: number;
    }>;
  }> {
    const { maxConcepts = 10, maxRelationships = 15, userId } = options;

    const systemPrompt = `你是一个专业的知识提取专家。请从以下文本中提取概念和关系。

请提取：
1. 重要概念（术语、原理、方法等）
2. 概念之间的关系（is_a, part_of, related_to, causes, requires, etc.）

返回JSON格式：
{
  "concepts": ["概念1", "概念2", "概念3"],
  "relationships": [
    {
      "source": "源概念",
      "target": "目标概念",
      "type": "关系类型",
      "strength": 0.8
    }
  ]
}

强度范围：0.1-1.0`;

    try {
      const response = await this.openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: text },
        ],
        temperature: 0.2,
        max_tokens: 2000,
      });

      const result = response.choices[0].message.content || '{}';
      const parsed = JSON.parse(result);

      const concepts = (parsed.concepts || []).slice(0, maxConcepts);
      const relationships = (parsed.relationships || []).slice(0, maxRelationships);

      // Store concepts and relationships
      for (const conceptName of concepts) {
        await this.addConcept(conceptName, `Extracted from text`, undefined, userId);
      }

      for (const rel of relationships) {
        await this.addRelationship(rel.source, rel.target, rel.type, rel.strength, userId);
      }

      logger.info(`Extracted ${concepts.length} concepts and ${relationships.length} relationships`);

      return { concepts, relationships };
    } catch (error) {
      logger.error('Error extracting knowledge from text:', error);
      return { concepts: [], relationships: [] };
    }
  }

  /**
   * Find paths between concepts
   */
  private async findPaths(
    sourceId: string,
    targetIds: string[],
    maxDepth: number
  ): Promise<Array<{
    concepts: string[];
    relationships: string[];
    strength: number;
  }>> {
    const paths: Array<{
      concepts: string[];
      relationships: string[];
      strength: number;
    }> = [];

    for (const targetId of targetIds) {
      const path = await this.findShortestPath(sourceId, targetId, maxDepth);
      if (path) {
        paths.push(path);
      }
    }

    return paths.sort((a, b) => b.strength - a.strength);
  }

  /**
   * Find shortest path between two concepts
   */
  private async findShortestPath(
    sourceId: string,
    targetId: string,
    maxDepth: number
  ): Promise<{
    concepts: string[];
    relationships: string[];
    strength: number;
  } | null> {
    // BFS implementation for shortest path
    const visited = new Set<string>();
    const queue: Array<{
      conceptId: string;
      path: string[];
      relationships: string[];
      strength: number;
    }> = [{ conceptId: sourceId, path: [sourceId], relationships: [], strength: 1.0 }];

    visited.add(sourceId);

    while (queue.length > 0) {
      const { conceptId, path, relationships, strength } = queue.shift()!;

      if (conceptId === targetId && path.length > 1) {
        return {
          concepts: path,
          relationships,
          strength,
        };
      }

      if (path.length > maxDepth) {
        continue;
      }

      // Get neighbors
      const neighbors = await this.prisma.aIKnowledgeRelationship.findMany({
        where: {
          OR: [
            { sourceConceptId: conceptId },
            { targetConceptId: conceptId },
          ],
        },
      });

      for (const neighbor of neighbors) {
        const nextConceptId = neighbor.sourceConceptId === conceptId
          ? neighbor.targetConceptId
          : neighbor.sourceConceptId;

        if (!visited.has(nextConceptId)) {
          visited.add(nextConceptId);
          queue.push({
            conceptId: nextConceptId,
            path: [...path, nextConceptId],
            relationships: [...relationships, neighbor.relationshipType],
            strength: strength * neighbor.strength,
          });
        }
      }
    }

    return null;
  }

  /**
   * Get concept recommendations based on current knowledge
   */
  async getConceptRecommendations(
    knownConcepts: string[],
    limit: number = 5
  ): Promise<ConceptNode[]> {
    try {
      if (knownConcepts.length === 0) {
        // Return most important concepts
        return this.prisma.aIKnowledgeGraph.findMany({
          orderBy: { importance: 'desc' },
          take: limit,
        }).then(concepts => concepts.map(c => ({
          id: c.id,
          concept: c.concept,
          definition: c.definition,
          category: c.category,
          importance: c.importance,
          confidence: c.confidence,
          embedding: c.embedding,
          connections: 0,
        })));
      }

      // Find concepts related to known concepts
      const conceptIds = await this.prisma.aIKnowledgeGraph.findMany({
        where: {
          concept: { in: knownConcepts },
        },
        select: { id: true },
      });

      const relatedRelationships = await this.prisma.aIKnowledgeRelationship.findMany({
        where: {
          OR: [
            { sourceConceptId: { in: conceptIds.map(c => c.id) } },
            { targetConceptId: { in: conceptIds.map(c => c.id) } },
          ],
        },
      });

      const relatedConceptIds = new Set<string>();
      relatedRelationships.forEach(rel => {
        relatedConceptIds.add(rel.sourceConceptId);
        relatedConceptIds.add(rel.targetConceptId);
      });

      // Remove known concepts
      const knownIds = new Set(conceptIds.map(c => c.id));
      for (const id of knownIds) {
        relatedConceptIds.delete(id);
      }

      // Get recommended concepts
      const recommendations = await this.prisma.aIKnowledgeGraph.findMany({
        where: {
          id: { in: Array.from(relatedConceptIds) },
        },
        orderBy: { importance: 'desc' },
        take: limit,
      });

      return recommendations.map(c => ({
        id: c.id,
        concept: c.concept,
        definition: c.definition,
        category: c.category,
        importance: c.importance,
        confidence: c.confidence,
        embedding: c.embedding,
        connections: 0,
      }));
    } catch (error) {
      logger.error('Error getting concept recommendations:', error);
      return [];
    }
  }

  /**
   * Get knowledge graph statistics
   */
  async getStatistics(): Promise<{
    totalConcepts: number;
    totalRelationships: number;
    averageImportance: number;
    topCategories: Array<{ category: string; count: number }>;
    relationshipTypes: Array<{ type: string; count: number }>;
    conceptsWithoutRelationships: number;
  }> {
    try {
      const [
        totalConcepts,
        totalRelationships,
        conceptsByCategory,
        relationshipsByType,
        avgImportance,
      ] = await Promise.all([
        this.prisma.aIKnowledgeGraph.count(),
        this.prisma.aIKnowledgeRelationship.count(),
        this.prisma.aIKnowledgeGraph.groupBy({
          by: ['category'],
          _count: true,
        }),
        this.prisma.aIKnowledgeRelationship.groupBy({
          by: ['relationshipType'],
          _count: true,
        }),
        this.prisma.aIKnowledgeGraph.aggregate({
          _avg: { importance: true },
        }),
      ]);

      // Get concepts without relationships
      const conceptsWithRelationships = await this.prisma.aIKnowledgeRelationship.findMany({
        select: {
          sourceConceptId: true,
          targetConceptId: true,
        },
      });

      const conceptIdsWithRelationships = new Set<string>();
      conceptsWithRelationships.forEach(rel => {
        conceptIdsWithRelationships.add(rel.sourceConceptId);
        conceptIdsWithRelationships.add(rel.targetConceptId);
      });

      const conceptsWithoutRelationships = totalConcepts - conceptIdsWithRelationships.size;

      return {
        totalConcepts,
        totalRelationships,
        averageImportance: Math.round((avgImportance._avg.importance || 0) * 100) / 100,
        topCategories: conceptsByCategory
          .filter(item => item.category !== null)
          .map(item => ({ category: item.category!, count: item._count }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 10),
        relationshipTypes: relationshipsByType
          .map(item => ({ type: item.relationshipType, count: item._count }))
          .sort((a, b) => b.count - a.count),
        conceptsWithoutRelationships,
      };
    } catch (error) {
      logger.error('Error getting knowledge graph statistics:', error);
      throw new Error('Failed to get knowledge graph statistics');
    }
  }
}