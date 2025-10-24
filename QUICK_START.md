# AI培训学习平台 - 快速启动指南

## 🚀 快速开始

### 前置要求
- Node.js 18+ 和 npm 9+
- Docker 和 Docker Compose
- Git

### 一键启动

```bash
# 1. 克隆项目
git clone <repository-url>
cd ai-training-platform

# 2. 运行设置脚本
chmod +x scripts/setup.sh
./scripts/setup.sh

# 3. 启动开发环境
npm run dev
```

访问应用：
- 前端: http://localhost:3000
- 后端: http://localhost:5000
- API: http://localhost:5000/api

### 默认账号
- 管理员: admin@example.com / admin123
- 教师: instructor@example.com / instructor123
- 学生: student@example.com / student123

## 📋 项目结构

```
ai-training-platform/
├── frontend/          # Next.js 前端应用
├── backend/           # Express 后端API
├── docs/             # 项目文档
├── scripts/          # 部署和设置脚本
├── database/         # 数据库初始化
├── nginx/            # Nginx 配置
├── docker-compose.yml        # 生产环境配置
├── docker-compose.dev.yml    # 开发环境配置
└── README.md          # 项目说明
```

## 🛠️ 开发命令

```bash
# 开发环境
npm run dev                    # 同时启动前后端
npm run dev:frontend           # 仅启动前端
npm run dev:backend            # 仅启动后端

# Docker 环境
npm run docker:dev             # Docker 开发环境
npm run docker:prod            # Docker 生产环境

# 数据库操作
npm run db:migrate             # 运行数据库迁移
npm run db:generate            # 生成 Prisma 客户端
npm run db:seed                # 填充测试数据
npm run db:studio              # 打开 Prisma Studio

# 测试和代码质量
npm test                       # 运行所有测试
npm run lint                   # 代码检查
npm run format                 # 代码格式化
```

## 🏗️ 技术栈

### 前端
- **Next.js 14** - React 框架
- **TypeScript** - 类型安全
- **Tailwind CSS** - 样式框架
- **Zustand** - 状态管理
- **React Hook Form** - 表单处理

### 后端
- **Node.js + Express** - 服务器框架
- **TypeScript** - 类型安全
- **Prisma ORM** - 数据库工具
- **JWT** - 身份认证
- **bcrypt** - 密码加密

### 数据库
- **PostgreSQL** - 主数据库
- **pgvector** - 向量扩展
- **Redis** - 缓存和会话

### 部署
- **Docker** - 容器化
- **Nginx** - 反向代理
- **SSL/TLS** - 安全传输

## 📝 环境配置

复制环境变量文件：
```bash
cp .env.example .env
```

编辑 `.env` 文件配置必要的环境变量：
```env
# 数据库
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/ai_training_platform"

# JWT 密钥
JWT_SECRET="your-super-secret-jwt-key"

# OpenAI API (可选)
OPENAI_API_KEY="your-openai-api-key"

# 应用配置
NODE_ENV="development"
FRONTEND_BASE_URL="http://localhost:3000"
```

## 🚀 部署

### 生产环境部署

```bash
# 使用部署脚本
chmod +x scripts/deploy.sh
./scripts/deploy.sh

# 或手动部署
docker-compose up -d --build
```

### 开发环境部署

```bash
# 使用 Docker
docker-compose -f docker-compose.dev.yml up -d

# 或本地运行
npm run dev
```

## 📖 文档

- [API 文档](docs/API.md) - API 接口文档
- [开发指南](docs/DEVELOPMENT.md) - 详细开发说明
- [部署指南](docs/DEPLOYMENT.md) - 部署配置说明
- [README.md](README.md) - 项目完整说明

## 🐛 故障排除

### 常见问题

1. **端口冲突**
   ```bash
   # 查看端口占用
   lsof -i :3000
   lsof -i :5000

   # 杀死进程
   kill -9 <PID>
   ```

2. **数据库连接失败**
   ```bash
   # 检查 Docker 容器状态
   docker-compose ps

   # 查看数据库日志
   docker-compose logs postgres
   ```

3. **依赖安装失败**
   ```bash
   # 清理缓存重新安装
   rm -rf node_modules package-lock.json
   npm install
   ```

4. **Docker 构建失败**
   ```bash
   # 清理 Docker 缓存
   docker system prune -a

   # 重新构建
   docker-compose build --no-cache
   ```

### 获取帮助

1. 查看应用日志：
   ```bash
   docker-compose logs -f
   ```

2. 检查服务状态：
   ```bash
   curl http://localhost:5000/health
   curl http://localhost:3000
   ```

3. 重启服务：
   ```bash
   docker-compose restart
   ```

## 🤝 贡献指南

1. Fork 项目
2. 创建功能分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 创建 Pull Request

## 📄 许可证

本项目采用 MIT 许可证 - 查看 [LICENSE](LICENSE) 文件了解详情。

## 🆘 支持

如果您遇到问题或有疑问：

1. 查看 [FAQ](docs/FAQ.md)
2. 搜索现有的 [Issues](../../issues)
3. 创建新的 Issue
4. 联系开发团队

---

**祝您使用愉快！** 🎉