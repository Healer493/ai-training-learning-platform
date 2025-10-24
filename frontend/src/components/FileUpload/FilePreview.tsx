import React, { useState, useEffect } from 'react';
import { X, Download, Share2, Info, File, Image, Video, Music, FileText } from 'lucide-react';
import { Dialog } from '@headlessui/react';

interface FilePreviewProps {
  file: {
    file: File;
    fileId?: number;
    fileInfo?: any;
  };
  onClose: () => void;
}

export const FilePreview: React.FC<FilePreviewProps> = ({ file, onClose }) => {
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    generatePreview();
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [file]);

  const generatePreview = async () => {
    setIsLoading(true);
    setError('');

    try {
      const fileType = file.file.type;
      let url = '';

      if (fileType.startsWith('image/')) {
        url = URL.createObjectURL(file.file);
      } else if (fileType.startsWith('video/')) {
        url = URL.createObjectURL(file.file);
      } else if (fileType.startsWith('audio/')) {
        url = URL.createObjectURL(file.file);
      } else if (fileType === 'application/pdf') {
        // For PDF, we could generate a thumbnail using the backend API
        if (file.fileId) {
          url = `/api/files/${file.fileId}/preview`;
        } else {
          // Fallback for local files - would need a PDF rendering library
          url = '';
        }
      } else if (fileType.startsWith('text/')) {
        url = URL.createObjectURL(file.file);
      }

      setPreviewUrl(url);
      setIsLoading(false);

    } catch (err) {
      setError('Failed to generate preview');
      setIsLoading(false);
    }
  };

  const getFileIcon = () => {
    const fileType = file.file.type;

    if (fileType.startsWith('image/')) return <Image className="h-12 w-12" />;
    if (fileType.startsWith('video/')) return <Video className="h-12 w-12" />;
    if (fileType.startsWith('audio/')) return <Music className="h-12 w-12" />;
    if (fileType.includes('pdf') || fileType.startsWith('text/')) return <FileText className="h-12 w-12" />;
    return <File className="h-12 w-12" />;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const renderPreview = () => {
    const fileType = file.file.type;

    if (isLoading) {
      return (
        <div className="flex items-center justify-center h-96 bg-gray-50 dark:bg-gray-800 rounded-lg">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <p className="text-sm text-gray-500 dark:text-gray-400">Loading preview...</p>
          </div>
        </div>
      );
    }

    if (error) {
      return (
        <div className="flex items-center justify-center h-96 bg-gray-50 dark:bg-gray-800 rounded-lg">
          <div className="text-center text-gray-500 dark:text-gray-400">
            {getFileIcon()}
            <p className="mt-2 text-sm">{error}</p>
          </div>
        </div>
      );
    }

    if (!previewUrl) {
      return (
        <div className="flex items-center justify-center h-96 bg-gray-50 dark:bg-gray-800 rounded-lg">
          <div className="text-center text-gray-500 dark:text-gray-400">
            {getFileIcon()}
            <p className="mt-2 text-sm">Preview not available</p>
          </div>
        </div>
      );
    }

    // Image preview
    if (fileType.startsWith('image/')) {
      return (
        <div className="flex items-center justify-center h-96 bg-gray-50 dark:bg-gray-800 rounded-lg overflow-hidden">
          <img
            src={previewUrl}
            alt={file.file.name}
            className="max-w-full max-h-full object-contain"
          />
        </div>
      );
    }

    // Video preview
    if (fileType.startsWith('video/')) {
      return (
        <div className="flex items-center justify-center h-96 bg-gray-50 dark:bg-gray-800 rounded-lg">
          <video
            src={previewUrl}
            controls
            className="max-w-full max-h-full"
          >
            Your browser does not support video playback.
          </video>
        </div>
      );
    }

    // Audio preview
    if (fileType.startsWith('audio/')) {
      return (
        <div className="flex items-center justify-center h-96 bg-gray-50 dark:bg-gray-800 rounded-lg">
          <div className="text-center">
            {getFileIcon()}
            <audio
              src={previewUrl}
              controls
              className="mt-4 w-full max-w-md"
            >
              Your browser does not support audio playback.
            </audio>
          </div>
        </div>
      );
    }

    // PDF preview
    if (fileType === 'application/pdf') {
      return (
        <div className="flex items-center justify-center h-96 bg-gray-50 dark:bg-gray-800 rounded-lg">
          <iframe
            src={previewUrl}
            className="w-full h-full rounded-lg"
            title={file.file.name}
          >
            <p className="text-sm text-gray-500 dark:text-gray-400">
              PDF preview requires an iframe-enabled browser
            </p>
          </iframe>
        </div>
      );
    }

    // Text preview
    if (fileType.startsWith('text/')) {
      return (
        <div className="h-96 bg-gray-50 dark:bg-gray-800 rounded-lg overflow-hidden">
          <iframe
            src={previewUrl}
            className="w-full h-full"
            title={file.file.name}
          />
        </div>
      );
    }

    // Default file icon
    return (
      <div className="flex items-center justify-center h-96 bg-gray-50 dark:bg-gray-800 rounded-lg">
        <div className="text-center text-gray-500 dark:text-gray-400">
          {getFileIcon()}
          <p className="mt-2 text-sm">Preview not available for this file type</p>
        </div>
      </div>
    );
  };

  return (
    <Dialog
      open={true}
      onClose={onClose}
      className="fixed inset-0 z-50 overflow-y-auto"
    >
      <div className="flex items-center justify-center min-h-screen px-4">
        <Dialog.Overlay className="fixed inset-0 bg-black bg-opacity-25" />

        <div className="relative bg-white dark:bg-gray-900 rounded-lg max-w-4xl w-full max-h-[90vh] flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
            <div className="flex items-center space-x-3">
              {getFileIcon()}
              <div className="flex-1 min-w-0">
                <Dialog.Title className="text-lg font-medium text-gray-900 dark:text-gray-100 truncate">
                  {file.file.name}
                </Dialog.Title>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  {formatFileSize(file.file.size)} • {file.file.type}
                </p>
              </div>
            </div>

            <div className="flex items-center space-x-2">
              {/* Action buttons */}
              {file.fileId && (
                <>
                  <button
                    onClick={() => window.open(`/api/files/${file.fileId}`, '_blank')}
                    className="p-2 text-gray-600 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300 transition-colors rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"
                    title="Download"
                  >
                    <Download className="h-5 w-5" />
                  </button>

                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(window.location.origin + `/api/files/${file.fileId}`);
                      // Show toast notification
                      alert('File link copied to clipboard');
                    }}
                    className="p-2 text-gray-600 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300 transition-colors rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"
                    title="Copy Link"
                  >
                    <Share2 className="h-5 w-5" />
                  </button>
                </>
              )}

              <button
                onClick={onClose}
                className="p-2 text-gray-600 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-300 transition-colors rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800"
                title="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Preview Content */}
          <div className="flex-1 p-6 overflow-hidden">
            {renderPreview()}
          </div>

          {/* Footer with file info */}
          <div className="p-6 border-t border-gray-200 dark:border-gray-700">
            <div className="flex items-center space-x-2 text-sm text-gray-500 dark:text-gray-400">
              <Info className="h-4 w-4" />
              <span>
                Last modified: {new Date(file.file.lastModified).toLocaleDateString()} •
                Type: {file.file.type}
              </span>
            </div>
          </div>
        </div>
      </div>
    </Dialog>
  );
};