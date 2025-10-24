# AI培训学习平台 - 生产部署文档总览

## 📚 文档目录

本文档集合提供了AI培训学习平台的完整部署指南，涵盖从开发环境到生产环境的所有部署场景。

### 🚀 快速开始
- **[快速开始指南](./QUICK_START.md)** - 5分钟快速部署体验
- **[开发环境搭建](./guides/development-setup.md)** - 本地开发环境配置
- **[Docker快速部署](./guides/docker-deployment.md)** - 使用Docker快速部署

### 🏗️ 部署指南
- **[生产环境部署手册](./guides/production-deployment.md)** - 完整的生产环境部署
- **[云服务部署指南](./guides/cloud-deployment.md)** - AWS/阿里云部署方案
- **[容器化部署](./guides/containerization.md)** - Docker和Kubernetes部署

### 🔧 配置管理
- **[安全配置清单](./guides/security-checklist.md)** - 安全配置和最佳实践
- **[环境变量配置](./guides/environment-variables.md)** - 详细的环境变量说明
- **[数据库配置](./guides/database-setup.md)** - 数据库安装和配置

### 📊 运维监控
- **[监控配置指南](./guides/monitoring-setup.md)** - 系统监控和日志配置
- **[运维操作手册](./guides/operations-manual.md)** - 日常运维操作
- **[故障排除手册](./guides/troubleshooting.md)** - 常见问题解决

### 🛠️ 系统管理
- **[备份和恢复策略](./guides/backup-recovery.md)** - 数据备份和灾难恢复
- **[性能优化配置](./guides/performance-optimization.md)** - 系统性能调优
- **[更新和维护手册](./guides/maintenance-guide.md)** - 系统更新和维护

---

## 🎯 部署场景矩阵

| 部署场景 | 推荐方案 | 文档链接 | 复杂度 | 适用对象 |
|---------|---------|---------|-------|---------|
| 本地开发 | Docker Compose | [开发环境搭建](./guides/development-setup.md) | ⭐⭐ | 开发人员 |
| 测试环境 | Docker Compose | [Docker部署](./guides/docker-deployment.md) | ⭐⭐ | 测试人员 |
| 生产环境 - 小型 | 单机Docker | [生产部署](./guides/production-deployment.md) | ⭐⭐⭐ | 小团队 |
| 生产环境 - 中型 | 云服务部署 | [云部署指南](./guides/cloud-deployment.md) | ⭐⭐⭐⭐ | 中企业 |
| 生产环境 - 大型 | Kubernetes | [容器化部署](./guides/containerization.md) | ⭐⭐⭐⭐⭐ | 大企业 |

---

## 🏛️ 技术架构概览

### 核心技术栈
```
前端: Next.js 14 + TypeScript + Tailwind CSS
后端: Node.js + Express + TypeScript + Prisma ORM
数据库: PostgreSQL 16 + pgvector + Redis 7
AI服务: OpenAI API + 向量搜索
容器化: Docker + Docker Compose
反向代理: Nginx + SSL/TLS
```

### 系统架构图
```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   用户浏览器     │────│   Nginx代理     │────│   负载均衡器     │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                │
                ┌───────────────┼───────────────┐
                │               │               │
        ┌───────▼──────┐ ┌──────▼──────┐ ┌──────▼──────┐
        │   Frontend   │ │  Backend    │ │  静态资源    │
        │   Next.js    │ │  Express    │ │   CDN       │
        └──────────────┘ └─────────────┘ └─────────────┘
                                │
                    ┌───────────┼───────────┐
                    │           │           │
            ┌───────▼──┐  ┌────▼────┐  ┌───▼────┐
            │ PostgreSQL│  │  Redis  │  │ AI服务  │
            │   主库    │  │  缓存    │  │OpenAI   │
            └──────────┘  └─────────┘  └────────┘
```

---

## 📋 部署前检查清单

### 环境要求
- [ ] Node.js 18+ 和 npm 9+
- [ ] Docker 20.10+ 和 Docker Compose 2.0+
- [ ] PostgreSQL 16+ (如果不使用Docker)
- [ ] Redis 7+ (如果不使用Docker)
- [ ] 至少 4GB RAM 和 2 CPU核心
- [ ] 20GB+ 可用磁盘空间

### 必需的配置
- [ ] 域名和SSL证书
- [ ] OpenAI API密钥
- [ ] 数据库连接字符串
- [ ] JWT密钥
- [ ] 邮件服务配置

### 安全要求
- [ ] 防火墙配置
- [ ] SSL/TLS证书
- [ ] 数据库访问控制
- [ ] API访问限制
- [ ] 备份策略

---

## 🚨 重要提醒

### 安全注意事项
1. **永远不要**将 `.env` 文件提交到版本控制
2. **务必**在生产环境中使用强密码
3. **定期**更新依赖包和系统补丁
4. **启用**SSL/TLS加密通信
5. **配置**防火墙和访问控制

### 监控和维护
1. **设置**系统监控和告警
2. **配置**日志收集和分析
3. **制定**备份和恢复计划
4. **定期**进行安全审计
5. **准备**灾难恢复方案

---

## 📞 技术支持

如果在部署过程中遇到问题，请：

1. **查阅**相关文档和FAQ
2. **检查**系统日志和错误信息
3. **访问**GitHub Issues页面
4. **联系**技术支持团队

---

## 📄 许可证

本项目采用 MIT 许可证 - 查看 [LICENSE](../LICENSE) 文件了解详情。

---

*文档版本: v2.0*
*最后更新: 2025-10-24*
*维护团队: AI培训学习平台技术团队*