import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, X, File, Pause, Play, RotateCcw, Trash2, Eye, Download, Copy } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { FileUploadProgress } from './FileUploadProgress';
import { FilePreview } from './FilePreview';
import { FileUploadService } from '../../lib/api/fileUpload';
import { useWebSocket } from '../../hooks/useWebSocket';

interface FileUploadProps {
  onUploadComplete?: (fileId: number, fileInfo: any) => void;
  maxFiles?: number;
  maxSize?: number;
  allowedTypes?: string[];
  organizationId?: number;
  accessLevel?: 'private' | 'organization' | 'course' | 'public';
  className?: string;
}

interface UploadItem {
  id: string;
  file: File;
  progress: number;
  status: 'pending' | 'uploading' | 'paused' | 'completed' | 'failed' | 'cancelled';
  taskId?: string;
  fileId?: number;
  fileInfo?: any;
  error?: string;
  speed?: number;
  estimatedTimeRemaining?: number;
  uploadedChunks?: number;
  totalChunks?: number;
}

export const FileUpload: React.FC<FileUploadProps> = ({
  onUploadComplete,
  maxFiles = 10,
  maxSize = 5 * 1024 * 1024 * 1024, // 5GB
  allowedTypes = [
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'video/mp4', 'video/webm', 'video/quicktime',
    'audio/mpeg', 'audio/wav', 'audio/ogg',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain', 'text/csv', 'text/markdown',
    'application/zip', 'application/x-rar-compressed'
  ],
  organizationId,
  accessLevel = 'private',
  className = ''
}) => {
  const [uploadItems, setUploadItems] = useState<UploadItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<UploadItem | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadService = useRef(new FileUploadService());
  const { socket, isConnected } = useWebSocket();

  // Initialize WebSocket listeners
  useEffect(() => {
    if (!socket || !isConnected) return;

    const handleUploadProgress = (progress: any) => {
      setUploadItems(prev => prev.map(item =>
        item.taskId === progress.taskId
          ? {
              ...item,
              progress: progress.progress,
              speed: progress.speed,
              estimatedTimeRemaining: progress.estimatedTimeRemaining,
              uploadedChunks: progress.uploadedChunks,
              totalChunks: progress.totalChunks,
              status: progress.status === 'completed' ? 'completed' :
                     progress.status === 'failed' ? 'failed' : 'uploading'
            }
          : item
      ));

      // Handle completion
      if (progress.status === 'completed') {
        const item = uploadItems.find(i => i.taskId === progress.taskId);
        if (item && onUploadComplete) {
          onUploadComplete(item.id as any, item.fileInfo);
        }
      }
    };

    const handleUploadError = (data: any) => {
      setUploadItems(prev => prev.map(item =>
        item.taskId === data.taskId
          ? { ...item, status: 'failed', error: data.error }
          : item
      ));
      toast.error(`Upload failed: ${data.error}`);
    };

    const handleUploadControlResult = (data: any) => {
      setUploadItems(prev => prev.map(item =>
        item.taskId === data.taskId
          ? { ...item, status: data.result === 'success' ? 'completed' : 'failed' }
          : item
      ));
    };

    socket.on('upload_progress', handleUploadProgress);
    socket.on('upload_error', handleUploadError);
    socket.on('upload_control_result', handleUploadControlResult);

    return () => {
      socket.off('upload_progress', handleUploadProgress);
      socket.off('upload_error', handleUploadError);
      socket.off('upload_control_result', handleUploadControlResult);
    };
  }, [socket, isConnected, uploadItems, onUploadComplete]);

  const onDrop = useCallback((acceptedFiles: File[]) => {
    const validFiles = acceptedFiles.filter(file => {
      if (file.size > maxSize) {
        toast.error(`File "${file.name}" exceeds maximum size limit`);
        return false;
      }

      if (allowedTypes.length > 0 && !allowedTypes.includes(file.type)) {
        toast.error(`File "${file.name}" type not supported`);
        return false;
      }

      return true;
    });

    if (validFiles.length === 0) return;

    const newItems: UploadItem[] = validFiles.map(file => ({
      id: Math.random().toString(36).substr(2, 9),
      file,
      progress: 0,
      status: 'pending'
    }));

    setUploadItems(prev => {
      const updated = [...prev, ...newItems];
      if (updated.length > maxFiles) {
        toast.warning(`Only ${maxFiles} files allowed. Removed ${updated.length - maxFiles} files.`);
        return updated.slice(0, maxFiles);
      }
      return updated;
    });

    // Start upload for new files
    newItems.forEach(item => startUpload(item));
  }, [maxSize, allowedTypes, maxFiles]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    onDragEnter: () => setIsDragging(true),
    onDragLeave: () => setIsDragging(false),
    noClick: true,
    multiple: true,
    maxSize,
    accept: allowedTypes.reduce((acc, type) => {
      acc[type] = [];
      return acc;
    }, {} as Record<string, string[]>)
  });

  const startUpload = async (item: UploadItem) => {
    try {
      setUploadItems(prev => prev.map(i =>
        i.id === item.id ? { ...i, status: 'uploading' } : i
      ));

      const initResponse = await uploadService.current.initializeUpload({
        fileName: item.file.name,
        fileSize: item.file.size,
        mimeType: item.file.type,
        organizationId,
        accessLevel,
        metadata: {
          originalName: item.file.name,
          lastModified: item.file.lastModified
        }
      });

      const taskId = initResponse.taskId;
      setUploadItems(prev => prev.map(i =>
        i.id === item.id ? { ...i, taskId } : i
      ));

      // Subscribe to progress updates
      if (socket && isConnected) {
        socket.emit('subscribe_upload_progress', taskId);
      }

      // Start chunked upload
      await uploadService.current.uploadChunks(item.file, taskId);

      // Complete upload
      const completeResponse = await uploadService.current.completeUpload(taskId, {
        processVideo: item.file.type.startsWith('video/'),
        videoOptions: {
          generateThumbnail: true,
          generatePreview: true
        }
      });

      setUploadItems(prev => prev.map(i =>
        i.id === item.id ? {
          ...i,
          status: 'completed',
          fileId: completeResponse.fileId,
          fileInfo: completeResponse
        } : i
      ));

      // Unsubscribe from progress updates
      if (socket && isConnected) {
        socket.emit('unsubscribe_upload_progress', taskId);
      }

      toast.success(`File "${item.file.name}" uploaded successfully`);

      if (onUploadComplete) {
        onUploadComplete(completeResponse.fileId, completeResponse);
      }

    } catch (error) {
      console.error('Upload failed:', error);
      setUploadItems(prev => prev.map(i =>
        i.id === item.id ? {
          ...i,
          status: 'failed',
          error: error instanceof Error ? error.message : 'Upload failed'
        } : i
      ));
      toast.error(`Failed to upload "${item.file.name}"`);
    }
  };

  const pauseUpload = (item: UploadItem) => {
    if (socket && isConnected && item.taskId) {
      socket.emit('control_upload', { taskId: item.taskId, action: 'pause' });
    }
  };

  const resumeUpload = (item: UploadItem) => {
    if (socket && isConnected && item.taskId) {
      socket.emit('control_upload', { taskId: item.taskId, action: 'resume' });
    }
  };

  const cancelUpload = (item: UploadItem) => {
    if (socket && isConnected && item.taskId) {
      socket.emit('control_upload', { taskId: item.taskId, action: 'cancel' });
    }

    setUploadItems(prev => prev.filter(i => i.id !== item.id));
  };

  const retryUpload = (item: UploadItem) => {
    const newItems = uploadItems.map(i =>
      i.id === item.id
        ? { ...i, status: 'pending', progress: 0, error: undefined, taskId: undefined }
        : i
    );
    setUploadItems(newItems);

    const retryItem = newItems.find(i => i.id === item.id);
    if (retryItem) {
      startUpload(retryItem);
    }
  };

  const removeItem = (item: UploadItem) => {
    setUploadItems(prev => prev.filter(i => i.id !== item.id));
  };

  const viewFile = (item: UploadItem) => {
    setSelectedFile(item);
    setShowPreview(true);
  };

  const clearCompleted = () => {
    setUploadItems(prev => prev.filter(i => i.status !== 'completed'));
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatTime = (seconds: number) => {
    if (!seconds || seconds === 0) return '--';
    if (seconds < 60) return `${Math.round(seconds)}s`;
    if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
    return `${Math.round(seconds / 3600)}h`;
  };

  const totalProgress = uploadItems.reduce((acc, item) => acc + item.progress, 0) / uploadItems.length || 0;

  return (
    <div className={`w-full max-w-4xl mx-auto ${className}`}>
      {/* Drop Zone */}
      <div
        {...getRootProps()}
        className={`
          relative border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-all
          ${isDragging
            ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20'
            : 'border-gray-300 dark:border-gray-600 hover:border-gray-400 dark:hover:border-gray-500'
          }
          ${isProcessing ? 'pointer-events-none opacity-50' : ''}
        `}
      >
        <input {...getInputProps()} />
        <Upload className="mx-auto h-12 w-12 text-gray-400 dark:text-gray-500 mb-4" />
        <p className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-2">
          {isDragActive ? 'Drop files here...' : 'Drag & drop files here'}
        </p>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
          or click to select files
        </p>
        <button
          type="button"
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          onClick={() => fileInputRef.current?.click()}
        >
          Browse Files
        </button>
        <p className="text-xs text-gray-400 dark:text-gray-500 mt-4">
          Max {formatFileSize(maxSize)} per file • Up to {maxFiles} files
        </p>
      </div>

      {/* Upload List */}
      {uploadItems.length > 0 && (
        <div className="mt-6 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100">
              Upload Queue ({uploadItems.length})
            </h3>
            {uploadItems.some(item => item.status === 'completed') && (
              <button
                onClick={clearCompleted}
                className="text-sm text-blue-600 hover:text-blue-700 transition-colors"
              >
                Clear Completed
              </button>
            )}
          </div>

          {/* Overall Progress */}
          {uploadItems.some(item => item.status === 'uploading') && (
            <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                  Overall Progress
                </span>
                <span className="text-sm text-gray-500 dark:text-gray-400">
                  {Math.round(totalProgress)}%
                </span>
              </div>
              <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                <div
                  className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                  style={{ width: `${totalProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* File Items */}
          <div className="space-y-3">
            {uploadItems.map(item => (
              <div
                key={item.id}
                className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4"
              >
                <div className="flex items-center space-x-3">
                  <File className="h-8 w-8 text-gray-400 dark:text-gray-500 flex-shrink-0" />

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
                      {item.file.name}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {formatFileSize(item.file.size)} • {item.file.type}
                    </p>

                    {item.status === 'uploading' && item.speed && (
                      <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                        {formatFileSize(item.speed)}/s • {formatTime(item.estimatedTimeRemaining || 0)} remaining
                      </p>
                    )}

                    {item.error && (
                      <p className="text-xs text-red-500 mt-1">
                        {item.error}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center space-x-2">
                    {/* Status-specific actions */}
                    {item.status === 'uploading' && (
                      <>
                        <button
                          onClick={() => pauseUpload(item)}
                          className="p-2 text-yellow-600 hover:text-yellow-700 transition-colors"
                          title="Pause"
                        >
                          <Pause className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => cancelUpload(item)}
                          className="p-2 text-red-600 hover:text-red-700 transition-colors"
                          title="Cancel"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </>
                    )}

                    {item.status === 'paused' && (
                      <button
                        onClick={() => resumeUpload(item)}
                        className="p-2 text-green-600 hover:text-green-700 transition-colors"
                        title="Resume"
                      >
                        <Play className="h-4 w-4" />
                      </button>
                    )}

                    {item.status === 'failed' && (
                      <button
                        onClick={() => retryUpload(item)}
                        className="p-2 text-blue-600 hover:text-blue-700 transition-colors"
                        title="Retry"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </button>
                    )}

                    {item.status === 'completed' && item.fileId && (
                      <>
                        <button
                          onClick={() => viewFile(item)}
                          className="p-2 text-gray-600 hover:text-gray-700 transition-colors"
                          title="View"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => window.open(`/api/files/${item.fileId}`, '_blank')}
                          className="p-2 text-gray-600 hover:text-gray-700 transition-colors"
                          title="Download"
                        >
                          <Download className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(window.location.origin + `/api/files/${item.fileId}`);
                            toast.success('File link copied to clipboard');
                          }}
                          className="p-2 text-gray-600 hover:text-gray-700 transition-colors"
                          title="Copy Link"
                        >
                          <Copy className="h-4 w-4" />
                        </button>
                      </>
                    )}

                    {(item.status === 'completed' || item.status === 'failed' || item.status === 'cancelled') && (
                      <button
                        onClick={() => removeItem(item)}
                        className="p-2 text-gray-600 hover:text-gray-700 transition-colors"
                        title="Remove"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress Bar */}
                {(item.status === 'uploading' || item.status === 'paused') && (
                  <div className="mt-3">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        {item.status === 'paused' ? 'Paused' : 'Uploading...'}
                        {item.uploadedChunks && item.totalChunks && (
                          ` (${item.uploadedChunks}/${item.totalChunks} chunks)`
                        )}
                      </span>
                      <span className="text-xs text-gray-500 dark:text-gray-400">
                        {Math.round(item.progress)}%
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-1.5">
                      <div
                        className={`h-1.5 rounded-full transition-all duration-300 ${
                          item.status === 'paused' ? 'bg-yellow-500' : 'bg-blue-600'
                        }`}
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Completed Status */}
                {item.status === 'completed' && (
                  <div className="mt-3">
                    <div className="flex items-center text-green-600">
                      <div className="w-full bg-green-100 dark:bg-green-900/30 rounded-full h-1.5">
                        <div className="bg-green-600 h-1.5 rounded-full" style={{ width: '100%' }} />
                      </div>
                      <span className="ml-2 text-xs font-medium">Completed</span>
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* File Preview Modal */}
      {showPreview && selectedFile && (
        <FilePreview
          file={selectedFile}
          onClose={() => {
            setShowPreview(false);
            setSelectedFile(null);
          }}
        />
      )}

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          onDrop(files);
          e.target.value = '';
        }}
        accept={allowedTypes.join(',')}
      />
    </div>
  );
};