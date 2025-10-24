# Docker 容器化部署指南

## 🎯 概述

本指南详细介绍如何使用Docker容器化部署AI培训学习平台，包括开发、测试和生产环境的完整容器化方案。

## 📋 Docker 架构概览

### 容器化架构
```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Nginx         │    │   Frontend      │    │   Backend       │
│   (反向代理)     │────│   (Next.js)     │────│   (Express)     │
│   Port: 80/443  │    │   Port: 3000    │    │   Port: 5000    │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                │                        │
                                └─────────────┬──────────┘
                                              │
                            ┌─────────────────▼─────────────────┐
                            │         PostgreSQL               │
                            │   (主数据库 + pgvector)          │
                            │         Port: 5432               │
                            └─────────────────┬─────────────────┘
                                              │
                            ┌─────────────────▼─────────────────┐
                            │            Redis                  │
                            │         (缓存/会话)               │
                            │         Port: 6379                │
                            └───────────────────────────────────┘
```

---

## 🐳 Docker 配置文件

### 1. 开发环境配置

#### docker-compose.dev.yml
```yaml
version: '3.8'

services:
  # PostgreSQL 数据库 (开发)
  postgres:
    image: pgvector/pgvector:pg16
    container_name: ai-training-platform-db-dev
    restart: unless-stopped
    environment:
      POSTGRES_DB: ai_training_platform_dev
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    volumes:
      - postgres_dev_data:/var/lib/postgresql/data
      - ./database/init.sql:/docker-entrypoint-initdb.d/init.sql
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres -d ai_training_platform_dev"]
      interval: 10s
      timeout: 5s
      retries: 5
    networks:
      - ai-training-dev-network
    deploy:
      resources:
        limits:
          memory: 1G
        reservations:
          memory: 512M

  # Redis 缓存 (开发)
  redis:
    image: redis:7-alpine
    container_name: ai-training-platform-redis-dev
    restart: unless-stopped
    command: redis-server --appendonly yes
    volumes:
      - redis_dev_data:/data
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 10s
      timeout: 3s
      retries: 5
    networks:
      - ai-training-dev-network
    deploy:
      resources:
        limits:
          memory: 256M
        reservations:
          memory: 128M

  # 后端 API (开发)
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
      target: development
    container_name: ai-training-platform-backend-dev
    restart: unless-stopped
    environment:
      NODE_ENV: development
      PORT: 5000
      DATABASE_URL: postgresql://postgres:postgres@postgres:5432/ai_training_platform_dev
      REDIS_URL: redis://redis:6379
      JWT_SECRET: dev-jwt-secret-key
      JWT_EXPIRES_IN: 7d
      JWT_REFRESH_EXPIRES_IN: 30d
      OPENAI_API_KEY: ${OPENAI_API_KEY}
      NEXTAUTH_SECRET: dev-nextauth-secret
      NEXTAUTH_URL: http://localhost:3000
      FRONTEND_BASE_URL: http://localhost:3000
      LOG_LEVEL: debug
    volumes:
      - ./backend:/app
      - /app/node_modules
      - ./backend/logs:/app/logs
      - ./backend/uploads:/app/uploads
    ports:
      - "5000:5000"
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    networks:
      - ai-training-dev-network
    command: npm run dev
    deploy:
      resources:
        limits:
          memory: 512M
        reservations:
          memory: 256M

  # 前端应用 (开发)
  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
      target: development
    container_name: ai-training-platform-frontend-dev
    restart: unless-stopped
    environment:
      NODE_ENV: development
      NEXT_PUBLIC_API_URL: http://localhost:5000/api
      NEXTAUTH_SECRET: dev-nextauth-secret
      NEXTAUTH_URL: http://localhost:3000
    volumes:
      - ./frontend:/app
      - /app/node_modules
      - /app/.next
    ports:
      - "3000:3000"
    depends_on:
      - backend
    networks:
      - ai-training-dev-network
    command: npm run dev
    deploy:
      resources:
        limits:
          memory: 1G
        reservations:
          memory: 512M

  # PgAdmin (数据库管理工具)
  pgadmin:
    image: dpage/pgadmin4:latest
    container_name: ai-training-platform-pgadmin-dev
    restart: unless-stopped
    environment:
      PGADMIN_DEFAULT_EMAIL: admin@example.com
      PGADMIN_DEFAULT_PASSWORD: admin123
    ports:
      - "5050:80"
    volumes:
      - pgadmin_data:/var/lib/pgadmin
    depends_on:
      - postgres
    networks:
      - ai-training-dev-network
    profiles:
      - tools

  # Redis Commander (Redis 管理工具)
  redis-commander:
    image: rediscommander/redis-commander:latest
    container_name: ai-training-platform-redis-commander-dev
    restart: unless-stopped
    environment:
      REDIS_HOSTS: local:redis:6379
    ports:
      - "8081:8081"
    depends_on:
      - redis
    networks:
      - ai-training-dev-network
    profiles:
      - tools

volumes:
  postgres_dev_data:
    driver: local
  redis_dev_data:
    driver: local
  pgadmin_data:
    driver: local

networks:
  ai-training-dev-network:
    driver: bridge
    ipam:
      config:
        - subnet: 172.20.0.0/16
```

### 2. 生产环境配置

#### docker-compose.prod.yml
```yaml
version: '3.8'

services:
  # PostgreSQL 数据库 (生产)
  postgres:
    image: pgvector/pgvector:pg16
    container_name: ai-training-platform-db-prod
    restart: unless-stopped
    environment:
      POSTGRES_DB: ${DB_NAME:-ai_training_platform}
      POSTGRES_USER: ${DB_USER:-app_user}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_INITDB_ARGS: "--encoding=UTF-8 --lc-collate=C --lc-ctype=C"
    volumes:
      - postgres_prod_data:/var/lib/postgresql/data
      - ./database/init.sql:/docker-entrypoint-initdb.d/init.sql:ro
      - ./backups:/backups
    networks:
      - ai-training-prod-network
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER:-app_user} -d ${DB_NAME:-ai_training_platform}"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 60s
    deploy:
      resources:
        limits:
          memory: 4G
          cpus: '2.0'
        reservations:
          memory: 2G
          cpus: '1.0'
    logging:
      driver: "json-file"
      options:
        max-size: "100m"
        max-file: "5"

  # Redis 缓存 (生产)
  redis:
    image: redis:7-alpine
    container_name: ai-training-platform-redis-prod
    restart: unless-stopped
    command: redis-server --appendonly yes --requirepass ${REDIS_PASSWORD}
    volumes:
      - redis_prod_data:/data
      - ./redis/redis.conf:/usr/local/etc/redis/redis.conf:ro
    networks:
      - ai-training-prod-network
    healthcheck:
      test: ["CMD", "redis-cli", "--raw", "incr", "ping"]
      interval: 30s
      timeout: 10s
      retries: 3
    deploy:
      resources:
        limits:
          memory: 1G
          cpus: '0.5'
        reservations:
          memory: 512M
          cpus: '0.25'
    logging:
      driver: "json-file"
      options:
        max-size: "50m"
        max-file: "5"

  # 后端 API (生产)
  backend:
    build:
      context: ./backend
      dockerfile: Dockerfile
      target: production
      args:
        NODE_ENV: production
    image: ai-training-platform-backend:latest
    container_name: ai-training-platform-backend-prod
    restart: unless-stopped
    env_file:
      - .env.production
    environment:
      NODE_ENV: production
      DATABASE_URL: postgresql://${DB_USER:-app_user}:${DB_PASSWORD}@postgres:5432/${DB_NAME:-ai_training_platform}
      REDIS_URL: redis://:${REDIS_PASSWORD}@redis:6379
    volumes:
      - ./backend/logs:/app/logs
      - ./backend/uploads:/app/uploads
      - ./backups:/backups
    networks:
      - ai-training-prod-network
    depends_on:
      postgres:
        condition: service_healthy
      redis:
        condition: service_healthy
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:5000/health"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 60s
    deploy:
      replicas: 2
      resources:
        limits:
          memory: 1G
          cpus: '1.0'
        reservations:
          memory: 512M
          cpus: '0.5'
      restart_policy:
        condition: on-failure
        delay: 5s
        max_attempts: 3
    logging:
      driver: "json-file"
      options:
        max-size: "100m"
        max-file: "10"

  # 前端应用 (生产)
  frontend:
    build:
      context: ./frontend
      dockerfile: Dockerfile
      target: production
      args:
        NODE_ENV: production
    image: ai-training-platform-frontend:latest
    container_name: ai-training-platform-frontend-prod
    restart: unless-stopped
    env_file:
      - .env.production
    environment:
      NODE_ENV: production
      NEXT_PUBLIC_API_URL: https://${FRONTEND_URL}/api
    networks:
      - ai-training-prod-network
    depends_on:
      - backend
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 60s
    deploy:
      replicas: 2
      resources:
        limits:
          memory: 512M
          cpus: '0.5'
        reservations:
          memory: 256M
          cpus: '0.25'
      restart_policy:
        condition: on-failure
        delay: 5s
        max_attempts: 3
    logging:
      driver: "json-file"
      options:
        max-size: "50m"
        max-file: "10"

  # Nginx 反向代理 (生产)
  nginx:
    image: nginx:alpine
    container_name: ai-training-platform-nginx-prod
    restart: unless-stopped
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx/nginx.conf:/etc/nginx/nginx.conf:ro
      - ./nginx/conf.d:/etc/nginx/conf.d:ro
      - ./nginx/ssl:/etc/nginx/ssl:ro
      - ./nginx/logs:/var/log/nginx
      - ./backend/uploads:/var/www/uploads:ro
      - ./frontend/public:/var/www/public:ro
    depends_on:
      - frontend
      - backend
    networks:
      - ai-training-prod-network
    healthcheck:
      test: ["CMD", "wget", "--quiet", "--tries=1", "--spider", "http://localhost/health"]
      interval: 30s
      timeout: 10s
      retries: 3
    deploy:
      resources:
        limits:
          memory: 256M
          cpus: '0.25'
        reservations:
          memory: 128M
          cpus: '0.1'
    logging:
      driver: "json-file"
      options:
        max-size: "50m"
        max-file: "10"

  # 监控服务 (可选)
  prometheus:
    image: prom/prometheus:latest
    container_name: ai-training-platform-prometheus
    restart: unless-stopped
    volumes:
      - ./monitoring/prometheus.yml:/etc/prometheus/prometheus.yml:ro
      - prometheus_data:/prometheus
    ports:
      - "9090:9090"
    networks:
      - ai-training-prod-network
    profiles:
      - monitoring
    deploy:
      resources:
        limits:
          memory: 512M
        reservations:
          memory: 256M

  grafana:
    image: grafana/grafana:latest
    container_name: ai-training-platform-grafana
    restart: unless-stopped
    environment:
      GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_PASSWORD}
    volumes:
      - grafana_data:/var/lib/grafana
      - ./monitoring/grafana:/etc/grafana/provisioning
    ports:
      - "3001:3000"
    depends_on:
      - prometheus
    networks:
      - ai-training-prod-network
    profiles:
      - monitoring
    deploy:
      resources:
        limits:
          memory: 256M
        reservations:
          memory: 128M

volumes:
  postgres_prod_data:
    driver: local
    driver_opts:
      type: none
      o: bind
      device: /opt/ai-training-platform/data/postgres
  redis_prod_data:
    driver: local
    driver_opts:
      type: none
      o: bind
      device: /opt/ai-training-platform/data/redis
  prometheus_data:
    driver: local
  grafana_data:
    driver: local

networks:
  ai-training-prod-network:
    driver: bridge
    driver_opts:
      com.docker.network.bridge.name: ai-training-prod
      com.docker.network.bridge.enable_icc: "true"
      com.docker.network.bridge.enable_ip_masquerade: "true"
      com.docker.network.driver.mtu: "1500"
    ipam:
      driver: default
      config:
        - subnet: 172.21.0.0/16
          gateway: 172.21.0.1
```

---

## 🔧 Dockerfile 配置

### 1. 后端 Dockerfile

#### backend/Dockerfile
```dockerfile
# 多阶段构建配置
# Use Node.js 18 LTS
FROM node:18-alpine AS base

# 设置工作目录
WORKDIR /app

# 安装必要的系统依赖
RUN apk add --no-cache \
    curl \
    dumb-init \
    && rm -rf /var/cache/apk/*

# 创建非 root 用户
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 --ingroup nodejs nodejs

# 安装依赖阶段
FROM base AS deps
WORKDIR /app

# 复制 package 文件
COPY package*.json ./
COPY prisma ./prisma/

# 安装所有依赖 (包括开发依赖)
RUN npm ci --include=dev && \
    npm cache clean --force

# 构建阶段
FROM base AS builder
WORKDIR /app

# 复制依赖
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/prisma ./prisma/

# 复制源代码
COPY . .

# 设置环境变量
ENV NODE_ENV production

# 生成 Prisma 客户端
RUN npx prisma generate

# 构建应用
RUN npm run build

# 删除开发依赖
RUN npm prune --production

# 生产镜像
FROM base AS production
WORKDIR /app

# 复制构建产物
COPY --from=builder --chown=nodejs:nodejs /app/dist ./dist
COPY --from=builder --chown=nodejs:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=nodejs:nodejs /app/prisma ./prisma
COPY --from=builder --chown=nodejs:nodejs /app/package*.json ./

# 创建必要目录
RUN mkdir -p logs uploads && \
    chown -R nodejs:nodejs logs uploads

# 设置环境变量
ENV NODE_ENV production
ENV PORT 5000

# 健康检查
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:5000/health || exit 1

# 暴露端口
EXPOSE 5000

# 切换到非 root 用户
USER nodejs

# 启动应用
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/server.js"]

# 开发环境
FROM base AS development
WORKDIR /app

# 安装依赖
COPY package*.json ./
COPY prisma ./prisma/
RUN npm ci && npm cache clean --force

# 复制源代码
COPY . .

# 生成 Prisma 客户端
RUN npx prisma generate

# 创建必要目录
RUN mkdir -p logs uploads

# 暴露端口
EXPOSE 5000

# 开发环境启动命令
CMD ["npm", "run", "dev"]
```

### 2. 前端 Dockerfile

#### frontend/Dockerfile
```dockerfile
# 多阶段构建配置
# Use Node.js 18 LTS
FROM node:18-alpine AS base

# 安装必要的系统依赖
RUN apk add --no-cache \
    curl \
    dumb-init \
    && rm -rf /var/cache/apk/*

# 设置工作目录
WORKDIR /app

# 创建非 root 用户
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 --ingroup nodejs nodejs

# 依赖安装阶段
FROM base AS deps
WORKDIR /app

# 复制 package 文件
COPY package*.json ./

# 安装依赖
RUN npm ci --include=dev && \
    npm cache clean --force

# 构建阶段
FROM base AS builder
WORKDIR /app

# 复制依赖
COPY --from=deps /app/node_modules ./node_modules

# 复制源代码
COPY . .

# 设置环境变量
ENV NODE_ENV production
ENV NEXT_TELEMETRY_DISABLED 1

# 生成静态资源
RUN npm run build

# 设置权限
RUN chown -R nodejs:nodejs /app/.next

# 生产镜像
FROM base AS production
WORKDIR /app

# 设置环境变量
ENV NODE_ENV production
ENV PORT 3000
ENV HOSTNAME "0.0.0.0"
ENV NEXT_TELEMETRY_DISABLED 1

# 复制构建产物
COPY --from=builder --chown=nodejs:nodejs /app/public ./public
COPY --from=builder --chown=nodejs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nodejs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nodejs:nodejs /app/package.json ./

# 健康检查
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD curl -f http://localhost:3000 || exit 1

# 暴露端口
EXPOSE 3000

# 切换到非 root 用户
USER nodejs

# 启动应用
ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "server.js"]

# 开发环境
FROM base AS development
WORKDIR /app

# 安装依赖
COPY package*.json ./
RUN npm ci && npm cache clean --force

# 复制源代码
COPY . .

# 创建 .next 目录
RUN mkdir -p .next && chown -R nodejs:nodejs .next

# 设置环境变量
ENV NODE_ENV development
ENV NEXT_TELEMETRY_DISABLED 1

# 暴露端口
EXPOSE 3000

# 开发环境启动命令
USER nodejs
CMD ["npm", "run", "dev"]
```

---

## 🚀 Docker 部署操作

### 1. 开发环境部署

#### 快速启动
```bash
# 启动基础服务
docker-compose -f docker-compose.dev.yml up -d postgres redis

# 等待服务启动
sleep 30

# 启动应用服务
docker-compose -f docker-compose.dev.yml up -d

# 查看服务状态
docker-compose -f docker-compose.dev.yml ps
```

#### 启动开发工具
```bash
# 启动 PgAdmin 和 Redis Commander
docker-compose -f docker-compose.dev.yml --profile tools up -d

# 访问地址:
# PgAdmin: http://localhost:5050 (admin@example.com / admin123)
# Redis Commander: http://localhost:8081
```

#### 实时日志查看
```bash
# 查看所有服务日志
docker-compose -f docker-compose.dev.yml logs -f

# 查看特定服务日志
docker-compose -f docker-compose.dev.yml logs -f backend
docker-compose -f docker-compose.dev.yml logs -f frontend
```

### 2. 生产环境部署

#### 构建生产镜像
```bash
# 构建所有服务镜像
docker-compose -f docker-compose.prod.yml build --no-cache

# 单独构建特定服务
docker-compose -f docker-compose.prod.yml build backend
docker-compose -f docker-compose.prod.yml build frontend
```

#### 启动生产服务
```bash
# 启动核心服务
docker-compose -f docker-compose.prod.yml up -d postgres redis

# 等待数据库启动
sleep 60

# 执行数据库迁移
docker-compose -f docker-compose.prod.yml run --rm backend npx prisma migrate deploy

# 启动应用服务
docker-compose -f docker-compose.prod.yml up -d

# 查看服务状态
docker-compose -f docker-compose.prod.yml ps
```

#### 启动监控服务
```bash
# 启动监控组件
docker-compose -f docker-compose.prod.yml --profile monitoring up -d

# 访问监控面板:
# Prometheus: http://localhost:9090
# Grafana: http://localhost:3001
```

### 3. 服务管理

#### 服务状态检查
```bash
# 查看运行状态
docker-compose -f docker-compose.prod.yml ps

# 查看资源使用情况
docker stats

# 查看服务健康状态
docker-compose -f docker-compose.prod.yml exec backend curl http://localhost:5000/health
docker-compose -f docker-compose.prod.yml exec frontend curl http://localhost:3000
```

#### 服务重启
```bash
# 重启所有服务
docker-compose -f docker-compose.prod.yml restart

# 重启特定服务
docker-compose -f docker-compose.prod.yml restart backend
docker-compose -f docker-compose.prod.yml restart frontend
```

#### 服务更新
```bash
# 拉取最新代码
git pull origin main

# 重新构建并部署
docker-compose -f docker-compose.prod.yml up -d --build

# 零停机更新 (滚动更新)
docker-compose -f docker-compose.prod.yml up -d --no-deps backend
```

---

## 📊 性能优化

### 1. 镜像优化

#### 减小镜像大小
```dockerfile
# 使用 Alpine Linux 基础镜像
FROM node:18-alpine AS base

# 多阶段构建
FROM base AS builder
# ... 构建步骤
FROM base AS production
# ... 复制构建产物

# 清理不必要的文件
RUN npm cache clean --force && \
    rm -rf /tmp/* /var/tmp/*
```

#### 构建缓存优化
```dockerfile
# 优化 Dockerfile 层级
# 1. 复制依赖文件
COPY package*.json ./
RUN npm ci --only=production

# 2. 复制源代码
COPY . .

# 3. 构建应用
RUN npm run build
```

### 2. 运行时优化

#### 资源限制配置
```yaml
# docker-compose.yml
services:
  backend:
    deploy:
      resources:
        limits:
          memory: 1G
          cpus: '1.0'
        reservations:
          memory: 512M
          cpus: '0.5'
```

#### 健康检查优化
```yaml
services:
  backend:
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:5000/health"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 60s
```

### 3. 网络优化

#### 自定义网络配置
```yaml
networks:
  ai-training-network:
    driver: bridge
    driver_opts:
      com.docker.network.bridge.name: ai-training
      com.docker.network.driver.mtu: 1500
    ipam:
      driver: default
      config:
        - subnet: 172.22.0.0/16
```

---

## 🔒 安全配置

### 1. 容器安全

#### 非 root 用户运行
```dockerfile
# 创建非 root 用户
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 --ingroup nodejs nodejs

# 切换到非 root 用户
USER nodejs
```

#### 最小权限原则
```dockerfile
# 只复制必要文件
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./

# 设置文件权限
RUN chown -R nodejs:nodejs /app
```

### 2. 网络安全

#### 端口暴露限制
```yaml
services:
  postgres:
    # 不对外暴露端口，仅内部访问
    # ports: []  # 注释掉端口映射

  backend:
    # 只暴露必要的端口
    ports:
      - "5000:5000"
```

#### 网络隔离
```yaml
services:
  frontend:
    networks:
      - frontend-network
      - backend-network

  backend:
    networks:
      - backend-network
      - database-network

  postgres:
    networks:
      - database-network
```

---

## 🔍 监控和日志

### 1. 日志配置

#### 统一日志格式
```yaml
services:
  backend:
    logging:
      driver: "json-file"
      options:
        max-size: "100m"
        max-file: "10"
        labels: "service=backend,environment=production"
```

#### 日志收集配置
```yaml
# 使用 ELK Stack 收集日志
services:
  elasticsearch:
    image: docker.elastic.co/elasticsearch/elasticsearch:8.5.0
    environment:
      - discovery.type=single-node
      - xpack.security.enabled=false

  logstash:
    image: docker.elastic.co/logstash/logstash:8.5.0
    volumes:
      - ./monitoring/logstash.conf:/usr/share/logstash/pipeline/logstash.conf

  kibana:
    image: docker.elastic.co/kibana/kibana:8.5.0
    ports:
      - "5601:5601"
    depends_on:
      - elasticsearch
```

### 2. 监控配置

#### Prometheus 配置
```yaml
# monitoring/prometheus.yml
global:
  scrape_interval: 15s

scrape_configs:
  - job_name: 'ai-training-platform'
    static_configs:
      - targets: ['backend:5000', 'frontend:3000']
    metrics_path: '/metrics'
    scrape_interval: 30s

  - job_name: 'postgres'
    static_configs:
      - targets: ['postgres:5432']

  - job_name: 'redis'
    static_configs:
      - targets: ['redis:6379']

  - job_name: 'nginx'
    static_configs:
      - targets: ['nginx:80']
```

#### Grafana 仪表板
```yaml
# monitoring/grafana/datasources/prometheus.yml
apiVersion: 1

datasources:
  - name: Prometheus
    type: prometheus
    access: proxy
    url: http://prometheus:9090
    isDefault: true
```

---

## 🛠️ 故障排除

### 1. 常见问题

#### 容器无法启动
```bash
# 查看容器日志
docker-compose logs backend

# 检查容器状态
docker-compose ps

# 进入容器调试
docker-compose exec backend sh
```

#### 数据库连接问题
```bash
# 检查数据库容器状态
docker-compose ps postgres

# 测试数据库连接
docker-compose exec postgres pg_isready -U postgres

# 查看数据库日志
docker-compose logs postgres
```

#### 网络连接问题
```bash
# 检查网络配置
docker network ls
docker network inspect ai-training-prod-network

# 测试服务间连接
docker-compose exec frontend ping backend
docker-compose exec backend ping postgres
```

### 2. 性能问题

#### 内存使用过高
```bash
# 查看容器资源使用
docker stats

# 限制容器内存
docker-compose up -d --scale backend=2 --memory=1g backend
```

#### 磁盘空间不足
```bash
# 清理未使用的镜像
docker image prune -a

# 清理未使用的容器
docker container prune

# 清理未使用的卷
docker volume prune
```

---

## 📋 最佳实践

### 1. 镜像管理
- 使用多阶段构建减小镜像大小
- 定期更新基础镜像
- 使用具体版本标签而非 `latest`
- 定期清理未使用的镜像和容器

### 2. 配置管理
- 使用环境变量管理配置
- 敏感信息使用 secrets 管理
- 配置文件版本控制
- 分离开发和生产配置

### 3. 监控告警
- 设置健康检查
- 配置日志收集
- 设置监控告警
- 定期备份重要数据

### 4. 安全加固
- 使用非 root 用户运行容器
- 限制容器权限
- 定期更新依赖包
- 使用安全扫描工具

---

*文档版本: v2.0*
*最后更新: 2025-10-24*
*维护团队: AI培训学习平台技术团队*