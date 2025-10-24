import React, { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import {
  Upload,
  X,
  File,
  Image as ImageIcon,
  Video,
  Music,
  FileText,
  Download,
  Trash2,
  AlertCircle,
  CheckCircle
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';
import toast from 'react-hot-toast';

export interface FileUploadItem {
  id: string;
  name: string;
  size: number;
  type: string;
  url?: string;
  status: 'pending' | 'uploading' | 'success' | 'error';
  progress?: number;
  error?: string;
}

interface FileUploadProps {
  value?: FileUploadItem[];
  onChange?: (files: FileUploadItem[]) => void;
  accept?: string;
  maxSize?: number;
  maxFiles?: number;
  multiple?: boolean;
  disabled?: boolean;
  showPreview?: boolean;
  className?: string;
  onUpload?: (files: File[]) => Promise<FileUploadItem[]>;
  onDelete?: (fileId: string) => Promise<void>;
}

export const FileUpload: React.FC<FileUploadProps> = ({
  value = [],
  onChange,
  accept,
  maxSize = 10 * 1024 * 1024, // 10MB
  maxFiles = 10,
  multiple = true,
  disabled = false,
  showPreview = true,
  className,
  onUpload,
  onDelete,
}) => {
  const [isDragOver, setIsDragOver] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState<Set<string>>(new Set());

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const getFileIcon = (fileType: string) => {
    if (fileType.startsWith('image/')) {
      return <ImageIcon className="w-8 h-8 text-green-500" />;
    }
    if (fileType.startsWith('video/')) {
      return <Video className="w-8 h-8 text-blue-500" />;
    }
    if (fileType.startsWith('audio/')) {
      return <Music className="w-8 h-8 text-purple-500" />;
    }
    if (fileType.includes('pdf') || fileType.includes('document') || fileType.includes('text')) {
      return <FileText className="w-8 h-8 text-red-500" />;
    }
    return <File className="w-8 h-8 text-gray-500" />;
  };

  const handleFileSelect = useCallback(async (acceptedFiles: File[]) => {
    if (disabled) return;

    const validFiles = acceptedFiles.filter(file => {
      if (file.size > maxSize) {
        toast.error(`文件 ${file.name} 超过大小限制 (${formatFileSize(maxSize)})`);
        return false;
      }
      return true;
    });

    if (validFiles.length === 0) return;

    if (!multiple && value.length > 0) {
      toast.error('只能上传一个文件');
      return;
    }

    if (value.length + validFiles.length > maxFiles) {
      toast.error(`最多只能上传 ${maxFiles} 个文件`);
      return;
    }

    const newFiles: FileUploadItem[] = validFiles.map(file => ({
      id: Math.random().toString(36).substr(2, 9),
      name: file.name,
      size: file.size,
      type: file.type,
      status: 'pending',
    }));

    const updatedFiles = [...value, ...newFiles];
    onChange?.(updatedFiles);

    // 开始上传
    if (onUpload) {
      const fileIds = newFiles.map(f => f.id);
      setUploadingFiles(prev => new Set([...prev, ...fileIds]));

      try {
        const uploadedFiles = await onUpload(validFiles);

        const finalFiles = updatedFiles.map(file => {
          const uploaded = uploadedFiles.find((uf, index) =>
            validFiles[index].name === uf.name
          );
          return uploaded || { ...file, status: 'error' as const, error: '上传失败' };
        });

        onChange?.(finalFiles);
      } catch (error) {
        const errorFiles = updatedFiles.map(file => ({
          ...file,
          status: 'error' as const,
          error: error instanceof Error ? error.message : '上传失败'
        }));
        onChange?.(errorFiles);
        toast.error('文件上传失败');
      } finally {
        setUploadingFiles(prev => {
          const newSet = new Set(prev);
          fileIds.forEach(id => newSet.delete(id));
          return newSet;
        });
      }
    }
  }, [disabled, multiple, value, maxFiles, maxSize, onChange, onUpload]);

  const handleDelete = useCallback(async (fileId: string) => {
    const file = value.find(f => f.id === fileId);
    if (!file) return;

    if (onDelete) {
      try {
        await onDelete(fileId);
      } catch (error) {
        toast.error('删除文件失败');
        return;
      }
    }

    const updatedFiles = value.filter(f => f.id !== fileId);
    onChange?.(updatedFiles);
  }, [value, onChange, onDelete]);

  const { getRootProps, getInputProps } = useDropzone({
    onDrop: handleFileSelect,
    onDragEnter: () => setIsDragOver(true),
    onDragLeave: () => setIsDragOver(false),
    accept,
    maxFiles: multiple ? maxFiles : 1,
    disabled,
  });

  return (
    <div className={cn("space-y-4", className)}>
      {/* 拖拽上传区域 */}
      <div
        {...getRootProps()}
        className={cn(
          "border-2 border-dashed rounded-lg p-6 text-center cursor-pointer transition-colors",
          isDragOver
            ? "border-blue-500 bg-blue-50"
            : "border-gray-300 hover:border-gray-400 bg-gray-50",
          disabled && "opacity-50 cursor-not-allowed"
        )}
      >
        <input {...getInputProps()} />

        <div className="space-y-4">
          <Upload className="w-12 h-12 text-gray-400 mx-auto" />

          <div>
            <p className="text-gray-600">
              拖拽文件到此处，或者 <span className="text-blue-600 font-medium">点击选择文件</span>
            </p>
            <p className="text-sm text-gray-500 mt-1">
              {multiple ? `最多上传 ${maxFiles} 个文件` : '上传单个文件'}，
              单个文件不超过 {formatFileSize(maxSize)}
            </p>
            {accept && (
              <p className="text-xs text-gray-400 mt-1">
                支持格式: {accept.split(',').join(', ')}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* 文件列表 */}
      {value.length > 0 && (
        <div className="space-y-2">
          {value.map((file) => (
            <div
              key={file.id}
              className={cn(
                "flex items-center gap-3 p-3 bg-white border rounded-lg",
                file.status === 'error' && "border-red-200 bg-red-50",
                file.status === 'success' && "border-green-200 bg-green-50"
              )}
            >
              {/* 文件图标 */}
              <div className="flex-shrink-0">
                {getFileIcon(file.type)}
              </div>

              {/* 文件信息 */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-gray-900 truncate">
                    {file.name}
                  </p>

                  {/* 状态图标 */}
                  {file.status === 'uploading' && (
                    <div className="w-4 h-4 animate-spin border-2 border-blue-600 border-t-transparent rounded-full" />
                  )}
                  {file.status === 'success' && (
                    <CheckCircle className="w-4 h-4 text-green-500" />
                  )}
                  {file.status === 'error' && (
                    <AlertCircle className="w-4 h-4 text-red-500" />
                  )}
                </div>

                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs text-gray-500">
                    {formatFileSize(file.size)}
                  </span>

                  {file.status === 'uploading' && file.progress !== undefined && (
                    <div className="flex items-center gap-2 flex-1">
                      <div className="flex-1 bg-gray-200 rounded-full h-1.5">
                        <div
                          className="bg-blue-600 h-1.5 rounded-full transition-all"
                          style={{ width: `${file.progress}%` }}
                        />
                      </div>
                      <span className="text-xs text-gray-500">{file.progress}%</span>
                    </div>
                  )}

                  {file.status === 'error' && file.error && (
                    <span className="text-xs text-red-600">{file.error}</span>
                  )}

                  {file.status === 'success' && file.url && (
                    <Button
                      variant="ghost"
                      size="sm"
                      asChild
                      className="h-auto p-0 text-blue-600 hover:text-blue-700"
                    >
                      <a href={file.url} target="_blank" rel="noopener noreferrer">
                        <Download className="w-3 h-3 mr-1" />
                        下载
                      </a>
                    </Button>
                  )}
                </div>
              </div>

              {/* 删除按钮 */}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => handleDelete(file.id)}
                disabled={uploadingFiles.has(file.id)}
                className="text-red-500 hover:text-red-700"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          ))}
        </div>
      )}

      {/* 上传进度 */}
      {uploadingFiles.size > 0 && (
        <div className="text-sm text-blue-600">
          正在上传 {uploadingFiles.size} 个文件...
        </div>
      )}
    </div>
  );
};