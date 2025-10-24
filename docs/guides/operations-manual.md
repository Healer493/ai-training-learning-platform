# 运维操作手册

## 🎯 概述

本手册提供AI培训学习平台的日常运维操作指南，包括系统维护、监控管理、故障处理、备份恢复等核心运维任务。

## 📋 运维职责概览

### 核心职责
- **系统监控**: 7x24小时系统状态监控
- **故障响应**: 快速响应和处理系统故障
- **性能优化**: 持续监控系统性能并优化
- **安全管理**: 维护系统安全配置和更新
- **备份恢复**: 定期备份和数据恢复演练
- **容量规划**: 评估系统容量和扩展需求

### 运维团队结构
- **运维负责人**: 系统整体运维策略制定
- **系统工程师**: 服务器和基础设施维护
- **监控工程师**: 监控系统和告警管理
- **安全工程师**: 系统安全和漏洞管理
- **数据库管理员**: 数据库性能和维护

---

## 🕐 日常运维任务

### 1. 每日检查清单

#### 系统健康检查 (09:00)
```bash
#!/bin/bash
# scripts/daily-health-check.sh

LOG_FILE="/var/log/ai-training-platform/daily-health.log"
DATE=$(date '+%Y-%m-%d %H:%M:%S')

echo "[$DATE] Starting daily health check..." >> $LOG_FILE

# 检查服务状态
check_service_status() {
    local service=$1
    local status=$(systemctl is-active $service 2>/dev/null)

    if [ "$status" = "active" ]; then
        echo "[$DATE] ✅ $service is running" >> $LOG_FILE
        return 0
    else
        echo "[$DATE] ❌ $service is not running (status: $status)" >> $LOG_FILE
        return 1
    fi
}

# 检查核心服务
services=("docker" "nginx" "fail2ban" "ufw")
for service in "${services[@]}"; do
    check_service_status $service
done

# 检查 Docker 容器
check_docker_containers() {
    echo "[$DATE] Checking Docker containers..." >> $LOG_FILE

    containers=(
        "ai-training-platform-db-prod"
        "ai-training-platform-redis-prod"
        "ai-training-platform-backend-prod"
        "ai-training-platform-frontend-prod"
        "ai-training-platform-nginx-prod"
    )

    for container in "${containers[@]}"; do
        if docker ps --filter "name=$container" --format "table {{.Names}}\t{{.Status}}" | grep -q "Up"; then
            echo "[$DATE] ✅ Container $container is healthy" >> $LOG_FILE
        else
            echo "[$DATE] ❌ Container $container is not healthy" >> $LOG_FILE
            # 发送告警
            curl -X POST "https://api.telegram.org/bot<token>/sendMessage" \
                 -d "chat_id=<chat_id>" \
                 -d "text=🚨 Container $container is down on $(hostname)"
        fi
    done
}

check_docker_containers

# 检查磁盘空间
check_disk_space() {
    local usage=$(df / | awk 'NR==2 {print $5}' | sed 's/%//')
    if [ $usage -gt 85 ]; then
        echo "[$DATE] ⚠️  Disk usage is ${usage}%" >> $LOG_FILE
        # 清理日志文件
        find /var/log -name "*.log" -mtime +7 -delete
        docker system prune -f
    else
        echo "[$DATE] ✅ Disk usage is ${usage}%" >> $LOG_FILE
    fi
}

check_disk_space

# 检查内存使用
check_memory_usage() {
    local usage=$(free | awk 'NR==2{printf "%.2f", $3*100/$2}')
    echo "[$DATE] Memory usage: ${usage}%" >> $LOG_FILE

    if (( $(echo "$usage > 90" | bc -l) )); then
        echo "[$DATE] ⚠️  High memory usage detected" >> $LOG_FILE
    fi
}

check_memory_usage

# 检查网络连接
check_network() {
    if ping -c 1 8.8.8.8 >/dev/null 2>&1; then
        echo "[$DATE] ✅ Network connectivity is OK" >> $LOG_FILE
    else
        echo "[$DATE] ❌ Network connectivity issue" >> $LOG_FILE
    fi
}

check_network

echo "[$DATE] Daily health check completed" >> $LOG_FILE

# 发送每日报告
if grep -q "❌\|⚠️" $LOG_FILE; then
    tail -20 $LOG_FILE | mail -s "Daily Health Report - Issues Detected" admin@your-domain.com
fi
```

#### 应用性能检查 (11:00)
```bash
#!/bin/bash
# scripts/application-performance-check.sh

LOG_FILE="/var/log/ai-training-platform/performance-check.log"
DATE=$(date '+%Y-%m-%d %H:%M:%S')

echo "[$DATE] Starting application performance check..." >> $LOG_FILE

# 检查 API 响应时间
check_api_response_time() {
    local url="http://localhost:5000/health"
    local response_time=$(curl -o /dev/null -s -w '%{time_total}' $url)

    echo "[$DATE] API response time: ${response_time}s" >> $LOG_FILE

    if (( $(echo "$response_time > 1.0" | bc -l) )); then
        echo "[$DATE] ⚠️  Slow API response detected" >> $LOG_FILE
    fi
}

check_api_response_time

# 检查前端加载时间
check_frontend_load_time() {
    local url="http://localhost:3000"
    local load_time=$(curl -o /dev/null -s -w '%{time_total}' $url)

    echo "[$DATE] Frontend load time: ${load_time}s" >> $LOG_FILE

    if (( $(echo "$load_time > 3.0" | bc -l) )); then
        echo "[$DATE] ⚠️  Slow frontend load detected" >> $LOG_FILE
    fi
}

check_frontend_load_time

# 检查数据库连接池
check_database_connections() {
    local connections=$(docker exec ai-training-platform-db-prod psql -U app_user -d ai_training_platform -t -c "SELECT count(*) FROM pg_stat_activity;")
    echo "[$DATE] Database connections: $connections" >> $LOG_FILE

    if [ $connections -gt 80 ]; then
        echo "[$DATE] ⚠️  High database connection count" >> $LOG_FILE
    fi
}

check_database_connections

echo "[$DATE] Application performance check completed" >> $LOG_FILE
```

#### 备份状态检查 (18:00)
```bash
#!/bin/bash
# scripts/backup-status-check.sh

LOG_FILE="/var/log/ai-training-platform/backup-check.log"
DATE=$(date '+%Y-%m-%d %H:%M:%S')
BACKUP_DIR="/opt/ai-training-platform/backups"

echo "[$DATE] Checking backup status..." >> $LOG_FILE

# 检查今日备份
check_today_backup() {
    local today=$(date +%Y%m%d)
    local db_backup=$(find $BACKUP_DIR -name "db_backup_$today*.gpg" | wc -l)
    local files_backup=$(find $BACKUP_DIR -name "files_backup_$today*.gpg" | wc -l)

    if [ $db_backup -gt 0 ]; then
        echo "[$DATE] ✅ Database backup exists for today" >> $LOG_FILE
    else
        echo "[$DATE] ❌ Database backup missing for today" >> $LOG_FILE
    fi

    if [ $files_backup -gt 0 ]; then
        echo "[$DATE] ✅ Files backup exists for today" >> $LOG_FILE
    else
        echo "[$DATE] ❌ Files backup missing for today" >> $LOG_FILE
    fi
}

check_today_backup

# 检查备份文件大小
check_backup_sizes() {
    local latest_backup=$(find $BACKUP_DIR -name "db_backup_*.gpg" -type f -printf '%T@ %p\n' | sort -n | tail -1 | cut -d' ' -f2-)

    if [ -n "$latest_backup" ]; then
        local size=$(du -h "$latest_backup" | cut -f1)
        echo "[$DATE] Latest backup size: $size" >> $LOG_FILE

        # 检查备份文件是否过小 (可能失败)
        local size_bytes=$(stat -c%s "$latest_backup")
        if [ $size_bytes -lt 1048576 ]; then # 1MB
            echo "[$DATE] ⚠️  Backup file seems too small" >> $LOG_FILE
        fi
    fi
}

check_backup_sizes

echo "[$DATE] Backup status check completed" >> $LOG_FILE
```

### 2. 每周维护任务

#### 系统更新 (周日 02:00)
```bash
#!/bin/bash
# scripts/weekly-system-update.sh

LOG_FILE="/var/log/ai-training-platform/system-update.log"
DATE=$(date '+%Y-%m-%d %H:%M:%S')

echo "[$DATE] Starting weekly system update..." >> $LOG_FILE

# 更新系统包
update_system_packages() {
    echo "[$DATE] Updating system packages..." >> $LOG_FILE

    if apt update && apt upgrade -y; then
        echo "[$DATE] ✅ System packages updated successfully" >> $LOG_FILE
    else
        echo "[$DATE] ❌ System package update failed" >> $LOG_FILE
        return 1
    fi
}

# 更新 Docker 镜像
update_docker_images() {
    echo "[$DATE] Updating Docker images..." >> $LOG_FILE

    cd /opt/ai-training-platform

    # 拉取最新基础镜像
    docker pull pgvector/pgvector:pg16
    docker pull redis:7-alpine
    docker pull nginx:alpine

    # 重新构建应用镜像
    docker-compose -f docker-compose.prod.yml build --no-cache

    echo "[$DATE] ✅ Docker images updated" >> $LOG_FILE
}

# 清理系统
cleanup_system() {
    echo "[$DATE] Cleaning up system..." >> $LOG_FILE

    # 清理包缓存
    apt autoremove -y
    apt autoclean

    # 清理 Docker
    docker system prune -af
    docker volume prune -f

    # 清理日志
    journalctl --vacuum-time=7d
    find /var/log -name "*.log" -mtime +30 -delete

    echo "[$DATE] ✅ System cleanup completed" >> $LOG_FILE
}

# 执行更新
if update_system_packages; then
    update_docker_images
    cleanup_system

    # 重启服务 (如果需要)
    if [ -f /var/run/reboot-required ]; then
        echo "[$DATE] ⚠️  System reboot required" >> $LOG_FILE
        # 可以安排在低峰期重启
        # shutdown -r +10 "System will reboot in 10 minutes for updates"
    fi
fi

echo "[$DATE] Weekly system update completed" >> $LOG_FILE
```

#### 数据库维护 (周日 03:00)
```bash
#!/bin/bash
# scripts/weekly-database-maintenance.sh

LOG_FILE="/var/log/ai-training-platform/db-maintenance.log"
DATE=$(date '+%Y-%m-%d %H:%M:%S')

echo "[$DATE] Starting weekly database maintenance..." >> $LOG_FILE

# 数据库性能优化
optimize_database() {
    echo "[$DATE] Optimizing database..." >> $LOG_FILE

    # 更新统计信息
    docker exec ai-training-platform-db-prod psql -U app_user -d ai_training_platform -c "ANALYZE;"

    # 重建索引 (如果需要)
    docker exec ai-training-platform-db-prod psql -U app_user -d ai_training_platform -c "
        SELECT schemaname, tablename, attname, n_distinct, correlation
        FROM pg_stats
        WHERE schemaname = 'public'
        ORDER BY tablename, attname;
    " >> $LOG_FILE

    echo "[$DATE] ✅ Database optimization completed" >> $LOG_FILE
}

# 清理过期数据
cleanup_expired_data() {
    echo "[$DATE] Cleaning up expired data..." >> $LOG_FILE

    # 清理过期会话
    docker exec ai-training-platform-db-prod psql -U app_user -d ai_training_platform -c "
        DELETE FROM user_sessions
        WHERE expires_at < NOW();
    "

    # 清理过期日志 (保留30天)
    docker exec ai-training-platform-db-prod psql -U app_user -d ai_training_platform -c "
        DELETE FROM system_logs
        WHERE created_at < NOW() - INTERVAL '30 days';
    "

    echo "[$DATE] ✅ Expired data cleanup completed" >> $LOG_FILE
}

# 数据库完整性检查
check_database_integrity() {
    echo "[$DATE] Checking database integrity..." >> $LOG_FILE

    # 检查数据库大小
    local db_size=$(docker exec ai-training-platform-db-prod psql -U app_user -d ai_training_platform -t -c "SELECT pg_size_pretty(pg_database_size('ai_training_platform'));")
    echo "[$DATE] Database size: $db_size" >> $LOG_FILE

    # 检查表大小
    docker exec ai-training-platform-db-prod psql -U app_user -d ai_training_platform -c "
        SELECT
            schemaname,
            tablename,
            pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as size
        FROM pg_tables
        WHERE schemaname = 'public'
        ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;
    " >> $LOG_FILE

    echo "[$DATE] ✅ Database integrity check completed" >> $LOG_FILE
}

# 执行维护任务
optimize_database
cleanup_expired_data
check_database_integrity

echo "[$DATE] Weekly database maintenance completed" >> $LOG_FILE
```

---

## 🔄 系统维护操作

### 1. 服务重启

#### 安全重启流程
```bash
#!/bin/bash
# scripts/safe-restart.sh

SERVICE=$1
LOG_FILE="/var/log/ai-training-platform/restart.log"
DATE=$(date '+%Y-%m-%d %H:%M:%S')

if [ -z "$SERVICE" ]; then
    echo "Usage: $0 <service_name>"
    echo "Available services: backend, frontend, nginx, postgres, redis"
    exit 1
fi

echo "[$DATE] Starting safe restart of $SERVICE..." >> $LOG_FILE

case $SERVICE in
    "backend")
        # 优雅关闭后端服务
        echo "[$DATE] Scaling backend service to 0..." >> $LOG_FILE
        docker-compose -f docker-compose.prod.yml up -d --scale backend=0 --no-deps backend

        # 等待服务完全停止
        sleep 30

        # 重新启动服务
        echo "[$DATE] Starting backend service..." >> $LOG_FILE
        docker-compose -f docker-compose.prod.yml up -d --scale backend=2 --no-deps backend

        # 健康检查
        sleep 60
        if curl -f http://localhost:5000/health; then
            echo "[$DATE] ✅ Backend service restarted successfully" >> $LOG_FILE
        else
            echo "[$DATE] ❌ Backend service restart failed" >> $LOG_FILE
            exit 1
        fi
        ;;

    "frontend")
        # 优雅关闭前端服务
        echo "[$DATE] Scaling frontend service to 0..." >> $LOG_FILE
        docker-compose -f docker-compose.prod.yml up -d --scale frontend=0 --no-deps frontend

        # 等待服务完全停止
        sleep 30

        # 重新启动服务
        echo "[$DATE] Starting frontend service..." >> $LOG_FILE
        docker-compose -f docker-compose.prod.yml up -d --scale frontend=2 --no-deps frontend

        # 健康检查
        sleep 60
        if curl -f http://localhost:3000; then
            echo "[$DATE] ✅ Frontend service restarted successfully" >> $LOG_FILE
        else
            echo "[$DATE] ❌ Frontend service restart failed" >> $LOG_FILE
            exit 1
        fi
        ;;

    "nginx")
        echo "[$DATE] Restarting nginx service..." >> $LOG_FILE
        docker-compose -f docker-compose.prod.yml restart nginx

        # 检查配置
        if docker exec ai-training-platform-nginx-prod nginx -t; then
            echo "[$DATE] ✅ Nginx service restarted successfully" >> $LOG_FILE
        else
            echo "[$DATE] ❌ Nginx configuration error" >> $LOG_FILE
            exit 1
        fi
        ;;

    "postgres")
        echo "[$DATE] Restarting postgres service..." >> $LOG_FILE
        docker-compose -f docker-compose.prod.yml restart postgres

        # 等待数据库启动
        sleep 60

        # 健康检查
        if docker exec ai-training-platform-db-prod pg_isready -U app_user -d ai_training_platform; then
            echo "[$DATE] ✅ PostgreSQL service restarted successfully" >> $LOG_FILE
        else
            echo "[$DATE] ❌ PostgreSQL service restart failed" >> $LOG_FILE
            exit 1
        fi
        ;;

    "redis")
        echo "[$DATE] Restarting redis service..." >> $LOG_FILE
        docker-compose -f docker-compose.prod.yml restart redis

        # 等待 Redis 启动
        sleep 30

        # 健康检查
        if docker exec ai-training-platform-redis-prod redis-cli ping; then
            echo "[$DATE] ✅ Redis service restarted successfully" >> $LOG_FILE
        else
            echo "[$DATE] ❌ Redis service restart failed" >> $LOG_FILE
            exit 1
        fi
        ;;

    *)
        echo "Unknown service: $SERVICE"
        exit 1
        ;;
esac

echo "[$DATE] Safe restart of $SERVICE completed" >> $LOG_FILE
```

### 2. 滚动更新

#### 零停机部署
```bash
#!/bin/bash
# scripts/rolling-update.sh

VERSION=$1
LOG_FILE="/var/log/ai-training-platform/rolling-update.log"
DATE=$(date '+%Y-%m-%d %H:%M:%S')

if [ -z "$VERSION" ]; then
    echo "Usage: $0 <version>"
    exit 1
fi

echo "[$DATE] Starting rolling update to version $VERSION..." >> $LOG_FILE

# 备份当前版本
backup_current_version() {
    echo "[$DATE] Backing up current version..." >> $LOG_FILE

    # 标记当前镜像
    docker tag ai-training-platform-backend:latest ai-training-platform-backend:backup-$(date +%Y%m%d-%H%M%S)
    docker tag ai-training-platform-frontend:latest ai-training-platform-frontend:backup-$(date +%Y%m%d-%H%M%S)

    echo "[$DATE] ✅ Current version backed up" >> $LOG_FILE
}

# 更新后端服务
update_backend_service() {
    echo "[$DATE] Updating backend service..." >> $LOG_FILE

    # 构建新版本
    docker-compose -f docker-compose.prod.yml build --no-cache backend

    # 逐个更新实例
    for i in {1..2}; do
        echo "[$DATE] Updating backend instance $i..." >> $LOG_FILE

        # 停止一个实例
        docker-compose -f docker-compose.prod.yml stop backend --scale backend=1

        # 等待其他实例处理完请求
        sleep 30

        # 启动新实例
        docker-compose -f docker-compose.prod.yml up -d --scale backend=2 backend

        # 健康检查
        sleep 60
        if curl -f http://localhost:5000/health; then
            echo "[$DATE] ✅ Backend instance $i updated successfully" >> $LOG_FILE
        else
            echo "[$DATE] ❌ Backend instance $i update failed" >> $LOG_FILE
            # 回滚
            rollback_backend
            exit 1
        fi
    done
}

# 更新前端服务
update_frontend_service() {
    echo "[$DATE] Updating frontend service..." >> $LOG_FILE

    # 构建新版本
    docker-compose -f docker-compose.prod.yml build --no-cache frontend

    # 逐个更新实例
    for i in {1..2}; do
        echo "[$DATE] Updating frontend instance $i..." >> $LOG_FILE

        # 停止一个实例
        docker-compose -f docker-compose.prod.yml stop frontend --scale frontend=1

        # 等待其他实例处理完请求
        sleep 30

        # 启动新实例
        docker-compose -f docker-compose.prod.yml up -d --scale frontend=2 frontend

        # 健康检查
        sleep 60
        if curl -f http://localhost:3000; then
            echo "[$DATE] ✅ Frontend instance $i updated successfully" >> $LOG_FILE
        else
            echo "[$DATE] ❌ Frontend instance $i update failed" >> $LOG_FILE
            # 回滚
            rollback_frontend
            exit 1
        fi
    done
}

# 回滚函数
rollback_backend() {
    echo "[$DATE] Rolling back backend..." >> $LOG_FILE
    # 实现回滚逻辑
}

rollback_frontend() {
    echo "[$DATE] Rolling back frontend..." >> $LOG_FILE
    # 实现回滚逻辑
}

# 执行更新
backup_current_version
update_backend_service
update_frontend_service

echo "[$DATE] Rolling update to version $VERSION completed successfully" >> $LOG_FILE
```

---

## 📊 性能监控和优化

### 1. 性能监控脚本

#### 实时性能监控
```bash
#!/bin/bash
# scripts/performance-monitor.sh

LOG_FILE="/var/log/ai-training-platform/performance-monitor.log"
DATE=$(date '+%Y-%m-%d %H:%M:%S')

# 系统性能指标
collect_system_metrics() {
    echo "[$DATE] Collecting system metrics..." >> $LOG_FILE

    # CPU 使用率
    local cpu_usage=$(top -bn1 | grep "Cpu(s)" | awk '{print $2}' | sed 's/%us,//')
    echo "[$DATE] CPU Usage: ${cpu_usage}%" >> $LOG_FILE

    # 内存使用率
    local mem_usage=$(free | awk 'NR==2{printf "%.2f", $3*100/$2}')
    echo "[$DATE] Memory Usage: ${mem_usage}%" >> $LOG_FILE

    # 磁盘 I/O
    local disk_io=$(iostat -x 1 1 | grep -E "(Device|sda)" | tail -1 | awk '{print $10}')
    echo "[$DATE] Disk I/O Wait: ${disk_io}%" >> $LOG_FILE

    # 网络流量
    local network_rx=$(cat /proc/net/dev | grep eth0 | awk '{print $2}')
    local network_tx=$(cat /proc/net/dev | grep eth0 | awk '{print $10}')
    echo "[$DATE] Network RX: ${network_rx} bytes, TX: ${network_tx} bytes" >> $LOG_FILE
}

# 应用性能指标
collect_application_metrics() {
    echo "[$DATE] Collecting application metrics..." >> $LOG_FILE

    # API 响应时间
    local api_response_time=$(curl -o /dev/null -s -w '%{time_total}' http://localhost:5000/health)
    echo "[$DATE] API Response Time: ${api_response_time}s" >> $LOG_FILE

    # 数据库连接数
    local db_connections=$(docker exec ai-training-platform-db-prod psql -U app_user -d ai_training_platform -t -c "SELECT count(*) FROM pg_stat_activity;")
    echo "[$DATE] Database Connections: $db_connections" >> $LOG_FILE

    # Redis 内存使用
    local redis_memory=$(docker exec ai-training-platform-redis-prod redis-cli info memory | grep used_memory_human | cut -d: -f2 | tr -d '\r')
    echo "[$DATE] Redis Memory Usage: $redis_memory" >> $LOG_FILE

    # 活跃用户数 (如果有统计接口)
    local active_users=$(curl -s http://localhost:5000/api/stats/users/active 2>/dev/null || echo "N/A")
    echo "[$DATE] Active Users: $active_users" >> $LOG_FILE
}

# 检查性能阈值
check_performance_thresholds() {
    echo "[$DATE] Checking performance thresholds..." >> $LOG_FILE

    # CPU 阈值检查
    local cpu_usage=$(top -bn1 | grep "Cpu(s)" | awk '{print $2}' | sed 's/%us,//')
    if (( $(echo "$cpu_usage > 80" | bc -l) )); then
        echo "[$DATE] ⚠️  High CPU usage: ${cpu_usage}%" >> $LOG_FILE
    fi

    # 内存阈值检查
    local mem_usage=$(free | awk 'NR==2{printf "%.2f", $3*100/$2}')
    if (( $(echo "$mem_usage > 85" | bc -l) )); then
        echo "[$DATE] ⚠️  High memory usage: ${mem_usage}%" >> $LOG_FILE
    fi

    # API 响应时间阈值检查
    local api_response_time=$(curl -o /dev/null -s -w '%{time_total}' http://localhost:5000/health)
    if (( $(echo "$api_response_time > 1.0" | bc -l) )); then
        echo "[$DATE] ⚠️  Slow API response: ${api_response_time}s" >> $LOG_FILE
    fi
}

# 执行监控
collect_system_metrics
collect_application_metrics
check_performance_thresholds

echo "[$DATE] Performance monitoring completed" >> $LOG_FILE
```

### 2. 性能优化操作

#### 自动优化脚本
```bash
#!/bin/bash
# scripts/auto-optimization.sh

LOG_FILE="/var/log/ai-training-platform/auto-optimization.log"
DATE=$(date '+%Y-%m-%d %H:%M:%S')

echo "[$DATE] Starting auto-optimization..." >> $LOG_FILE

# 数据库优化
optimize_database() {
    echo "[$DATE] Optimizing database..." >> $LOG_FILE

    # 更新表统计信息
    docker exec ai-training-platform-db-prod psql -U app_user -d ai_training_platform -c "ANALYZE;" 2>/dev/null

    # 清理 dead tuples
    docker exec ai-training-platform-db-prod psql -U app_user -d ai_training_platform -c "VACUUM ANALYZE;" 2>/dev/null

    # 重建索引 (如果碎片化严重)
    docker exec ai-training-platform-db-prod psql -U app_user -d ai_training_platform -c "
        SELECT schemaname, tablename,
               pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) as size,
               (n_dead_tup::float / n_live_tup) * 100 as dead_tuple_ratio
        FROM pg_stat_user_tables
        WHERE n_live_tup > 0
        ORDER BY dead_tuple_ratio DESC;
    " >> $LOG_FILE

    echo "[$DATE] ✅ Database optimization completed" >> $LOG_FILE
}

# Redis 优化
optimize_redis() {
    echo "[$DATE] Optimizing Redis..." >> $LOG_FILE

    # 清理过期键
    docker exec ai-training-platform-redis-prod redis-cli FLUSHEXPIRED 2>/dev/null

    # 内存碎片整理
    docker exec ai-training-platform-redis-prod redis-cli MEMORY PURGE 2>/dev/null

    # 检查内存使用
    local redis_memory=$(docker exec ai-training-platform-redis-prod redis-cli info memory | grep used_memory_human | cut -d: -f2 | tr -d '\r')
    echo "[$DATE] Redis memory usage: $redis_memory" >> $LOG_FILE

    echo "[$DATE] ✅ Redis optimization completed" >> $LOG_FILE
}

# 系统清理
cleanup_system() {
    echo "[$DATE] Cleaning up system..." >> $LOG_FILE

    # 清理临时文件
    find /tmp -type f -mtime +1 -delete 2>/dev/null

    # 清理日志文件
    find /var/log -name "*.log" -size +100M -exec truncate -s 50M {} \; 2>/dev/null

    # 清理 Docker 资源
    docker system prune -f --volumes 2>/dev/null

    # 清理包缓存
    apt autoremove -y 2>/dev/null
    apt autoclean 2>/dev/null

    echo "[$DATE] ✅ System cleanup completed" >> $LOG_FILE
}

# 应用优化
optimize_application() {
    echo "[$DATE] Optimizing application..." >> $LOG_FILE

    # 重启长时间运行的容器
    local old_containers=$(docker ps --format "table {{.Names}}\t{{.Status}}" | grep -E "Up.*[0-9]+ days" | awk '{print $1}')

    for container in $old_containers; do
        echo "[$DATE] Restarting long-running container: $container" >> $LOG_FILE
        docker restart $container 2>/dev/null
    done

    # 检查并重启异常容器
    local unhealthy_containers=$(docker ps --filter "health=unhealthy" --format "{{.Names}}")

    for container in $unhealthy_containers; do
        echo "[$DATE] Restarting unhealthy container: $container" >> $LOG_FILE
        docker restart $container 2>/dev/null
    done

    echo "[$DATE] ✅ Application optimization completed" >> $LOG_FILE
}

# 执行优化
optimize_database
optimize_redis
cleanup_system
optimize_application

echo "[$DATE] Auto-optimization completed" >> $LOG_FILE
```

---

## 🔒 安全运维操作

### 1. 安全检查脚本

#### 日常安全检查
```bash
#!/bin/bash
# scripts/daily-security-check.sh

LOG_FILE="/var/log/ai-training-platform/security-check.log"
DATE=$(date '+%Y-%m-%d %H:%M:%S')

echo "[$DATE] Starting daily security check..." >> $LOG_FILE

# 检查登录失败
check_failed_logins() {
    local failed_logins=$(grep "Failed password" /var/log/auth.log | grep "$(date '+%b %d')" | wc -l)
    echo "[$DATE] Failed login attempts: $failed_logins" >> $LOG_FILE

    if [ $failed_logins -gt 10 ]; then
        echo "[$DATE] ⚠️  High number of failed logins detected" >> $LOG_FILE

        # 分析攻击源IP
        echo "[$DATE] Top attacker IPs:" >> $LOG_FILE
        grep "Failed password" /var/log/auth.log | grep "$(date '+%b %d')" | awk '{print $NF}' | sort | uniq -c | sort -nr | head -5 >> $LOG_FILE
    fi
}

# 检查可疑活动
check_suspicious_activity() {
    # 检查端口扫描
    local port_scans=$(grep "port.*scan" /var/log/auth.log | grep "$(date '+%b %d')" | wc -l)
    echo "[$DATE] Port scan attempts: $port_scans" >> $LOG_FILE

    # 检查 sudo 使用
    local sudo_usage=$(grep "sudo:" /var/log/auth.log | grep "$(date '+%b %d')" | wc -l)
    echo "[$DATE] Sudo usage: $sudo_usage" >> $LOG_FILE

    # 检查用户登录
    local user_logins=$(grep "Accepted password" /var/log/auth.log | grep "$(date '+%b %d')" | wc -l)
    echo "[$DATE] Successful logins: $user_logins" >> $LOG_FILE
}

# 检查文件完整性
check_file_integrity() {
    if command -v aide >/dev/null 2>&1; then
        echo "[$DATE] Checking file integrity..." >> $LOG_FILE

        if aide --check >/dev/null 2>&1; then
            echo "[$DATE] ✅ File integrity check passed" >> $LOG_FILE
        else
            echo "[$DATE] ❌ File integrity changes detected" >> $LOG_FILE
            aide --check >> $LOG_FILE 2>&1
        fi
    else
        echo "[$DATE] ⚠️  AIDE not installed, skipping file integrity check" >> $LOG_FILE
    fi
}

# 检查 SSL 证书
check_ssl_certificates() {
    echo "[$DATE] Checking SSL certificates..." >> $LOG_FILE

    local cert_file="/etc/letsencrypt/live/your-domain.com/fullchain.pem"

    if [ -f "$cert_file" ]; then
        local expiry_date=$(openssl x509 -in "$cert_file" -noout -enddate | cut -d= -f2)
        local expiry_timestamp=$(date -d "$expiry_date" +%s)
        local current_timestamp=$(date +%s)
        local days_until_expiry=$(( (expiry_timestamp - current_timestamp) / 86400 ))

        echo "[$DATE] SSL certificate expires in $days_until_expiry days" >> $LOG_FILE

        if [ $days_until_expiry -lt 30 ]; then
            echo "[$DATE] ⚠️  SSL certificate expires soon" >> $LOG_FILE
        fi
    else
        echo "[$DATE] ❌ SSL certificate file not found" >> $LOG_FILE
    fi
}

# 检查开放端口
check_open_ports() {
    echo "[$DATE] Checking open ports..." >> $LOG_FILE

    local open_ports=$(netstat -tuln | grep LISTEN)
    echo "[$DATE] Open ports:" >> $LOG_FILE
    echo "$open_ports" >> $LOG_FILE

    # 检查异常端口
    local suspicious_ports=$(netstat -tuln | grep LISTEN | awk '{print $4}' | grep -E ":(1337|31337|12345|54321)")

    if [ -n "$suspicious_ports" ]; then
        echo "[$DATE] ⚠️  Suspicious ports detected: $suspicious_ports" >> $LOG_FILE
    fi
}

# 检查系统更新
check_system_updates() {
    echo "[$DATE] Checking for system updates..." >> $LOG_FILE

    local updates=$(apt list --upgradable 2>/dev/null | grep -v "WARNING" | wc -l)
    echo "[$DATE] Available updates: $updates" >> $LOG_FILE

    if [ $updates -gt 0 ]; then
        echo "[$DATE] ⚠️  System updates available" >> $LOG_FILE

        # 检查安全更新
        local security_updates=$(apt list --upgradable 2>/dev/null | grep -i security | wc -l)
        echo "[$DATE] Security updates: $security_updates" >> $LOG_FILE

        if [ $security_updates -gt 0 ]; then
            echo "[$DATE] 🔴 Security updates available - immediate attention required" >> $LOG_FILE
        fi
    fi
}

# 执行安全检查
check_failed_logins
check_suspicious_activity
check_file_integrity
check_ssl_certificates
check_open_ports
check_system_updates

echo "[$DATE] Daily security check completed" >> $LOG_FILE

# 发送安全报告
if grep -E "⚠️|❌|🔴" $LOG_FILE >/dev/null; then
    tail -20 $LOG_FILE | mail -s "Security Alert - Issues Detected" security-team@your-domain.com
fi
```

### 2. 漏洞扫描

#### 自动漏洞扫描
```bash
#!/bin/bash
# scripts/vulnerability-scan.sh

LOG_FILE="/var/log/ai-training-platform/vulnerability-scan.log"
DATE=$(date '+%Y-%m-%d %H:%M:%S')

echo "[$DATE] Starting vulnerability scan..." >> $LOG_FILE

# 扫描系统漏洞
scan_system_vulnerabilities() {
    echo "[$DATE] Scanning system vulnerabilities..." >> $LOG_FILE

    if command -v lynis >/dev/null 2>&1; then
        lynis audit system --quiet --report-file /tmp/lynis-report.txt
        echo "[$DATE] Lynis scan completed" >> $LOG_FILE
        grep -E "Warning|Suggestion" /tmp/lynis-report.txt | head -10 >> $LOG_FILE
    else
        echo "[$DATE] ⚠️  Lynis not installed" >> $LOG_FILE
    fi
}

# 扫描 Docker 镜像漏洞
scan_docker_vulnerabilities() {
    echo "[$DATE] Scanning Docker images for vulnerabilities..." >> $LOG_FILE

    if command -v trivy >/dev/null 2>&1; then
        # 扫描应用镜像
        trivy image --format table --exit-code 1 ai-training-platform-backend:latest >> $LOG_FILE 2>&1
        trivy image --format table --exit-code 1 ai-training-platform-frontend:latest >> $LOG_FILE 2>&1

        echo "[$DATE] Docker image scan completed" >> $LOG_FILE
    else
        echo "[$DATE] ⚠️  Trivy not installed" >> $LOG_FILE
    fi
}

# 扫描应用依赖漏洞
scan_dependency_vulnerabilities() {
    echo "[$DATE] Scanning application dependencies..." >> $LOG_FILE

    # 扫描后端依赖
    cd /opt/ai-training-platform/backend
    npm audit --audit-level=moderate >> $LOG_FILE 2>&1

    # 扫描前端依赖
    cd /opt/ai-training-platform/frontend
    npm audit --audit-level=moderate >> $LOG_FILE 2>&1

    echo "[$DATE] Dependency scan completed" >> $LOG_FILE
}

# 扫描网络服务
scan_network_services() {
    echo "[$DATE] Scanning network services..." >> $LOG_FILE

    if command -v nmap >/dev/null 2>&1; then
        # 扫描开放端口
        nmap -sV -oX /tmp/nmap-scan.xml localhost 2>/dev/null

        # 检查弱服务
        nmap --script vuln localhost 2>/dev/null | grep -E "CVE|vulnerable" >> $LOG_FILE

        echo "[$DATE] Network service scan completed" >> $LOG_FILE
    else
        echo "[$DATE] ⚠️  Nmap not installed" >> $LOG_FILE
    fi
}

# 执行扫描
scan_system_vulnerabilities
scan_docker_vulnerabilities
scan_dependency_vulnerabilities
scan_network_services

echo "[$DATE] Vulnerability scan completed" >> $LOG_FILE

# 生成报告
cat $LOG_FILE | mail -s "Vulnerability Scan Report - $DATE" security-team@your-domain.com
```

---

## 📋 运维操作检查清单

### 每日检查 (09:00, 11:00, 18:00)
- [ ] 系统健康状态检查
- [ ] 服务运行状态确认
- [ ] 性能指标监控
- [ ] 磁盘空间检查
- [ ] 日志错误检查
- [ ] 备份状态验证
- [ ] 安全事件检查

### 每周维护 (周日 02:00-06:00)
- [ ] 系统安全更新
- [ ] Docker 镜像更新
- [ ] 数据库维护优化
- [ ] 日志清理归档
- [ ] 性能监控分析
- [ ] 漏洞扫描执行
- [ ] 备份恢复测试

### 每月审查
- [ ] 系统性能评估
- [ ] 容量规划分析
- [ ] 安全策略审查
- [ ] 监控配置优化
- [ ] 文档更新维护
- [ ] 团队培训组织
- [ ] 灾难恢复演练

### 应急响应流程
1. **故障检测** - 监控系统自动告警
2. **初步评估** - 确定故障影响范围
3. **应急处理** - 执行快速修复方案
4. **根因分析** - 分析故障根本原因
5. **问题解决** - 实施永久修复方案
6. **事后总结** - 总结经验教训

---

## 📞 运维支持

### 联系方式
- **运维负责人**: [姓名] - [电话] - [邮箱]
- **系统管理员**: [姓名] - [电话] - [邮箱]
- **安全团队**: [团队] - [热线] - [邮箱]
- **24小时值班**: [电话] - [联系方式]

### 紧急响应
- **P0 级故障**: 15分钟内响应
- **P1 级故障**: 30分钟内响应
- **P2 级故障**: 2小时内响应
- **P3 级故障**: 24小时内响应

---

*文档版本: v2.0*
*最后更新: 2025-10-24*
*维护周期: 每月审查*
*维护团队: AI培训学习平台运维团队*