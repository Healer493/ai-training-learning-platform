import { Router } from 'express';
import { fileUploadController } from '../controllers/fileUploadController';
import {
  validateInitializeUpload,
  validateUploadChunk,
  validateCompleteUpload,
  validateGetPreview,
  uploadChunk,
  uploadFileDirectly
} from '../controllers/fileUploadController';
import { authenticateToken } from '../middleware/auth';
import { rateLimiter } from '../middleware/rateLimiter';

const router = Router();

// Apply authentication middleware to all routes
router.use(authenticateToken);

// Apply rate limiting
router.use(rateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many upload requests, please try again later.'
}));

/**
 * @route POST /api/files/upload/initialize
 * @desc Initialize a new file upload task
 * @access Private
 */
router.post('/upload/initialize',
  validateInitializeUpload,
  fileUploadController.initializeUpload.bind(fileUploadController)
);

/**
 * @route POST /api/files/upload/:taskId/chunk
 * @desc Upload a file chunk
 * @access Private
 */
router.post('/upload/:taskId/chunk',
  uploadChunk,
  validateUploadChunk,
  fileUploadController.uploadChunk.bind(fileUploadController)
);

/**
 * @route POST /api/files/upload/:taskId/complete
 * @desc Complete file upload and trigger processing
 * @access Private
 */
router.post('/upload/:taskId/complete',
  validateCompleteUpload,
  fileUploadController.completeUpload.bind(fileUploadController)
);

/**
 * @route GET /api/files/upload/:taskId/progress
 * @desc Get upload progress
 * @access Private
 */
router.get('/upload/:taskId/progress',
  fileUploadController.getUploadProgress.bind(fileUploadController)
);

/**
 * @route POST /api/files/upload/:taskId/resume
 * @desc Resume a paused upload
 * @access Private
 */
router.post('/upload/:taskId/resume',
  fileUploadController.resumeUpload.bind(fileUploadController)
);

/**
 * @route POST /api/files/upload/:taskId/pause
 * @desc Pause an ongoing upload
 * @access Private
 */
router.post('/upload/:taskId/pause',
  fileUploadController.pauseUpload.bind(fileUploadController)
);

/**
 * @route DELETE /api/files/upload/:taskId
 * @desc Cancel an upload
 * @access Private
 */
router.delete('/upload/:taskId',
  fileUploadController.cancelUpload.bind(fileUploadController)
);

/**
 * @route GET /api/files/upload/:taskId/chunks
 * @desc Get list of uploaded chunks
 * @access Private
 */
router.get('/upload/:taskId/chunks',
  fileUploadController.getUploadedChunks.bind(fileUploadController)
);

/**
 * @route POST /api/files/upload/direct
 * @desc Upload file directly (for smaller files)
 * @access Private
 */
router.post('/upload/direct',
  uploadFileDirectly,
  fileUploadController.uploadFileDirectly.bind(fileUploadController)
);

/**
 * @route GET /api/files
 * @desc List user's files
 * @access Private
 */
router.get('/',
  fileUploadController.listUserFiles.bind(fileUploadController)
);

/**
 * @route GET /api/files/:fileId/preview/info
 * @desc Get file preview information
 * @access Private
 */
router.get('/:fileId/preview/info',
  fileUploadController.getPreviewInfo.bind(fileUploadController)
);

/**
 * @route GET /api/files/:fileId/preview
 * @desc Get file preview
 * @access Private
 */
router.get('/:fileId/preview',
  validateGetPreview,
  fileUploadController.getFilePreview.bind(fileUploadController)
);

/**
 * @route GET /api/files/:fileId/stream
 * @desc Stream file content
 * @access Private
 */
router.get('/:fileId/stream',
  fileUploadController.streamFile.bind(fileUploadController)
);

/**
 * @route GET /api/files/:fileId
 * @desc Get file download
 * @access Private
 */
router.get('/:fileId',
  fileUploadController.streamFile.bind(fileUploadController)
);

export default router;