import axios from 'axios';

export interface InitializeUploadRequest {
  fileName: string;
  fileSize: number;
  mimeType: string;
  organizationId?: number;
  accessLevel?: 'private' | 'organization' | 'course' | 'public';
  metadata?: Record<string, any>;
}

export interface InitializeUploadResponse {
  taskId: string;
  uploadUrl: string;
  chunkSize: number;
  totalChunks: number;
}

export interface ChunkUploadRequest {
  taskId: string;
  chunkIndex: number;
  chunkData: Blob;
  chunkHash?: string;
}

export interface CompleteUploadRequest {
  taskId: string;
  processVideo?: boolean;
  videoOptions?: {
    generateThumbnail?: boolean;
    generatePreview?: boolean;
    compress?: boolean;
    resolution?: string;
    quality?: number;
  };
}

export interface CompleteUploadResponse {
  fileId: number;
  fileUrl: string;
  validation?: any;
  videoProcessing?: any;
  cloudStorage?: any;
}

export interface UploadProgress {
  taskId: string;
  progress: number;
  status: string;
  uploadedChunks: number;
  totalChunks: number;
  bytesUploaded: number;
  totalBytes: number;
  speed: number;
  estimatedTimeRemaining: number;
}

export interface FileInfo {
  id: number;
  taskId: string;
  originalFileName: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  mimeType: string;
  status: string;
  accessLevel: string;
  createdAt: string;
  updatedAt: string;
  metadata: Record<string, any>;
}

export interface FileSearchOptions {
  query?: string;
  fileType?: string;
  tags?: string[];
  dateFrom?: string;
  dateTo?: string;
  sizeMin?: number;
  sizeMax?: number;
  status?: string;
  sortBy?: 'name' | 'size' | 'date' | 'type';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface FileSearchResult {
  files: FileInfo[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

class FileUploadService {
  private readonly baseUrl = '/api/files';

  /**
   * Initialize file upload
   */
  async initializeUpload(request: InitializeUploadRequest): Promise<InitializeUploadResponse> {
    const response = await axios.post(`${this.baseUrl}/upload/initialize`, request);
    return response.data.data;
  }

  /**
   * Upload a single chunk
   */
  async uploadChunk(taskId: string, chunkIndex: number, chunkData: Blob, chunkHash?: string): Promise<void> {
    const formData = new FormData();
    formData.append('chunk', chunkData);
    formData.append('chunkIndex', chunkIndex.toString());
    if (chunkHash) {
      formData.append('chunkHash', chunkHash);
    }

    await axios.post(`${this.baseUrl}/upload/${taskId}/chunk`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  }

  /**
   * Complete file upload
   */
  async completeUpload(taskId: string, options: CompleteUploadRequest = {}): Promise<CompleteUploadResponse> {
    const response = await axios.post(`${this.baseUrl}/upload/${taskId}/complete`, options);
    return response.data.data;
  }

  /**
   * Get upload progress
   */
  async getUploadProgress(taskId: string): Promise<UploadProgress> {
    const response = await axios.get(`${this.baseUrl}/upload/${taskId}/progress`);
    return response.data.data;
  }

  /**
   * Resume upload
   */
  async resumeUpload(taskId: string): Promise<{ uploadedChunks: number[] }> {
    const response = await axios.post(`${this.baseUrl}/upload/${taskId}/resume`);
    return response.data.data;
  }

  /**
   * Pause upload
   */
  async pauseUpload(taskId: string): Promise<void> {
    await axios.post(`${this.baseUrl}/upload/${taskId}/pause`);
  }

  /**
   * Cancel upload
   */
  async cancelUpload(taskId: string): Promise<void> {
    await axios.delete(`${this.baseUrl}/upload/${taskId}`);
  }

  /**
   * Get uploaded chunks
   */
  async getUploadedChunks(taskId: string): Promise<number[]> {
    const response = await axios.get(`${this.baseUrl}/upload/${taskId}/chunks`);
    return response.data.data.chunks;
  }

  /**
   * Upload file directly (for small files)
   */
  async uploadDirectly(
    file: File,
    options: {
      accessLevel?: 'private' | 'organization' | 'course' | 'public';
      organizationId?: number;
      metadata?: Record<string, any>;
    } = {}
  ): Promise<{ fileId: number; fileUrl: string }> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('accessLevel', options.accessLevel || 'private');
    if (options.organizationId) {
      formData.append('organizationId', options.organizationId.toString());
    }
    if (options.metadata) {
      formData.append('metadata', JSON.stringify(options.metadata));
    }

    const response = await axios.post(`${this.baseUrl}/upload/direct`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    return response.data.data;
  }

  /**
   * Upload file in chunks
   */
  async uploadChunks(file: File, taskId: string): Promise<void> {
    const progressResponse = await this.getUploadProgress(taskId);
    const uploadedChunks = await this.getUploadedChunks(taskId);

    const chunkSize = progressResponse.totalBytes / progressResponse.totalChunks;
    const totalChunks = Math.ceil(file.size / chunkSize);

    for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
      // Skip if chunk is already uploaded
      if (uploadedChunks.includes(chunkIndex)) {
        continue;
      }

      const start = chunkIndex * chunkSize;
      const end = Math.min(start + chunkSize, file.size);
      const chunkData = file.slice(start, end);

      // Calculate chunk hash (optional but recommended)
      const chunkBuffer = await chunkData.arrayBuffer();
      const chunkHash = await this.calculateHash(new Uint8Array(chunkBuffer));

      await this.uploadChunk(taskId, chunkIndex, chunkData, chunkHash);

      // Add small delay to avoid overwhelming the server
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }

  /**
   * Calculate SHA-256 hash
   */
  private async calculateHash(data: Uint8Array): Promise<string> {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    return hashHex;
  }

  /**
   * Get file preview
   */
  async getFilePreview(fileId: number, options: {
    width?: number;
    height?: number;
    quality?: number;
    format?: 'jpeg' | 'png' | 'webp';
    page?: number;
    time?: number;
  } = {}): Promise<Blob> {
    const params = new URLSearchParams();
    if (options.width) params.append('width', options.width.toString());
    if (options.height) params.append('height', options.height.toString());
    if (options.quality) params.append('quality', options.quality.toString());
    if (options.format) params.append('format', options.format);
    if (options.page) params.append('page', options.page.toString());
    if (options.time) params.append('time', options.time.toString());

    const response = await axios.get(`${this.baseUrl}/${fileId}/preview?${params}`, {
      responseType: 'blob',
    });

    return response.data;
  }

  /**
   * Get file preview info
   */
  async getPreviewInfo(fileId: number): Promise<any> {
    const response = await axios.get(`${this.baseUrl}/${fileId}/preview/info`);
    return response.data.data;
  }

  /**
   * Get file download URL
   */
  getFileDownloadUrl(fileId: number): string {
    return `${this.baseUrl}/${fileId}`;
  }

  /**
   * Get file stream URL
   */
  getFileStreamUrl(fileId: number): string {
    return `${this.baseUrl}/${fileId}/stream`;
  }

  /**
   * List user files
   */
  async listFiles(options: {
    page?: number;
    limit?: number;
    fileType?: string;
    status?: string;
    search?: string;
  } = {}): Promise<FileSearchResult> {
    const params = new URLSearchParams();
    if (options.page) params.append('page', options.page.toString());
    if (options.limit) params.append('limit', options.limit.toString());
    if (options.fileType) params.append('fileType', options.fileType);
    if (options.status) params.append('status', options.status);
    if (options.search) params.append('search', options.search);

    const response = await axios.get(`${this.baseUrl}?${params}`);
    return response.data.data;
  }

  /**
   * Search files
   */
  async searchFiles(options: FileSearchOptions): Promise<FileSearchResult> {
    const params = new URLSearchParams();
    if (options.query) params.append('query', options.query);
    if (options.fileType) params.append('fileType', options.fileType);
    if (options.tags?.length) params.append('tags', options.tags.join(','));
    if (options.dateFrom) params.append('dateFrom', options.dateFrom);
    if (options.dateTo) params.append('dateTo', options.dateTo);
    if (options.sizeMin) params.append('sizeMin', options.sizeMin.toString());
    if (options.sizeMax) params.append('sizeMax', options.sizeMax.toString());
    if (options.status) params.append('status', options.status);
    if (options.sortBy) params.append('sortBy', options.sortBy);
    if (options.sortOrder) params.append('sortOrder', options.sortOrder);
    if (options.page) params.append('page', options.page.toString());
    if (options.limit) params.append('limit', options.limit.toString());

    const response = await axios.get(`${this.baseUrl}/search?${params}`);
    return response.data.data;
  }

  /**
   * Get file details
   */
  async getFileDetails(fileId: number): Promise<FileInfo> {
    const response = await axios.get(`${this.baseUrl}/${fileId}/details`);
    return response.data.data;
  }

  /**
   * Update file metadata
   */
  async updateFileMetadata(fileId: number, metadata: {
    metadata?: Record<string, any>;
    tags?: string[];
    accessLevel?: 'private' | 'organization' | 'course' | 'public';
  }): Promise<FileInfo> {
    const response = await axios.put(`${this.baseUrl}/${fileId}/metadata`, metadata);
    return response.data.data;
  }

  /**
   * Delete file
   */
  async deleteFile(fileId: number): Promise<void> {
    await axios.delete(`${this.baseUrl}/${fileId}`);
  }

  /**
   * Create file version
   */
  async createFileVersion(fileId: number, options: {
    versionName?: string;
    versionDescription?: string;
    changeSummary?: string;
    metadata?: Record<string, any>;
    isDraft?: boolean;
  }): Promise<{ versionId: number; fileId: number }> {
    const response = await axios.post(`${this.baseUrl}/${fileId}/versions`, options);
    return response.data.data;
  }

  /**
   * Get file versions
   */
  async getFileVersions(fileId: number): Promise<any[]> {
    const response = await axios.get(`${this.baseUrl}/${fileId}/versions`);
    return response.data.data.versions;
  }

  /**
   * Restore file version
   */
  async restoreFileVersion(fileId: number, versionId: number): Promise<{ versionId: number; fileId: number }> {
    const response = await axios.post(`${this.baseUrl}/${fileId}/versions/${versionId}/restore`);
    return response.data.data;
  }

  /**
   * Delete file version
   */
  async deleteFileVersion(fileId: number, versionId: number): Promise<void> {
    await axios.delete(`${this.baseUrl}/${fileId}/versions/${versionId}`);
  }

  /**
   * Copy file
   */
  async copyFile(fileId: number, options: {
    newFileName?: string;
    includeVersions?: boolean;
    targetOrganizationId?: number;
  }): Promise<{ fileId: number }> {
    const response = await axios.post(`${this.baseUrl}/${fileId}/copy`, options);
    return response.data.data;
  }

  /**
   * Move file
   */
  async moveFile(fileId: number, targetOrganizationId: number): Promise<{ fileId: number }> {
    const response = await axios.put(`${this.baseUrl}/${fileId}/move`, {
      targetOrganizationId
    });
    return response.data.data;
  }

  /**
   * Get file statistics
   */
  async getFileStatistics(options: {
    organizationId?: number;
    dateFrom?: string;
    dateTo?: string;
    includeUserStats?: boolean;
  } = {}): Promise<any> {
    const params = new URLSearchParams();
    if (options.organizationId) params.append('organizationId', options.organizationId.toString());
    if (options.dateFrom) params.append('dateFrom', options.dateFrom);
    if (options.dateTo) params.append('dateTo', options.dateTo);
    if (options.includeUserStats !== undefined) params.append('includeUserStats', options.includeUserStats.toString());

    const response = await axios.get(`${this.baseUrl}/statistics?${params}`);
    return response.data.data;
  }
}

export const fileUploadService = new FileUploadService();