# 故障排除手册

## 🎯 概述

本手册提供了AI培训学习平台常见故障的诊断和解决方案，帮助运维人员快速定位和解决系统问题。

## 🔧 故障诊断流程

### 标准诊断流程
```
1. 问题发现 → 2. 初步评估 → 3. 信息收集 → 4. 根因分析 → 5. 解决方案 → 6. 验证恢复 → 7. 事后总结
```

### 紧急响应优先级
- **P0 (紧急)**: 系统完全不可用，影响所有用户
- **P1 (高)**: 核心功能故障，影响大部分用户
- **P2 (中)**: 部分功能异常，影响少数用户
- **P3 (低)**: 性能问题或非核心功能故障

---

## 🚨 常见故障类型

### 1. 系统级故障

#### 服务器无法访问
**症状**: 无法通过SSH或Web访问服务器

**诊断步骤**:
```bash
# 1. 检查网络连通性
ping your-server-ip
ping 8.8.8.8

# 2. 检查端口状态
nmap -p 22,80,443 your-server-ip
telnet your-server-ip 22

# 3. 检查防火墙状态
sudo ufw status
sudo iptables -L

# 4. 检查系统负载
uptime
top
```

**可能原因和解决方案**:

| 原因 | 解决方案 |
|------|----------|
| 网络故障 | 检查网络配置，联系网络管理员 |
| 防火墙阻断 | 检查防火墙规则，开放必要端口 |
| 系统负载过高 | 重启服务，增加资源 |
| SSH服务异常 | 重启SSH服务：`sudo systemctl restart sshd` |
| 服务器宕机 | 联系数据中心或云服务商 |

#### 高系统负载
**症状**: 系统响应缓慢，负载过高

**诊断脚本**:
```bash
#!/bin/bash
# scripts/diagnose-high-load.sh

echo "=== 系统负载诊断 ==="
echo "当前负载: $(uptime)"
echo "CPU 使用率:"
top -bn1 | grep "Cpu(s)" | awk '{print "用户: " $2 "%, 系统: " $4 "%, 空闲: " $8 "%"}'

echo "内存使用情况:"
free -h

echo "磁盘使用情况:"
df -h

echo "高CPU进程:"
ps aux --sort=-%cpu | head -10

echo "高内存进程:"
ps aux --sort=-%mem | head -10

echo "磁盘I/O:"
iostat -x 1 3

echo "网络连接:"
ss -tuln | head -10
```

**解决方案**:
```bash
# 1. 终止异常进程
sudo kill -9 <PID>

# 2. 重启服务
sudo systemctl restart docker
sudo systemctl restart nginx

# 3. 清理系统资源
sudo sync
sudo echo 3 > /proc/sys/vm/drop_caches

# 4. 增加交换空间
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
```

#### 磁盘空间不足
**症状**: 磁盘使用率超过90%

**诊断命令**:
```bash
# 检查磁盘使用
df -h
du -sh /var/* | sort -rh | head -10

# 查找大文件
find / -type f -size +1G -exec ls -lh {} \; 2>/dev/null

# 检查Docker占用
docker system df
```

**清理脚本**:
```bash
#!/bin/bash
# scripts/cleanup-disk-space.sh

echo "清理系统磁盘空间..."

# 清理日志文件
sudo journalctl --vacuum-time=7d
sudo find /var/log -name "*.log" -mtime +30 -delete
sudo find /tmp -type f -mtime +7 -delete

# 清理Docker
docker system prune -af --volumes
docker volume prune -f

# 清理包缓存
sudo apt autoremove -y
sudo apt autoclean

# 清理应用日志
find /opt/ai-training-platform -name "*.log" -mtime +7 -delete
find /opt/ai-training-platform -name "*.log.*" -delete

echo "磁盘清理完成"
df -h
```

### 2. 应用级故障

#### 服务无法启动
**症状**: Docker容器或应用服务启动失败

**诊断步骤**:
```bash
# 检查容器状态
docker-compose ps
docker ps -a

# 查看容器日志
docker-compose logs backend
docker-compose logs frontend
docker-compose logs postgres

# 检查配置文件
docker-compose config

# 检查端口占用
netstat -tuln | grep -E ":(3000|5000|5432|6379)"
```

**常见解决方案**:

1. **端口冲突**:
```bash
# 查找占用端口的进程
sudo lsof -i :5000
sudo kill -9 <PID>

# 或修改配置文件中的端口
nano docker-compose.yml
```

2. **配置文件错误**:
```bash
# 验证配置文件
docker-compose config

# 检查环境变量
cat .env.production

# 重新生成配置
docker-compose down
docker-compose up -d --force-recreate
```

3. **权限问题**:
```bash
# 修复文件权限
sudo chown -R deploy:deploy /opt/ai-training-platform
chmod 600 .env.production
chmod 755 scripts/
```

4. **依赖服务问题**:
```bash
# 检查数据库连接
docker exec ai-training-platform-db-prod pg_isready -U app_user

# 检查Redis连接
docker exec ai-training-platform-redis-prod redis-cli ping
```

#### 应用响应缓慢
**症状**: 页面加载时间长，API响应慢

**性能分析脚本**:
```bash
#!/bin/bash
# scripts/performance-analysis.sh

echo "=== 应用性能分析 ==="

# 检查API响应时间
echo "API响应时间:"
for i in {1..5}; do
    response_time=$(curl -o /dev/null -s -w '%{time_total}' http://localhost:5000/health)
    echo "  测试 $i: ${response_time}s"
done

# 检查数据库性能
echo "数据库性能:"
docker exec ai-training-platform-db-prod psql -U app_user -d ai_training_platform -c "
    SELECT
        schemaname,
        tablename,
        n_tup_ins as inserts,
        n_tup_upd as updates,
        n_tup_del as deletes,
        n_live_tup as live_tuples,
        n_dead_tup as dead_tuples
    FROM pg_stat_user_tables
    ORDER BY n_live_tup DESC;
"

# 检查Redis性能
echo "Redis性能:"
docker exec ai-training-platform-redis-prod redis-cli info stats | grep -E "(keyspace|commands|connected)"

# 检查系统资源
echo "系统资源:"
top -bn1 | head -5
free -h
iostat -x 1 1
```

**优化措施**:

1. **数据库优化**:
```sql
-- 更新统计信息
ANALYZE;

-- 重建索引
REINDEX DATABASE ai_training_platform;

-- 清理死元组
VACUUM ANALYZE;

-- 查看慢查询
SELECT query, mean_time, calls, total_time
FROM pg_stat_statements
ORDER BY mean_time DESC
LIMIT 10;
```

2. **Redis优化**:
```bash
# 清理过期键
docker exec ai-training-platform-redis-prod redis-cli FLUSHEXPIRED

# 内存碎片整理
docker exec ai-training-platform-redis-prod redis-cli MEMORY PURGE

# 查看大键
docker exec ai-training-platform-redis-prod redis-cli --bigkeys
```

3. **应用优化**:
```bash
# 重启应用服务
docker-compose restart backend frontend

# 清理应用缓存
docker exec ai-training-platform-backend-prod npm run cache:clear

# 增加应用实例
docker-compose up -d --scale backend=3 --scale frontend=3
```

#### 数据库连接问题
**症状**: 应用无法连接到数据库

**诊断命令**:
```bash
# 检查数据库服务状态
docker-compose ps postgres

# 检查数据库日志
docker-compose logs postgres | tail -50

# 测试数据库连接
docker exec ai-training-platform-db-prod psql -U app_user -d ai_training_platform -c "SELECT 1;"

# 检查连接数
docker exec ai-training-platform-db-prod psql -U app_user -d ai_training_platform -c "SELECT count(*) FROM pg_stat_activity;"

# 检查网络连通性
docker exec ai-training-platform-backend-prod ping postgres
```

**解决方案**:

1. **连接池耗尽**:
```sql
-- 查看活跃连接
SELECT * FROM pg_stat_activity WHERE state = 'active';

-- 终止长时间运行的查询
SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE query_start < now() - interval '5 minutes';
```

2. **数据库锁问题**:
```sql
-- 查看锁等待
SELECT
    blocked_locks.pid AS blocked_pid,
    blocked_activity.usename AS blocked_user,
    blocking_locks.pid AS blocking_pid,
    blocking_activity.usename AS blocking_user,
    blocked_activity.query AS blocked_statement,
    blocking_activity.query AS current_statement_in_blocking_process
FROM pg_catalog.pg_locks blocked_locks
JOIN pg_catalog.pg_stat_activity blocked_activity ON blocked_activity.pid = blocked_locks.pid
JOIN pg_catalog.pg_locks blocking_locks ON blocking_locks.locktype = blocked_locks.locktype
JOIN pg_catalog.pg_stat_activity blocking_activity ON blocking_activity.pid = blocking_locks.pid
WHERE NOT blocked_locks.granted;
```

3. **数据库重启**:
```bash
# 优雅重启
docker-compose restart postgres

# 强制重启 (紧急情况)
docker-compose stop postgres
docker-compose start postgres
```

### 3. 网络级故障

#### SSL证书问题
**症状**: HTTPS访问失败，证书警告

**诊断命令**:
```bash
# 检查证书有效期
openssl x509 -in /etc/letsencrypt/live/your-domain.com/cert.pem -text -noout | grep "Not After"

# 测试SSL连接
openssl s_client -connect your-domain.com:443 -servername your-domain.com

# 检查证书链
curl -vI https://your-domain.com
```

**解决方案**:
```bash
# 更新证书
sudo certbot renew --force-renewal

# 重新加载Nginx
docker-compose exec nginx nginx -s reload

# 生成自签名证书 (紧急情况)
openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
    -keyout /tmp/key.pem \
    -out /tmp/cert.pem
```

#### 负载均衡问题
**症状**: 部分用户无法访问或响应不一致

**诊断脚本**:
```bash
#!/bin/bash
# scripts/check-load-balancer.sh

echo "=== 负载均衡检查 ==="

# 检查上游服务器状态
echo "上游服务器状态:"
curl -s http://localhost/nginx_status | head -20

# 检查后端服务健康状态
echo "后端服务健康检查:"
for i in {1..5}; do
    curl -s http://localhost:5000/health && echo " ✓" || echo " ✗"
    sleep 1
done

# 检查Nginx配置
echo "Nginx配置测试:"
docker-compose exec nginx nginx -t

# 检查访问日志
echo "最近的访问:"
tail -10 /var/log/nginx/access.log
```

### 4. 安全相关故障

#### 被攻击或入侵
**症状**: 异常登录，系统行为异常

**应急响应脚本**:
```bash
#!/bin/bash
# scripts/security-incident-response.sh

echo "=== 安全事件响应 ==="

# 1. 隔离系统
echo "隔离受影响的系统..."
sudo ufw deny all
sudo iptables -P INPUT DROP
sudo iptables -P OUTPUT DROP

# 2. 保存证据
echo "保存系统证据..."
sudo mkdir -p /tmp/evidence
sudo ps aux > /tmp/evidence/processes.txt
sudo netstat -tuln > /tmp/evidence/network.txt
sudo ss -tuln >> /tmp/evidence/network.txt
sudo last > /tmp/evidence/logins.txt
sudo who -a > /tmp/evidence/current_users.txt

# 3. 检查异常进程
echo "检查异常进程..."
ps aux | grep -E "(bash|sh|python|perl|nc|ncat)" | grep -v grep

# 4. 检查异常网络连接
echo "检查异常网络连接..."
sudo netstat -tuln | grep -E "(LISTEN|ESTABLISHED)"
sudo lsof -i

# 5. 检查文件完整性
echo "检查文件完整性..."
if command -v aide >/dev/null 2>&1; then
    aide --check > /tmp/evidence/aide_check.txt
fi

# 6. 检查日志
echo "分析系统日志..."
grep -i "failed\|error\|attack\|intrusion" /var/log/auth.log | tail -50

echo "安全响应完成，请检查 /tmp/evidence 目录"
```

#### 权限问题
**症状**: 文件无法访问，服务权限不足

**诊断和修复**:
```bash
#!/bin/bash
# scripts/fix-permissions.sh

echo "修复系统权限..."

# 修复项目目录权限
sudo chown -R deploy:deploy /opt/ai-training-platform
sudo chmod 755 /opt/ai-training-platform
sudo chmod 600 /opt/ai-training-platform/.env.production
sudo chmod 700 /opt/ai-training-platform/scripts

# 修复日志目录权限
sudo mkdir -p /var/log/ai-training-platform
sudo chown -R deploy:deploy /var/log/ai-training-platform
sudo chmod 755 /var/log/ai-training-platform

# 修复Docker权限
sudo usermod -aG docker deploy

# 修复Nginx权限
sudo chown -R www-data:www-data /var/www
sudo chmod -R 755 /var/www

echo "权限修复完成"
```

---

## 🛠️ 故障排查工具集

### 1. 系统诊断脚本

#### 综合健康检查
```bash
#!/bin/bash
# scripts/comprehensive-health-check.sh

LOG_FILE="/var/log/ai-training-platform/health-check-$(date +%Y%m%d-%H%M%S).log"

echo "=== AI培训学习平台综合健康检查 ===" | tee $LOG_FILE
echo "检查时间: $(date)" | tee -a $LOG_FILE

# 系统基础检查
echo -e "\n=== 系统基础检查 ===" | tee -a $LOG_FILE
echo "系统负载: $(uptime)" | tee -a $LOG_FILE
echo "磁盘使用:" | tee -a $LOG_FILE
df -h | tee -a $LOG_FILE
echo "内存使用:" | tee -a $LOG_FILE
free -h | tee -a $LOG_FILE

# 服务状态检查
echo -e "\n=== 服务状态检查 ===" | tee -a $LOG_FILE
services=("docker" "nginx" "fail2ban" "ufw")
for service in "${services[@]}"; do
    status=$(systemctl is-active $service 2>/dev/null)
    echo "$service: $status" | tee -a $LOG_FILE
done

# Docker容器检查
echo -e "\n=== Docker容器检查 ===" | tee -a $LOG_FILE
docker-compose ps | tee -a $LOG_FILE

# 网络连通性检查
echo -e "\n=== 网络连通性检查 ===" | tee -a $LOG_FILE
if ping -c 1 8.8.8.8 >/dev/null 2>&1; then
    echo "外网连接: 正常" | tee -a $LOG_FILE
else
    echo "外网连接: 异常" | tee -a $LOG_FILE
fi

# 应用健康检查
echo -e "\n=== 应用健康检查 ===" | tee -a $LOG_FILE
if curl -f http://localhost:3000 >/dev/null 2>&1; then
    echo "前端应用: 正常" | tee -a $LOG_FILE
else
    echo "前端应用: 异常" | tee -a $LOG_FILE
fi

if curl -f http://localhost:5000/health >/dev/null 2>&1; then
    echo "后端应用: 正常" | tee -a $LOG_FILE
else
    echo "后端应用: 异常" | tee -a $LOG_FILE
fi

# 数据库连接检查
echo -e "\n=== 数据库连接检查 ===" | tee -a $LOG_FILE
if docker exec ai-training-platform-db-prod pg_isready -U app_user >/dev/null 2>&1; then
    echo "PostgreSQL: 正常" | tee -a $LOG_FILE
else
    echo "PostgreSQL: 异常" | tee -a $LOG_FILE
fi

if docker exec ai-training-platform-redis-prod redis-cli ping >/dev/null 2>&1; then
    echo "Redis: 正常" | tee -a $LOG_FILE
else
    echo "Redis: 异常" | tee -a $LOG_FILE
fi

# SSL证书检查
echo -e "\n=== SSL证书检查 ===" | tee -a $LOG_FILE
cert_file="/etc/letsencrypt/live/your-domain.com/fullchain.pem"
if [ -f "$cert_file" ]; then
    expiry_date=$(openssl x509 -in "$cert_file" -noout -enddate | cut -d= -f2)
    expiry_timestamp=$(date -d "$expiry_date" +%s)
    current_timestamp=$(date +%s)
    days_until_expiry=$(( (expiry_timestamp - current_timestamp) / 86400 ))
    echo "证书有效期: $days_until_expiry 天" | tee -a $LOG_FILE
else
    echo "SSL证书: 未找到" | tee -a $LOG_FILE
fi

echo -e "\n=== 检查完成 ===" | tee -a $LOG_FILE
echo "详细日志: $LOG_FILE"

# 如果发现问题，发送告警
if grep -E "异常|异常" $LOG_FILE >/dev/null; then
    echo "发现问题，发送告警..."
    tail -20 $LOG_FILE | mail -s "系统健康检查异常" admin@your-domain.com
fi
```

### 2. 日志分析工具

#### 日志分析脚本
```bash
#!/bin/bash
# scripts/log-analyzer.sh

LOG_TYPE=$1
HOURS=${2:-24}

case $LOG_TYPE in
    "nginx")
        echo "分析Nginx访问日志 (最近${HOURS}小时):"
        start_time=$(date -d "$HOURS hours ago" +%d/%b/%Y:%H:%M:%S)

        # 访问量统计
        echo "访问量统计:"
        awk -v start="$start_time" '$4 >= "["start {print $1}' /var/log/nginx/access.log | sort | uniq -c | sort -nr | head -10

        # 错误状态码
        echo -e "\n错误状态码:"
        awk -v start="$start_time" '$4 >= "["start && $9 >= 400 {print $9}' /var/log/nginx/access.log | sort | uniq -c | sort -nr

        # 响应时间
        echo -e "\n平均响应时间:"
        awk -v start="$start_time" '$4 >= "["start {sum+=$NF; count++} END {if(count>0) print sum/count "s"}' /var/log/nginx/access.log
        ;;

    "application")
        echo "分析应用日志 (最近${HOURS}小时):"
        start_time=$(date -d "$HOURS hours ago" +%Y-%m-%dT%H:%M:%S)

        # 错误日志
        echo "错误日志:"
        grep -E "ERROR|FATAL" /opt/ai-training-platform/backend/logs/app.log | grep "$start_time" | tail -10

        # 警告日志
        echo -e "\n警告日志:"
        grep "WARN" /opt/ai-training-platform/backend/logs/app.log | grep "$start_time" | tail -10
        ;;

    "system")
        echo "分析系统日志 (最近${HOURS}小时):"
        journalctl --since "$HOURS hours ago" --priority=err -n 20

        echo -e "\n认证失败:"
        grep "Failed password" /var/log/auth.log | grep "$(date '+%b %d')" | tail -10
        ;;

    *)
        echo "用法: $0 <nginx|application|system> [hours]"
        exit 1
        ;;
esac
```

### 3. 性能监控工具

#### 实时性能监控
```bash
#!/bin/bash
# scripts/real-time-monitor.sh

echo "=== 实时性能监控 ==="
echo "按 Ctrl+C 退出监控"

while true; do
    clear
    echo "=== $(date) ==="

    # 系统负载
    echo -e "\n【系统负载】"
    echo "负载: $(uptime | awk -F'load average:' '{print $2}')"
    echo "CPU: $(top -bn1 | grep "Cpu(s)" | awk '{print $2}' | sed 's/%us,//')%"
    echo "内存: $(free | awk 'NR==2{printf "%.1f%%", $3*100/$2}')"

    # Docker容器状态
    echo -e "\n【Docker容器】"
    docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

    # 网络连接
    echo -e "\n【网络连接】"
    echo "活动连接: $(ss -s | grep "TCP:" | awk '{print $2}')"
    echo "网络流量: $(cat /proc/net/dev | grep eth0 | awk '{print "RX: " $2 " bytes, TX: " $10 " bytes"}')"

    # 应用响应时间
    echo -e "\n【应用响应时间】"
    api_time=$(curl -o /dev/null -s -w '%{time_total}' http://localhost:5000/health 2>/dev/null)
    echo "API: ${api_time}s"

    sleep 5
done
```

---

## 📋 故障处理检查清单

### P0 级故障 (15分钟内响应)
- [ ] 确认故障影响范围
- [ ] 启动应急响应流程
- [ ] 实施临时解决方案
- [ ] 通知相关团队和用户
- [ ] 持续监控故障状态

### P1 级故障 (30分钟内响应)
- [ ] 收集故障详细信息
- [ ] 分析故障根本原因
- [ ] 实施修复方案
- [ ] 验证修复效果
- [ ] 更新故障状态

### P2 级故障 (2小时内响应)
- [ ] 评估故障优先级
- [ ] 制定解决方案
- [ ] 安排维护窗口
- [ ] 执行修复操作
- [ ] 验证系统恢复

### P3 级故障 (24小时内响应)
- [ ] 记录故障详情
- [ ] 纳入维护计划
- [ ] 定期检查状态
- [ ] 计划修复时间
- [ ] 通知相关人员

---

## 🔧 常用故障命令速查

### 系统诊断
```bash
# 系统信息
uname -a
uptime
free -h
df -h

# 进程管理
ps aux | grep <process>
top
htop

# 网络诊断
netstat -tuln
ss -tuln
ping <host>
traceroute <host>

# 磁盘诊断
du -sh <directory>
find / -size +1G -type f 2>/dev/null
iotop
```

### Docker 诊断
```bash
# 容器状态
docker ps
docker ps -a
docker stats

# 日志查看
docker logs <container>
docker-compose logs <service>

# 进入容器
docker exec -it <container> bash
docker-compose exec <service> bash

# 网络诊断
docker network ls
docker network inspect <network>
```

### 数据库诊断
```bash
# 连接测试
docker exec postgres pg_isready -U app_user
docker exec redis redis-cli ping

# 性能查询
docker exec postgres psql -U app_user -d ai_training_platform -c "SELECT * FROM pg_stat_activity;"

# 备份检查
ls -la /opt/ai-training-platform/backups/
```

---

## 📞 故障支持联系

### 紧急联系
- **运维负责人**: [姓名] - [电话] - [邮箱]
- **技术支持**: [团队] - [热线] - [邮箱]
- **24小时值班**: [电话] - [在线支持]

### 外部支持
- **云服务商**: [联系方式]
- **CDN提供商**: [联系方式]
- **域名服务商**: [联系方式]

---

## 📚 参考资源

### 官方文档
- [Docker 文档](https://docs.docker.com/)
- [Nginx 文档](https://nginx.org/en/docs/)
- [PostgreSQL 文档](https://www.postgresql.org/docs/)
- [Redis 文档](https://redis.io/documentation)

### 监控工具
- [Prometheus 文档](https://prometheus.io/docs/)
- [Grafana 文档](https://grafana.com/docs/)

### 安全资源
- [OWASP 安全指南](https://owasp.org/)
- [安全漏洞数据库](https://cve.mitre.org/)

---

*文档版本: v2.0*
*最后更新: 2025-10-24*
*维护周期: 每月更新*
*维护团队: AI培训学习平台技术团队*