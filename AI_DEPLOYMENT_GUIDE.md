# AI学习助手部署指南

## 系统架构概述

本项目实现了一个功能完整的AI学习助手系统，对标NotebookLM Studio的体验，包含以下核心功能：

### 🎯 核心功能
- **智能对话系统** - 基于课程内容的问答
- **文档分析和总结** - 自动提取关键概念
- **知识图谱构建** - 课程内容关联分析
- **个性化学习推荐** - 基于学习行为的智能推荐
- **智能闪卡生成** - 自动生成复习卡片（SM-2算法）
- **学习进度分析** - AI驱动的学习建议
- **语音交互功能** - 文本转语音、语音识别

### 🏗️ 技术架构
- **后端**: Node.js + Express + TypeScript + Prisma
- **数据库**: PostgreSQL + pgvector (向量存储)
- **AI服务**: OpenAI API (GPT-4, Whisper, TTS)
- **缓存**: Redis
- **前端**: Next.js + React + TypeScript + Tailwind CSS

## 环境要求

### 系统要求
- Node.js >= 18.0.0
- PostgreSQL >= 13
- Redis >= 6.0
- Python >= 3.8 (用于pgvector)

### 依赖服务
- OpenAI API Key
- Redis服务器
- 向量数据库支持 (pgvector扩展)

## 安装和配置

### 1. 克隆项目
```bash
git clone <repository-url>
cd AI-培训学习平台
```

### 2. 后端配置

#### 安装依赖
```bash
cd backend
npm install
```

#### 环境变量配置
创建 `.env` 文件：
```env
# Database
DATABASE_URL="postgresql://username:password@localhost:5432/ai_training_platform"

# OpenAI
OPENAI_API_KEY="your-openai-api-key"

# Redis
REDIS_URL="redis://localhost:6379"

# JWT
JWT_SECRET="your-jwt-secret"
JWT_REFRESH_SECRET="your-jwt-refresh-secret"

# Server
PORT=5000
NODE_ENV=development

# Email (optional)
EMAIL_HOST="smtp.gmail.com"
EMAIL_PORT=587
EMAIL_USER="your-email@gmail.com"
EMAIL_PASS="your-app-password"
EMAIL_FROM="noreply@yourdomain.com"

# Audio Storage
AUDIO_STORAGE_PATH="./uploads/audio"

# Frontend URL
FRONTEND_URL="http://localhost:3000"
```

#### 数据库设置
```bash
# 启用pgvector扩展
psql -d ai_training_platform -c "CREATE EXTENSION IF NOT EXISTS vector;"

# 运行数据库迁移
npm run db:migrate

# 生成Prisma客户端
npm run db:generate

# 可选：填充种子数据
npm run db:seed
```

### 3. 前端配置

#### 安装依赖
```bash
cd frontend
npm install
```

#### 环境变量配置
创建 `.env.local` 文件：
```env
NEXT_PUBLIC_API_URL="http://localhost:5000/api"
NEXT_PUBLIC_WS_URL="ws://localhost:5000"
```

## 部署步骤

### 开发环境部署

#### 1. 启动后端服务
```bash
cd backend
npm run dev
```

#### 2. 启动前端服务
```bash
cd frontend
npm run dev
```

#### 3. 访问应用
- 前端: http://localhost:3000
- 后端API: http://localhost:5000
- API文档: http://localhost:5000/api

### 生产环境部署

#### 1. 构建应用
```bash
# 构建后端
cd backend
npm run build

# 构建前端
cd frontend
npm run build
```

#### 2. 使用Docker部署
创建 `docker-compose.yml`:
```yaml
version: '3.8'

services:
  postgres:
    image: pgvector/pgvector:pg15
    environment:
      POSTGRES_DB: ai_training_platform
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: password
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"

  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"

  backend:
    build: ./backend
    environment:
      DATABASE_URL: postgresql://postgres:password@postgres:5432/ai_training_platform
      REDIS_URL: redis://redis:6379
      OPENAI_API_KEY: ${OPENAI_API_KEY}
      JWT_SECRET: ${JWT_SECRET}
      NODE_ENV: production
    depends_on:
      - postgres
      - redis
    ports:
      - "5000:5000"
    volumes:
      - ./uploads:/app/uploads

  frontend:
    build: ./frontend
    ports:
      - "3000:3000"
    depends_on:
      - backend

volumes:
  postgres_data:
```

#### 3. 启动服务
```bash
docker-compose up -d
```

## 核心功能使用指南

### 1. AI对话助手
- 访问 `/ai` 页面
- 支持文本和语音输入
- 基于RAG架构，提供课程相关的智能问答
- 支持流式响应，提供更好的用户体验

### 2. 智能闪卡系统
- 基于SM-2算法的间隔重复
- 支持批量生成闪卡
- 智能难度评估
- 详细的学习统计

### 3. 学习分析仪表板
- 实时学习进度跟踪
- 个性化学习建议
- 知识掌握度分析
- 学习模式识别

### 4. 语音交互功能
- 支持语音输入（Whisper ASR）
- 文本转语音输出（OpenAI TTS）
- 多语言支持
- 语音交互历史记录

## API接口文档

### 核心端点

#### AI对话
- `POST /api/ai/chat` - 发送消息
- `POST /api/ai/chat/stream` - 流式对话
- `GET /api/ai/conversations` - 获取对话列表
- `GET /api/ai/conversations/:id` - 获取对话详情

#### 闪卡系统
- `GET /api/ai/flashcards` - 获取闪卡
- `POST /api/ai/flashcards` - 创建闪卡
- `POST /api/ai/flashcards/review` - 提交复习
- `GET /api/ai/flashcards/stats` - 获取统计

#### 语音功能
- `POST /api/ai/voice/synthesize` - 语音合成
- `POST /api/ai/voice/transcribe` - 语音识别
- `POST /api/ai/voice/interaction` - 语音交互

#### 学习分析
- `POST /api/ai/learning-report` - 生成学习报告
- `GET /api/ai/stats` - 获取统计数据

## 性能优化

### 缓存策略
- Redis缓存热点数据
- 向量搜索结果缓存
- API响应缓存
- 用户会话缓存

### 数据库优化
- pgvector向量索引
- 查询优化
- 连接池管理
- 读写分离（可选）

### AI服务优化
- 请求合并
- 批处理
- 异步处理
- 错误重试机制

## 监控和维护

### 系统监控
- 性能指标监控
- 错误日志追踪
- 资源使用监控
- AI服务可用性检查

### 日志管理
- 结构化日志
- 日志级别控制
- 日志轮转
- 敏感信息过滤

### 备份策略
- 数据库定期备份
- 向量数据备份
- 用户上传文件备份
- 配置文件备份

## 故障排除

### 常见问题

#### 1. OpenAI API限制
```bash
# 检查API密钥是否正确
curl -H "Authorization: Bearer $OPENAI_API_KEY" https://api.openai.com/v1/models
```

#### 2. pgvector扩展问题
```sql
-- 检查扩展是否安装
SELECT * FROM pg_extension WHERE extname = 'vector';

-- 手动安装扩展
CREATE EXTENSION vector;
```

#### 3. Redis连接问题
```bash
# 检查Redis服务状态
redis-cli ping
```

#### 4. 向量搜索性能
```sql
-- 创建向量索引
CREATE INDEX ON ai_vector_store USING ivfflat (embedding vector_cosine_ops);
```

## 安全考虑

### API安全
- JWT令牌认证
- 请求频率限制
- 输入验证和清理
- HTTPS加密传输

### 数据安全
- 敏感数据加密
- 用户隐私保护
- 数据访问控制
- 审计日志记录

### AI安全
- 提示注入防护
- 内容过滤
- 使用量监控
- 成本控制

## 扩展开发

### 添加新的AI功能
1. 在 `backend/src/services/` 目录创建新服务
2. 在 `backend/src/controllers/` 添加控制器
3. 在 `backend/src/routes/` 添加路由
4. 更新前端组件

### 自定义AI模型
1. 修改 `RAGService` 中的模型配置
2. 调整提示词模板
3. 优化向量搜索策略
4. 测试和验证效果

### 集成其他AI服务
1. 在相应的服务类中添加新的API调用
2. 处理认证和错误
3. 实现数据转换
4. 更新前端界面

## 支持和维护

### 技术支持
- 查看文档和代码注释
- 检查GitHub Issues
- 联系开发团队
- 社区论坛求助

### 更新升级
- 定期更新依赖包
- 关注安全补丁
- 测试新版本兼容性
- 备份重要数据

---

**注意**: 这是一个功能完整的AI学习助手系统，建议在部署前仔细阅读配置要求，并根据实际需求调整相关参数。