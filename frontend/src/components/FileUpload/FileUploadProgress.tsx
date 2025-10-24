import React from 'react';
import { Pause, Play, X, RotateCcw } from 'lucide-react';

interface FileUploadProgressProps {
  fileName: string;
  fileSize: number;
  progress: number;
  status: 'uploading' | 'paused' | 'completed' | 'failed' | 'cancelled';
  speed?: number;
  estimatedTimeRemaining?: number;
  uploadedChunks?: number;
  totalChunks?: number;
  error?: string;
  onPause?: () => void;
  onResume?: () => void;
  onCancel?: () => void;
  onRetry?: () => void;
}

export const FileUploadProgress: React.FC<FileUploadProgressProps> = ({
  fileName,
  fileSize,
  progress,
  status,
  speed,
  estimatedTimeRemaining,
  uploadedChunks,
  totalChunks,
  error,
  onPause,
  onResume,
  onCancel,
  onRetry
}) => {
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

  const formatSpeed = (bytesPerSecond: number) => {
    return formatFileSize(bytesPerSecond) + '/s';
  };

  return (
    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-4">
      <div className="flex items-center space-x-3">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">
            {fileName}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {formatFileSize(fileSize)}
          </p>

          {/* Status-specific information */}
          {status === 'uploading' && speed && (
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {formatSpeed(speed)} • {formatTime(estimatedTimeRemaining || 0)} remaining
              {uploadedChunks && totalChunks && (
                ` • ${uploadedChunks}/${totalChunks} chunks`
              )}
            </p>
          )}

          {status === 'paused' && (
            <p className="text-xs text-yellow-600 dark:text-yellow-400 mt-1">
              Paused
              {uploadedChunks && totalChunks && (
                ` • ${uploadedChunks}/${totalChunks} chunks uploaded`
              )}
            </p>
          )}

          {status === 'completed' && (
            <p className="text-xs text-green-600 dark:text-green-400 mt-1">
              Upload completed successfully
            </p>
          )}

          {status === 'failed' && error && (
            <p className="text-xs text-red-600 dark:text-red-400 mt-1">
              {error}
            </p>
          )}

          {status === 'cancelled' && (
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              Upload cancelled
            </p>
          )}
        </div>

        {/* Action buttons */}
        <div className="flex items-center space-x-2">
          {status === 'uploading' && onPause && (
            <button
              onClick={onPause}
              className="p-2 text-yellow-600 hover:text-yellow-700 transition-colors rounded-full hover:bg-yellow-50 dark:hover:bg-yellow-900/20"
              title="Pause"
            >
              <Pause className="h-4 w-4" />
            </button>
          )}

          {status === 'paused' && onResume && (
            <button
              onClick={onResume}
              className="p-2 text-green-600 hover:text-green-700 transition-colors rounded-full hover:bg-green-50 dark:hover:bg-green-900/20"
              title="Resume"
            >
              <Play className="h-4 w-4" />
            </button>
          )}

          {status === 'uploading' && onCancel && (
            <button
              onClick={onCancel}
              className="p-2 text-red-600 hover:text-red-700 transition-colors rounded-full hover:bg-red-50 dark:hover:bg-red-900/20"
              title="Cancel"
            >
              <X className="h-4 w-4" />
            </button>
          )}

          {status === 'failed' && onRetry && (
            <button
              onClick={onRetry}
              className="p-2 text-blue-600 hover:text-blue-700 transition-colors rounded-full hover:bg-blue-50 dark:hover:bg-blue-900/20"
              title="Retry"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Progress bar */}
      {(status === 'uploading' || status === 'paused') && (
        <div className="mt-3">
          <div className="flex items-center justify-between mb-1">
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {status === 'paused' ? 'Paused' : 'Uploading...'}
            </span>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {Math.round(progress)}%
            </span>
          </div>
          <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
            <div
              className={`h-2 rounded-full transition-all duration-300 ${
                status === 'paused' ? 'bg-yellow-500' : 'bg-blue-600'
              }`}
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      )}

      {/* Completed progress bar */}
      {status === 'completed' && (
        <div className="mt-3">
          <div className="flex items-center text-green-600">
            <div className="w-full bg-green-100 dark:bg-green-900/30 rounded-full h-2">
              <div className="bg-green-600 h-2 rounded-full" style={{ width: '100%' }} />
            </div>
            <span className="ml-2 text-xs font-medium">Completed</span>
          </div>
        </div>
      )}
    </div>
  );
};