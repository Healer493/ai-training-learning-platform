import { PrismaClient, UserRole, CourseCategory, CourseLevel } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('Starting database seeding...');

  // Create admin user
  const adminPassword = await bcrypt.hash('admin123', 10);
  const admin = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: {
      email: 'admin@example.com',
      name: 'Admin User',
      password: adminPassword,
      role: UserRole.ADMIN,
      emailVerified: true,
    },
  });

  // Create instructor user
  const instructorPassword = await bcrypt.hash('instructor123', 10);
  const instructor = await prisma.user.upsert({
    where: { email: 'instructor@example.com' },
    update: {},
    create: {
      email: 'instructor@example.com',
      name: 'John Instructor',
      password: instructorPassword,
      role: UserRole.INSTRUCTOR,
      emailVerified: true,
    },
  });

  // Create student user
  const studentPassword = await bcrypt.hash('student123', 10);
  const student = await prisma.user.upsert({
    where: { email: 'student@example.com' },
    update: {},
    create: {
      email: 'student@example.com',
      name: 'Jane Student',
      password: studentPassword,
      role: UserRole.STUDENT,
      emailVerified: true,
    },
  });

  console.log('Created users:', { admin, instructor, student });

  // Create sample courses
  const course1 = await prisma.course.create({
    data: {
      title: 'Introduction to Artificial Intelligence',
      description: 'Learn the fundamentals of AI and machine learning',
      content: `# Introduction to Artificial Intelligence

This course covers the basics of artificial intelligence, including:
- History of AI
- Machine Learning fundamentals
- Neural networks
- Natural language processing
- Computer vision

## What you'll learn
- Understanding AI concepts
- Basic ML algorithms
- Practical applications
- Ethical considerations`,
      category: CourseCategory.AI_ML,
      level: CourseLevel.BEGINNER,
      duration: 480, // 8 hours
      price: 99.99,
      tags: ['AI', 'Machine Learning', 'Beginner'],
      isPublished: true,
      instructorId: instructor.id,
    },
  });

  const course2 = await prisma.course.create({
    data: {
      title: 'Advanced Web Development with React',
      description: 'Master modern React development with hooks, context, and more',
      content: `# Advanced Web Development with React

Take your React skills to the next level with this comprehensive course.

## Topics Covered
- Advanced React Hooks
- State management with Context API
- Performance optimization
- Testing React applications
- Deployment strategies`,
      category: CourseCategory.PROGRAMMING,
      level: CourseLevel.ADVANCED,
      duration: 720, // 12 hours
      price: 149.99,
      tags: ['React', 'JavaScript', 'Web Development'],
      isPublished: true,
      instructorId: instructor.id,
    },
  });

  console.log('Created courses:', { course1, course2 });

  // Create lessons for course 1
  const lesson1 = await prisma.lesson.create({
    data: {
      title: 'What is Artificial Intelligence?',
      content: `# What is Artificial Intelligence?

Artificial Intelligence (AI) is a branch of computer science that aims to create intelligent machines that can perform tasks that typically require human intelligence.

## Key Concepts
- Machine Learning
- Deep Learning
- Natural Language Processing
- Computer Vision

## History
AI has evolved from simple rule-based systems to complex neural networks that can learn from data.`,
      order: 1,
      duration: 60,
      courseId: course1.id,
    },
  });

  const lesson2 = await prisma.lesson.create({
    data: {
      title: 'Machine Learning Basics',
      content: `# Machine Learning Basics

Machine Learning is a subset of AI that enables systems to learn and improve from experience without being explicitly programmed.

## Types of Machine Learning
1. Supervised Learning
2. Unsupervised Learning
3. Reinforcement Learning

## Common Algorithms
- Linear Regression
- Decision Trees
- Neural Networks
- Support Vector Machines`,
      order: 2,
      duration: 90,
      courseId: course1.id,
    },
  });

  console.log('Created lessons:', { lesson1, lesson2 });

  // Create a sample quiz
  const quiz = await prisma.quiz.create({
    data: {
      title: 'AI Fundamentals Quiz',
      description: 'Test your knowledge of basic AI concepts',
      timeLimit: 30, // 30 minutes
      passingScore: 70,
      isPublished: true,
      courseId: course1.id,
      questions: {
        create: [
          {
            question: 'What does AI stand for?',
            type: 'MULTIPLE_CHOICE',
            options: ['Artificial Intelligence', 'Automated Intelligence', 'Advanced Intelligence', 'Applied Intelligence'],
            correctAnswer: 'Artificial Intelligence',
            explanation: 'AI stands for Artificial Intelligence.',
            order: 1,
          },
          {
            question: 'Machine Learning is a subset of AI.',
            type: 'TRUE_FALSE',
            correctAnswer: 'True',
            explanation: 'Machine Learning is indeed a subset of Artificial Intelligence.',
            order: 2,
          },
        ],
      },
    },
  });

  console.log('Created quiz:', quiz);

  // Enroll student in courses
  await prisma.courseEnrollment.createMany({
    data: [
      {
        userId: student.id,
        courseId: course1.id,
      },
      {
        userId: student.id,
        courseId: course2.id,
      },
    ],
    skipDuplicates: true,
  });

  console.log('Enrolled student in courses');

  // Create initial progress
  await prisma.courseProgress.createMany({
    data: [
      {
        userId: student.id,
        courseId: course1.id,
        progressPercentage: 25,
        completedLessons: [lesson1.id],
      },
      {
        userId: student.id,
        courseId: course2.id,
        progressPercentage: 0,
      },
    ],
    skipDuplicates: true,
  });

  console.log('Created initial progress');

  console.log('Database seeding completed successfully!');
}

main()
  .catch((e) => {
    console.error('Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });