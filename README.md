# AI Training Learning Platform

A comprehensive AI-powered training and learning platform built with modern web technologies.

## Tech Stack

### Frontend
- **Next.js 14** - React framework with App Router
- **TypeScript** - Type-safe JavaScript
- **Tailwind CSS** - Utility-first CSS framework
- **React Hook Form** - Form handling
- **Zustand** - State management

### Backend
- **Node.js** - JavaScript runtime
- **Express** - Web framework
- **TypeScript** - Type-safe JavaScript
- **Prisma ORM** - Database toolkit
- **JWT** - Authentication
- **bcrypt** - Password hashing

### Database
- **PostgreSQL** - Primary database
- **pgvector** - Vector extension for AI similarity search

### AI Integration
- **OpenAI API** - GPT models for content generation
- **Vector Search** - Semantic search capabilities

### DevOps
- **Docker** - Containerization
- **Docker Compose** - Multi-container orchestration

## Project Structure

```
ai-training-platform/
├── frontend/                 # Next.js frontend application
│   ├── src/
│   │   ├── app/             # App Router pages
│   │   ├── components/      # Reusable components
│   │   ├── lib/             # Utility functions
│   │   ├── hooks/           # Custom React hooks
│   │   ├── types/           # TypeScript type definitions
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
│   ├── prisma/              # Database schema and migrations
│   └── package.json
├── docker-compose.yml        # Production Docker configuration
├── docker-compose.dev.yml    # Development Docker configuration
├── .env.example              # Environment variables template
├── .gitignore               # Git ignore rules
└── README.md                # Project documentation
```

## Getting Started

### Prerequisites

- Node.js 18+ and npm 9+
- Docker and Docker Compose
- PostgreSQL (if not using Docker)

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd ai-training-platform
```

2. Install dependencies:
```bash
npm install
cd frontend && npm install && cd ..
cd backend && npm install && cd ..
```

3. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your configuration
```

4. Set up the database:
```bash
npm run db:migrate
npm run db:seed
```

### Development

#### Option 1: Local Development

```bash
# Start both frontend and backend
npm run dev

# Or start individually
npm run dev:frontend  # Frontend: http://localhost:3000
npm run dev:backend   # Backend: http://localhost:5000
```

#### Option 2: Docker Development

```bash
# Start with Docker Compose
npm run docker:dev
```

### Production

```bash
# Build for production
npm run build

# Start production server
npm run start

# Or use Docker
npm run docker:prod
```

## Database Management

```bash
# Generate Prisma client
npm run db:generate

# Run migrations
npm run db:migrate

# View database in Prisma Studio
npm run db:studio

# Seed database with initial data
npm run db:seed
```

## Testing

```bash
# Run all tests
npm test

# Run tests for specific app
npm run test:frontend
npm run test:backend
```

## Code Quality

```bash
# Run linting
npm run lint

# Format code
npm run format
```

## Environment Variables

Copy `.env.example` to `.env` and configure:

```env
# Database
DATABASE_URL="postgresql://username:password@localhost:5432/ai_training_platform"

# JWT
JWT_SECRET="your-jwt-secret-key"
JWT_EXPIRES_IN="7d"

# OpenAI
OPENAI_API_KEY="your-openai-api-key"

# Next.js
NEXTAUTH_SECRET="your-nextauth-secret"
NEXTAUTH_URL="http://localhost:3000"

# Redis (optional, for caching)
REDIS_URL="redis://localhost:6379"
```

## API Documentation

API endpoints are documented in the backend application. Visit `http://localhost:5000/api-docs` when running the development server.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support and questions, please open an issue in the repository.