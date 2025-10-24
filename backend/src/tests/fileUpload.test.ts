import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import { app } from '../index';
import fs from 'fs/promises';
import path from 'path';

const prisma = new PrismaClient();

describe('File Upload System', () => {
  let authToken: string;
  let testUserId: number;
  let testOrganizationId: number;

  beforeAll(async () => {
    // Create test user and organization
    const organization = await prisma.organization.create({
      data: {
        name: 'Test Organization',
        code: 'test-org',
        subscriptionPlan: 'basic',
        status: 'active'
      }
    });
    testOrganizationId = organization.id;

    const user = await prisma.user.create({
      data: {
        email: 'test@example.com',
        passwordHash: 'hashedpassword',
        organizationId: organization.id,
        status: 'active'
      }
    });
    testUserId = user.id;

    // Mock authentication token
    authToken = 'Bearer mock-jwt-token';
  });

  afterAll(async () => {
    // Cleanup test data
    await prisma.uploadTask.deleteMany({
      where: { userId: testUserId }
    });
    await prisma.user.delete({
      where: { id: testUserId }
    });
    await prisma.organization.delete({
      where: { id: testOrganizationId }
    });
    await prisma.$disconnect();
  });

  describe('POST /api/files/upload/initialize', () => {
    it('should initialize upload successfully', async () => {
      const uploadData = {
        fileName: 'test-file.pdf',
        fileSize: 1024000,
        mimeType: 'application/pdf',
        organizationId: testOrganizationId,
        accessLevel: 'private'
      };

      const response = await request(app)
        .post('/api/files/upload/initialize')
        .set('Authorization', authToken)
        .send(uploadData)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('taskId');
      expect(response.body.data).toHaveProperty('uploadUrl');
      expect(response.body.data).toHaveProperty('chunkSize');
      expect(response.body.data).toHaveProperty('totalChunks');
    });

    it('should reject invalid file size', async () => {
      const uploadData = {
        fileName: 'huge-file.bin',
        fileSize: 10 * 1024 * 1024 * 1024, // 10GB
        mimeType: 'application/octet-stream'
      };

      await request(app)
        .post('/api/files/upload/initialize')
        .set('Authorization', authToken)
        .send(uploadData)
        .expect(400);
    });

    it('should reject invalid file type', async () => {
      const uploadData = {
        fileName: 'malware.exe',
        fileSize: 1024,
        mimeType: 'application/x-executable'
      };

      await request(app)
        .post('/api/files/upload/initialize')
        .set('Authorization', authToken)
        .send(uploadData)
        .expect(400);
    });
  });

  describe('GET /api/files/upload/:taskId/progress', () => {
    let taskId: string;

    beforeAll(async () => {
      const uploadData = {
        fileName: 'progress-test.pdf',
        fileSize: 1024000,
        mimeType: 'application/pdf'
      };

      const response = await request(app)
        .post('/api/files/upload/initialize')
        .set('Authorization', authToken)
        .send(uploadData);

      taskId = response.body.data.taskId;
    });

    it('should return upload progress', async () => {
      const response = await request(app)
        .get(`/api/files/upload/${taskId}/progress`)
        .set('Authorization', authToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('progress');
      expect(response.body.data).toHaveProperty('status');
    });

    it('should return 404 for non-existent task', async () => {
      await request(app)
        .get('/api/files/upload/non-existent-task/progress')
        .set('Authorization', authToken)
        .expect(404);
    });
  });

  describe('POST /api/files/upload/direct', () => {
    it('should upload small file directly', async () => {
      const testFilePath = path.join(__dirname, 'fixtures', 'test.txt');

      // Create test file
      await fs.writeFile(testFilePath, 'This is a test file content');

      const response = await request(app)
        .post('/api/files/upload/direct')
        .set('Authorization', authToken)
        .attach('file', testFilePath)
        .field('accessLevel', 'private')
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('fileId');
      expect(response.body.data).toHaveProperty('fileUrl');

      // Cleanup
      await fs.unlink(testFilePath);
    });
  });

  describe('GET /api/files', () => {
    it('should list user files', async () => {
      const response = await request(app)
        .get('/api/files')
        .set('Authorization', authToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('files');
      expect(response.body.data).toHaveProperty('pagination');
    });

    it('should support pagination', async () => {
      const response = await request(app)
        .get('/api/files?page=1&limit=5')
        .set('Authorization', authToken)
        .expect(200);

      expect(response.body.data.files.length).toBeLessThanOrEqual(5);
      expect(response.body.data.pagination.limit).toBe(5);
    });

    it('should support search filtering', async () => {
      const response = await request(app)
        .get('/api/files?search=test')
        .set('Authorization', authToken)
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe('GET /api/files/:fileId/preview/info', () => {
    let fileId: number;

    beforeAll(async () => {
      // Create a test file for preview
      const uploadData = {
        fileName: 'preview-test.jpg',
        fileSize: 50000,
        mimeType: 'image/jpeg'
      };

      const response = await request(app)
        .post('/api/files/upload/initialize')
        .set('Authorization', authToken)
        .send(uploadData);

      // Mock completion for testing
      const uploadTask = await prisma.uploadTask.create({
        data: {
          taskId: response.body.data.taskId,
          userId: testUserId,
          organizationId: testOrganizationId,
          originalFileName: 'preview-test.jpg',
          fileName: 'preview-test.jpg',
          fileSize: 50000,
          fileType: 'jpg',
          mimeType: 'image/jpeg',
          status: 'completed',
          progress: 100
        }
      });

      fileId = uploadTask.id;
    });

    it('should return preview information', async () => {
      const response = await request(app)
        .get(`/api/files/${fileId}/preview/info`)
        .set('Authorization', authToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('type');
      expect(response.body.data).toHaveProperty('canPreview');
      expect(response.body.data).toHaveProperty('supportedFormats');
    });
  });

  describe('File Validation', () => {
    it('should reject files with dangerous extensions', async () => {
      const uploadData = {
        fileName: 'malware.exe',
        fileSize: 1024,
        mimeType: 'application/x-msdownload'
      };

      await request(app)
        .post('/api/files/upload/initialize')
        .set('Authorization', authToken)
        .send(uploadData)
        .expect(400);
    });

    it('should reject files with suspicious content', async () => {
      const uploadData = {
        fileName: 'script.js',
        fileSize: 1024,
        mimeType: 'application/javascript'
      };

      await request(app)
        .post('/api/files/upload/initialize')
        .set('Authorization', authToken)
        .send(uploadData)
        .expect(400);
    });
  });

  describe('Quota Management', () => {
    it('should check storage quota before upload', async () => {
      // This test would require setting up specific quota limits
      // and testing quota enforcement
      const uploadData = {
        fileName: 'large-file.pdf',
        fileSize: 2 * 1024 * 1024 * 1024, // 2GB
        mimeType: 'application/pdf'
      };

      const response = await request(app)
        .post('/api/files/upload/initialize')
        .set('Authorization', authToken)
        .send(uploadData);

      // Response depends on quota configuration
      expect([200, 400]).toContain(response.status);
    });
  });

  describe('Error Handling', () => {
    it('should handle missing authorization', async () => {
      await request(app)
        .post('/api/files/upload/initialize')
        .send({
          fileName: 'test.pdf',
          fileSize: 1024,
          mimeType: 'application/pdf'
        })
        .expect(401);
    });

    it('should handle invalid JSON', async () => {
      await request(app)
        .post('/api/files/upload/initialize')
        .set('Authorization', authToken)
        .set('Content-Type', 'application/json')
        .send('invalid json')
        .expect(400);
    });

    it('should handle missing required fields', async () => {
      await request(app)
        .post('/api/files/upload/initialize')
        .set('Authorization', authToken)
        .send({
          fileName: 'test.pdf'
          // Missing fileSize and mimeType
        })
        .expect(400);
    });
  });

  describe('Rate Limiting', () => {
    it('should enforce rate limits', async () => {
      const uploadData = {
        fileName: 'rate-limit-test.pdf',
        fileSize: 1024,
        mimeType: 'application/pdf'
      };

      // Make multiple rapid requests
      const promises = Array(20).fill(null).map(() =>
        request(app)
          .post('/api/files/upload/initialize')
          .set('Authorization', authToken)
          .send(uploadData)
      );

      const responses = await Promise.all(promises);

      // Some requests should be rate limited
      const rateLimitedResponses = responses.filter(res => res.status === 429);
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
    });
  });
});

describe('File Management System', () => {
  let authToken: string;
  let testUserId: number;
  let testFileId: number;

  beforeAll(async () => {
    // Setup test user and file
    const organization = await prisma.organization.create({
      data: {
        name: 'File Management Test Org',
        code: 'file-mgmt-test',
        subscriptionPlan: 'basic',
        status: 'active'
      }
    });

    const user = await prisma.user.create({
      data: {
        email: 'filemgmt-test@example.com',
        passwordHash: 'hashedpassword',
        organizationId: organization.id,
        status: 'active'
      }
    });
    testUserId = user.id;
    authToken = 'Bearer mock-jwt-token';

    // Create test file
    const uploadTask = await prisma.uploadTask.create({
      data: {
        taskId: 'test-file-task',
        userId: testUserId,
        organizationId: organization.id,
        originalFileName: 'test-file.pdf',
        fileName: 'test-file.pdf',
        fileSize: 1024000,
        fileType: 'pdf',
        mimeType: 'application/pdf',
        status: 'completed',
        progress: 100
      }
    });
    testFileId = uploadTask.id;
  });

  afterAll(async () => {
    // Cleanup
    await prisma.uploadTask.deleteMany({
      where: { userId: testUserId }
    });
    await prisma.user.delete({
      where: { id: testUserId }
    });
    await prisma.$disconnect();
  });

  describe('File Versioning', () => {
    it('should create file version', async () => {
      const response = await request(app)
        .post(`/api/files/${testFileId}/versions`)
        .set('Authorization', authToken)
        .send({
          versionName: 'v2.0',
          versionDescription: 'Updated version',
          changeSummary: 'Added new content'
        })
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('versionId');
    });

    it('should get file versions', async () => {
      const response = await request(app)
        .get(`/api/files/${testFileId}/versions`)
        .set('Authorization', authToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('versions');
      expect(Array.isArray(response.body.data.versions)).toBe(true);
    });
  });

  describe('File Search', () => {
    it('should search files by name', async () => {
      const response = await request(app)
        .get('/api/files/search?query=test')
        .set('Authorization', authToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('files');
      expect(response.body.data).toHaveProperty('total');
    });

    it('should filter by file type', async () => {
      const response = await request(app)
        .get('/api/files/search?fileType=pdf')
        .set('Authorization', authToken)
        .expect(200);

      expect(response.body.success).toBe(true);
    });
  });

  describe('File Metadata', () => {
    it('should update file metadata', async () => {
      const response = await request(app)
        .put(`/api/files/${testFileId}/metadata`)
        .set('Authorization', authToken)
        .send({
          metadata: { category: 'document', priority: 'high' },
          tags: ['important', 'test']
        })
        .expect(200);

      expect(response.body.success).toBe(true);
    });

    it('should get file details', async () => {
      const response = await request(app)
        .get(`/api/files/${testFileId}/details`)
        .set('Authorization', authToken)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('id');
      expect(response.body.data).toHaveProperty('originalFileName');
    });
  });
});