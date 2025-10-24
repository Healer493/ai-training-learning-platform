-- Enable the pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Create additional indexes for better performance
-- These will be created after Prisma migrations

-- Create full-text search indexes (if needed)
-- CREATE INDEX IF NOT EXISTS idx_courses_search ON courses USING gin(to_tsvector('english', title || ' ' || description));

-- Create vector similarity search indexes (if needed)
-- CREATE INDEX IF NOT EXISTS idx_lessons_content_vector ON lessons USING ivfflat (content_vector vector_cosine_ops);

-- Set up database configurations
ALTER SYSTEM SET shared_preload_libraries = 'vector';

-- Performance optimizations
ALTER SYSTEM SET maintenance_work_mem = '256MB';
ALTER SYSTEM SET effective_cache_size = '4GB';
ALTER SYSTEM SET random_page_cost = 1.1;

-- Reload configuration
SELECT pg_reload_conf();