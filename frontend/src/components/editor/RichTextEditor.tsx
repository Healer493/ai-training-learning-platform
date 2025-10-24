import React, { useCallback, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Upload, Link, Image as ImageIcon, Code, Bold, Italic, Underline } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

const ReactQuill = dynamic(() => import('react-quill'), {
  ssr: false,
  loading: () => <div className="h-64 bg-gray-50 animate-pulse rounded-lg" />,
});

import 'react-quill/dist/quill.snow.css';

interface RichTextEditorProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  label?: string;
  description?: string;
  error?: string;
  className?: string;
  toolbarId?: string;
  onImageUpload?: (file: File) => Promise<string>;
  onFileUpload?: (file: File) => Promise<string>;
}

export const RichTextEditor: React.FC<RichTextEditorProps> = ({
  value,
  onChange,
  placeholder = '请输入内容...',
  label,
  description,
  error,
  className,
  toolbarId = 'editor-toolbar',
  onImageUpload,
  onFileUpload,
}) => {
  const quillRef = useRef<any>(null);
  const [isUploading, setIsUploading] = useState(false);

  const handleImageUpload = useCallback(async () => {
    if (!onImageUpload) return;

    const input = document.createElement('input');
    input.setAttribute('type', 'file');
    input.setAttribute('accept', 'image/*');
    input.click();

    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;

      setIsUploading(true);
      try {
        const url = await onImageUpload(file);
        const quill = quillRef.current?.getEditor();
        if (quill) {
          const range = quill.getSelection();
          quill.insertEmbed(range?.index || 0, 'image', url);
        }
      } catch (error) {
        console.error('Image upload failed:', error);
      } finally {
        setIsUploading(false);
      }
    };
  }, [onImageUpload]);

  const handleFileUpload = useCallback(async () => {
    if (!onFileUpload) return;

    const input = document.createElement('input');
    input.setAttribute('type', 'file');
    input.setAttribute('accept', '.pdf,.doc,.docx,.txt,.xls,.xlsx,.ppt,.pptx');
    input.click();

    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;

      setIsUploading(true);
      try {
        const url = await onFileUpload(file);
        const quill = quillRef.current?.getEditor();
        if (quill) {
          const range = quill.getSelection();
          const link = `<a href="${url}" target="_blank" rel="noopener noreferrer">
            📎 ${file.name}
          </a>`;
          quill.clipboard.dangerouslyPasteHTML(range?.index || 0, link);
        }
      } catch (error) {
        console.error('File upload failed:', error);
      } finally {
        setIsUploading(false);
      }
    };
  }, [onFileUpload]);

  const modules = {
    toolbar: {
      container: `#${toolbarId}`,
      handlers: {
        image: handleImageUpload,
        link: () => {
          const url = prompt('请输入链接地址:');
          if (url) {
            const quill = quillRef.current?.getEditor();
            if (quill) {
              const range = quill.getSelection();
              quill.format('link', url);
            }
          }
        },
        code: () => {
          const quill = quillRef.current?.getEditor();
          if (quill) {
            const range = quill.getSelection();
            const text = quill.getText(range?.index || 0, range?.length || 0) || '代码';
            quill.insertText(range?.index || 0, text, 'code-block');
          }
        },
      },
    },
  };

  const formats = [
    'header', 'bold', 'italic', 'underline', 'strike', 'blockquote',
    'list', 'bullet', 'indent',
    'link', 'image', 'code-block',
    'align', 'color', 'background',
    'clean'
  ];

  return (
    <div className={cn("space-y-2", className)}>
      {label && (
        <label className="block text-sm font-medium text-gray-700">
          {label}
        </label>
      )}

      <div className={cn(
        "border border-gray-300 rounded-lg overflow-hidden",
        error && "border-red-300 focus-within:ring-red-500 focus-within:border-red-500",
        "focus-within:ring-blue-500 focus-within:border-blue-500"
      )}>
        {/* 自定义工具栏 */}
        <div
          id={toolbarId}
          className="border-b border-gray-200 bg-gray-50 p-2 flex flex-wrap gap-1"
        >
          <div className="flex items-center gap-1 border-r border-gray-300 pr-1">
            <select className="px-2 py-1 text-sm border border-gray-300 rounded">
              <option value="normal">正文</option>
              <option value="h1">标题 1</option>
              <option value="h2">标题 2</option>
              <option value="h3">标题 3</option>
            </select>
          </div>

          <div className="flex items-center gap-1 border-r border-gray-300 pr-1">
            <button
              type="button"
              className="p-2 hover:bg-gray-200 rounded"
              title="加粗"
              onClick={() => {
                const quill = quillRef.current?.getEditor();
                quill?.format('bold', !quill.getFormat().bold);
              }}
            >
              <Bold className="w-4 h-4" />
            </button>
            <button
              type="button"
              className="p-2 hover:bg-gray-200 rounded"
              title="斜体"
              onClick={() => {
                const quill = quillRef.current?.getEditor();
                quill?.format('italic', !quill.getFormat().italic);
              }}
            >
              <Italic className="w-4 h-4" />
            </button>
            <button
              type="button"
              className="p-2 hover:bg-gray-200 rounded"
              title="下划线"
              onClick={() => {
                const quill = quillRef.current?.getEditor();
                quill?.format('underline', !quill.getFormat().underline);
              }}
            >
              <Underline className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1 border-r border-gray-300 pr-1">
            <button
              type="button"
              className="p-2 hover:bg-gray-200 rounded"
              title="无序列表"
              onClick={() => {
                const quill = quillRef.current?.getEditor();
                quill?.format('list', quill.getFormat().list === 'ordered' ? false : 'bullet');
              }}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            <button
              type="button"
              className="p-2 hover:bg-gray-200 rounded"
              title="有序列表"
              onClick={() => {
                const quill = quillRef.current?.getEditor();
                quill?.format('list', quill.getFormat().list === 'bullet' ? false : 'ordered');
              }}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14" />
              </svg>
            </button>
          </div>

          <div className="flex items-center gap-1 border-r border-gray-300 pr-1">
            <button
              type="button"
              className="p-2 hover:bg-gray-200 rounded"
              title="链接"
              onClick={() => {
                const url = prompt('请输入链接地址:');
                if (url) {
                  const quill = quillRef.current?.getEditor();
                  if (quill) {
                    const range = quill.getSelection();
                    quill.format('link', url);
                  }
                }
              }}
            >
              <Link className="w-4 h-4" />
            </button>
            <button
              type="button"
              className={cn(
                "p-2 hover:bg-gray-200 rounded",
                isUploading && "opacity-50 cursor-not-allowed"
              )}
              title="插入图片"
              onClick={handleImageUpload}
              disabled={isUploading}
            >
              {isUploading ? (
                <div className="w-4 h-4 animate-spin border-2 border-blue-600 border-t-transparent rounded-full" />
              ) : (
                <ImageIcon className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              className={cn(
                "p-2 hover:bg-gray-200 rounded",
                isUploading && "opacity-50 cursor-not-allowed"
              )}
              title="插入文件"
              onClick={handleFileUpload}
              disabled={isUploading}
            >
              {isUploading ? (
                <div className="w-4 h-4 animate-spin border-2 border-blue-600 border-t-transparent rounded-full" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              className="p-2 hover:bg-gray-200 rounded"
              title="代码块"
              onClick={() => {
                const quill = quillRef.current?.getEditor();
                if (quill) {
                  const range = quill.getSelection();
                  const text = quill.getText(range?.index || 0, range?.length || 0) || '代码';
                  quill.insertText(range?.index || 0, text, 'code-block');
                }
              }}
            >
              <Code className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 编辑器容器 */}
        <div className="min-h-[200px]">
          <ReactQuill
            ref={quillRef}
            theme="snow"
            value={value}
            onChange={onChange}
            placeholder={placeholder}
            modules={modules}
            formats={formats}
            style={{ minHeight: '200px' }}
          />
        </div>
      </div>

      {description && (
        <p className="text-sm text-gray-500">{description}</p>
      )}

      {error && (
        <p className="text-sm text-red-600">{error}</p>
      )}
    </div>
  );
};