-- AI培训学习平台性能优化SQL脚本
-- 执行前请确保已备份数据库

-- =====================================================
-- 1. 核心索引优化
-- =====================================================

-- 1.1 用户表索引优化
-- 用户登录和查询优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_email_status
ON users(email, status) WHERE status != 'DELETED';

-- 用户角色和状态查询优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_role_status_created
ON users(role, status, created_at DESC);

-- 用户名搜索优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_username_gin
ON users USING gin(username gin_trgm_ops);

-- 1.2 课程表索引优化
-- 课程列表查询优化（最常用查询）
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_courses_status_published_rating
ON courses(status, published_at DESC, rating_avg DESC, current_enrollments DESC)
WHERE status = 'PUBLISHED' AND is_public = true;

-- 课程分类查询优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_courses_category_status
ON courses(category_id, status, published_at DESC);

-- 课程创建者查询优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_courses_creator_status
ON courses(created_by, status, created_at DESC);

-- 课程全文搜索优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_courses_title_tags_gin
ON courses USING gin(to_tsvector('chinese', title || ' ' || COALESCE(array_to_string(tags, ' '), '')));

-- 课程难度和时长查询优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_courses_difficulty_hours
ON courses(difficulty_level, estimated_hours)
WHERE status = 'PUBLISHED';

-- 1.3 课程注册表索引优化
-- 用户课程查询优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_enrollments_user_status_accessed
ON course_enrollments(user_id, status, last_accessed_at DESC);

-- 课程学员查询优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_enrollments_course_status
ON course_enrollments(course_id, status, enrolled_at DESC);

-- 学习进度查询优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_enrollments_progress
ON course_enrollments(user_id, course_id, progress_percentage DESC);

-- 1.4 学习进度表索引优化
-- 用户学习记录查询优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_progress_user_course_status
ON learning_progress(user_id, course_id, status, last_accessed_at DESC);

-- 材料学习进度优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_progress_material_user
ON learning_progress(material_id, user_id, status);

-- 学习时间统计优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_progress_time_stats
ON learning_progress(user_id, last_accessed_at DESC, time_spent_seconds DESC);

-- 1.5 测验相关表索引优化
-- 测验列表查询优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_quizzes_course_status
ON quizzes(course_id, status, created_at DESC);

-- 用户测验尝试查询优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_attempts_user_quiz_status
ON quiz_attempts(user_id, quiz_id, status, completed_at DESC);

-- 测验答案查询优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_answers_attempt_question
ON quiz_attempt_answers(attempt_id, question_id);

-- 测验监控日志索引优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_monitoring_attempt_timestamp
ON exam_monitoring_logs(attempt_id, timestamp DESC);

-- 监控事件类型索引
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_monitoring_event_type_timestamp
ON exam_monitoring_logs(event_type, timestamp DESC);

-- 1.6 题库表索引优化
-- 题库查询优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_questionbank_type_difficulty_status
ON question_bank(question_type, difficulty, status, correct_rate DESC);

-- 题库使用频率优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_questionbank_usage_created
ON question_bank(usage_count DESC, created_at DESC);

-- 题库全文搜索优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_questionbank_text_gin
ON question_bank USING gin(to_tsvector('chinese', question_text || ' ' || COALESCE(explanation, '')));

-- 知识点查询优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_questionbank_knowledge_points_gin
ON question_bank USING gin(knowledge_points);

-- 标签查询优化
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_questionbank_tags_gin
ON question_bank USING gin(tags);

-- =====================================================
-- 2. 分区表优化
-- =====================================================

-- 2.1 考试监控日志分区表（按时间分区）
CREATE TABLE IF NOT EXISTS exam_monitoring_logs_partitioned (
    LIKE exam_monitoring_logs INCLUDING ALL
) PARTITION BY RANGE (timestamp);

-- 创建月度分区
CREATE TABLE IF NOT EXISTS exam_monitoring_logs_2024_01
PARTITION OF exam_monitoring_logs_partitioned
FOR VALUES FROM ('2024-01-01') TO ('2024-02-01');

CREATE TABLE IF NOT EXISTS exam_monitoring_logs_2024_02
PARTITION OF exam_monitoring_logs_partitioned
FOR VALUES FROM ('2024-02-01') TO ('2024-03-01');

CREATE TABLE IF NOT EXISTS exam_monitoring_logs_2024_03
PARTITION OF exam_monitoring_logs_partitioned
FOR VALUES FROM ('2024-03-01') TO ('2024-04-01');

-- 2.2 学习进度分区表（按用户ID哈希分区）
CREATE TABLE IF NOT EXISTS learning_progress_partitioned (
    LIKE learning_progress INCLUDING ALL
) PARTITION BY HASH (user_id);

-- 创建用户分区
CREATE TABLE IF NOT EXISTS learning_progress_user_0
PARTITION OF learning_progress_partitioned
FOR VALUES WITH (modulus 4, remainder 0);

CREATE TABLE IF NOT EXISTS learning_progress_user_1
PARTITION OF learning_progress_partitioned
FOR VALUES WITH (modulus 4, remainder 1);

CREATE TABLE IF NOT EXISTS learning_progress_user_2
PARTITION OF learning_progress_partitioned
FOR VALUES WITH (modulus 4, remainder 2);

CREATE TABLE IF NOT EXISTS learning_progress_user_3
PARTITION OF learning_progress_partitioned
FOR VALUES WITH (modulus 4, remainder 3);

-- =====================================================
-- 3. 性能优化视图
-- =====================================================

-- 3.1 课程统计视图
CREATE OR REPLACE VIEW course_statistics AS
SELECT
    c.id,
    c.title,
    c.current_enrollments,
    c.rating_avg,
    c.rating_count,
    c.view_count,
    COUNT(DISTINCT ce.id) as total_enrollments,
    COUNT(DISTINCT CASE WHEN ce.status = 'COMPLETED' THEN ce.id END) as completed_enrollments,
    AVG(CASE WHEN ce.status = 'COMPLETED' THEN ce.progress_percentage END) as avg_completion_rate,
    COUNT(DISTINCT cm.id) as total_materials,
    COUNT(DISTINCT q.id) as total_quizzes
FROM courses c
LEFT JOIN course_enrollments ce ON c.id = ce.course_id
LEFT JOIN course_modules cm ON c.id = cm.course_id
LEFT JOIN quizzes q ON c.id = q.course_id
WHERE c.status = 'PUBLISHED'
GROUP BY c.id, c.title, c.current_enrollments, c.rating_avg, c.rating_count, c.view_count;

-- 3.2 用户学习统计视图
CREATE OR REPLACE VIEW user_learning_statistics AS
SELECT
    u.id,
    u.username,
    u.display_name,
    COUNT(DISTINCT ce.course_id) as enrolled_courses,
    COUNT(DISTINCT CASE WHEN ce.status = 'COMPLETED' THEN ce.course_id END) as completed_courses,
    AVG(ce.progress_percentage) as avg_progress,
    SUM(lp.time_spent_seconds) as total_learning_time,
    COUNT(DISTINCT qa.quiz_id) as attempted_quizzes,
    AVG(qa.score_percentage) as avg_quiz_score,
    COUNT(DISTINCT wa.id) as wrong_answers_count
FROM users u
LEFT JOIN course_enrollments ce ON u.id = ce.user_id
LEFT JOIN learning_progress lp ON u.id = lp.user_id
LEFT JOIN quiz_attempts qa ON u.id = qa.user_id
LEFT JOIN wrong_answers wa ON u.id = wa.user_id
WHERE u.status = 'ACTIVE'
GROUP BY u.id, u.username, u.display_name;

-- 3.3 热门课程视图
CREATE OR REPLACE VIEW popular_courses AS
SELECT
    c.*,
    ce.enrollment_count,
    cs.completed_count,
    cs.avg_completion_rate
FROM courses c
LEFT JOIN (
    SELECT course_id, COUNT(*) as enrollment_count
    FROM course_enrollments
    WHERE enrolled_at >= NOW() - INTERVAL '30 days'
    GROUP BY course_id
) ce ON c.id = ce.course_id
LEFT JOIN (
    SELECT course_id,
           COUNT(*) FILTER (WHERE status = 'COMPLETED') as completed_count,
           AVG(progress_percentage) as avg_completion_rate
    FROM course_enrollments
    GROUP BY course_id
) cs ON c.id = cs.course_id
WHERE c.status = 'PUBLISHED' AND c.is_public = true
ORDER BY ce.enrollment_count DESC, c.rating_avg DESC;

-- =====================================================
-- 4. 存储过程优化
-- =====================================================

-- 4.1 批量更新学习进度存储过程
CREATE OR REPLACE FUNCTION update_learning_progress_batch(
    p_user_id BIGINT,
    p_progress_records JSON
) RETURNS JSON AS $$
DECLARE
    record JSON;
    course_id BIGINT;
    module_id BIGINT;
    material_id BIGINT;
    progress_percentage DECIMAL;
    time_spent_seconds INTEGER;
    result JSON := '[]'::json;
BEGIN
    FOR record IN SELECT * FROM json_array_elements(p_progress_records)
    LOOP
        course_id := (record->>'course_id')::BIGINT;
        module_id := (record->>'module_id')::BIGINT;
        material_id := (record->>'material_id')::BIGINT;
        progress_percentage := (record->>'progress_percentage')::DECIMAL;
        time_spent_seconds := (record->>'time_spent_seconds')::INTEGER;

        INSERT INTO learning_progress (
            user_id, course_id, module_id, material_id,
            progress_percentage, time_spent_seconds,
            last_accessed_at, updated_at
        ) VALUES (
            p_user_id, course_id, module_id, material_id,
            progress_percentage, time_spent_seconds,
            NOW(), NOW()
        )
        ON CONFLICT (user_id, course_id, module_id, material_id)
        DO UPDATE SET
            progress_percentage = GREATEST(learning_progress.progress_percentage, EXCLUDED.progress_percentage),
            time_spent_seconds = learning_progress.time_spent_seconds + EXCLUDED.time_spent_seconds,
            last_accessed_at = NOW(),
            updated_at = NOW()
        RETURNING json_build_object(
            'course_id', course_id,
            'module_id', module_id,
            'material_id', material_id,
            'updated', true
        ) INTO result;

        -- 更新课程注册进度
        IF course_id IS NOT NULL THEN
            UPDATE course_enrollments
            SET
                progress_percentage = (
                    SELECT AVG(progress_percentage)
                    FROM learning_progress
                    WHERE user_id = p_user_id AND course_id = course_id
                ),
                last_accessed_at = NOW()
            WHERE user_id = p_user_id AND course_id = course_id;
        END IF;
    END LOOP;

    RETURN json_build_object('success', true, 'updated_records', result);
END;
$$ LANGUAGE plpgsql;

-- 4.2 课程统计数据更新存储过程
CREATE OR REPLACE FUNCTION update_course_statistics(p_course_id BIGINT) RETURNS VOID AS $$
BEGIN
    UPDATE courses
    SET
        current_enrollments = (
            SELECT COUNT(*)
            FROM course_enrollments
            WHERE course_id = p_course_id
        ),
        rating_avg = COALESCE((
            SELECT AVG(rating)
            FROM course_reviews
            WHERE course_id = p_course_id
        ), 0),
        rating_count = (
            SELECT COUNT(*)
            FROM course_reviews
            WHERE course_id = p_course_id
        ),
        updated_at = NOW()
    WHERE id = p_course_id;
END;
$$ LANGUAGE plpgsql;

-- 4.3 清理过期数据存储过程
CREATE OR REPLACE FUNCTION cleanup_old_data() RETURNS JSON AS $$
DECLARE
    deleted_monitoring_logs INTEGER;
    deleted_old_attempts INTEGER;
    result JSON;
BEGIN
    -- 清理3个月前的监控日志
    DELETE FROM exam_monitoring_logs
    WHERE timestamp < NOW() - INTERVAL '3 months'
    RETURNING deleted_monitoring_logs;

    GET DIAGNOSTICS deleted_monitoring_logs = ROW_COUNT;

    -- 清理6个月前的已放弃测验尝试
    DELETE FROM quiz_attempts
    WHERE status = 'ABANDONED'
    AND started_at < NOW() - INTERVAL '6 months'
    RETURNING deleted_old_attempts;

    GET DIAGNOSTICS deleted_old_attempts = ROW_COUNT;

    -- 更新表统计信息
    ANALYZE exam_monitoring_logs;
    ANALYZE quiz_attempts;

    result := json_build_object(
        'success', true,
        'deleted_monitoring_logs', deleted_monitoring_logs,
        'deleted_old_attempts', deleted_old_attempts,
        'cleanup_time', NOW()
    );

    RETURN result;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 5. 触发器优化
-- =====================================================

-- 5.1 自动更新课程统计触发器
CREATE OR REPLACE FUNCTION trigger_update_course_stats() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' OR TG_OP = 'DELETE' THEN
        PERFORM update_course_statistics(NEW.course_id);
    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.progress_percentage != NEW.progress_percentage THEN
            PERFORM update_course_statistics(NEW.course_id);
        END IF;
    END IF;
    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

-- 创建触发器
DROP TRIGGER IF EXISTS tr_update_course_stats ON course_enrollments;
CREATE TRIGGER tr_update_course_stats
    AFTER INSERT OR UPDATE OR DELETE ON course_enrollments
    FOR EACH ROW EXECUTE FUNCTION trigger_update_course_stats();

-- 5.2 题库使用统计触发器
CREATE OR REPLACE FUNCTION trigger_update_question_usage() RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE question_bank
        SET usage_count = usage_count + 1,
            updated_at = NOW()
        WHERE id = NEW.question_id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 创建触发器
DROP TRIGGER IF EXISTS tr_update_question_usage ON quiz_attempt_answers;
CREATE TRIGGER tr_update_question_usage
    AFTER INSERT ON quiz_attempt_answers
    FOR EACH ROW EXECUTE FUNCTION trigger_update_question_usage();

-- =====================================================
-- 6. 性能监控函数
-- =====================================================

-- 6.1 慢查询监控函数
CREATE OR REPLACE FUNCTION get_slow_queries(min_duration_ms INTEGER DEFAULT 500)
RETURNS TABLE (
    query_text TEXT,
    calls BIGINT,
    total_time DOUBLE PRECISION,
    mean_time DOUBLE PRECISION,
    rows BIGINT
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        pg_stat_statements.query,
        pg_stat_statements.calls,
        pg_stat_statements.total_exec_time,
        pg_stat_statements.mean_exec_time,
        pg_stat_statements.rows
    FROM pg_stat_statements
    WHERE pg_stat_statements.mean_exec_time > min_duration_ms / 1000.0
    ORDER BY pg_stat_statements.mean_exec_time DESC
    LIMIT 20;
END;
$$ LANGUAGE plpgsql;

-- 6.2 索引使用情况分析函数
CREATE OR REPLACE FUNCTION analyze_index_usage()
RETURNS TABLE (
    index_name TEXT,
    table_name TEXT,
    usage_count BIGINT,
    size_mb DOUBLE PRECISION,
    efficiency_score DOUBLE PRECISION
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        schemaname || '.' || indexname as index_name,
        schemaname || '.' || tablename as table_name,
        idx_scan as usage_count,
        pg_size_pretty(pg_relation_size(indexrelid)) as size_mb,
        CASE
            WHEN idx_scan = 0 THEN 0
            ELSE ROUND((idx_scan::DOUBLE PRECISION / (seq_scan + idx_scan)) * 100, 2)
        END as efficiency_score
    FROM pg_stat_user_indexes
    WHERE schemaname = 'public'
    ORDER BY efficiency_score ASC, idx_scan ASC;
END;
$$ LANGUAGE plpgsql;

-- 6.3 表大小和行数统计函数
CREATE OR REPLACE FUNCTION get_table_statistics()
RETURNS TABLE (
    table_name TEXT,
    row_count BIGINT,
    size_mb DOUBLE PRECISION,
    index_size_mb DOUBLE PRECISION,
    total_size_mb DOUBLE PRECISION,
    growth_rate DOUBLE PRECISION
) AS $$
BEGIN
    RETURN QUERY
    SELECT
        schemaname || '.' || tablename as table_name,
        n_tup_ins + n_tup_upd + n_tup_del as row_count,
        pg_size_pretty(pg_total_relation_size(schemaname || '.' || tablename)) as size_mb,
        pg_size_pretty(pg_indexes_size(schemaname || '.' || tablename)) as index_size_mb,
        pg_size_pretty(pg_total_relation_size(schemaname || '.' || tablename)) as total_size_mb,
        ROUND(((n_tup_ins + n_tup_upd) - n_tup_del)::DOUBLE PRECISION /
              GREATEST(n_tup_ins + n_tup_upd + n_tup_del, 1) * 100, 2) as growth_rate
    FROM pg_stat_user_tables
    WHERE schemaname = 'public'
    ORDER BY pg_total_relation_size(schemaname || '.' || tablename) DESC;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 7. 数据库配置优化建议
-- =====================================================

-- 创建配置建议视图
CREATE OR REPLACE VIEW performance_recommendations AS
SELECT
    '增加shared_buffers' as recommendation,
    '建议将shared_buffers设置为系统内存的25%' as description,
    'ALTER SYSTEM SET shared_buffers = ''256MB''' as sql_command
UNION ALL
SELECT
    '优化work_mem' as recommendation,
    '增加排序和哈希操作的内存分配' as description,
    'ALTER SYSTEM SET work_mem = ''4MB''' as sql_command
UNION ALL
SELECT
    '增加maintenance_work_mem' as recommendation,
    '优化索引创建和维护操作' as description,
    'ALTER SYSTEM SET maintenance_work_mem = ''64MB''' as sql_command
UNION ALL
SELECT
    '启用并行查询' as recommendation,
    '提高大查询的处理性能' as description,
    'ALTER SYSTEM SET max_parallel_workers_per_gather = 4' as sql_command
UNION ALL
SELECT
    '优化checkpoint配置' as recommendation,
    '减少磁盘I/O压力' as description,
    'ALTER SYSTEM SET checkpoint_completion_target = 0.9' as sql_command;

-- =====================================================
-- 8. 定期维护任务
-- =====================================================

-- 创建定期维护任务函数
CREATE OR REPLACE FUNCTION daily_maintenance() RETURNS VOID AS $$
BEGIN
    -- 更新表统计信息
    ANALYZE;

    -- 重建索引碎片
    REINDEX DATABASE CONCURRENTLY;

    -- 清理过期数据
    PERFORM cleanup_old_data();

    -- 更新课程统计
    UPDATE courses
    SET updated_at = NOW()
    WHERE status = 'PUBLISHED'
    AND updated_at < NOW() - INTERVAL '1 day';

    RAISE NOTICE 'Daily maintenance completed at %', NOW();
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 执行说明
-- =====================================================

/*
执行顺序：

1. 首先备份数据库：
   pg_dump -h localhost -U username -d database_name > backup.sql

2. 执行索引创建（使用CONCURRENTLY避免锁表）：
   \i performance_optimization.sql

3. 启用必要扩展：
   CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
   CREATE EXTENSION IF NOT EXISTS pg_trgm;

4. 配置数据库参数：
   - 在postgresql.conf中调整推荐参数
   - 重启PostgreSQL服务

5. 设置定期维护任务：
   - 使用cron或pgAgent设置定时任务
   - 每天执行daily_maintenance()函数

6. 监控性能：
   - 定期执行get_slow_queries()检查慢查询
   - 使用analyze_index_usage()监控索引效率
   - 通过get_table_statistics()监控表增长

注意事项：
- 使用CONCURRENTLY创建索引不会锁表，但耗时较长
- 分区表需要定期创建新分区
- 定期执行VACUUM和ANALYZE保持性能
- 监控磁盘空间，特别是日志表的快速增长
*/