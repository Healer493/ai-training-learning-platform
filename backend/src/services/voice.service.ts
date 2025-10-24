import { PrismaClient, AIVoiceInteraction } from '@prisma/client';
import OpenAI from 'openai';
import fs from 'fs/promises';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import logger from '../utils/logger';

export interface VoiceSynthesisOptions {
  voice: 'alloy' | 'echo' | 'fable' | 'onyx' | 'nova' | 'shimmer';
  speed?: number; // 0.25 to 4.0
  format?: 'mp3' | 'opus' | 'aac' | 'flac';
  language?: string;
  style?: 'default' | 'cheerful' | 'empathetic' | 'calm' | 'dramatic';
}

export interface VoiceRecognitionOptions {
  language: string;
  model?: 'whisper-1';
  prompt?: string;
  temperature?: number; // 0.0 to 1.0
  responseFormat?: 'json' | 'text' | 'srt' | 'verbose_json' | 'vtt';
}

export interface VoiceInteraction {
  id: string;
  userId: string;
  audioUrl: string;
  transcript: string;
  response: string;
  responseAudioUrl?: string;
  duration: number;
  language: string;
  confidence: number;
  createdAt: Date;
  conversationId?: string;
}

export interface VoiceAnalytics {
  totalInteractions: number;
  averageDuration: number;
  languages: Array<{ language: string; count: number }>;
  accuracy: number;
  mostUsedVoice: string;
  timeSpentSpeaking: number;
  timeSpentListening: number;
  improvementTrend: Array<{ date: string; accuracy: number }>;
}

export class VoiceService {
  private prisma: PrismaClient;
  private openai: OpenAI;
  private audioStoragePath: string;

  constructor(prisma: PrismaClient, openaiApiKey: string, audioStoragePath: string = './uploads/audio') {
    this.prisma = prisma;
    this.openai = new OpenAI({ apiKey: openaiApiKey });
    this.audioStoragePath = audioStoragePath;
    this.ensureAudioDirectory();
  }

  /**
   * Ensure audio storage directory exists
   */
  private async ensureAudioDirectory(): Promise<void> {
    try {
      await fs.mkdir(this.audioStoragePath, { recursive: true });
    } catch (error) {
      logger.error('Error creating audio directory:', error);
    }
  }

  /**
   * Convert text to speech using OpenAI TTS
   */
  async synthesizeSpeech(
    text: string,
    userId: string,
    options: VoiceSynthesisOptions = {}
  ): Promise<{
    audioUrl: string;
    duration: number;
    filePath: string;
  }> {
    try {
      const {
        voice = 'nova',
        speed = 1.0,
        format = 'mp3',
        language = 'zh',
        style = 'default',
      } = options;

      logger.info(`Synthesizing speech for user: ${userId}, voice: ${voice}`);

      // Generate unique filename
      const filename = `${uuidv4()}.${format}`;
      const filePath = path.join(this.audioStoragePath, filename);

      // Call OpenAI TTS API
      const mp3 = await this.openai.audio.speech.create({
        model: 'tts-1-hd', // Use HD model for better quality
        voice: voice,
        input: text,
        speed: speed,
        response_format: format as any,
      });

      // Save audio file
      const buffer = Buffer.from(await mp3.arrayBuffer());
      await fs.writeFile(filePath, buffer);

      // Get file duration
      const duration = await this.getAudioDuration(filePath);

      // Generate public URL
      const audioUrl = `/audio/${filename}`;

      logger.info(`Speech synthesized successfully: ${filename}, duration: ${duration}s`);
      return {
        audioUrl,
        duration,
        filePath,
      };
    } catch (error) {
      logger.error('Error synthesizing speech:', error);
      throw new Error('Failed to synthesize speech');
    }
  }

  /**
   * Convert speech to text using OpenAI Whisper
   */
  async transcribeAudio(
    audioFile: Buffer,
    userId: string,
    options: VoiceRecognitionOptions
  ): Promise<{
    transcript: string;
    confidence: number;
    language: string;
    duration: number;
  }> {
    try {
      const {
        language = 'zh',
        model = 'whisper-1',
        prompt,
        temperature = 0.0,
        responseFormat = 'json',
      } = options;

      logger.info(`Transcribing audio for user: ${userId}, language: ${language}`);

      // Create temporary file
      const filename = `temp_${uuidv4()}.mp3`;
      const tempPath = path.join(this.audioStoragePath, filename);
      await fs.writeFile(tempPath, audioFile);

      try {
        // Call OpenAI Whisper API
        const transcription = await this.openai.audio.transcriptions.create({
          file: fs.createReadStream(tempPath),
          model: model,
          language: language,
          prompt: prompt,
          temperature: temperature,
          response_format: responseFormat as any,
        });

        // Get audio duration
        const duration = await this.getAudioDuration(tempPath);

        // Clean up temporary file
        await fs.unlink(tempPath);

        const transcript = typeof transcription === 'string'
          ? transcription
          : (transcription as any).text || '';

        // Calculate confidence (simplified - Whisper doesn't provide confidence scores directly)
        const confidence = this.calculateTranscriptionConfidence(transcript, duration);

        logger.info(`Audio transcribed successfully, duration: ${duration}s`);

        return {
          transcript,
          confidence,
          language,
          duration,
        };
      } catch (transcriptionError) {
        // Clean up temporary file even if transcription fails
        try {
          await fs.unlink(tempPath);
        } catch (cleanupError) {
          logger.error('Error cleaning up temporary file:', cleanupError);
        }
        throw transcriptionError;
      }
    } catch (error) {
      logger.error('Error transcribing audio:', error);
      throw new Error('Failed to transcribe audio');
    }
  }

  /**
   * Process complete voice interaction
   */
  async processVoiceInteraction(
    userId: string,
    audioFile: Buffer,
    recognitionOptions: VoiceRecognitionOptions,
    synthesisOptions: VoiceSynthesisOptions = {},
    conversationId?: string,
    aiResponse?: string
  ): Promise<VoiceInteraction> {
    try {
      logger.info(`Processing voice interaction for user: ${userId}`);

      // Step 1: Transcribe user's speech
      const transcription = await this.transcribeAudio(audioFile, userId, recognitionOptions);

      let responseText = aiResponse;
      let responseAudioUrl;

      // Step 2: Generate AI response if not provided
      if (!responseText && transcription.transcript) {
        // This would integrate with your AI service
        responseText = `您说的是："${transcription.transcript}"。这是一个很好的问题！`;
      }

      // Step 3: Convert AI response to speech
      if (responseText) {
        const synthesis = await this.synthesizeSpeech(responseText, userId, synthesisOptions);
        responseAudioUrl = synthesis.audioUrl;
      }

      // Step 4: Store interaction in database
      const interaction = await this.prisma.aIVoiceInteraction.create({
        data: {
          id: uuidv4(),
          audioUrl: `/audio/${uuidv4()}.mp3`, // User audio URL
          transcript: transcription.transcript,
          response: responseText || '',
          duration: transcription.duration,
          language: transcription.language,
          confidence: transcription.confidence,
          userId,
          conversationId,
        },
      });

      // Store user audio file
      const userAudioFilename = `${interaction.id}_user.mp3`;
      const userAudioPath = path.join(this.audioStoragePath, userAudioFilename);
      await fs.writeFile(userAudioPath, audioFile);

      // Update database with actual audio URL
      await this.prisma.aIVoiceInteraction.update({
        where: { id: interaction.id },
        data: { audioUrl: `/audio/${userAudioFilename}` },
      });

      logger.info(`Voice interaction processed: ${interaction.id}`);

      return {
        id: interaction.id,
        userId: interaction.userId,
        audioUrl: interaction.audioUrl,
        transcript: interaction.transcript,
        response: interaction.response,
        responseAudioUrl,
        duration: interaction.duration,
        language: interaction.language,
        confidence: interaction.confidence,
        createdAt: interaction.createdAt,
        conversationId: interaction.conversationId || undefined,
      };
    } catch (error) {
      logger.error('Error processing voice interaction:', error);
      throw new Error('Failed to process voice interaction');
    }
  }

  /**
   * Get voice interaction history
   */
  async getVoiceInteractions(
    userId: string,
    options: {
      limit?: number;
      offset?: number;
      conversationId?: string;
      startDate?: Date;
      endDate?: Date;
    } = {}
  ): Promise<{
    interactions: VoiceInteraction[];
    total: number;
    hasMore: boolean;
  }> {
    try {
      const {
        limit = 20,
        offset = 0,
        conversationId,
        startDate,
        endDate,
      } = options;

      const whereClause: any = { userId };

      if (conversationId) {
        whereClause.conversationId = conversationId;
      }

      if (startDate || endDate) {
        whereClause.createdAt = {};
        if (startDate) whereClause.createdAt.gte = startDate;
        if (endDate) whereClause.createdAt.lte = endDate;
      }

      const [interactions, total] = await Promise.all([
        this.prisma.aIVoiceInteraction.findMany({
          where: whereClause,
          orderBy: { createdAt: 'desc' },
          take: limit,
          skip: offset,
        }),
        this.prisma.aIVoiceInteraction.count({ where: whereClause }),
      ]);

      return {
        interactions: interactions.map(interaction => ({
          id: interaction.id,
          userId: interaction.userId,
          audioUrl: interaction.audioUrl,
          transcript: interaction.transcript,
          response: interaction.response,
          duration: interaction.duration,
          language: interaction.language,
          confidence: interaction.confidence,
          createdAt: interaction.createdAt,
          conversationId: interaction.conversationId || undefined,
        })),
        total,
        hasMore: offset + interactions.length < total,
      };
    } catch (error) {
      logger.error('Error getting voice interactions:', error);
      throw new Error('Failed to get voice interactions');
    }
  }

  /**
   * Get voice analytics
   */
  async getVoiceAnalytics(
    userId: string,
    period: {
      start: Date;
      end: Date;
    }
  ): Promise<VoiceAnalytics> {
    try {
      const whereClause = {
        userId,
        createdAt: {
          gte: period.start,
          lte: period.end,
        },
      };

      const [
        totalInteractions,
        interactions,
        languageStats,
      ] = await Promise.all([
        this.prisma.aIVoiceInteraction.count({ where: whereClause }),
        this.prisma.aIVoiceInteraction.findMany({ where: whereClause }),
        this.prisma.aIVoiceInteraction.groupBy({
          by: ['language'],
          where: whereClause,
          _count: true,
        }),
      ]);

      // Calculate metrics
      const averageDuration = totalInteractions > 0
        ? interactions.reduce((sum, interaction) => sum + interaction.duration, 0) / totalInteractions
        : 0;

      const accuracy = totalInteractions > 0
        ? interactions.reduce((sum, interaction) => sum + interaction.confidence, 0) / totalInteractions
        : 0;

      const timeSpentSpeaking = interactions.reduce((sum, interaction) => sum + interaction.duration, 0);
      const timeSpentListening = timeSpentSpeaking; // Assuming equal time for response

      // Language distribution
      const languages = languageStats.map(stat => ({
        language: stat.language,
        count: stat._count,
      }));

      // Calculate improvement trend
      const improvementTrend = await this.calculateAccuracyTrend(userId, period);

      // Get most used voice (this would require tracking voice preferences)
      const mostUsedVoice = 'nova'; // Default value

      return {
        totalInteractions,
        averageDuration: Math.round(averageDuration),
        languages,
        accuracy: Math.round(accuracy * 100) / 100,
        mostUsedVoice,
        timeSpentSpeaking,
        timeSpentListening,
        improvementTrend,
      };
    } catch (error) {
      logger.error('Error getting voice analytics:', error);
      throw new Error('Failed to get voice analytics');
    }
  }

  /**
   * Delete voice interaction
   */
  async deleteVoiceInteraction(
    interactionId: string,
    userId: string
  ): Promise<boolean> {
    try {
      const interaction = await this.prisma.aIVoiceInteraction.findFirst({
        where: {
          id: interactionId,
          userId,
        },
      });

      if (!interaction) {
        return false;
      }

      // Delete audio files
      try {
        const userAudioPath = path.join(this.audioStoragePath, path.basename(interaction.audioUrl));
        await fs.unlink(userAudioPath);
      } catch (error) {
        logger.error('Error deleting audio file:', error);
      }

      // Delete database record
      await this.prisma.aIVoiceInteraction.delete({
        where: { id: interactionId },
      });

      logger.info(`Voice interaction deleted: ${interactionId}`);
      return true;
    } catch (error) {
      logger.error('Error deleting voice interaction:', error);
      throw new Error('Failed to delete voice interaction');
    }
  }

  /**
   * Get audio duration using ffprobe or similar
   */
  private async getAudioDuration(filePath: string): Promise<number> {
    try {
      // For now, estimate duration based on file size
      // In production, you would use a library like node-ffprobe
      const stats = await fs.stat(filePath);
      // Rough estimate: 1MB = ~60 seconds of audio at 128kbps
      return Math.round((stats.size / (1024 * 1024)) * 60);
    } catch (error) {
      logger.error('Error getting audio duration:', error);
      return 0;
    }
  }

  /**
   * Calculate transcription confidence
   */
  private calculateTranscriptionConfidence(transcript: string, duration: number): number {
    // Simplified confidence calculation based on transcript quality
    if (!transcript || transcript.length === 0) return 0;

    // Factors affecting confidence:
    // 1. Length consistency (characters per second)
    const charsPerSecond = transcript.length / duration;
    const expectedCharsPerSecond = 8; // Average for Chinese speech
    const lengthScore = Math.max(0, 1 - Math.abs(charsPerSecond - expectedCharsPerSecond) / expectedCharsPerSecond);

    // 2. Character diversity (repeated characters might indicate errors)
    const uniqueChars = new Set(transcript).size;
    const diversityScore = uniqueChars / transcript.length;

    // 3. Text completeness (ends with punctuation)
    const completenessScore = /[。！？.!?]$/.test(transcript.trim()) ? 1 : 0.8;

    // Combined confidence
    return Math.round((lengthScore * 0.4 + diversityScore * 0.3 + completenessScore * 0.3) * 100);
  }

  /**
   * Calculate accuracy trend over time
   */
  private async calculateAccuracyTrend(
    userId: string,
    period: { start: Date; end: Date }
  ): Promise<Array<{ date: string; accuracy: number }>> {
    try {
      const days = Math.ceil((period.end.getTime() - period.start.getTime()) / (1000 * 60 * 60 * 24));
      const trend: Array<{ date: string; accuracy: number }> = [];

      for (let i = 0; i < Math.min(days, 30); i++) { // Limit to last 30 days
        const date = new Date(period.end.getTime() - i * 24 * 60 * 60 * 1000);
        const startOfDay = new Date(date);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(date);
        endOfDay.setHours(23, 59, 59, 999);

        const dayInteractions = await this.prisma.aIVoiceInteraction.findMany({
          where: {
            userId,
            createdAt: {
              gte: startOfDay,
              lte: endOfDay,
            },
          },
        });

        const dayAccuracy = dayInteractions.length > 0
          ? dayInteractions.reduce((sum, interaction) => sum + interaction.confidence, 0) / dayInteractions.length
          : 0;

        trend.unshift({
          date: startOfDay.toISOString().split('T')[0],
          accuracy: Math.round(dayAccuracy * 100) / 100,
        });
      }

      return trend;
    } catch (error) {
      logger.error('Error calculating accuracy trend:', error);
      return [];
    }
  }

  /**
   * Get supported voices for TTS
   */
  getSupportedVoices(): Array<{
    id: string;
    name: string;
    language: string;
    gender: 'male' | 'female' | 'neutral';
    description: string;
  }> {
    return [
      {
        id: 'alloy',
        name: 'Alloy',
        language: 'en',
        gender: 'neutral',
        description: 'Neutral and versatile voice suitable for general content',
      },
      {
        id: 'echo',
        name: 'Echo',
        language: 'en',
        gender: 'male',
        description: 'Male voice with a slightly deeper tone',
      },
      {
        id: 'fable',
        name: 'Fable',
        language: 'en',
        gender: 'neutral',
        description: 'Expressive voice suitable for storytelling',
      },
      {
        id: 'onyx',
        name: 'Onyx',
        language: 'en',
        gender: 'male',
        description: 'Deep male voice with authoritative tone',
      },
      {
        id: 'nova',
        name: 'Nova',
        language: 'en',
        gender: 'female',
        description: 'Female voice with friendly and clear tone',
      },
      {
        id: 'shimmer',
        name: 'Shimmer',
        language: 'en',
        gender: 'female',
        description: 'Soft female voice with gentle tone',
      },
    ];
  }

  /**
   * Get supported languages for ASR
   */
  getSupportedLanguages(): Array<{
    code: string;
    name: string;
    description: string;
  }> {
    return [
      { code: 'zh', name: 'Chinese', description: 'Mandarin Chinese' },
      { code: 'en', name: 'English', description: 'English' },
      { code: 'es', name: 'Spanish', description: 'Spanish' },
      { code: 'fr', name: 'French', description: 'French' },
      { code: 'de', name: 'German', description: 'German' },
      { code: 'ja', name: 'Japanese', description: 'Japanese' },
      { code: 'ko', name: 'Korean', description: 'Korean' },
      { code: 'pt', name: 'Portuguese', description: 'Portuguese' },
      { code: 'ru', name: 'Russian', description: 'Russian' },
      { code: 'it', name: 'Italian', description: 'Italian' },
    ];
  }

  /**
   * Validate audio file
   */
  async validateAudioFile(audioFile: Buffer): Promise<{
    isValid: boolean;
    format?: string;
    duration?: number;
    size: number;
    error?: string;
  }> {
    try {
      const size = audioFile.length;

      // Check file size (max 25MB for Whisper API)
      if (size > 25 * 1024 * 1024) {
        return {
          isValid: false,
          size,
          error: 'File size exceeds 25MB limit',
        };
      }

      // Check minimum size
      if (size < 1024) {
        return {
          isValid: false,
          size,
          error: 'File is too small',
        };
      }

      // For now, assume valid audio format
      // In production, you would validate the actual audio format
      return {
        isValid: true,
        format: 'mp3',
        size,
        duration: Math.round((size / (1024 * 1024)) * 60), // Estimate
      };
    } catch (error) {
      return {
        isValid: false,
        size: audioFile.length,
        error: 'Failed to validate audio file',
      };
    }
  }
}