import { Router } from 'express';
import { fileManagementController } from '../controllers/fileManagementController';
import {
  validateCreateVersion,
  validateRestoreVersion,
  validateCompareVersions,
  validateCopyFile,
  validateMoveFile,
  validateUpdateMetadata,
  validateSearchFiles
} from '../controllers/fileManagementController';
import { authenticateToken } from '../middleware/auth';
import { rateLimiter } from '../middleware/rateLimiter';

const router = Router();

// Apply authentication middleware to all routes
router.use(authenticateToken);

// Apply rate limiting
router.use(rateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200, // limit each IP to 200 requests per windowMs
  message: 'Too many file management requests, please try again later.'
}));

/**
 * @route POST /api/files/:fileId/versions
 * @desc Create a new file version
 * @access Private
 */
router.post('/:fileId/versions',
  validateCreateVersion,
  fileManagementController.createVersion.bind(fileManagementController)
);

/**
 * @route GET /api/files/:fileId/versions
 * @desc Get all versions of a file
 * @access Private
 */
router.get('/:fileId/versions',
  fileManagementController.getVersions.bind(fileManagementController)
);

/**
 * @route POST /api/files/:fileId/versions/:versionId/restore
 * @desc Restore file to a specific version
 * @access Private
 */
router.post('/:fileId/versions/:versionId/restore',
  validateRestoreVersion,
  fileManagementController.restoreVersion.bind(fileManagementController)
);

/**
 * @route DELETE /api/files/:fileId/versions/:versionId
 * @desc Delete a file version
 * @access Private
 */
router.delete('/:fileId/versions/:versionId',
  fileManagementController.deleteVersion.bind(fileManagementController)
);

/**
 * @route GET /api/files/:fileId/versions/:versionId1/compare/:versionId2
 * @desc Compare two file versions
 * @access Private
 */
router.get('/:fileId/versions/:versionId1/compare/:versionId2',
  validateCompareVersions,
  fileManagementController.compareVersions.bind(fileManagementController)
);

/**
 * @route POST /api/files/:fileId/copy
 * @desc Copy a file
 * @access Private
 */
router.post('/:fileId/copy',
  validateCopyFile,
  fileManagementController.copyFile.bind(fileManagementController)
);

/**
 * @route PUT /api/files/:fileId/move
 * @desc Move a file to another organization
 * @access Private
 */
router.put('/:fileId/move',
  validateMoveFile,
  fileManagementController.moveFile.bind(fileManagementController)
);

/**
 * @route GET /api/files/search
 * @desc Search for files
 * @access Private
 */
router.get('/search',
  validateSearchFiles,
  fileManagementController.searchFiles.bind(fileManagementController)
);

/**
 * @route GET /api/files/statistics
 * @desc Get file statistics
 * @access Private
 */
router.get('/statistics',
  fileManagementController.getStatistics.bind(fileManagementController)
);

/**
 * @route GET /api/files/:fileId/details
 * @desc Get detailed file information
 * @access Private
 */
router.get('/:fileId/details',
  fileManagementController.getFileDetails.bind(fileManagementController)
);

/**
 * @route PUT /api/files/:fileId/metadata
 * @desc Update file metadata
 * @access Private
 */
router.put('/:fileId/metadata',
  validateUpdateMetadata,
  fileManagementController.updateFileMetadata.bind(fileManagementController)
);

/**
 * @route DELETE /api/files/:fileId
 * @desc Delete a file (soft delete)
 * @access Private
 */
router.delete('/:fileId',
  fileManagementController.deleteFile.bind(fileManagementController)
);

export default router;