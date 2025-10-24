import request from 'supertest';
import { app } from '../index';
import { prisma } from '../config/database';
import { JwtUtils } from '../utils/jwt';

describe('Course Management API', () => {
  let authToken: string;
  let adminToken: string;
  let testUserId: bigint;
  let testCategoryId: bigint;
  let testCourseId: bigint;

  beforeAll(async () => {
    // Clean up test data
    await prisma.course.deleteMany({ where: { title: { contains: 'Test Course' } } });
    await prisma.courseCategory.deleteMany({ where: { name: { contains: 'Test Category' } } });
    await prisma.user.deleteMany({ where: { email: { contains: 'test-course' } } });

    // Create test users
    const testUser = await prisma.user.create({
      data: {
        username: 'testcourseuser',
        email: 'test-course-user@example.com',
        passwordHash: 'hashedpassword',
        role: 'INSTRUCTOR',
        status: 'ACTIVE'
      }
    });
    testUserId = testUser.id;

    const adminUser = await prisma.user.create({
      data: {
        username: 'testadmin',
        email: 'test-course-admin@example.com',
        passwordHash: 'hashedpassword',
        role: 'ADMIN',
        status: 'ACTIVE'
      }
    });

    // Generate tokens
    authToken = JwtUtils.generateToken({
      userId: testUserId.toString(),
      email: testUser.email,
      role: testUser.role as any
    });

    adminToken = JwtUtils.generateToken({
      userId: adminUser.id.toString(),
      email: adminUser.email,
      role: adminUser.role as any
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.course.deleteMany({ where: { title: { contains: 'Test Course' } } });
    await prisma.courseCategory.deleteMany({ where: { name: { contains: 'Test Category' } } });
    await prisma.user.deleteMany({ where: { email: { contains: 'test-course' } } });
    await prisma.$disconnect();
  });

  describe('Course Categories', () => {
    it('should create a new category', async () => {
      const response = await request(app)
        .post('/api/course-categories')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Test Category',
          code: 'test-category',
          description: 'A test category for course management'
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe('Test Category');
      expect(response.body.data.code).toBe('test-category');
      testCategoryId = BigInt(response.body.data.id);
    });

    it('should get all categories', async () => {
      const response = await request(app)
        .get('/api/course-categories');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBeGreaterThan(0);
    });

    it('should get category by ID', async () => {
      const response = await request(app)
        .get(`/api/course-categories/${testCategoryId}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(testCategoryId.toString());
      expect(response.body.data.name).toBe('Test Category');
    });

    it('should update category', async () => {
      const response = await request(app)
        .put(`/api/course-categories/${testCategoryId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Updated Test Category',
          description: 'Updated description'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.name).toBe('Updated Test Category');
    });

    it('should get category tree', async () => {
      const response = await request(app)
        .get('/api/course-categories/tree');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });
  });

  describe('Courses', () => {
    it('should create a new course', async () => {
      const response = await request(app)
        .post('/api/courses')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Test Course 1',
          code: 'test-course-1',
          description: 'A test course for course management',
          categoryId: testCategoryId.toString(),
          tags: ['test', 'programming'],
          difficultyLevel: 1,
          estimatedHours: 10,
          isPublic: true,
          price: 0
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.title).toBe('Test Course 1');
      expect(response.body.data.code).toBe('test-course-1');
      testCourseId = BigInt(response.body.data.id);
    });

    it('should get all courses', async () => {
      const response = await request(app)
        .get('/api/courses');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBeGreaterThan(0);
    });

    it('should get course by ID', async () => {
      const response = await request(app)
        .get(`/api/courses/${testCourseId}`)
        .query({ includeModules: 'true' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(testCourseId.toString());
      expect(response.body.data.title).toBe('Test Course 1');
    });

    it('should search courses', async () => {
      const response = await request(app)
        .get('/api/courses/search')
        .query({ q: 'Test Course' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBeGreaterThan(0);
    });

    it('should get featured courses', async () => {
      const response = await request(app)
        .get('/api/courses/featured');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('should update course', async () => {
      const response = await request(app)
        .put(`/api/courses/${testCourseId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Updated Test Course 1',
          description: 'Updated description'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.title).toBe('Updated Test Course 1');
    });

    it('should duplicate course', async () => {
      const response = await request(app)
        .post(`/api/courses/${testCourseId}/duplicate`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          newTitle: 'Duplicated Test Course'
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.title).toBe('Duplicated Test Course');
    });

    it('should get course analytics', async () => {
      const response = await request(app)
        .get(`/api/courses/${testCourseId}/analytics`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('courseId');
      expect(response.body.data).toHaveProperty('totalEnrollments');
    });

    it('should handle unauthorized course operations', async () => {
      const response = await request(app)
        .put(`/api/courses/${testCourseId}`)
        .send({
          title: 'Should not work'
        });

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });
  });

  describe('Validation Tests', () => {
    it('should reject invalid category creation', async () => {
      const response = await request(app)
        .post('/api/course-categories')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: '', // Invalid: empty name
          code: 'invalid code with spaces', // Invalid: contains spaces
          description: 'x'.repeat(501) // Invalid: too long
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it('should reject invalid course creation', async () => {
      const response = await request(app)
        .post('/api/courses')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: '', // Invalid: empty title
          code: 'invalid code', // Invalid: contains spaces
          price: -10 // Invalid: negative price
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it('should reject duplicate course code', async () => {
      const response = await request(app)
        .post('/api/courses')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Another Test Course',
          code: 'test-course-1', // Duplicate code
          description: 'Another test course'
        });

      expect(response.status).toBe(409);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toContain('already exists');
    });
  });

  describe('Permission Tests', () => {
    it('should allow admin to delete category', async () => {
      const tempCategory = await prisma.courseCategory.create({
        data: {
          name: 'Temp Category',
          code: 'temp-category',
          status: 'ACTIVE'
        }
      });

      const response = await request(app)
        .delete(`/api/course-categories/${tempCategory.id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('should prevent instructor from deleting category', async () => {
      const tempCategory = await prisma.courseCategory.create({
        data: {
          name: 'Temp Category 2',
          code: 'temp-category-2',
          status: 'ACTIVE'
        }
      });

      const response = await request(app)
        .delete(`/api/course-categories/${tempCategory.id}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);

      // Clean up
      await prisma.courseCategory.delete({ where: { id: tempCategory.id } });
    });
  });

  describe('Bulk Operations', () => {
    it('should perform bulk status update on categories', async () => {
      const response = await request(app)
        .put('/api/course-categories/bulk-status')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          ids: [testCategoryId.toString()],
          status: 'INACTIVE'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.success).toContain(testCategoryId.toString());
    });

    it('should perform bulk operation on courses', async () => {
      const response = await request(app)
        .post('/api/courses/bulk-operation')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          ids: [testCourseId.toString()],
          action: 'archive'
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.success).toContain(testCourseId.toString());
    });
  });
});

export {};