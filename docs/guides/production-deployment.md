# 生产环境部署手册

## 🎯 概述

本手册详细介绍了AI培训学习平台在生产环境中的完整部署流程，包括服务器配置、安全设置、性能优化和监控配置。

## 📋 部署前准备

### 服务器要求

#### 最低配置
- **CPU**: 2核心 (Intel Xeon 或 AMD EPYC)
- **内存**: 8GB RAM
- **存储**: 100GB SSD
- **网络**: 100Mbps 带宽
- **操作系统**: Ubuntu 20.04 LTS / CentOS 8+ / RHEL 8+

#### 推荐配置
- **CPU**: 4核心 (Intel Xeon 或 AMD EPYC)
- **内存**: 16GB RAM
- **存储**: 250GB SSD + 1TB HDD (用于备份)
- **网络**: 1Gbps 带宽
- **负载均衡**: Nginx + SSL 终端

#### 高可用配置
- **应用服务器**: 2-4台 (负载均衡)
- **数据库服务器**: 主从复制 (2台)
- **Redis集群**: 3节点
- **文件存储**: 对象存储服务
- **CDN**: 全球分发

### 软件要求
```bash
# 基础软件
- Ubuntu 20.04+ LTS
- Docker 24.0+
- Docker Compose 2.20+
- Nginx 1.20+
- PostgreSQL 16+
- Redis 7+

# 安全软件
- Fail2ban
- UFW 防火墙
- SSL/TLS 证书
```

### 域名和SSL
- **主域名**: your-domain.com
- **API域名**: api.your-domain.com
- **SSL证书**: Let's Encrypt 或商业证书
- **DNS配置**: A记录、CNAME记录、MX记录

---

## 🔧 服务器配置

### 1. 系统初始化

#### 更新系统
```bash
# Ubuntu/Debian
sudo apt update && sudo apt upgrade -y
sudo apt install -y curl wget git vim htop

# CentOS/RHEL
sudo yum update -y
sudo yum install -y curl wget git vim htop
```

#### 配置时区
```bash
# 设置时区为 UTC
sudo timedatectl set-timezone UTC

# 或设置为本地时区
sudo timedatectl set-timezone Asia/Shanghai
```

#### 创建部署用户
```bash
# 创建专用用户
sudo useradd -m -s /bin/bash deploy
sudo usermod -aG sudo deploy

# 切换到部署用户
su - deploy
```

### 2. Docker 安装

#### Ubuntu/Debian
```bash
# 安装 Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# 启动 Docker 服务
sudo systemctl start docker
sudo systemctl enable docker

# 将用户添加到 docker 组
sudo usermod -aG docker $USER

# 安装 Docker Compose
sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
sudo chmod +x /usr/local/bin/docker-compose
```

#### CentOS/RHEL
```bash
# 添加 Docker 仓库
sudo yum install -y yum-utils
sudo yum-config-manager --add-repo https://download.docker.com/linux/centos/docker-ce.repo

# 安装 Docker
sudo yum install -y docker-ce docker-ce-cli containerd.io
sudo systemctl start docker
sudo systemctl enable docker
```

### 3. 防火墙配置

#### UFW (Ubuntu)
```bash
# 启用防火墙
sudo ufw enable

# 允许 SSH
sudo ufw allow ssh

# 允许 HTTP/HTTPS
sudo ufw allow 80
sudo ufw allow 443

# 允许应用端口 (内网)
sudo ufw allow from 10.0.0.0/8 to any port 3000
sudo ufw allow from 10.0.0.0/8 to any port 5000

# 查看状态
sudo ufw status
```

#### firewalld (CentOS/RHEL)
```bash
# 启用防火墙
sudo systemctl enable firewalld
sudo systemctl start firewalld

# 开放端口
sudo firewall-cmd --permanent --add-service=ssh
sudo firewall-cmd --permanent --add-service=http
sudo firewall-cmd --permanent --add-service=https
sudo firewall-cmd --reload
```

### 4. 安装 Fail2ban
```bash
# 安装
sudo apt install -y fail2ban

# 配置
sudo cp /etc/fail2ban/jail.conf /etc/fail2ban/jail.local

# 编辑配置
sudo nano /etc/fail2ban/jail.local
```

**fail2ban 配置示例:**
```ini
[DEFAULT]
bantime = 3600
findtime = 600
maxretry = 3

[sshd]
enabled = true
port = ssh
logpath = /var/log/auth.log
maxretry = 3

[nginx-http-auth]
enabled = true
logpath = /var/log/nginx/error.log
maxretry = 3
```

```bash
# 启动服务
sudo systemctl enable fail2ban
sudo systemctl start fail2ban
```

---

## 📦 应用部署

### 1. 代码部署

#### 克隆代码
```bash
# 创建项目目录
sudo mkdir -p /opt/ai-training-platform
sudo chown deploy:deploy /opt/ai-training-platform

# 切换到项目目录
cd /opt/ai-training-platform

# 克隆代码
git clone <repository-url> .
```

#### 创建部署脚本
```bash
# 创建部署脚本目录
mkdir -p scripts

# 创建部署脚本
nano scripts/deploy.sh
```

**部署脚本 (scripts/deploy.sh):**
```bash
#!/bin/bash

set -e

echo "开始部署 AI 培训学习平台..."

# 拉取最新代码
echo "拉取最新代码..."
git pull origin main

# 构建镜像
echo "构建 Docker 镜像..."
docker-compose build --no-cache

# 停止旧服务
echo "停止旧服务..."
docker-compose down

# 数据库迁移
echo "执行数据库迁移..."
docker-compose run --rm backend npx prisma migrate deploy

# 启动新服务
echo "启动新服务..."
docker-compose up -d

# 健康检查
echo "执行健康检查..."
sleep 30

if curl -f http://localhost:3000/health; then
    echo "✅ 前端服务正常"
else
    echo "❌ 前端服务异常"
    exit 1
fi

if curl -f http://localhost:5000/health; then
    echo "✅ 后端服务正常"
else
    echo "❌ 后端服务异常"
    exit 1
fi

echo "🎉 部署完成！"

# 清理旧镜像
echo "清理旧镜像..."
docker image prune -f

echo "部署脚本执行完成。"
```

```bash
# 设置执行权限
chmod +x scripts/deploy.sh
```

### 2. 环境变量配置

#### 生产环境配置
```bash
# 创建生产环境配置
cp .env.example .env.production

# 编辑生产环境配置
nano .env.production
```

**生产环境变量 (.env.production):**
```env
# 环境配置
NODE_ENV=production
LOG_LEVEL=info

# 数据库配置
DATABASE_URL="postgresql://username:password@postgres:5432/ai_training_platform"
DB_HOST=postgres
DB_PORT=5432
DB_NAME=ai_training_platform
DB_USER=app_user
DB_PASSWORD=your-secure-database-password

# Redis 配置
REDIS_URL="redis://:your-redis-password@redis:6379"
REDIS_PASSWORD=your-redis-password

# JWT 配置
JWT_SECRET=your-super-secure-jwt-secret-key-min-32-characters
JWT_EXPIRES_IN=7d
JWT_REFRESH_EXPIRES_IN=30d

# OpenAI 配置
OPENAI_API_KEY=your-openai-api-key

# NextAuth 配置
NEXTAUTH_SECRET=your-nextauth-secret-key
NEXTAUTH_URL=https://your-domain.com

# 应用配置
FRONTEND_URL=https://your-domain.com
BACKEND_URL=https://api.your-domain.com
PORT=5000
FRONTEND_PORT=3000

# 文件上传配置
MAX_FILE_SIZE=10485760
UPLOAD_PATH=/app/uploads

# 邮件配置
SMTP_HOST=smtp.your-provider.com
SMTP_PORT=587
SMTP_USER=noreply@your-domain.com
SMTP_PASSWORD=your-email-password
FROM_EMAIL=noreply@your-domain.com

# 监控配置
SENTRY_DSN=your-sentry-dsn
```

### 3. 生产环境 Docker Compose

#### 创建生产配置
```bash
# 创建生产环境配置
nano docker-compose.prod.yml
```

**生产环境配置 (docker-compose.prod.yml):**
```yaml
version: '3.8'

services:
  # PostgreSQL 数据库
  postgres:
    image: pgvector/pgvector:pg16
    container_name: ai-training-platform-db-prod
    restart: unless-stopped
    environment:
      POSTGRES_DB: ${DB_NAME}
      POSTGRES_USER: ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - postgres_prod_data:/var/lib/postgresql/data
      - ./backups:/backups
    networks:
      - ai-training-network
    deploy:
      resources:
        limits:
          memory: 2G
        reservations:
          memory: 1G

  # Redis 缓存
  redis:
    image: redis:7-alpine
    container_name: ai-training-platform-redis-prod
    restart: unless-stopped
    command: redis-server --appendonly yes --requirepass ${REDIS_PASSWORD}
    volumes:
      - redis_prod_data:/data
    networks:
      - ai-training-network
    deploy:
      resources:
        limits:
          memory: 512M
        reservations:
          memory: 256M

  # 后端 API
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
      target: production
    container_name: ai-training-platform-backend-prod
    restart: unless-stopped
    env_file:
      - .env.production
    volumes:
      - ./backend/logs:/app/logs
      - ./backend/uploads:/app/uploads
      - ./backups:/backups
    depends_on:
      - postgres
      - redis
    networks:
      - ai-training-network
    deploy:
      replicas: 2
      resources:
        limits:
          memory: 1G
        reservations:
          memory: 512M
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:5000/health"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 40s

  # 前端应用
  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
      target: production
    container_name: ai-training-platform-frontend-prod
    restart: unless-stopped
    env_file:
      - .env.production
    depends_on:
      - backend
    networks:
      - ai-training-network
    deploy:
      replicas: 2
      resources:
        limits:
          memory: 512M
        reservations:
          memory: 256M
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 40s

  # Nginx 反向代理
  nginx:
    image: nginx:alpine
    container_name: ai-training-platform-nginx-prod
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx/nginx.conf:/etc/nginx/nginx.conf:ro
      - ./nginx/ssl:/etc/nginx/ssl:ro
      - ./nginx/logs:/var/log/nginx
      - ./backend/uploads:/var/www/uploads:ro
    depends_on:
      - frontend
      - backend
    networks:
      - ai-training-network
    deploy:
      resources:
        limits:
          memory: 256M
        reservations:
          memory: 128M

volumes:
  postgres_prod_data:
    driver: local
  redis_prod_data:
    driver: local

networks:
  ai-training-network:
    driver: bridge
```

---

## 🌐 Nginx 配置

### 1. 创建 Nginx 配置
```bash
# 创建 Nginx 配置目录
mkdir -p nginx/ssl nginx/logs

# 创建主配置文件
nano nginx/nginx.conf
```

**Nginx 配置 (nginx/nginx.conf):**
```nginx
user nginx;
worker_processes auto;
error_log /var/log/nginx/error.log warn;
pid /var/run/nginx.pid;

events {
    worker_connections 1024;
    use epoll;
    multi_accept on;
}

http {
    include /etc/nginx/mime.types;
    default_type application/octet-stream;

    # 日志格式
    log_format main '$remote_addr - $remote_user [$time_local] "$request" '
                    '$status $body_bytes_sent "$http_referer" '
                    '"$http_user_agent" "$http_x_forwarded_for"';

    access_log /var/log/nginx/access.log main;

    # 基础配置
    sendfile on;
    tcp_nopush on;
    tcp_nodelay on;
    keepalive_timeout 65;
    types_hash_max_size 2048;
    client_max_body_size 10M;

    # Gzip 压缩
    gzip on;
    gzip_vary on;
    gzip_min_length 1024;
    gzip_proxied any;
    gzip_comp_level 6;
    gzip_types
        text/plain
        text/css
        text/xml
        text/javascript
        application/json
        application/javascript
        application/xml+rss
        application/atom+xml
        image/svg+xml;

    # 安全头部
    add_header X-Frame-Options DENY;
    add_header X-Content-Type-Options nosniff;
    add_header X-XSS-Protection "1; mode=block";
    add_header Referrer-Policy "strict-origin-when-cross-origin";

    # 上游服务器
    upstream backend {
        least_conn;
        server backend:5000 max_fails=3 fail_timeout=30s;
    }

    upstream frontend {
        least_conn;
        server frontend:3000 max_fails=3 fail_timeout=30s;
    }

    # HTTP 重定向到 HTTPS
    server {
        listen 80;
        server_name your-domain.com www.your-domain.com api.your-domain.com;
        return 301 https://$server_name$request_uri;
    }

    # HTTPS 主站点
    server {
        listen 443 ssl http2;
        server_name your-domain.com www.your-domain.com;

        # SSL 配置
        ssl_certificate /etc/nginx/ssl/cert.pem;
        ssl_certificate_key /etc/nginx/ssl/key.pem;
        ssl_session_timeout 1d;
        ssl_session_cache shared:SSL:50m;
        ssl_session_tickets off;

        # 现代 SSL 配置
        ssl_protocols TLSv1.2 TLSv1.3;
        ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384;
        ssl_prefer_server_ciphers off;

        # HSTS
        add_header Strict-Transport-Security "max-age=63072000" always;

        # 静态文件缓存
        location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2|ttf|eot)$ {
            expires 1y;
            add_header Cache-Control "public, immutable";
            add_header Vary Accept-Encoding;
        }

        # 上传文件
        location /uploads/ {
            alias /var/www/uploads/;
            expires 1y;
            add_header Cache-Control "public";
        }

        # API 代理
        location /api/ {
            proxy_pass http://backend;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection 'upgrade';
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_cache_bypass $http_upgrade;
            proxy_read_timeout 300s;
            proxy_connect_timeout 75s;
        }

        # 前端应用
        location / {
            proxy_pass http://frontend;
            proxy_http_version 1.1;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection 'upgrade';
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_cache_bypass $http_upgrade;
        }
    }

    # API 子域名
    server {
        listen 443 ssl http2;
        server_name api.your-domain.com;

        # SSL 配置 (同上)
        ssl_certificate /etc/nginx/ssl/cert.pem;
        ssl_certificate_key /etc/nginx/ssl/key.pem;
        ssl_session_timeout 1d;
        ssl_session_cache shared:SSL:50m;
        ssl_session_tickets off;
        ssl_protocols TLSv1.2 TLSv1.3;
        ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384;
        ssl_prefer_server_ciphers off;
        add_header Strict-Transport-Security "max-age=63072000" always;

        # API 路由
        location / {
            proxy_pass http://backend;
            proxy_http_version 1.1;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
            proxy_read_timeout 300s;
            proxy_connect_timeout 75s;
        }
    }
}
```

### 2. SSL 证书配置

#### 使用 Let's Encrypt (推荐)
```bash
# 安装 Certbot
sudo apt install -y certbot python3-certbot-nginx

# 获取证书
sudo certbot --nginx -d your-domain.com -d www.your-domain.com -d api.your-domain.com

# 自动续期
sudo crontab -e
# 添加以下行
0 12 * * * /usr/bin/certbot renew --quiet
```

#### 使用自签名证书 (测试)
```bash
# 创建 SSL 目录
mkdir -p nginx/ssl

# 生成私钥
openssl genrsa -out nginx/ssl/key.pem 2048

# 生成证书
openssl req -new -x509 -key nginx/ssl/key.pem -out nginx/ssl/cert.pem -days 365
```

---

## 🚀 部署执行

### 1. 首次部署
```bash
# 切换到项目目录
cd /opt/ai-training-platform

# 执行部署脚本
./scripts/deploy.sh

# 检查服务状态
docker-compose -f docker-compose.prod.yml ps

# 查看日志
docker-compose -f docker-compose.prod.yml logs -f
```

### 2. 后续更新
```bash
# 拉取最新代码
git pull origin main

# 执行部署
./scripts/deploy.sh
```

### 3. 回滚操作
```bash
# 回滚到上一个版本
git checkout HEAD~1

# 重新部署
./scripts/deploy.sh

# 或者使用 Git 标签
git checkout v1.0.0
./scripts/deploy.sh
```

---

## 📊 监控和日志

### 1. 健康检查
```bash
# 创建健康检查脚本
nano scripts/health-check.sh
```

**健康检查脚本:**
```bash
#!/bin/bash

# 检查前端
if curl -f -s http://localhost:3000/health > /dev/null; then
    echo "✅ Frontend: Healthy"
else
    echo "❌ Frontend: Unhealthy"
    exit 1
fi

# 检查后端
if curl -f -s http://localhost:5000/health > /dev/null; then
    echo "✅ Backend: Healthy"
else
    echo "❌ Backend: Unhealthy"
    exit 1
fi

# 检查数据库
if docker-compose -f docker-compose.prod.yml exec -T postgres pg_isready -U $DB_USER -d $DB_NAME > /dev/null; then
    echo "✅ Database: Healthy"
else
    echo "❌ Database: Unhealthy"
    exit 1
fi

# 检查 Redis
if docker-compose -f docker-compose.prod.yml exec -T redis redis-cli ping > /dev/null; then
    echo "✅ Redis: Healthy"
else
    echo "❌ Redis: Unhealthy"
    exit 1
fi

echo "🎉 All services are healthy!"
```

```bash
# 设置定时健康检查
chmod +x scripts/health-check.sh

# 添加到 crontab (每5分钟检查一次)
crontab -e
*/5 * * * * /opt/ai-training-platform/scripts/health-check.sh >> /var/log/health-check.log 2>&1
```

### 2. 日志管理
```bash
# 创建日志轮转配置
sudo nano /etc/logrotate.d/ai-training-platform
```

**日志轮转配置:**
```
/opt/ai-training-platform/backend/logs/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    copytruncate
    postrotate
        docker-compose -f /opt/ai-training-platform/docker-compose.prod.yml restart backend
    endscript
}

/var/log/nginx/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    postrotate
        docker kill -s USR1 $(docker ps -qf name=nginx)
    endscript
}
```

### 3. 性能监控
```bash
# 安装监控工具
docker run -d \
  --name=grafana \
  -p 3001:3000 \
  grafana/grafana

docker run -d \
  --name=prometheus \
  -p 9090:9090 \
  prom/prometheus
```

---

## 🔒 安全加固

### 1. 系统安全
```bash
# 禁用 root SSH 登录
sudo nano /etc/ssh/sshd_config
# 修改: PermitRootLogin no

# 修改 SSH 端口
# 修改: Port 2222

# 重启 SSH 服务
sudo systemctl restart sshd

# 设置自动安全更新
sudo apt install -y unattended-upgrades
sudo dpkg-reconfigure -plow unattended-upgrades
```

### 2. 应用安全
```bash
# 设置文件权限
chmod 600 .env.production
chmod 700 scripts/
chmod 644 nginx/nginx.conf
chmod 600 nginx/ssl/*

# 创建系统服务
sudo nano /etc/systemd/system/ai-training-platform.service
```

**系统服务配置:**
```ini
[Unit]
Description=AI Training Platform
Requires=docker.service
After=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
WorkingDirectory=/opt/ai-training-platform
ExecStart=/usr/local/bin/docker-compose -f docker-compose.prod.yml up -d
ExecStop=/usr/local/bin/docker-compose -f docker-compose.prod.yml down
TimeoutStartSec=0

[Install]
WantedBy=multi-user.target
```

```bash
# 启用服务
sudo systemctl enable ai-training-platform
sudo systemctl start ai-training-platform
```

---

## 🔄 备份策略

### 1. 数据库备份
```bash
# 创建备份脚本
nano scripts/backup.sh
```

**备份脚本:**
```bash
#!/bin/bash

BACKUP_DIR="/opt/ai-training-platform/backups"
DATE=$(date +%Y%m%d_%H%M%S)

# 创建备份目录
mkdir -p $BACKUP_DIR

# 数据库备份
docker-compose -f docker-compose.prod.yml exec -T postgres pg_dump -U $DB_USER $DB_NAME > $BACKUP_DIR/db_backup_$DATE.sql

# 压缩备份
gzip $BACKUP_DIR/db_backup_$DATE.sql

# 删除7天前的备份
find $BACKUP_DIR -name "db_backup_*.sql.gz" -mtime +7 -delete

# 文件备份
tar -czf $BACKUP_DIR/files_backup_$DATE.tar.gz backend/uploads/

echo "备份完成: $DATE"
```

```bash
# 设置定时备份
chmod +x scripts/backup.sh
crontab -e
# 添加: 0 2 * * * /opt/ai-training-platform/scripts/backup.sh
```

### 2. 恢复操作
```bash
# 恢复数据库
gunzip -c backups/db_backup_20250101_020000.sql.gz | docker-compose -f docker-compose.prod.yml exec -T postgres psql -U $DB_USER -d $DB_NAME

# 恢复文件
tar -xzf backups/files_backup_20250101_020000.tar.gz
```

---

## 🎯 部署检查清单

### 部署前检查
- [ ] 服务器配置满足要求
- [ ] 域名和DNS配置正确
- [ ] SSL证书已获取
- [ ] 防火墙规则已配置
- [ ] 环境变量已正确设置
- [ ] 数据库备份已完成

### 部署后验证
- [ ] 所有服务正常启动
- [ ] HTTPS访问正常
- [ ] 数据库连接正常
- [ ] API接口响应正常
- [ ] 前端页面加载正常
- [ ] 健康检查通过
- [ ] 日志记录正常
- [ ] 监控系统正常

### 性能验证
- [ ] 页面加载时间 < 3秒
- [ ] API响应时间 < 500ms
- [ ] 数据库查询优化
- [ ] 静态资源缓存配置
- [ ] Gzip压缩启用

---

## 📞 故障处理

### 常见问题
1. **服务无法启动**: 检查端口占用和权限
2. **数据库连接失败**: 检查网络和认证信息
3. **SSL证书问题**: 验证证书路径和权限
4. **内存不足**: 调整Docker资源限制
5. **磁盘空间不足**: 清理日志和临时文件

### 紧急联系
- **技术负责人**: [联系方式]
- **运维团队**: [联系方式]
- **24小时热线**: [电话号码]

---

*文档版本: v2.0*
*最后更新: 2025-10-24*
*维护团队: AI培训学习平台技术团队*