import { Router } from 'express';
import multer from 'multer';
import { AIController } from '../controllers/ai.controller';
import { authenticateToken } from '../middleware/auth.middleware';
import { rateLimit } from 'express-rate-limit';

const router = Router();
const aiController = new AIController();

// Configure multer for audio file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024, // 25MB limit for Whisper API
  },
  fileFilter: (req, file, cb) => {
    // Accept common audio formats
    const allowedMimes = [
      'audio/mpeg',
      'audio/wav',
      'audio/ogg',
      'audio/mp4',
      'audio/webm',
      'audio/flac',
    ];

    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only audio files are allowed.'));
    }
  },
});

// AI Chat endpoints
router.post('/chat', authenticateToken, aiController.chat.bind(aiController));
router.post('/chat/stream', authenticateToken, aiController.chatStream.bind(aiController));
router.get('/conversations', authenticateToken, aiController.getConversations.bind(aiController));
router.get('/conversations/:conversationId', authenticateToken, aiController.getConversation.bind(aiController));

// Document Analysis endpoints
router.post('/documents/analyze', authenticateToken, aiController.analyzeDocument.bind(aiController));
router.get('/documents/analysis/:summaryId', authenticateToken, aiController.getDocumentAnalysis.bind(aiController));

// Knowledge Graph endpoints
router.get('/knowledge-graph', aiController.getKnowledgeGraph.bind(aiController));
router.get('/concepts/search', aiController.searchConcepts.bind(aiController));
router.post('/knowledge/extract', authenticateToken, aiController.extractKnowledge.bind(aiController));

// Flashcard endpoints
router.get('/flashcards', authenticateToken, aiController.getFlashcards.bind(aiController));
router.post('/flashcards', authenticateToken, aiController.createFlashcard.bind(aiController));
router.post('/flashcards/review', authenticateToken, aiController.submitFlashcardReview.bind(aiController));
router.get('/flashcards/stats', authenticateToken, aiController.getFlashcardStats.bind(aiController));
router.post('/flashcards/generate', authenticateToken, aiController.generateFlashcards.bind(aiController));

// Recommendation endpoints
router.post('/recommendations', authenticateToken, aiController.getRecommendations.bind(aiController));

// Vector Search endpoints
router.get('/search', aiController.searchVectorStore.bind(aiController));

// Voice endpoints
router.post('/voice/synthesize', authenticateToken, aiController.synthesizeSpeech.bind(aiController));
router.post('/voice/transcribe', authenticateToken, upload.single('audio'), aiController.transcribeAudio.bind(aiController));
router.post('/voice/interaction', authenticateToken, upload.single('audio'), aiController.processVoiceInteraction.bind(aiController));
router.get('/voice/interactions', authenticateToken, aiController.getVoiceInteractions.bind(aiController));
router.get('/voice/analytics', authenticateToken, aiController.getVoiceAnalytics.bind(aiController));
router.delete('/voice/interactions/:interactionId', authenticateToken, aiController.deleteVoiceInteraction.bind(aiController));
router.get('/voice/supported-voices', aiController.getSupportedVoices.bind(aiController));
router.get('/voice/supported-languages', aiController.getSupportedLanguages.bind(aiController));

// Learning Analytics endpoints
router.post('/learning-report', authenticateToken, aiController.generateLearningReport.bind(aiController));

// Statistics endpoints
router.get('/stats', authenticateToken, aiController.getAIStats.bind(aiController));

export default router;