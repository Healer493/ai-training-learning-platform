-- ============================================
-- 文件管理系统增强表结构
-- ============================================

-- 文件处理状态枚举
CREATE TYPE file_processing_status AS ENUM (
    'uploading',      -- 上传中
    'processing',     -- 处理中
    'completed',      -- 完成
    'failed',         -- 失败
    'scanning',       -- 安全扫描中
    'quarantined',    -- 隔离
    'transcoding',    -- 转码中
    'optimizing'      -- 优化中
);

-- 文件访问权限枚举
CREATE TYPE file_access_level AS ENUM (
    'private',        -- 私有
    'organization',   -- 组织内
    'course',         -- 课程内
    'public'          -- 公开
);

-- 文件存储类型枚举
CREATE TYPE storage_type AS ENUM (
    'local',          -- 本地存储
    's3',            -- AWS S3
    'oss',           -- 阿里云OSS
    'cdn'            -- CDN
);

-- 上传任务表
CREATE TABLE upload_tasks (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    task_id UUID DEFAULT uuid_generate_v4() UNIQUE NOT NULL,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    organization_id BIGINT REFERENCES organizations(id) ON DELETE SET NULL,

    -- 文件基本信息
    original_file_name VARCHAR(1000) NOT NULL,
    file_name VARCHAR(1000) NOT NULL,
    file_path VARCHAR(2000),
    file_size BIGINT NOT NULL,
    file_type VARCHAR(100) NOT NULL,
    mime_type VARCHAR(200) NOT NULL,
    file_hash VARCHAR(128), -- SHA-256 hash for integrity

    -- 上传配置
    chunk_size INTEGER DEFAULT 5242880, -- 5MB chunks
    total_chunks INTEGER NOT NULL,
    uploaded_chunks INTEGER DEFAULT 0,

    -- 处理状态
    status file_processing_status DEFAULT 'uploading',
    progress DECIMAL(5,2) DEFAULT 0.00,
    error_message TEXT,

    -- 存储信息
    storage_type storage_type DEFAULT 'local',
    storage_path VARCHAR(2000),
    storage_bucket VARCHAR(200),
    storage_region VARCHAR(100),

    -- 访问控制
    access_level file_access_level DEFAULT 'private',
    access_token VARCHAR(256),
    expires_at TIMESTAMP WITH TIME ZONE,

    -- 元数据
    metadata JSONB DEFAULT '{}',
    tags TEXT[],

    -- 安全扫描
    is_scanned BOOLEAN DEFAULT FALSE,
    scan_result VARCHAR(50),
    scan_at TIMESTAMP WITH TIME ZONE,

    -- 时间戳
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP WITH TIME ZONE
);

-- 文件分片表
CREATE TABLE file_chunks (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    upload_task_id BIGINT NOT NULL REFERENCES upload_tasks(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    chunk_size BIGINT NOT NULL,
    chunk_hash VARCHAR(128),
    storage_path VARCHAR(2000),
    is_uploaded BOOLEAN DEFAULT FALSE,
    upload_started_at TIMESTAMP WITH TIME ZONE,
    upload_completed_at TIMESTAMP WITH TIME ZONE,

    UNIQUE(upload_task_id, chunk_index)
);

-- 文件处理任务表
CREATE TABLE file_processing_tasks (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    task_id UUID DEFAULT uuid_generate_v4() UNIQUE NOT NULL,
    upload_task_id BIGINT NOT NULL REFERENCES upload_tasks(id) ON DELETE CASCADE,

    -- 处理类型
    processing_type VARCHAR(50) NOT NULL, -- 'video_compress', 'pdf_preview', 'image_resize', etc.
    status file_processing_status DEFAULT 'processing',
    progress DECIMAL(5,2) DEFAULT 0.00,

    -- 输入输出
    input_file_path VARCHAR(2000),
    output_file_paths TEXT[],

    -- 处理参数
    processing_params JSONB DEFAULT '{}',
    result_metadata JSONB DEFAULT '{}',

    -- 错误处理
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,
    max_retries INTEGER DEFAULT 3,

    -- 时间戳
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    started_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE
);

-- 文件版本管理表
CREATE TABLE file_versions (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    upload_task_id BIGINT NOT NULL REFERENCES upload_tasks(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,

    -- 版本信息
    version_name VARCHAR(200),
    version_description TEXT,
    file_size BIGINT NOT NULL,
    file_hash VARCHAR(128),

    -- 差异信息
    parent_version_id BIGINT REFERENCES file_versions(id),
    change_summary TEXT,

    -- 状态
    is_current BOOLEAN DEFAULT FALSE,
    status entity_status DEFAULT 'active',

    -- 元数据
    metadata JSONB DEFAULT '{}',

    -- 时间戳
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    created_by BIGINT REFERENCES users(id)
);

-- 文件预览表
CREATE TABLE file_previews (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    upload_task_id BIGINT NOT NULL REFERENCES upload_tasks(id) ON DELETE CASCADE,

    -- 预览类型
    preview_type VARCHAR(50) NOT NULL, -- 'thumbnail', 'video_preview', 'pdf_preview', etc.
    format VARCHAR(20), -- 'jpg', 'png', 'mp4', etc.

    -- 文件信息
    file_path VARCHAR(2000),
    file_size BIGINT,
    width INTEGER,
    height INTEGER,
    duration_seconds INTEGER,

    -- 访问信息
    access_url VARCHAR(2000),
    is_public BOOLEAN DEFAULT FALSE,
    expires_at TIMESTAMP WITH TIME ZONE,

    -- 元数据
    metadata JSONB DEFAULT '{}',

    -- 时间戳
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- CDN配置表
CREATE TABLE cdn_configurations (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    organization_id BIGINT REFERENCES organizations(id) ON DELETE CASCADE,

    -- CDN提供商
    provider VARCHAR(50) NOT NULL, -- 'cloudflare', 'aliyun', 'aws', etc.
    config_name VARCHAR(100) NOT NULL,

    -- 配置信息
    domain VARCHAR(500),
    zone_id VARCHAR(200),
    api_key_encrypted TEXT,
    api_secret_encrypted TEXT,

    -- 配置参数
    config_params JSONB DEFAULT '{}',

    -- 状态
    is_active BOOLEAN DEFAULT FALSE,
    status entity_status DEFAULT 'active',

    -- 时间戳
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(organization_id, config_name)
);

-- 文件访问日志表
CREATE TABLE file_access_logs (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    upload_task_id BIGINT NOT NULL REFERENCES upload_tasks(id) ON DELETE CASCADE,
    user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,

    -- 访问信息
    access_type VARCHAR(50) NOT NULL, -- 'download', 'preview', 'stream', etc.
    ip_address INET,
    user_agent TEXT,
    referer VARCHAR(1000),

    -- 地理位置信息
    country VARCHAR(100),
    city VARCHAR(100),

    -- 访问结果
    status VARCHAR(50) NOT NULL, -- 'success', 'failed', 'blocked'
    bytes_transferred BIGINT,
    error_message TEXT,

    -- 时间戳
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 存储配额表
CREATE TABLE storage_quotas (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    organization_id BIGINT REFERENCES organizations(id) ON DELETE CASCADE,
    user_id BIGINT REFERENCES users(id) ON DELETE CASCADE,

    -- 配额设置
    quota_type VARCHAR(50) NOT NULL, -- 'organization', 'user'
    max_storage_size BIGINT NOT NULL, -- bytes
    max_file_count INTEGER,
    max_file_size BIGINT,

    -- 使用情况
    used_storage_size BIGINT DEFAULT 0,
    used_file_count INTEGER DEFAULT 0,

    -- 文件类型限制
    allowed_file_types TEXT[],
    blocked_file_types TEXT[],

    -- 状态
    is_active BOOLEAN DEFAULT TRUE,
    expires_at TIMESTAMP WITH TIME ZONE,

    -- 时间戳
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(organization_id, user_id, quota_type)
);

-- 文件安全扫描结果表
CREATE TABLE file_security_scans (
    id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
    upload_task_id BIGINT NOT NULL REFERENCES upload_tasks(id) ON DELETE CASCADE,

    -- 扫描信息
    scan_engine VARCHAR(100) NOT NULL, -- 'clamav', 'virustotal', etc.
    scan_version VARCHAR(50),

    -- 扫描结果
    is_clean BOOLEAN NOT NULL,
    threat_type VARCHAR(100),
    threat_name VARCHAR(200),
    threat_level VARCHAR(20), -- 'low', 'medium', 'high', 'critical'

    -- 扫描详情
    scan_details JSONB DEFAULT '{}',
    signatures_found TEXT[],

    -- 时间戳
    scanned_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    scan_duration_ms INTEGER
);

-- ============================================
-- 索引定义
-- ============================================

-- 上传任务表索引
CREATE INDEX idx_upload_tasks_user_id ON upload_tasks(user_id);
CREATE INDEX idx_upload_tasks_organization_id ON upload_tasks(organization_id);
CREATE INDEX idx_upload_tasks_status ON upload_tasks(status);
CREATE INDEX idx_upload_tasks_file_hash ON upload_tasks(file_hash);
CREATE INDEX idx_upload_tasks_created_at ON upload_tasks(created_at);
CREATE INDEX idx_upload_tasks_access_token ON upload_tasks(access_token);
CREATE INDEX idx_upload_tasks_metadata ON upload_tasks USING GIN(metadata);

-- 文件分片表索引
CREATE INDEX idx_file_chunks_upload_task_id ON file_chunks(upload_task_id);
CREATE INDEX idx_file_chunks_is_uploaded ON file_chunks(is_uploaded);

-- 文件处理任务表索引
CREATE INDEX idx_file_processing_tasks_upload_task_id ON file_processing_tasks(upload_task_id);
CREATE INDEX idx_file_processing_tasks_status ON file_processing_tasks(status);
CREATE INDEX idx_file_processing_tasks_processing_type ON file_processing_tasks(processing_type);

-- 文件版本表索引
CREATE INDEX idx_file_versions_upload_task_id ON file_versions(upload_task_id);
CREATE INDEX idx_file_versions_is_current ON file_versions(is_current);

-- 文件预览表索引
CREATE INDEX idx_file_previews_upload_task_id ON file_previews(upload_task_id);
CREATE INDEX idx_file_previews_preview_type ON file_previews(preview_type);

-- 文件访问日志表索引
CREATE INDEX idx_file_access_logs_upload_task_id ON file_access_logs(upload_task_id);
CREATE INDEX idx_file_access_logs_user_id ON file_access_logs(user_id);
CREATE INDEX idx_file_access_logs_created_at ON file_access_logs(created_at);
CREATE INDEX idx_file_access_logs_access_type ON file_access_logs(access_type);

-- 存储配额表索引
CREATE INDEX idx_storage_quotas_organization_id ON storage_quotas(organization_id);
CREATE INDEX idx_storage_quotas_user_id ON storage_quotas(user_id);

-- 文件安全扫描表索引
CREATE INDEX idx_file_security_scans_upload_task_id ON file_security_scans(upload_task_id);
CREATE INDEX idx_file_security_scans_is_clean ON file_security_scans(is_clean);

-- ============================================
-- 触发器和函数
-- ============================================

-- 更新上传任务时间戳触发器
CREATE OR REPLACE FUNCTION update_upload_tasks_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_upload_tasks_updated_at
BEFORE UPDATE ON upload_tasks
FOR EACH ROW EXECUTE FUNCTION update_upload_tasks_updated_at();

-- 更新存储配额触发器
CREATE OR REPLACE FUNCTION update_storage_quota_usage()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        -- 更新组织配额
        INSERT INTO storage_quotas (organization_id, user_id, quota_type, max_storage_size, used_storage_size, used_file_count)
        VALUES (NEW.organization_id, NEW.user_id, 'organization',
                (SELECT COALESCE(SUM(max_storage_size), 10737418240) FROM storage_quotas WHERE organization_id = NEW.organization_id AND quota_type = 'organization'),
                NEW.file_size, 1)
        ON CONFLICT (organization_id, user_id, quota_type)
        DO UPDATE SET
            used_storage_size = storage_quotas.used_storage_size + NEW.file_size,
            used_file_count = storage_quotas.used_file_count + 1,
            updated_at = CURRENT_TIMESTAMP;

        -- 更新用户配额
        INSERT INTO storage_quotas (organization_id, user_id, quota_type, max_storage_size, used_storage_size, used_file_count)
        VALUES (NEW.organization_id, NEW.user_id, 'user',
                (SELECT COALESCE(max_storage_size, 1073741824) FROM storage_quotas WHERE user_id = NEW.user_id AND quota_type = 'user' LIMIT 1),
                NEW.file_size, 1)
        ON CONFLICT (organization_id, user_id, quota_type)
        DO UPDATE SET
            used_storage_size = storage_quotas.used_storage_size + NEW.file_size,
            used_file_count = storage_quotas.used_file_count + 1,
            updated_at = CURRENT_TIMESTAMP;

        RETURN NEW;
    END IF;

    RETURN NULL;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_storage_quota_usage
AFTER INSERT ON upload_tasks
FOR EACH ROW EXECUTE FUNCTION update_storage_quota_usage();

-- 获取文件上传进度的函数
CREATE OR REPLACE FUNCTION get_upload_progress(task_id UUID)
RETURNS TABLE (
    progress DECIMAL,
    status VARCHAR,
    uploaded_chunks INTEGER,
    total_chunks INTEGER,
    error_message TEXT
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        ut.progress,
        ut.status::VARCHAR,
        ut.uploaded_chunks,
        ut.total_chunks,
        ut.error_message
    FROM upload_tasks ut
    WHERE ut.task_id = task_id;
END;
$$ LANGUAGE plpgsql;

-- 检查存储配额的函数
CREATE OR REPLACE FUNCTION check_storage_quota(user_id_param BIGINT, organization_id_param BIGINT, file_size_param BIGINT)
RETURNS BOOLEAN AS $$
DECLARE
    quota_used BIGINT;
    quota_limit BIGINT;
BEGIN
    -- 检查用户配额
    SELECT COALESCE(used_storage_size, 0) INTO quota_used
    FROM storage_quotas
    WHERE user_id = user_id_param AND quota_type = 'user' AND is_active = TRUE;

    SELECT COALESCE(max_storage_size, 1073741824) INTO quota_limit
    FROM storage_quotas
    WHERE user_id = user_id_param AND quota_type = 'user' AND is_active = TRUE;

    IF quota_used + file_size_param > quota_limit THEN
        RETURN FALSE;
    END IF;

    -- 检查组织配额
    SELECT COALESCE(used_storage_size, 0) INTO quota_used
    FROM storage_quotas
    WHERE organization_id = organization_id_param AND quota_type = 'organization' AND is_active = TRUE;

    SELECT COALESCE(max_storage_size, 10737418240) INTO quota_limit
    FROM storage_quotas
    WHERE organization_id = organization_id_param AND quota_type = 'organization' AND is_active = TRUE;

    RETURN quota_used + file_size_param <= quota_limit;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- 更新现有表结构
-- ============================================

-- 为course_materials表添加外键关联到upload_tasks
ALTER TABLE course_materials
ADD COLUMN upload_task_id BIGINT REFERENCES upload_tasks(id) ON DELETE SET NULL;

-- 添加文件元数据字段到course_materials
ALTER TABLE course_materials
ADD COLUMN file_metadata JSONB DEFAULT '{}';

-- 创建索引
CREATE INDEX idx_course_materials_upload_task_id ON course_materials(upload_task_id);
CREATE INDEX idx_course_materials_file_metadata ON course_materials USING GIN(file_metadata);