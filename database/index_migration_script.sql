-- 索引迁移脚本
-- 用于安全地创建和验证索引

-- =====================================================
-- 1. 索引创建前的准备和检查
-- =====================================================

-- 创建索引管理函数
CREATE OR REPLACE FUNCTION create_index_if_not_exists(
    index_name TEXT,
    table_name TEXT,
    index_definition TEXT,
    is_concurrent BOOLEAN DEFAULT true
) RETURNS BOOLEAN AS $$
DECLARE
    index_exists BOOLEAN;
    sql_statement TEXT;
BEGIN
    -- 检查索引是否已存在
    SELECT EXISTS (
        SELECT 1 FROM pg_indexes
        WHERE indexname = index_name
        AND schemaname = 'public'
    ) INTO index_exists;

    IF index_exists THEN
        RAISE NOTICE 'Index % already exists, skipping', index_name;
        RETURN false;
    END IF;

    -- 构建SQL语句
    IF is_concurrent THEN
        sql_statement := 'CREATE INDEX CONCURRENTLY ' || index_name || ' ON ' || table_name || ' ' || index_definition;
    ELSE
        sql_statement := 'CREATE INDEX ' || index_name || ' ON ' || table_name || ' ' || index_definition;
    END IF;

    -- 执行索引创建
    EXECUTE sql_statement;
    RAISE NOTICE 'Index % created successfully', index_name;

    RETURN true;
END;
$$ LANGUAGE plpgsql;

-- 创建索引验证函数
CREATE OR REPLACE FUNCTION validate_index_usage(
    index_name TEXT,
    min_usage_count INTEGER DEFAULT 10
) RETURNS JSON AS $$
DECLARE
    usage_info RECORD;
    result JSON;
BEGIN
    -- 获取索引使用情况
    SELECT
        idx_scan as usage_count,
        idx_tup_read as tuples_read,
        idx_tup_fetch as tuples_fetched,
        pg_size_pretty(pg_relation_size(indexrelid)) as index_size
    INTO usage_info
    FROM pg_stat_user_indexes
    WHERE indexname = index_name;

    IF NOT FOUND THEN
        RETURN json_build_object(
            'success', false,
            'error', 'Index not found',
            'index_name', index_name
        );
    END IF;

    result := json_build_object(
        'success', true,
        'index_name', index_name,
        'usage_count', usage_info.usage_count,
        'tuples_read', usage_info.tuples_read,
        'tuples_fetched', usage_info.tuples_fetched,
        'index_size', usage_info.index_size,
        'is_used_effectively', usage_info.usage_count >= min_usage_count,
        'recommendation', CASE
            WHEN usage_info.usage_count = 0 THEN 'Consider dropping this unused index'
            WHEN usage_info.usage_count < min_usage_count THEN 'Monitor this index for potential removal'
            ELSE 'Index is being used effectively'
        END
    );

    RETURN result;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 2. 分批创建核心索引
-- =====================================================

-- 批次1: 用户相关索引
DO $$
DECLARE
    created_count INTEGER := 0;
BEGIN
    -- 用户邮箱和状态索引
    IF PERFORM create_index_if_not_exists(
        'idx_users_email_status',
        'users(email, status)',
        'WHERE status != ''DELETED'''
    ) THEN created_count := created_count + 1; END IF;

    -- 用户角色和状态索引
    IF PERFORM create_index_if_not_exists(
        'idx_users_role_status_created',
        'users(role, status, created_at DESC)'
    ) THEN created_count := created_count + 1; END IF;

    -- 用户名全文搜索索引
    IF PERFORM create_index_if_not_exists(
        'idx_users_username_gin',
        'users USING gin(username gin_trgm_ops)'
    ) THEN created_count := created_count + 1; END IF;

    RAISE NOTICE 'Batch 1 completed: % indexes created', created_count;
END $$;

-- 批次2: 课程相关索引
DO $$
DECLARE
    created_count INTEGER := 0;
BEGIN
    -- 课程列表查询索引
    IF PERFORM create_index_if_not_exists(
        'idx_courses_status_published_rating',
        'courses(status, published_at DESC, rating_avg DESC, current_enrollments DESC)',
        'WHERE status = ''PUBLISHED'' AND is_public = true'
    ) THEN created_count := created_count + 1; END IF;

    -- 课程分类查询索引
    IF PERFORM create_index_if_not_exists(
        'idx_courses_category_status',
        'courses(category_id, status, published_at DESC)'
    ) THEN created_count := created_count + 1; END IF;

    -- 课程创建者查询索引
    IF PERFORM create_index_if_not_exists(
        'idx_courses_creator_status',
        'courses(created_by, status, created_at DESC)'
    ) THEN created_count := created_count + 1; END IF;

    -- 课程全文搜索索引
    IF PERFORM create_index_if_not_exists(
        'idx_courses_title_tags_gin',
        'courses USING gin(to_tsvector(''chinese'', title || '' '' || COALESCE(array_to_string(tags, '' ''), '''')))'
    ) THEN created_count := created_count + 1; END IF;

    -- 课程难度和时长索引
    IF PERFORM create_index_if_not_exists(
        'idx_courses_difficulty_hours',
        'courses(difficulty_level, estimated_hours)',
        'WHERE status = ''PUBLISHED'''
    ) THEN created_count := created_count + 1; END IF;

    RAISE NOTICE 'Batch 2 completed: % indexes created', created_count;
END $$;

-- 批次3: 课程注册相关索引
DO $$
DECLARE
    created_count INTEGER := 0;
BEGIN
    -- 用户课程查询索引
    IF PERFORM create_index_if_not_exists(
        'idx_enrollments_user_status_accessed',
        'course_enrollments(user_id, status, last_accessed_at DESC)'
    ) THEN created_count := created_count + 1; END IF;

    -- 课程学员查询索引
    IF PERFORM create_index_if_not_exists(
        'idx_enrollments_course_status',
        'course_enrollments(course_id, status, enrolled_at DESC)'
    ) THEN created_count := created_count + 1; END IF;

    -- 学习进度查询索引
    IF PERFORM create_index_if_not_exists(
        'idx_enrollments_progress',
        'course_enrollments(user_id, course_id, progress_percentage DESC)'
    ) THEN created_count := created_count + 1; END IF;

    RAISE NOTICE 'Batch 3 completed: % indexes created', created_count;
END $$;

-- 批次4: 学习进度相关索引
DO $$
DECLARE
    created_count INTEGER := 0;
BEGIN
    -- 用户学习记录索引
    IF PERFORM create_index_if_not_exists(
        'idx_progress_user_course_status',
        'learning_progress(user_id, course_id, status, last_accessed_at DESC)'
    ) THEN created_count := created_count + 1; END IF;

    -- 材料学习进度索引
    IF PERFORM create_index_if_not_exists(
        'idx_progress_material_user',
        'learning_progress(material_id, user_id, status)'
    ) THEN created_count := created_count + 1; END IF;

    -- 学习时间统计索引
    IF PERFORM create_index_if_not_exists(
        'idx_progress_time_stats',
        'learning_progress(user_id, last_accessed_at DESC, time_spent_seconds DESC)'
    ) THEN created_count := created_count + 1; END IF;

    RAISE NOTICE 'Batch 4 completed: % indexes created', created_count;
END $$;

-- 批次5: 测验相关索引
DO $$
DECLARE
    created_count INTEGER := 0;
BEGIN
    -- 测验列表查询索引
    IF PERFORM create_index_if_not_exists(
        'idx_quizzes_course_status',
        'quizzes(course_id, status, created_at DESC)'
    ) THEN created_count := created_count + 1; END IF;

    -- 用户测验尝试索引
    IF PERFORM create_index_if_not_exists(
        'idx_attempts_user_quiz_status',
        'quiz_attempts(user_id, quiz_id, status, completed_at DESC)'
    ) THEN created_count := created_count + 1; END IF;

    -- 测验答案查询索引
    IF PERFORM create_index_if_not_exists(
        'idx_answers_attempt_question',
        'quiz_attempt_answers(attempt_id, question_id)'
    ) THEN created_count := created_count + 1; END IF;

    -- 测验监控日志索引
    IF PERFORM create_index_if_not_exists(
        'idx_monitoring_attempt_timestamp',
        'exam_monitoring_logs(attempt_id, timestamp DESC)'
    ) THEN created_count := created_count + 1; END IF;

    -- 监控事件类型索引
    IF PERFORM create_index_if_not_exists(
        'idx_monitoring_event_type_timestamp',
        'exam_monitoring_logs(event_type, timestamp DESC)'
    ) THEN created_count := created_count + 1; END IF;

    RAISE NOTICE 'Batch 5 completed: % indexes created', created_count;
END $$;

-- 批次6: 题库相关索引
DO $$
DECLARE
    created_count INTEGER := 0;
BEGIN
    -- 题库查询索引
    IF PERFORM create_index_if_not_exists(
        'idx_questionbank_type_difficulty_status',
        'question_bank(question_type, difficulty, status, correct_rate DESC)'
    ) THEN created_count := created_count + 1; END IF;

    -- 题库使用频率索引
    IF PERFORM create_index_if_not_exists(
        'idx_questionbank_usage_created',
        'question_bank(usage_count DESC, created_at DESC)'
    ) THEN created_count := created_count + 1; END IF;

    -- 题库全文搜索索引
    IF PERFORM create_index_if_not_exists(
        'idx_questionbank_text_gin',
        'question_bank USING gin(to_tsvector(''chinese'', question_text || '' '' || COALESCE(explanation, '''')))'
    ) THEN created_count := created_count + 1; END IF;

    -- 知识点查询索引
    IF PERFORM create_index_if_not_exists(
        'idx_questionbank_knowledge_points_gin',
        'question_bank USING gin(knowledge_points)'
    ) THEN created_count := created_count + 1; END IF;

    -- 标签查询索引
    IF PERFORM create_index_if_not_exists(
        'idx_questionbank_tags_gin',
        'question_bank USING gin(tags)'
    ) THEN created_count := created_count + 1; END IF;

    RAISE NOTICE 'Batch 6 completed: % indexes created', created_count;
END $$;

-- =====================================================
-- 3. 索引创建后的验证和报告
-- =====================================================

-- 创建索引验证报告函数
CREATE OR REPLACE FUNCTION generate_index_report() RETURNS JSON AS $$
DECLARE
    report JSON;
    index_info JSON;
    unused_indexes JSON;
    total_indexes INTEGER;
    used_indexes INTEGER;
BEGIN
    -- 获取所有索引统计
    SELECT json_agg(
        json_build_object(
            'index_name', indexname,
            'table_name', tablename,
            'usage_count', idx_scan,
            'size_mb', pg_size_pretty(pg_relation_size(indexrelid)),
            'efficiency_score', CASE
                WHEN idx_scan = 0 THEN 0
                ELSE ROUND((idx_scan::DOUBLE PRECISION / (seq_scan + idx_scan)) * 100, 2)
            END
        )
    ) INTO index_info
    FROM pg_stat_user_indexes
    WHERE schemaname = 'public';

    -- 获取未使用的索引
    SELECT json_agg(
        json_build_object(
            'index_name', indexname,
            'table_name', tablename,
            'size_mb', pg_size_pretty(pg_relation_size(indexrelid))
        )
    ) INTO unused_indexes
    FROM pg_stat_user_indexes
    WHERE schemaname = 'public' AND idx_scan = 0;

    -- 计算使用统计
    SELECT COUNT(*) INTO total_indexes FROM pg_stat_user_indexes WHERE schemaname = 'public';
    SELECT COUNT(*) INTO used_indexes FROM pg_stat_user_indexes WHERE schemaname = 'public' AND idx_scan > 0;

    -- 生成报告
    report := json_build_object(
        'generated_at', NOW(),
        'total_indexes', total_indexes,
        'used_indexes', used_indexes,
        'unused_count', total_indexes - used_indexes,
        'usage_rate', ROUND((used_indexes::DOUBLE PRECISION / total_indexes) * 100, 2),
        'index_details', index_info,
        'unused_indexes', unused_indexes,
        'recommendations', CASE
            WHEN (total_indexes - used_indexes) > total_indexes * 0.2 THEN 'Too many unused indexes, consider optimization'
            WHEN used_indexes < total_indexes * 0.7 THEN 'Many indexes have low usage, review query patterns'
            ELSE 'Index usage looks good'
        END
    );

    RETURN report;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 4. 自动化维护脚本
-- =====================================================

-- 创建定期索引维护函数
CREATE OR REPLACE FUNCTION maintain_indexes() RETURNS JSON AS $$
DECLARE
    maintenance_result JSON;
    fragmented_indexes JSON;
    rebuilt_count INTEGER := 0;
BEGIN
    -- 查找碎片化的索引
    SELECT json_agg(
        json_build_object(
            'index_name', indexname,
            'table_name', tablename,
            'bloat_size', pg_size_pretty(pg_relation_size(indexrelid) - pg_relation_size(indrelid)),
            'bloat_percentage', ROUND(
                ((pg_relation_size(indexrelid) - pg_relation_size(indrelid))::DOUBLE PRECISION /
                 pg_relation_size(indexrelid)) * 100, 2
            )
        )
    ) INTO fragmented_indexes
    FROM pg_stat_user_indexes psi
    JOIN pg_index pi ON psi.indexrelid = pi.indexrelid
    JOIN pg_class indrel ON pi.indrelid = indrel.oid
    WHERE psi.schemaname = 'public'
    AND ((pg_relation_size(psi.indexrelid) - pg_relation_size(indrel.oid))::DOUBLE PRECISION /
         pg_relation_size(psi.indexrelid)) > 0.3; -- 碎片超过30%

    -- 重建碎片化的索引（示例，实际执行需要谨慎）
    -- 这里只是记录，实际重建需要在维护窗口执行

    maintenance_result := json_build_object(
        'maintenance_time', NOW(),
        'fragmented_indexes_found', COALESCE(json_array_length(fragmented_indexes), 0),
        'fragmented_indexes', fragmented_indexes,
        'rebuilt_count', rebuilt_count,
        'recommendation', CASE
            WHEN json_array_length(fragmented_indexes) > 5 THEN 'Consider scheduling index rebuild during maintenance window'
            ELSE 'Indexes are in good condition'
        END
    );

    RETURN maintenance_result;
END;
$$ LANGUAGE plpgsql;

-- =====================================================
-- 5. 执行建议和注意事项
-- =====================================================

-- 创建执行建议文档
DO $$
BEGIN
    RAISE NOTICE '====================================================';
    RAISE NOTICE '索引迁移执行完成';
    RAISE NOTICE '====================================================';
    RAISE NOTICE '';
    RAISE NOTICE '执行步骤：';
    RAISE NOTICE '1. 检查索引创建状态：';
    RAISE NOTICE '   SELECT * FROM pg_indexes WHERE schemaname = ''public'';';
    RAISE NOTICE '';
    RAISE NOTICE '2. 生成索引使用报告：';
    RAISE NOTICE '   SELECT generate_index_report();';
    RAISE NOTICE '';
    RAISE NOTICE '3. 监控索引使用情况：';
    RAISE NOTICE '   SELECT indexname, idx_scan, idx_tup_read FROM pg_stat_user_indexes;';
    RAISE NOTICE '';
    RAISE NOTICE '4. 定期维护建议：';
    RAISE NOTICE '   SELECT maintain_indexes();';
    RAISE NOTICE '';
    RAISE NOTICE '注意事项：';
    RAISE NOTICE '- 使用CONCURRENTLY创建索引避免锁表';
    RAISE NOTICE '- 监控索引使用情况，删除未使用的索引';
    RAISE NOTICE '- 定期执行VACUUM和ANALYZE';
    RAISE NOTICE '- 在维护窗口重建碎片化索引';
    RAISE NOTICE '====================================================';
END $$;

-- 创建监控视图
CREATE OR REPLACE VIEW index_performance_dashboard AS
SELECT
    psi.indexname,
    psi.tablename,
    psi.idx_scan as usage_count,
    psi.idx_tup_read as tuples_read,
    psi.idx_tup_fetch as tuples_fetched,
    pg_size_pretty(pg_relation_size(psi.indexrelid)) as index_size,
    ROUND(((pg_relation_size(psi.indexrelid) - pg_relation_size(pi.indrelid))::DOUBLE PRECISION /
           pg_relation_size(psi.indexrelid)) * 100, 2) as bloat_percentage,
    CASE
        WHEN psi.idx_scan = 0 THEN 'UNUSED'
        WHEN psi.idx_scan < 10 THEN 'LOW_USAGE'
        WHEN psi.idx_scan < 100 THEN 'MEDIUM_USAGE'
        ELSE 'HIGH_USAGE'
    END as usage_category,
    CASE
        WHEN ((pg_relation_size(psi.indexrelid) - pg_relation_size(pi.indrelid))::DOUBLE PRECISION /
              pg_relation_size(psi.indexrelid)) > 0.3 THEN 'HIGH_BLOAT'
        WHEN ((pg_relation_size(psi.indexrelid) - pg_relation_size(pi.indrelid))::DOUBLE PRECISION /
              pg_relation_size(psi.indexrelid)) > 0.1 THEN 'MEDIUM_BLOAT'
        ELSE 'LOW_BLOAT'
    END as bloat_category
FROM pg_stat_user_indexes psi
JOIN pg_index pi ON psi.indexrelid = pi.indexrelid
WHERE psi.schemaname = 'public'
ORDER BY psi.idx_scan DESC;

/*
使用说明：

1. 执行迁移脚本：
   \i index_migration_script.sql

2. 检查执行结果：
   SELECT * FROM index_performance_dashboard;

3. 监控索引使用：
   SELECT indexname, usage_count, usage_category FROM index_performance_dashboard;

4. 查找未使用的索引：
   SELECT * FROM index_performance_dashboard WHERE usage_category = 'UNUSED';

5. 查找需要重建的索引：
   SELECT * FROM index_performance_dashboard WHERE bloat_category = 'HIGH_BLOAT';

6. 生成完整报告：
   SELECT generate_index_report();

注意：CONCURRENTLY创建索引不能在事务块中执行，确保脚本在事务外运行。
*/