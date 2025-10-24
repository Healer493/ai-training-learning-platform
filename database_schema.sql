-- AI培训学习平台数据库架构
-- PostgreSQL 14+ 兼容
-- 需要安装 pgvector 扩展: CREATE EXTENSION IF NOT EXISTS vector;

-- 创建数据库
-- CREATE DATABASE ai_learning_platform;
-- \c ai_learning_platform;

-- 启用必要的扩展
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";

-- 创建枚举类型
CREATE TYPE user_status AS ENUM ('active', 'inactive', 'suspended', 'deleted');
CREATE TYPE gender_type AS ENUM ('male', 'female', 'other', 'prefer_not_to_say');
CREATE TYPE org_size_type AS ENUM ('1-10', '11-50', '51-200', '201-500', '501-1000', '1000+');
CREATE TYPE subscription_plan_type AS ENUM ('basic', 'professional', 'enterprise');
CREATE TYPE entity_status AS ENUM ('active', 'inactive', 'draft', 'published', 'archived', 'deleted');
CREATE TYPE course_status AS ENUM ('draft', 'published', 'archived', 'deleted');
CREATE TYPE enrollment_type AS ENUM ('open', 'invitation', 'payment');
CREATE TYPE material_type AS ENUM ('document', 'video', 'audio', 'image', 'quiz', 'assignment', 'link');
CREATE type conversation_context AS ENUM ('general', 'course', 'material', 'quiz', 'flashcard');
CREATE type message_role AS ENUM ('user', 'assistant', 'system');
CREATE type content_source AS ENUM ('course_material', 'manual_upload', 'web_page', 'api');
CREATE type flashcard_source AS ENUM ('manual', 'ai_generated', 'imported');
CREATE type quiz_type AS ENUM ('practice', 'exam', 'survey');
CREATE type question_type AS ENUM ('single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'short_answer', 'essay');
CREATE type attempt_status AS ENUM ('in_progress', 'completed', 'timeout', 'abandoned');
CREATE type learning_status AS ENUM ('not_started', 'in_progress', 'completed', 'skipped');
CREATE type analytics_period AS ENUM ('daily', 'weekly', 'monthly');

-- ============================================
-- 1. 用户管理系统表结构
-- ============================================

-- 1.1 组织机构表
CREATE TABLE organizations (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    name VARCHAR(200) NOT NULL,
    code VARCHAR(50) UNIQUE NOT NULL,
    logo_url VARCHAR(500),
    description TEXT,
    website VARCHAR(500),
    industry VARCHAR(100),
    size org_size_type DEFAULT '1-10',
    subscription_plan subscription_plan_type DEFAULT 'basic',
    subscription_expires_at TIMESTAMP WITH TIME ZONE,
    max_users INTEGER DEFAULT 100,
    status entity_status DEFAULT 'active',
    settings JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by BIGINT
);

-- 1.2 部门表
CREATE TABLE departments (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    organization_id BIGINT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(200) NOT NULL,
    code VARCHAR(50) NOT NULL,
    parent_id BIGINT REFERENCES departments(id),
    description TEXT,
    manager_id BIGINT,
    level INTEGER DEFAULT 1,
    sort_order INTEGER DEFAULT 0,
    status entity_status DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_departments_org_code UNIQUE (organization_id, code)
);

-- 1.3 角色表
CREATE TABLE roles (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    level INTEGER DEFAULT 0,
    is_system_role BOOLEAN DEFAULT FALSE,
    organization_id BIGINT REFERENCES organizations(id) ON DELETE CASCADE,
    permissions JSONB DEFAULT '{}',
    status entity_status DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 1.4 用户基础信息表
CREATE TABLE users (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    phone VARCHAR(20),
    password_hash VARCHAR(255) NOT NULL,
    avatar_url VARCHAR(500),
    status user_status DEFAULT 'active',
    email_verified BOOLEAN DEFAULT FALSE,
    phone_verified BOOLEAN DEFAULT FALSE,
    last_login_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by BIGINT REFERENCES users(id),
    organization_id BIGINT REFERENCES organizations(id),
    department_id BIGINT REFERENCES departments(id)
);

-- 1.5 用户详细信息表
CREATE TABLE user_profiles (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    first_name VARCHAR(50),
    last_name VARCHAR(50),
    display_name VARCHAR(100),
    bio TEXT,
    date_of_birth DATE,
    gender gender_type,
    timezone VARCHAR(50) DEFAULT 'UTC',
    language VARCHAR(10) DEFAULT 'zh-CN',
    country VARCHAR(2),
    city VARCHAR(100),
    job_title VARCHAR(100),
    company VARCHAR(100),
    education_level VARCHAR(50),
    years_of_experience INTEGER,
    learning_preferences JSONB DEFAULT '{}',
    notification_settings JSONB DEFAULT '{}',
    privacy_settings JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_user_profiles_user_id UNIQUE (user_id)
);

-- 1.6 用户角色关联表
CREATE TABLE user_roles (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id BIGINT NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    department_id BIGINT REFERENCES departments(id),
    assigned_by BIGINT REFERENCES users(id),
    assigned_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    expires_at TIMESTAMP WITH TIME ZONE,
    is_active BOOLEAN DEFAULT TRUE,
    CONSTRAINT uk_user_roles UNIQUE (user_id, role_id, department_id)
);

-- ============================================
-- 2. 课件管理系统表结构
-- ============================================

-- 2.1 课程分类表
CREATE TABLE course_categories (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    name VARCHAR(100) NOT NULL,
    code VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    parent_id BIGINT REFERENCES course_categories(id),
    icon_url VARCHAR(500),
    sort_order INTEGER DEFAULT 0,
    status entity_status DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2.2 课程表
CREATE TABLE courses (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    code VARCHAR(50) UNIQUE NOT NULL,
    category_id BIGINT REFERENCES course_categories(id),
    tags TEXT[],
    difficulty_level INTEGER DEFAULT 1 CHECK (difficulty_level BETWEEN 1 AND 5),
    estimated_hours INTEGER,
    thumbnail_url VARCHAR(500),
    status course_status DEFAULT 'draft',
    is_public BOOLEAN DEFAULT FALSE,
    enrollment_type enrollment_type DEFAULT 'open',
    price DECIMAL(10,2) DEFAULT 0.00,
    currency VARCHAR(3) DEFAULT 'CNY',
    max_enrollments INTEGER,
    current_enrollments INTEGER DEFAULT 0,
    rating_avg DECIMAL(3,2) DEFAULT 0.00,
    rating_count INTEGER DEFAULT 0,
    view_count INTEGER DEFAULT 0,
    organization_id BIGINT REFERENCES organizations(id),
    created_by BIGINT REFERENCES users(id),
    published_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 2.3 课程模块表
CREATE TABLE course_modules (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    course_id BIGINT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    order_index INTEGER NOT NULL,
    estimated_minutes INTEGER,
    is_mandatory BOOLEAN DEFAULT TRUE,
    status entity_status DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_course_modules_order UNIQUE (course_id, order_index)
);

-- 2.4 课件材料表
CREATE TABLE course_materials (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    module_id BIGINT NOT NULL REFERENCES course_modules(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    type material_type NOT NULL,
    file_url VARCHAR(1000),
    file_name VARCHAR(500),
    file_size BIGINT,
    file_format VARCHAR(20),
    duration_seconds INTEGER,
    download_url VARCHAR(1000),
    embed_code TEXT,
    order_index INTEGER NOT NULL,
    is_downloadable BOOLEAN DEFAULT FALSE,
    is_mandatory BOOLEAN DEFAULT TRUE,
    version INTEGER DEFAULT 1,
    status entity_status DEFAULT 'active',
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_course_materials_order UNIQUE (module_id, order_index)
);

-- 2.5 课程注册表
CREATE TABLE course_enrollments (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id BIGINT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    enrolled_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITH TIME ZONE,
    progress_percentage DECIMAL(5,2) DEFAULT 0.00,
    status learning_status DEFAULT 'not_started',
    certificate_url VARCHAR(500),
    last_accessed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_course_enrollments UNIQUE (user_id, course_id)
);

-- ============================================
-- 3. AI学习助手系统表结构
-- ============================================

-- 3.1 AI对话表
CREATE TABLE ai_conversations (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(200),
    context_type conversation_context DEFAULT 'general',
    context_id BIGINT,
    course_id BIGINT REFERENCES courses(id),
    material_id BIGINT REFERENCES course_materials(id),
    status entity_status DEFAULT 'active',
    message_count INTEGER DEFAULT 0,
    last_message_at TIMESTAMP WITH TIME ZONE,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3.2 AI消息表
CREATE TABLE ai_messages (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    conversation_id BIGINT NOT NULL REFERENCES ai_conversations(id) ON DELETE CASCADE,
    role message_role NOT NULL,
    content TEXT NOT NULL,
    tokens_used INTEGER,
    model_name VARCHAR(100),
    response_time_ms INTEGER,
    feedback_rating INTEGER CHECK (feedback_rating BETWEEN 1 AND 5),
    feedback_comment TEXT,
    is_edited BOOLEAN DEFAULT FALSE,
    edited_at TIMESTAMP WITH TIME ZONE,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 3.3 AI知识库表
CREATE TABLE ai_knowledge_base (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    title VARCHAR(500) NOT NULL,
    content TEXT NOT NULL,
    content_type VARCHAR(50) DEFAULT 'text',
    source_type content_source NOT NULL,
    source_id BIGINT,
    course_id BIGINT REFERENCES courses(id),
    material_id BIGINT REFERENCES course_materials(id),
    vector_id VARCHAR(100),
    chunk_index INTEGER,
    total_chunks INTEGER,
    language VARCHAR(10) DEFAULT 'zh-CN',
    keywords TEXT[],
    summary TEXT,
    embedding_vector VECTOR(1536),
    status entity_status DEFAULT 'active',
    access_count INTEGER DEFAULT 0,
    last_accessed_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 4. 学习闪卡系统表结构
-- ============================================

-- 4.1 闪卡表
CREATE TABLE flash_cards (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    front_text TEXT NOT NULL,
    back_text TEXT NOT NULL,
    front_image_url VARCHAR(500),
    back_image_url VARCHAR(500),
    front_audio_url VARCHAR(500),
    back_audio_url VARCHAR(500),
    category VARCHAR(100),
    tags TEXT[],
    difficulty_level INTEGER DEFAULT 1 CHECK (difficulty_level BETWEEN 1 AND 5),
    source_type flashcard_source,
    source_id BIGINT,
    course_id BIGINT REFERENCES courses(id),
    material_id BIGINT REFERENCES course_materials(id),
    status entity_status DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 4.2 闪卡复习记录表
CREATE TABLE flash_card_reviews (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    flash_card_id BIGINT NOT NULL REFERENCES flash_cards(id) ON DELETE CASCADE,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    quality_rating INTEGER NOT NULL CHECK (quality_rating BETWEEN 0 AND 5),
    response_time_ms INTEGER,
    review_type VARCHAR(20) DEFAULT 'review' CHECK (review_type IN ('review', 'relearning', 'new')),
    previous_interval INTEGER,
    current_interval INTEGER NOT NULL,
    previous_easiness_factor DECIMAL(4,3),
    current_easiness_factor DECIMAL(4,3) NOT NULL,
    review_count INTEGER DEFAULT 1,
    lapse_count INTEGER DEFAULT 0,
    is_correct BOOLEAN,
    next_review_at TIMESTAMP WITH TIME ZONE NOT NULL,
    reviewed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_flash_card_reviews UNIQUE (flash_card_id, user_id, reviewed_at)
);

-- 4.3 闪卡标签表
CREATE TABLE flash_card_tags (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    name VARCHAR(50) NOT NULL,
    color VARCHAR(7) DEFAULT '#007bff',
    user_id BIGINT REFERENCES users(id),
    is_system BOOLEAN DEFAULT FALSE,
    usage_count INTEGER DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_flash_card_tags UNIQUE (name, user_id)
);

-- ============================================
-- 5. 测验考试系统表结构
-- ============================================

-- 5.1 测验表
CREATE TABLE quizzes (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    type quiz_type DEFAULT 'practice',
    course_id BIGINT REFERENCES courses(id),
    module_id BIGINT REFERENCES course_modules(id),
    time_limit_minutes INTEGER,
    max_attempts INTEGER DEFAULT 1,
    passing_score DECIMAL(5,2),
    randomize_questions BOOLEAN DEFAULT FALSE,
    randomize_answers BOOLEAN DEFAULT FALSE,
    show_answers_after BOOLEAN DEFAULT TRUE,
    allow_review BOOLEAN DEFAULT TRUE,
    status entity_status DEFAULT 'draft',
    created_by BIGINT REFERENCES users(id),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5.2 测验题目表
CREATE TABLE quiz_questions (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    quiz_id BIGINT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
    question_text TEXT NOT NULL,
    question_type question_type NOT NULL,
    explanation TEXT,
    difficulty_level INTEGER DEFAULT 1 CHECK (difficulty_level BETWEEN 1 AND 5),
    points DECIMAL(5,2) DEFAULT 1.00,
    order_index INTEGER,
    time_limit_seconds INTEGER,
    has_media BOOLEAN DEFAULT FALSE,
    media_url VARCHAR(500),
    media_type VARCHAR(20),
    tags TEXT[],
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5.3 测验答案表
CREATE TABLE quiz_answers (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    question_id BIGINT NOT NULL REFERENCES quiz_questions(id) ON DELETE CASCADE,
    answer_text TEXT NOT NULL,
    is_correct BOOLEAN NOT NULL,
    order_index INTEGER,
    explanation TEXT,
    feedback TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 5.4 测验尝试记录表
CREATE TABLE quiz_attempts (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    quiz_id BIGINT NOT NULL REFERENCES quizzes(id),
    user_id BIGINT NOT NULL REFERENCES users(id),
    attempt_number INTEGER NOT NULL,
    started_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITH TIME ZONE,
    time_taken_seconds INTEGER,
    total_points DECIMAL(6,2),
    earned_points DECIMAL(6,2),
    score_percentage DECIMAL(5,2),
    status attempt_status DEFAULT 'in_progress',
    answers_data JSONB DEFAULT '{}',
    feedback_data JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_quiz_attempts UNIQUE (quiz_id, user_id, attempt_number)
);

-- 5.5 测验答案提交记录表
CREATE TABLE quiz_attempt_answers (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    attempt_id BIGINT NOT NULL REFERENCES quiz_attempts(id) ON DELETE CASCADE,
    question_id BIGINT NOT NULL REFERENCES quiz_questions(id),
    answer_id BIGINT REFERENCES quiz_answers(id),
    answer_text TEXT,
    is_correct BOOLEAN,
    points_earned DECIMAL(5,2) DEFAULT 0.00,
    time_taken_seconds INTEGER,
    answered_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_quiz_attempt_answers UNIQUE (attempt_id, question_id)
);

-- ============================================
-- 6. 学习数据分析系统表结构
-- ============================================

-- 6.1 学习进度表
CREATE TABLE learning_progress (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id BIGINT REFERENCES courses(id) ON DELETE CASCADE,
    module_id BIGINT REFERENCES course_modules(id) ON DELETE CASCADE,
    material_id BIGINT REFERENCES course_materials(id) ON DELETE CASCADE,
    status learning_status DEFAULT 'not_started',
    progress_percentage DECIMAL(5,2) DEFAULT 0.00,
    time_spent_seconds INTEGER DEFAULT 0,
    last_position INTEGER DEFAULT 0,
    completion_date TIMESTAMP WITH TIME ZONE,
    last_accessed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_learning_progress UNIQUE (user_id, COALESCE(course_id, 0), COALESCE(module_id, 0), COALESCE(material_id, 0))
);

-- 6.2 学习行为日志表 (分区表)
CREATE TABLE learning_behavior_logs (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    session_id VARCHAR(100) NOT NULL,
    event_type VARCHAR(50) NOT NULL,
    resource_type VARCHAR(50),
    resource_id BIGINT,
    event_data JSONB DEFAULT '{}',
    device_info JSONB DEFAULT '{}',
    ip_address INET,
    user_agent TEXT,
    duration_seconds INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
) PARTITION BY RANGE (created_at);

-- 创建分区表 (按月分区)
CREATE TABLE learning_behavior_logs_y2024m01 PARTITION OF learning_behavior_logs
FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');

CREATE TABLE learning_behavior_logs_y2024m02 PARTITION OF learning_behavior_logs
FOR VALUES FROM ('2024-02-01') TO ('2024-03-01');

-- 可以继续创建更多分区...

-- 6.3 学习分析表
CREATE TABLE learning_analytics (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    date_period DATE NOT NULL,
    period_type analytics_period NOT NULL,
    total_time_seconds INTEGER DEFAULT 0,
    courses_accessed INTEGER DEFAULT 0,
    materials_completed INTEGER DEFAULT 0,
    flash_cards_reviewed INTEGER DEFAULT 0,
    quizzes_taken INTEGER DEFAULT 0,
    average_score DECIMAL(5,2),
    ai_conversations INTEGER DEFAULT 0,
    login_count INTEGER DEFAULT 0,
    active_days INTEGER DEFAULT 0,
    streak_days INTEGER DEFAULT 0,
    performance_metrics JSONB DEFAULT '{}',
    engagement_metrics JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uk_learning_analytics UNIQUE (user_id, date_period, period_type)
);

-- 6.4 推荐日志表
CREATE TABLE recommendation_logs (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    recommendation_type VARCHAR(50) NOT NULL,
    item_type VARCHAR(50) NOT NULL,
    item_id BIGINT NOT NULL,
    score DECIMAL(5,4),
    algorithm VARCHAR(50),
    context_data JSONB DEFAULT '{}',
    is_clicked BOOLEAN DEFAULT FALSE,
    is_dismissed BOOLEAN DEFAULT FALSE,
    clicked_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 7. 系统配置和日志表
-- ============================================

-- 7.1 系统配置表
CREATE TABLE system_settings (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    key VARCHAR(100) UNIQUE NOT NULL,
    value TEXT,
    description TEXT,
    category VARCHAR(50) DEFAULT 'general',
    data_type VARCHAR(20) DEFAULT 'string',
    is_public BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 7.2 操作审计日志表
CREATE TABLE audit_logs (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    user_id BIGINT REFERENCES users(id),
    action VARCHAR(100) NOT NULL,
    resource_type VARCHAR(50) NOT NULL,
    resource_id BIGINT,
    old_values JSONB,
    new_values JSONB,
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 7.3 通知表
CREATE TABLE notifications (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    title VARCHAR(200) NOT NULL,
    content TEXT,
    type VARCHAR(50) NOT NULL,
    priority VARCHAR(20) DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
    is_read BOOLEAN DEFAULT FALSE,
    read_at TIMESTAMP WITH TIME ZONE,
    data JSONB DEFAULT '{}',
    expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- 8. 索引创建
-- ============================================

-- 用户系统索引
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_status ON users(status);
CREATE INDEX idx_users_organization ON users(organization_id);
CREATE INDEX idx_users_last_login ON users(last_login_at DESC);

CREATE INDEX idx_user_profiles_display_name ON user_profiles(display_name);
CREATE INDEX idx_user_profiles_company ON user_profiles(company);
CREATE INDEX idx_user_preferences ON user_profiles USING GIN(learning_preferences);

CREATE INDEX idx_organizations_code ON organizations(code);
CREATE INDEX idx_organizations_status ON organizations(status);
CREATE INDEX idx_organizations_subscription ON organizations(subscription_plan);

CREATE INDEX idx_departments_organization ON departments(organization_id);
CREATE INDEX idx_departments_parent ON departments(parent_id);
CREATE INDEX idx_departments_manager ON departments(manager_id);

CREATE INDEX idx_roles_code ON roles(code);
CREATE INDEX idx_roles_organization ON roles(organization_id);
CREATE INDEX idx_roles_level ON roles(level);

CREATE INDEX idx_user_roles_user ON user_roles(user_id);
CREATE INDEX idx_user_roles_role ON user_roles(role_id);
CREATE INDEX idx_user_roles_department ON user_roles(department_id);
CREATE INDEX idx_user_roles_active ON user_roles(is_active) WHERE is_active = TRUE;

-- 课件系统索引
CREATE INDEX idx_courses_code ON courses(code);
CREATE INDEX idx_courses_status ON courses(status);
CREATE INDEX idx_courses_category ON courses(category_id);
CREATE INDEX idx_courses_difficulty ON courses(difficulty_level);
CREATE INDEX idx_courses_organization ON courses(organization_id);
CREATE INDEX idx_courses_rating ON courses(rating_avg DESC);
CREATE INDEX idx_courses_tags ON courses USING GIN(tags);

CREATE INDEX idx_course_modules_course ON course_modules(course_id);
CREATE INDEX idx_course_modules_order ON course_modules(course_id, order_index);

CREATE INDEX idx_course_materials_module ON course_materials(module_id);
CREATE INDEX idx_course_materials_type ON course_materials(type);
CREATE INDEX idx_course_materials_status ON course_materials(status);
CREATE INDEX idx_course_materials_order ON course_materials(module_id, order_index);
CREATE INDEX idx_materials_metadata ON course_materials USING GIN(metadata);

CREATE INDEX idx_course_enrollments_user ON course_enrollments(user_id);
CREATE INDEX idx_course_enrollments_course ON course_enrollments(course_id);
CREATE INDEX idx_course_enrollments_status ON course_enrollments(status);

-- AI系统索引
CREATE INDEX idx_ai_conversations_user ON ai_conversations(user_id);
CREATE INDEX idx_ai_conversations_context ON ai_conversations(context_type, context_id);
CREATE INDEX idx_ai_conversations_course ON ai_conversations(course_id);
CREATE INDEX idx_ai_conversations_last_message ON ai_conversations(last_message_at DESC);
CREATE INDEX idx_ai_conversations_status ON ai_conversations(status);

CREATE INDEX idx_ai_messages_conversation ON ai_messages(conversation_id);
CREATE INDEX idx_ai_messages_role ON ai_messages(role);
CREATE INDEX idx_ai_messages_created ON ai_messages(created_at DESC);
CREATE INDEX idx_ai_messages_feedback ON ai_messages(feedback_rating);

CREATE INDEX idx_ai_kb_source ON ai_knowledge_base(source_type, source_id);
CREATE INDEX idx_ai_kb_course ON ai_knowledge_base(course_id);
CREATE INDEX idx_ai_kb_material ON ai_knowledge_base(material_id);
CREATE INDEX idx_ai_kb_vector ON ai_knowledge_base(vector_id);
CREATE INDEX idx_ai_kb_keywords ON ai_knowledge_base USING GIN(keywords);
CREATE INDEX idx_ai_kb_status ON ai_knowledge_base(status);
CREATE INDEX idx_ai_kb_accessed ON ai_knowledge_base(last_accessed_at DESC);

-- 向量相似度搜索索引 (需要 pgvector 扩展)
CREATE INDEX idx_ai_kb_embedding ON ai_knowledge_base USING ivfflat (embedding_vector vector_cosine_ops) WITH (lists = 100);

-- 闪卡系统索引
CREATE INDEX idx_flash_cards_user ON flash_cards(user_id);
CREATE INDEX idx_flash_cards_category ON flash_cards(category);
CREATE INDEX idx_flash_cards_difficulty ON flash_cards(difficulty_level);
CREATE INDEX idx_flash_cards_course ON flash_cards(course_id);
CREATE INDEX idx_flash_cards_tags ON flash_cards USING GIN(tags);
CREATE INDEX idx_flash_cards_status ON flash_cards(status);

CREATE INDEX idx_flash_reviews_card ON flash_card_reviews(flash_card_id);
CREATE INDEX idx_flash_reviews_user ON flash_card_reviews(user_id);
CREATE INDEX idx_flash_reviews_next ON flash_card_reviews(next_review_at);
CREATE INDEX idx_flash_reviews_reviewed ON flash_card_reviews(reviewed_at DESC);
CREATE INDEX idx_flash_reviews_quality ON flash_card_reviews(quality_rating);

-- 测验系统索引
CREATE INDEX idx_quizzes_course ON quizzes(course_id);
CREATE INDEX idx_quizzes_module ON quizzes(module_id);
CREATE INDEX idx_quizzes_type ON quizzes(type);
CREATE INDEX idx_quizzes_status ON quizzes(status);

CREATE INDEX idx_quiz_questions_quiz ON quiz_questions(quiz_id);
CREATE INDEX idx_quiz_questions_type ON quiz_questions(question_type);
CREATE INDEX idx_quiz_questions_difficulty ON quiz_questions(difficulty_level);
CREATE INDEX idx_quiz_questions_order ON quiz_questions(quiz_id, order_index);
CREATE INDEX idx_quiz_questions_tags ON quiz_questions USING GIN(tags);

CREATE INDEX idx_quiz_answers_question ON quiz_answers(question_id);
CREATE INDEX idx_quiz_answers_correct ON quiz_answers(is_correct);
CREATE INDEX idx_quiz_answers_order ON quiz_answers(question_id, order_index);

CREATE INDEX idx_quiz_attempts_quiz ON quiz_attempts(quiz_id);
CREATE INDEX idx_quiz_attempts_user ON quiz_attempts(user_id);
CREATE INDEX idx_quiz_attempts_status ON quiz_attempts(status);
CREATE INDEX idx_quiz_attempts_score ON quiz_attempts(score_percentage DESC);
CREATE INDEX idx_quiz_attempts_completed ON quiz_attempts(completed_at DESC);

CREATE INDEX idx_quiz_attempt_answers_attempt ON quiz_attempt_answers(attempt_id);
CREATE INDEX idx_quiz_attempt_answers_question ON quiz_attempt_answers(question_id);

-- 学习分析系统索引
CREATE INDEX idx_learning_progress_user ON learning_progress(user_id);
CREATE INDEX idx_learning_progress_course ON learning_progress(course_id);
CREATE INDEX idx_learning_progress_status ON learning_progress(status);
CREATE INDEX idx_learning_progress_last_accessed ON learning_progress(last_accessed_at DESC);
CREATE INDEX idx_learning_progress_completion ON learning_progress(completion_date DESC);

CREATE INDEX idx_behavior_logs_user ON learning_behavior_logs(user_id);
CREATE INDEX idx_behavior_logs_session ON learning_behavior_logs(session_id);
CREATE INDEX idx_behavior_logs_event ON learning_behavior_logs(event_type);
CREATE INDEX idx_behavior_logs_resource ON learning_behavior_logs(resource_type, resource_id);
CREATE INDEX idx_behavior_logs_created ON learning_behavior_logs(created_at DESC);

CREATE INDEX idx_learning_analytics_user ON learning_analytics(user_id);
CREATE INDEX idx_learning_analytics_date ON learning_analytics(date_period DESC);
CREATE INDEX idx_learning_analytics_period ON learning_analytics(period_type);
CREATE INDEX idx_learning_analytics_performance ON learning_analytics USING GIN(performance_metrics);

CREATE INDEX idx_recommendation_logs_user ON recommendation_logs(user_id);
CREATE INDEX idx_recommendation_logs_type ON recommendation_logs(recommendation_type);
CREATE INDEX idx_recommendation_logs_created ON recommendation_logs(created_at DESC);

-- 系统表索引
CREATE INDEX idx_audit_logs_user ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_action ON audit_logs(action);
CREATE INDEX idx_audit_logs_resource ON audit_logs(resource_type, resource_id);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at DESC);

CREATE INDEX idx_notifications_user ON notifications(user_id);
CREATE INDEX idx_notifications_read ON notifications(is_read);
CREATE INDEX idx_notifications_created ON notifications(created_at DESC);
CREATE INDEX idx_notifications_type ON notifications(type);

-- ============================================
-- 9. 视图创建
-- ============================================

-- 9.1 用户学习统计视图
CREATE VIEW user_learning_stats AS
SELECT
    u.id as user_id,
    u.username,
    COALESCE(up.display_name, u.username) as display_name,
    COUNT(DISTINCT ce.course_id) as courses_enrolled,
    COUNT(DISTINCT CASE WHEN ce.status = 'completed' THEN ce.course_id END) as courses_completed,
    COALESCE(SUM(lp.time_spent_seconds), 0) as total_learning_time,
    COALESCE(AVG(qa.score_percentage), 0) as average_quiz_score,
    COUNT(DISTINCT DATE(lb.created_at)) as active_days,
    MAX(lb.created_at) as last_activity,
    u.created_at as registration_date
FROM users u
LEFT JOIN user_profiles up ON u.id = up.user_id
LEFT JOIN course_enrollments ce ON u.id = ce.user_id
LEFT JOIN learning_progress lp ON u.id = lp.user_id AND lp.course_id IS NOT NULL
LEFT JOIN quiz_attempts qa ON u.id = qa.user_id AND qa.status = 'completed'
LEFT JOIN learning_behavior_logs lb ON u.id = lb.user_id
GROUP BY u.id, u.username, up.display_name, u.created_at;

-- 9.2 课程统计视图
CREATE VIEW course_stats AS
SELECT
    c.id as course_id,
    c.title,
    c.code,
    COUNT(DISTINCT ce.user_id) as enrolled_students,
    COUNT(DISTINCT CASE WHEN ce.status = 'completed' THEN ce.user_id END) as completed_students,
    COALESCE(AVG(lp.progress_percentage), 0) as average_progress,
    COUNT(DISTINCT q.id) as total_quizzes,
    COALESCE(AVG(qa.score_percentage), 0) as average_score,
    c.rating_avg,
    c.rating_count,
    c.view_count,
    c.created_at
FROM courses c
LEFT JOIN course_enrollments ce ON c.id = ce.course_id
LEFT JOIN learning_progress lp ON c.id = lp.course_id
LEFT JOIN quizzes q ON c.id = q.course_id
LEFT JOIN quiz_attempts qa ON q.id = qa.quiz_id AND qa.status = 'completed'
WHERE c.status = 'published'
GROUP BY c.id, c.title, c.code, c.rating_avg, c.rating_count, c.view_count, c.created_at;

-- 9.3 今日活跃用户视图
CREATE VIEW today_active_users AS
SELECT DISTINCT
    u.id,
    u.username,
    COALESCE(up.display_name, u.username) as display_name,
    MAX(lb.created_at) as last_activity,
    COUNT(lb.id) as activity_count
FROM users u
LEFT JOIN user_profiles up ON u.id = up.user_id
JOIN learning_behavior_logs lb ON u.id = lb.user_id
WHERE DATE(lb.created_at) = CURRENT_DATE
GROUP BY u.id, u.username, up.display_name
ORDER BY last_activity DESC;

-- 9.4 AI对话统计视图
CREATE VIEW ai_conversation_stats AS
SELECT
    u.id as user_id,
    u.username,
    COUNT(DISTINCT ac.id) as total_conversations,
    COUNT(am.id) as total_messages,
    AVG(am.tokens_used) as avg_tokens_per_message,
    AVG(am.response_time_ms) as avg_response_time,
    COUNT(CASE WHEN am.feedback_rating IS NOT NULL THEN 1 END) as messages_with_feedback,
    AVG(am.feedback_rating) as avg_feedback_rating,
    MAX(ac.last_message_at) as last_conversation
FROM users u
LEFT JOIN ai_conversations ac ON u.id = ac.user_id
LEFT JOIN ai_messages am ON ac.id = am.conversation_id
WHERE ac.status = 'active'
GROUP BY u.id, u.username;

-- ============================================
-- 10. 触发器和函数
-- ============================================

-- 10.1 自动更新时间戳函数
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- 为所有需要的表创建触发器
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_profiles_updated_at BEFORE UPDATE ON user_profiles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_organizations_updated_at BEFORE UPDATE ON organizations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_departments_updated_at BEFORE UPDATE ON departments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_roles_updated_at BEFORE UPDATE ON roles
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_courses_updated_at BEFORE UPDATE ON courses
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_course_modules_updated_at BEFORE UPDATE ON course_modules
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_course_materials_updated_at BEFORE UPDATE ON course_materials
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_ai_conversations_updated_at BEFORE UPDATE ON ai_conversations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_ai_knowledge_base_updated_at BEFORE UPDATE ON ai_knowledge_base
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_flash_cards_updated_at BEFORE UPDATE ON flash_cards
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_quizzes_updated_at BEFORE UPDATE ON quizzes
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_quiz_questions_updated_at BEFORE UPDATE ON quiz_questions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_quiz_attempts_updated_at BEFORE UPDATE ON quiz_attempts
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_learning_progress_updated_at BEFORE UPDATE ON learning_progress
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_learning_analytics_updated_at BEFORE UPDATE ON learning_analytics
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_system_settings_updated_at BEFORE UPDATE ON system_settings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- 10.2 学习进度自动计算函数
CREATE OR REPLACE FUNCTION calculate_course_progress(p_user_id BIGINT, p_course_id BIGINT)
RETURNS DECIMAL(5,2) AS $$
DECLARE
    total_materials INTEGER;
    completed_materials INTEGER;
    progress DECIMAL(5,2);
BEGIN
    -- 获取课程总材料数
    SELECT COUNT(DISTINCT cm.id)
    INTO total_materials
    FROM course_modules cm
    JOIN course_materials cma ON cm.id = cma.module_id
    WHERE cm.course_id = p_course_id AND cma.status = 'active';

    -- 获取已完成材料数
    SELECT COUNT(DISTINCT lp.material_id)
    INTO completed_materials
    FROM learning_progress lp
    JOIN course_materials cma ON lp.material_id = cma.id
    JOIN course_modules cm ON cma.module_id = cm.id
    WHERE lp.user_id = p_user_id
    AND cm.course_id = p_course_id
    AND lp.status = 'completed';

    -- 计算进度百分比
    IF total_materials > 0 THEN
        progress := (completed_materials::DECIMAL / total_materials::DECIMAL) * 100;
    ELSE
        progress := 0;
    END IF;

    -- 更新或插入课程进度
    INSERT INTO learning_progress (user_id, course_id, progress_percentage, status, updated_at)
    VALUES (p_user_id, p_course_id, progress,
            CASE WHEN progress = 100 THEN 'completed' ELSE 'in_progress' END,
            CURRENT_TIMESTAMP)
    ON CONFLICT (user_id, COALESCE(course_id, 0), COALESCE(module_id, 0), COALESCE(material_id, 0))
    DO UPDATE SET
        progress_percentage = EXCLUDED.progress_percentage,
        status = EXCLUDED.status,
        updated_at = CURRENT_TIMESTAMP;

    RETURN progress;
END;
$$ LANGUAGE plpgsql;

-- 10.3 闪卡复习时间计算函数 (SM-2算法)
CREATE OR REPLACE FUNCTION calculate_next_review(
    p_quality INTEGER,
    p_current_interval INTEGER,
    p_easiness_factor DECIMAL(4,3),
    p_review_count INTEGER,
    p_lapse_count INTEGER
)
RETURNS TABLE(next_interval INTEGER, next_easiness_factor DECIMAL(4,3), next_review_at TIMESTAMP WITH TIME ZONE) AS $$
DECLARE
    new_easiness_factor DECIMAL(4,3);
    new_interval INTEGER;
BEGIN
    -- 计算新的容易度因子
    new_easiness_factor := p_easiness_factor + (0.1 - (5 - p_quality) * (0.08 + (5 - p_quality) * 0.02));

    IF new_easiness_factor < 1.3 THEN
        new_easiness_factor := 1.3;
    END IF;

    -- 计算新的间隔
    IF p_quality < 3 THEN
        -- 重新学习
        new_interval := 1;
    ELSIF p_review_count = 1 THEN
        new_interval := 1;
    ELSIF p_review_count = 2 THEN
        new_interval := 6;
    ELSE
        new_interval := GREATEST(1, ROUND(p_current_interval * new_easiness_factor));
    END IF;

    RETURN QUERY SELECT
        new_interval,
        new_easiness_factor,
        CURRENT_TIMESTAMP + (new_interval || ' days')::INTERVAL;
END;
$$ LANGUAGE plpgsql;

-- 10.4 用户学习统计更新触发器
CREATE OR REPLACE FUNCTION update_user_learning_stats()
RETURNS TRIGGER AS $$
BEGIN
    -- 更新学习进度时自动计算课程进度
    IF TG_TABLE_NAME = 'learning_progress' THEN
        IF NEW.course_id IS NOT NULL AND NEW.status = 'completed' THEN
            PERFORM calculate_course_progress(NEW.user_id, NEW.course_id);
        END IF;
    END IF;

    -- 更新闪卡复习记录时更新闪卡标签使用计数
    IF TG_TABLE_NAME = 'flash_card_reviews' THEN
        UPDATE flash_cards
        SET updated_at = CURRENT_TIMESTAMP
        WHERE id = NEW.flash_card_id;
    END IF;

    -- 更新课程注册信息
    IF TG_TABLE_NAME = 'learning_progress' AND NEW.course_id IS NOT NULL THEN
        INSERT INTO course_enrollments (user_id, course_id, last_accessed_at)
        VALUES (NEW.user_id, NEW.course_id, CURRENT_TIMESTAMP)
        ON CONFLICT (user_id, course_id)
        DO UPDATE SET
            last_accessed_at = CURRENT_TIMESTAMP,
            progress_percentage = (
                SELECT COALESCE(AVG(progress_percentage), 0)
                FROM learning_progress
                WHERE user_id = NEW.user_id AND course_id = NEW.course_id
            );
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 创建触发器
CREATE TRIGGER trigger_update_learning_stats
    AFTER INSERT OR UPDATE ON learning_progress
    FOR EACH ROW EXECUTE FUNCTION update_user_learning_stats();

CREATE TRIGGER trigger_update_flashcard_stats
    AFTER INSERT ON flash_card_reviews
    FOR EACH ROW EXECUTE FUNCTION update_user_learning_stats();

-- 10.5 AI对话消息计数更新触发器
CREATE OR REPLACE FUNCTION update_conversation_message_count()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE ai_conversations
    SET
        message_count = (
            SELECT COUNT(*)
            FROM ai_messages
            WHERE conversation_id = NEW.conversation_id
        ),
        last_message_at = NEW.created_at,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = NEW.conversation_id;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_conversation_count
    AFTER INSERT ON ai_messages
    FOR EACH ROW EXECUTE FUNCTION update_conversation_message_count();

-- 10.6 课程注册触发器
CREATE OR REPLACE FUNCTION update_course_enrollment_stats()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- 增加注册人数
        UPDATE courses
        SET current_enrollments = current_enrollments + 1
        WHERE id = NEW.course_id;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        -- 减少注册人数
        UPDATE courses
        SET current_enrollments = GREATEST(0, current_enrollments - 1)
        WHERE id = OLD.course_id;
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_update_course_enrollment
    AFTER INSERT OR DELETE ON course_enrollments
    FOR EACH ROW EXECUTE FUNCTION update_course_enrollment_stats();

-- 10.7 审计日志触发器
CREATE OR REPLACE FUNCTION audit_trigger_function()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO audit_logs (user_id, action, resource_type, resource_id, new_values, created_at)
        VALUES (NEW.created_by, 'CREATE', TG_TABLE_NAME, NEW.id, row_to_json(NEW), CURRENT_TIMESTAMP);
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO audit_logs (user_id, action, resource_type, resource_id, old_values, new_values, created_at)
        VALUES (NEW.created_by, 'UPDATE', TG_TABLE_NAME, NEW.id, row_to_json(OLD), row_to_json(NEW), CURRENT_TIMESTAMP);
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO audit_logs (user_id, action, resource_type, resource_id, old_values, created_at)
        VALUES (OLD.created_by, 'DELETE', TG_TABLE_NAME, OLD.id, row_to_json(OLD), CURRENT_TIMESTAMP);
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- 为重要表创建审计触发器
CREATE TRIGGER audit_users_trigger
    AFTER INSERT OR UPDATE OR DELETE ON users
    FOR EACH ROW EXECUTE FUNCTION audit_trigger_function();

CREATE TRIGGER audit_courses_trigger
    AFTER INSERT OR UPDATE OR DELETE ON courses
    FOR EACH ROW EXECUTE FUNCTION audit_trigger_function();

CREATE TRIGGER audit_quizzes_trigger
    AFTER INSERT OR UPDATE OR DELETE ON quizzes
    FOR EACH ROW EXECUTE FUNCTION audit_trigger_function();

-- ============================================
-- 11. 初始数据
-- ============================================

-- 11.1 默认角色
INSERT INTO roles (name, code, description, level, is_system_role) VALUES
('系统管理员', 'super_admin', '系统超级管理员，拥有所有权限', 100, TRUE),
('机构管理员', 'org_admin', '机构管理员，管理本机构所有用户和内容', 80, TRUE),
('培训管理员', 'training_admin', '培训管理员，管理课程和学员', 60, TRUE),
('内容管理员', 'content_admin', '内容管理员，管理课程内容', 50, TRUE),
('数据分析师', 'data_analyst', '数据分析师，查看和分析学习数据', 40, TRUE),
('部门主管', 'department_manager', '部门主管，管理本部门学员', 30, TRUE),
('讲师', 'instructor', '讲师，创建和管理课程内容', 25, TRUE),
('学员', 'learner', '普通学员，学习和参与课程', 10, TRUE);

-- 11.2 默认系统设置
INSERT INTO system_settings (key, value, description, category, is_public) VALUES
('site_name', 'AI培训学习平台', '网站名称', 'general', TRUE),
('site_description', '智能化的AI驱动培训学习平台', '网站描述', 'general', TRUE),
('max_upload_size', '2147483648', '最大文件上传大小(字节)', 'upload', FALSE),
('allowed_file_types', '["pdf","doc","docx","ppt","pptx","mp4","mp3","jpg","png"]', '允许上传的文件类型', 'upload', FALSE),
('default_timezone', 'Asia/Shanghai', '默认时区', 'general', FALSE),
('default_language', 'zh-CN', '默认语言', 'general', FALSE),
('ai_model_default', 'gpt-3.5-turbo', '默认AI模型', 'ai', FALSE),
('flashcard_default_interval', '1', '闪卡默认复习间隔(天)', 'learning', FALSE),
('quiz_passing_score', '60', '测验默认及格分数', 'quiz', FALSE),
('session_timeout', '7200', '会话超时时间(秒)', 'security', FALSE),
('password_min_length', '8', '密码最小长度', 'security', FALSE),
('enable_email_verification', 'true', '是否启用邮箱验证', 'security', FALSE),
('enable_two_factor', 'false', '是否启用双因素认证', 'security', FALSE);

-- 11.3 默认课程分类
INSERT INTO course_categories (name, code, description) VALUES
('信息技术', 'it', 'IT技术相关课程'),
('管理技能', 'management', '管理技能培训课程'),
('语言学习', 'language', '外语学习课程'),
('职业技能', 'professional', '职业技能提升课程'),
('个人发展', 'personal', '个人发展和软技能课程'),
('行业知识', 'industry', '行业专业知识课程');

-- 11.4 默认闪卡标签
INSERT INTO flash_card_tags (name, color, is_system) VALUES
('重要', '#ff4757', TRUE),
('基础', '#3742fa', TRUE),
('进阶', '#2ed573', TRUE),
('概念', '#ffa502', TRUE),
('实践', '#ff6348', TRUE),
('理论', '#5352ed', TRUE);

-- ============================================
-- 12. 性能优化和维护
-- ============================================

-- 12.1 创建统计信息更新函数
CREATE OR REPLACE FUNCTION update_table_statistics()
RETURNS void AS $$
BEGIN
    -- 更新表统计信息以优化查询计划
    ANALYZE users;
    ANALYZE courses;
    ANALYZE course_materials;
    ANALYZE learning_progress;
    ANALYZE quiz_attempts;
    ANALYZE flash_card_reviews;
    ANALYZE ai_conversations;
    ANALYZE learning_behavior_logs;
END;
$$ LANGUAGE plpgsql;

-- 12.2 创建清理过期数据的函数
CREATE OR REPLACE FUNCTION cleanup_expired_data()
RETURNS void AS $$
BEGIN
    -- 清理过期通知
    DELETE FROM notifications
    WHERE expires_at IS NOT NULL AND expires_at < CURRENT_TIMESTAMP;

    -- 清理过期的会话日志
    DELETE FROM learning_behavior_logs
    WHERE created_at < CURRENT_DATE - INTERVAL '1 year';

    -- 清理已删除用户的软删除数据
    UPDATE users
    SET status = 'deleted'
    WHERE status = 'inactive' AND updated_at < CURRENT_DATE - INTERVAL '6 months';
END;
$$ LANGUAGE plpgsql;

-- 12.3 创建数据库维护作业 (需要pg_cron扩展)
-- SELECT cron.schedule('cleanup-job', '0 2 * * *', 'SELECT cleanup_expired_data();');
-- SELECT cron.schedule('update-stats-job', '0 3 * * 0', 'SELECT update_table_statistics();');

-- ============================================
-- 13. 安全设置
-- ============================================

-- 13.1 创建只读用户角色 (可选)
-- CREATE ROLE readonly_user;
-- GRANT SELECT ON ALL TABLES IN SCHEMA public TO readonly_user;

-- 13.2 创建应用用户角色 (可选)
-- CREATE ROLE app_user;
-- GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
-- GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO app_user;

-- 13.3 行级安全策略 (RLS)
-- 启用行级安全
ALTER TABLE course_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE flash_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE flash_card_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_messages ENABLE ROW LEVEL SECURITY;

-- 创建RLS策略示例
CREATE POLICY user_progress_policy ON learning_progress
    FOR ALL TO app_user
    USING (user_id = current_setting('app.current_user_id')::BIGINT);

-- ============================================
-- 数据库架构创建完成
-- ============================================

-- 输出创建完成信息
DO $$
BEGIN
    RAISE NOTICE 'AI培训学习平台数据库架构创建完成！';
    RAISE NOTICE '总共创建了 % 个表', (
        SELECT count(*)
        FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    );
    RAISE NOTICE '总共创建了 % 个索引', (
        SELECT count(*)
        FROM pg_indexes
        WHERE schemaname = 'public'
    );
    RAISE NOTICE '总共创建了 % 个视图', (
        SELECT count(*)
        FROM information_schema.views
        WHERE table_schema = 'public'
    );
    RAISE NOTICE '总共创建了 % 个触发器', (
        SELECT count(*)
        FROM information_schema.triggers
        WHERE trigger_schema = 'public'
    );
    RAISE NOTICE '总共创建了 % 个函数', (
        SELECT count(*)
        FROM information_schema.routines
        WHERE routine_schema = 'public' AND routine_type = 'FUNCTION'
    );
END $$;