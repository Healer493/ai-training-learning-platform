# Development Guide

## Getting Started

### Prerequisites

- Node.js 18+ and npm 9+
- Docker and Docker Compose
- Git
- PostgreSQL (if not using Docker)
- VS Code (recommended)

### Setup

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd ai-training-platform
   ```

2. **Run the setup script**
   ```bash
   chmod +x scripts/setup.sh
   ./scripts/setup.sh
   ```

   Or follow the manual setup steps below.

3. **Manual setup**
   ```bash
   # Install dependencies
   npm install
   cd frontend && npm install && cd ..
   cd backend && npm install && cd ..

   # Copy environment file
   cp .env.example .env

   # Start database (if using Docker)
   docker-compose -f docker-compose.dev.yml up -d postgres redis

   # Setup database
   cd backend
   npx prisma migrate dev
   npx prisma generate
   npx prisma db seed
   cd ..
   ```

4. **Start development servers**
   ```bash
   # Option 1: Using npm scripts
   npm run dev

   # Option 2: Using Docker
   npm run docker:dev

   # Option 3: Start individually
   npm run dev:frontend  # Frontend: http://localhost:3000
   npm run dev:backend   # Backend: http://localhost:5000
   ```

## Project Structure

```
ai-training-platform/
├── frontend/                 # Next.js frontend
│   ├── src/
│   │   ├── app/             # App Router pages
│   │   ├── components/      # React components
│   │   ├── lib/             # Utility functions
│   │   ├── hooks/           # Custom React hooks
│   │   ├── types/           # TypeScript types
│   │   └── store/           # State management
│   ├── public/              # Static assets
│   └── package.json
├── backend/                  # Express API server
│   ├── src/
│   │   ├── routes/          # API routes
│   │   ├── controllers/     # Route controllers
│   │   ├── middleware/      # Express middleware
│   │   ├── services/        # Business logic
│   │   ├── utils/           # Utility functions
│   │   ├── types/           # TypeScript types
│   │   └── config/          # Configuration files
│   ├── prisma/              # Database schema
│   └── package.json
├── docs/                     # Documentation
├── scripts/                  # Deployment and setup scripts
├── database/                 # Database initialization
├── nginx/                    # Nginx configuration
└── docker-compose.*.yml      # Docker configurations
```

## Development Workflow

### 1. Creating New Features

**Backend:**
1. Define data models in `prisma/schema.prisma`
2. Run migration: `npx prisma migrate dev`
3. Create controller in `src/controllers/`
4. Create routes in `src/routes/`
5. Add validation schemas in `src/utils/validation.ts`
6. Test the endpoints

**Frontend:**
1. Create components in `src/components/`
2. Define types in `src/types/`
3. Create pages in `src/app/`
4. Add API calls in `src/lib/api.ts`
5. Test the UI

### 2. Database Operations

```bash
# Create new migration
npx prisma migrate dev --name migration_name

# Generate Prisma client
npx prisma generate

# View database in Prisma Studio
npx prisma studio

# Seed database
npx prisma db seed

# Reset database
npx prisma migrate reset
```

### 3. Testing

```bash
# Run all tests
npm test

# Run frontend tests
npm run test:frontend

# Run backend tests
npm run test:backend

# Run with coverage
npm run test:coverage
```

### 4. Code Quality

```bash
# Run linting
npm run lint

# Fix linting issues
npm run lint:fix

# Format code
npm run format
```

## API Development

### Creating New Endpoints

1. **Define validation schema** in `src/utils/validation.ts`:
   ```typescript
   export const createResourceSchema = Joi.object({
     name: Joi.string().required(),
     description: Joi.string().optional(),
   });
   ```

2. **Create controller** in `src/controllers/`:
   ```typescript
   export const createResource = asyncHandler(async (req: Request, res: Response) => {
     const { name, description } = req.body;
     const resource = await prisma.resource.create({
       data: { name, description },
     });
     res.status(201).json({
       success: true,
       data: resource,
       message: 'Resource created successfully',
     });
   });
   ```

3. **Create routes** in `src/routes/`:
   ```typescript
   router.post('/', validateRequest(createResourceSchema), asyncHandler(createResource));
   ```

4. **Add authentication/authorization** if needed:
   ```typescript
   router.use(authenticate);
   router.post('/', authorize('INSTRUCTOR', 'ADMIN'), createResource);
   ```

### Error Handling

Use the built-in error handling:
```typescript
import { createError } from '@/middleware/errorHandler';

// Throw custom errors
throw createError('Resource not found', 404);

// Async error handling
export const myController = asyncHandler(async (req, res) => {
  // Your code here
});
```

### Database Queries

Use Prisma client:
```typescript
import { prisma } from '@/config/database';

// Find with relations
const user = await prisma.user.findUnique({
  where: { id: userId },
  include: {
    courses: true,
    progress: true,
  },
});

// Create with nested relations
const course = await prisma.course.create({
  data: {
    title: 'New Course',
    instructorId: userId,
    lessons: {
      create: [
        { title: 'Lesson 1', order: 1 },
        { title: 'Lesson 2', order: 2 },
      ],
    },
  },
});
```

## Frontend Development

### Component Structure

```
src/components/
├── ui/              # Reusable UI components
├── layout/          # Layout components
├── forms/           # Form components
├── course/          # Course-related components
├── user/            # User-related components
└── common/          # Common components
```

### Creating Components

```typescript
import React from 'react';
import { cn } from '@/lib/utils';

interface ButtonProps {
  children: React.ReactNode;
  variant?: 'primary' | 'secondary';
  className?: string;
}

const Button = ({ children, variant = 'primary', className }: ButtonProps) => {
  return (
    <button
      className={cn(
        'base-button-styles',
        {
          'primary-styles': variant === 'primary',
          'secondary-styles': variant === 'secondary',
        },
        className
      )}
    >
      {children}
    </button>
  );
};

export default Button;
```

### State Management

Using Zustand for state management:

```typescript
import { create } from 'zustand';

interface UserStore {
  user: User | null;
  setUser: (user: User | null) => void;
  signOut: () => void;
}

export const useUserStore = create<UserStore>((set) => ({
  user: null,
  setUser: (user) => set({ user }),
  signOut: () => set({ user: null }),
}));
```

### API Calls

```typescript
import { apiClient } from '@/lib/api';

export const getCourses = async (params?: CourseQuery) => {
  return await apiClient.get<Course[]>('/courses', { params });
};

export const createCourse = async (data: CreateCourseInput) => {
  return await apiClient.post<Course>('/courses', data);
};
```

## Environment Variables

### Backend (.env)

```env
# Database
DATABASE_URL="postgresql://username:password@localhost:5432/dbname"

# JWT
JWT_SECRET="your-secret-key"
JWT_EXPIRES_IN="7d"
JWT_REFRESH_EXPIRES_IN="30d"

# OpenAI
OPENAI_API_KEY="your-openai-key"

# Redis
REDIS_URL="redis://localhost:6379"

# Email
SMTP_HOST="smtp.gmail.com"
SMTP_PORT=587
SMTP_USER="your-email@gmail.com"
SMTP_PASSWORD="your-app-password"
```

### Frontend (.env.local)

```env
NEXT_PUBLIC_API_URL="http://localhost:5000/api"
NEXTAUTH_SECRET="your-secret"
NEXTAUTH_URL="http://localhost:3000"
```

## Debugging

### Backend Debugging

1. **Use VS Code debugger**:
   - Set breakpoints in your code
   - Use the VS Code launch configuration
   - Run the "Debug Backend" task

2. **Logging**:
   ```typescript
   import { logger } from '@/utils/logger';

   logger.info('User signed in', { userId, email });
   logger.error('Database error', error);
   ```

3. **Database debugging**:
   ```bash
   # View database
   npx prisma studio

   # Check connection
   npx prisma db pull
   ```

### Frontend Debugging

1. **React DevTools**:
   - Install React Developer Tools extension
   - Inspect component state and props

2. **Network debugging**:
   - Use browser DevTools Network tab
   - Check API requests and responses

3. **Console logging**:
   ```typescript
   console.log('Debug info:', data);
   console.error('Error:', error);
   ```

## Performance Optimization

### Backend

1. **Database optimization**:
   - Add appropriate indexes
   - Use database connections pooling
   - Implement query caching

2. **API optimization**:
   - Implement pagination
   - Use compression middleware
   - Add response caching

3. **Memory management**:
   - Stream large responses
   - Clear unused variables
   - Monitor memory usage

### Frontend

1. **Code splitting**:
   ```typescript
   import dynamic from 'next/dynamic';

   const HeavyComponent = dynamic(() => import('./HeavyComponent'), {
     loading: () => <div>Loading...</div>,
   });
   ```

2. **Image optimization**:
   ```typescript
   import Image from 'next/image';

   <Image src="/image.jpg" alt="Description" width={500} height={300} />
   ```

3. **Caching**:
   - Use React.memo for components
   - Implement proper cache strategies
   - Use service workers

## Security Best Practices

### Backend

1. **Input validation**:
   - Validate all user inputs
   - Sanitize data before processing
   - Use parameterized queries

2. **Authentication**:
   - Use secure password hashing
   - Implement rate limiting
   - Use HTTPS in production

3. **Authorization**:
   - Check user permissions
   - Implement RBAC
   - Validate resource ownership

### Frontend

1. **XSS prevention**:
   - Sanitize user-generated content
   - Use CSP headers
   - Validate inputs

2. **Data protection**:
   - Store sensitive data securely
   - Use secure cookies
   - Implement proper logout

## Deployment

### Development Deployment

```bash
# Using Docker Compose
npm run docker:dev

# Manual deployment
npm run build
npm start
```

### Production Deployment

```bash
# Using setup script
chmod +x scripts/deploy.sh
./scripts/deploy.sh

# Using Docker Compose
docker-compose up -d

# Using Docker
docker build -t ai-training-platform .
docker run -p 3000:3000 ai-training-platform
```

### Environment-Specific Configurations

- **Development**: Use local database, enable debug logging
- **Staging**: Use staging database, simulate production
- **Production**: Use production database, optimize performance

## Contributing

1. **Branching strategy**:
   - `main`: Production code
   - `develop`: Integration branch
   - `feature/*`: Feature branches
   - `hotfix/*`: Emergency fixes

2. **Commit messages**:
   ```
   type(scope): description

   feat(auth): add user registration
   fix(api): handle null values
   docs(readme): update installation guide
   ```

3. **Pull requests**:
   - Create descriptive PRs
   - Include tests
   - Update documentation
   - Request code review

## Troubleshooting

### Common Issues

1. **Database connection errors**:
   - Check DATABASE_URL
   - Verify database is running
   - Check network connectivity

2. **Port conflicts**:
   - Change port numbers
   - Kill existing processes
   - Check firewall settings

3. **Build errors**:
   - Clear node_modules
   - Update dependencies
   - Check TypeScript errors

4. **Docker issues**:
   - Clear Docker cache
   - Rebuild images
   - Check resource limits

### Getting Help

1. Check logs:
   ```bash
   # Backend logs
   docker-compose logs backend

   # Frontend logs
   docker-compose logs frontend
   ```

2. Check health status:
   ```bash
   curl http://localhost:5000/health
   curl http://localhost:3000
   ```

3. Review documentation and existing issues

4. Ask for help in team channels