# 开发环境快速搭建指南

## 🎯 概述

本指南将帮助您在本地快速搭建AI培训学习平台的完整开发环境，支持热重载、调试和开发工具。

## 📋 系统要求

### 必需软件
- **Node.js**: 18.0.0+ (推荐使用 LTS 版本)
- **npm**: 9.0.0+ 或 **yarn**: 1.22.0+
- **Git**: 2.30.0+
- **Docker**: 20.10.0+ (可选，用于数据库服务)
- **Docker Compose**: 2.0.0+ (可选)

### 系统要求
- **内存**: 最低 8GB RAM (推荐 16GB+)
- **存储**: 至少 10GB 可用空间
- **操作系统**: Windows 10+, macOS 10.15+, Ubuntu 18.04+

---

## 🚀 快速开始 (5分钟部署)

### 方法一：使用 Docker Compose (推荐)

```bash
# 1. 克隆项目
git clone <repository-url>
cd AI-培训学习平台

# 2. 配置环境变量
cp .env.example .env
# 编辑 .env 文件，添加必要的配置

# 3. 启动开发环境
npm run docker:dev

# 等待服务启动完成后访问:
# Frontend: http://localhost:3000
# Backend API: http://localhost:5000
# PgAdmin: http://localhost:5050 (开发工具)
```

### 方法二：本地安装

```bash
# 1. 克隆项目
git clone <repository-url>
cd AI-培训学习平台

# 2. 安装依赖
npm install
cd frontend && npm install && cd ..
cd backend && npm install && cd ..

# 3. 配置环境变量
cp .env.example .env
# 编辑 .env 文件配置数据库和API密钥

# 4. 启动数据库服务 (使用Docker)
docker-compose -f docker-compose.dev.yml up -d postgres redis

# 5. 初始化数据库
npm run db:migrate
npm run db:seed

# 6. 启动开发服务器
npm run dev
```

---

## 🔧 详细安装步骤

### 1. 环境准备

#### 安装 Node.js
```bash
# 使用 nvm (推荐)
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.0/install.sh | bash
nvm install 18
nvm use 18

# 或从官网下载: https://nodejs.org/
```

#### 安装 Docker
```bash
# Ubuntu/Debian
sudo apt update
sudo apt install docker.io docker-compose
sudo usermod -aG docker $USER

# macOS (使用 Homebrew)
brew install --cask docker

# Windows (使用 Chocolatey)
choco install docker-desktop
```

### 2. 项目配置

#### 克隆项目
```bash
git clone <repository-url>
cd AI-培训学习平台
```

#### 环境变量配置
```bash
# 复制环境变量模板
cp .env.example .env

# 编辑配置文件 (重要!)
nano .env
```

**必需的环境变量配置:**
```env
# 数据库配置
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/ai_training_platform_dev"
DB_HOST="localhost"
DB_PORT="5432"
DB_NAME="ai_training_platform_dev"
DB_USER="postgres"
DB_PASSWORD="postgres"

# JWT配置
JWT_SECRET="your-development-jwt-secret-key"
JWT_EXPIRES_IN="7d"

# OpenAI API (可选，用于AI功能)
OPENAI_API_KEY="your-openai-api-key"

# NextAuth配置
NEXTAUTH_SECRET="your-development-nextauth-secret"
NEXTAUTH_URL="http://localhost:3000"

# Redis配置
REDIS_URL="redis://localhost:6379"
```

### 3. 数据库设置

#### 使用 Docker (推荐)
```bash
# 启动数据库服务
docker-compose -f docker-compose.dev.yml up -d postgres redis pgadmin

# 等待服务启动 (约30秒)
docker-compose -f docker-compose.dev.yml ps
```

#### 手动安装 PostgreSQL (可选)
```bash
# Ubuntu/Debian
sudo apt install postgresql postgresql-contrib
sudo systemctl start postgresql
sudo systemctl enable postgresql

# 创建数据库
sudo -u postgres createdb ai_training_platform_dev
sudo -u postgres createuser --interactive
```

### 4. 初始化数据库

```bash
# 生成 Prisma 客户端
npm run db:generate

# 运行数据库迁移
npm run db:migrate

# 填充测试数据
npm run db:seed
```

### 5. 启动开发服务器

#### 方式一：同时启动前后端
```bash
npm run dev
```

#### 方式二：分别启动
```bash
# 启动后端 (终端1)
npm run dev:backend

# 启动前端 (终端2)
npm run dev:frontend
```

---

## 🛠️ 开发工具配置

### VS Code 配置

#### 推荐扩展
```json
{
  "recommendations": [
    "ms-vscode.vscode-typescript-next",
    "bradlc.vscode-tailwindcss",
    "esbenp.prettier-vscode",
    "ms-vscode.vscode-eslint",
    "ms-vscode.vscode-json",
    "formulahendry.auto-rename-tag",
    "christian-kohler.path-intellisense",
    "ms-vscode.vscode-docker"
  ]
}
```

#### 工作区配置 (.vscode/settings.json)
```json
{
  "editor.formatOnSave": true,
  "editor.defaultFormatter": "esbenp.prettier-vscode",
  "typescript.preferences.importModuleSpecifier": "relative",
  "tailwindCSS.includeLanguages": {
    "typescript": "javascript",
    "typescriptreact": "javascript"
  },
  "files.associations": {
    "*.css": "tailwindcss"
  },
  "emmet.includeLanguages": {
    "typescript": "html",
    "typescriptreact": "html"
  }
}
```

### Git 配置

#### .gitignore
```gitignore
# Dependencies
node_modules/
*/node_modules/

# Environment variables
.env
.env.local
.env.development.local
.env.test.local
.env.production.local

# Build outputs
dist/
build/
.next/

# Logs
logs/
*.log
npm-debug.log*

# Runtime data
pids/
*.pid
*.seed
*.pid.lock

# IDE
.vscode/
.idea/
*.swp
*.swo

# OS
.DS_Store
Thumbs.db

# Database
*.sqlite
*.sqlite3
*.db

# Uploads
uploads/
temp/
```

---

## 📱 开发体验优化

### 热重载配置

#### Frontend (Next.js)
```javascript
// next.config.js
/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
  webpack: (config, { dev }) => {
    if (dev) {
      config.watchOptions = {
        poll: 1000,
        aggregateTimeout: 300,
      };
    }
    return config;
  },
};

module.exports = nextConfig;
```

#### Backend (Express + Nodemon)
```json
// backend/package.json
{
  "scripts": {
    "dev": "nodemon --exec ts-node src/server.ts",
    "dev:debug": "nodemon --exec ts-node --inspect=0.0.0.0:9229 src/server.ts"
  },
  "nodemonConfig": {
    "watch": ["src", "prisma"],
    "ext": "ts,js,json,prisma",
    "ignore": ["src/**/*.test.ts", "src/**/*.spec.ts"],
    "exec": "npm run build && npm start"
  }
}
```

### 调试配置

#### VS Code Launch Configuration (.vscode/launch.json)
```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Debug Backend",
      "type": "node",
      "request": "launch",
      "program": "${workspaceFolder}/backend/src/server.ts",
      "outFiles": ["${workspaceFolder}/backend/dist/**/*.js"],
      "runtimeArgs": ["-r", "ts-node/register"],
      "env": {
        "NODE_ENV": "development"
      },
      "console": "integratedTerminal",
      "internalConsoleOptions": "neverOpen"
    },
    {
      "name": "Debug Frontend",
      "type": "node",
      "request": "launch",
      "program": "${workspaceFolder}/frontend/node_modules/.bin/next",
      "args": ["dev"],
      "cwd": "${workspaceFolder}/frontend",
      "env": {
        "NODE_OPTIONS": "--inspect"
      }
    }
  ]
}
```

---

## 🧪 测试环境

### 运行测试

```bash
# 运行所有测试
npm test

# 运行前端测试
npm run test:frontend

# 运行后端测试
npm run test:backend

# 测试覆盖率
npm run test:coverage

# 监听模式
npm run test:watch
```

### 测试配置

#### Jest Configuration
```javascript
// backend/jest.config.js
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.ts', '**/?(*.)+(spec|test).ts'],
  transform: {
    '^.+\\.ts$': 'ts-jest',
  },
  collectCoverageFrom: [
    'src/**/*.ts',
    '!src/**/*.d.ts',
    '!src/server.ts',
  ],
};
```

---

## 📊 开发工具

### 数据库管理

#### Prisma Studio
```bash
# 启动数据库管理界面
npm run db:studio

# 访问 http://localhost:5555
```

#### PgAdmin (Docker)
```bash
# 启动 PgAdmin
docker-compose -f docker-compose.dev.yml --profile tools up -d pgadmin

# 访问 http://localhost:5050
# 用户名: admin@example.com
# 密码: admin123
```

### API 测试

#### 使用 Postman
```bash
# 导入 API 文档
# 文件路径: docs/api-collection.json

# 或使用在线文档
# http://localhost:5000/api-docs
```

#### 使用 curl
```bash
# 健康检查
curl http://localhost:5000/health

# API 测试
curl -X GET http://localhost:5000/api/courses \
  -H "Content-Type: application/json"

curl -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"password"}'
```

---

## 🔍 开发调试

### 常见问题排查

#### 1. 端口冲突
```bash
# 查看端口占用
lsof -i :3000
lsof -i :5000

# 终止进程
kill -9 <PID>
```

#### 2. 数据库连接问题
```bash
# 检查数据库状态
docker-compose -f docker-compose.dev.yml ps postgres

# 查看数据库日志
docker-compose -f docker-compose.dev.yml logs postgres

# 重启数据库
docker-compose -f docker-compose.dev.yml restart postgres
```

#### 3. 依赖问题
```bash
# 清理并重新安装
rm -rf node_modules package-lock.json
npm install

# 清理缓存
npm cache clean --force
```

### 开发日志

#### 启用详细日志
```env
# .env
LOG_LEVEL=debug
DEBUG=app:*
```

#### 查看日志
```bash
# 实时查看日志
tail -f backend/logs/app.log

# Docker 日志
docker-compose -f docker-compose.dev.yml logs -f backend
docker-compose -f docker-compose.dev.yml logs -f frontend
```

---

## 📈 性能优化

### 开发环境优化

#### 1. 增加内存限制
```bash
# Node.js 内存限制
export NODE_OPTIONS="--max-old-space-size=4096"
```

#### 2. 并行启动
```json
// package.json
{
  "scripts": {
    "dev": "concurrently \"npm run dev:backend\" \"npm run dev:frontend\"",
    "dev:fast": "concurrently \"npm run dev:backend\" \"npm run dev:frontend -- --turbopack\""
  }
}
```

#### 3. 缓存配置
```javascript
// next.config.js
const nextConfig = {
  experimental: {
    appDir: true,
  },
  compiler: {
    removeConsole: false, // 开发环境保留日志
  },
};
```

---

## 🎓 开发最佳实践

### 1. 代码规范
```bash
# 运行代码检查
npm run lint

# 自动修复
npm run lint:fix

# 格式化代码
npm run format
```

### 2. 提交规范
```bash
# 安装 husky
npm install --save-dev husky

# 初始化
npx husky install

# 添加 pre-commit hook
npx husky add .husky/pre-commit "npm run lint && npm run test"
```

### 3. 分支策略
```bash
# 功能分支
git checkout -b feature/new-feature

# 提交
git add .
git commit -m "feat: add new feature"

# 推送
git push origin feature/new-feature
```

---

## 📞 获取帮助

### 文档资源
- [Next.js 文档](https://nextjs.org/docs)
- [Prisma 文档](https://www.prisma.io/docs)
- [Express 文档](https://expressjs.com/)
- [Tailwind CSS 文档](https://tailwindcss.com/docs)

### 社区支持
- [GitHub Issues](https://github.com/your-repo/issues)
- [Discord 社区](https://discord.gg/your-server)
- [Stack Overflow](https://stackoverflow.com/questions/tagged/ai-training-platform)

---

*文档版本: v1.0*
*最后更新: 2025-10-24*
*维护团队: AI培训学习平台技术团队*