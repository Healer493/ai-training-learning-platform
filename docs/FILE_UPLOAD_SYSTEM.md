# 文件上传和管理系统文档

## 概述

AI培训学习平台的文件上传和管理系统是一个完整的、企业级的文件处理解决方案，支持大文件分片上传、断点续传、文件预览、CDN加速、存储配额管理等高级功能。

## 核心功能

### 1. 多媒体文件上传
- **支持的文件类型**：
  - 图片：JPG, JPEG, PNG, GIF, BMP, WebP, SVG, TIFF
  - 视频：MP4, WebM, OGG, AVI, MOV, WMV, FLV, MKV
  - 音频：MP3, WAV, AAC, OGG, FLAC, M4A
  - 文档：PDF, DOC, DOCX, PPT, PPTX, XLS, XLSX
  - 其他：TXT, MD, CSV, JSON, XML, ZIP, RAR, 7Z

- **上传方式**：
  - 拖拽上传
  - 点击选择文件
  - 批量上传
  - 分片上传（大文件）

### 2. 大文件分片上传和断点续传
- **分片大小**：默认5MB，可配置
- **断点续传**：支持网络中断后继续上传
- **进度跟踪**：实时显示上传进度、速度、剩余时间
- **并发控制**：支持多个文件同时上传

### 3. 文件格式验证和安全检查
- **文件类型验证**：基于MIME类型和文件扩展名
- **文件签名检查**：验证文件头部签名，防止恶意文件伪装
- **安全扫描**：集成ClamAV进行病毒扫描
- **内容检测**：检测可疑代码和脚本注入
- **文件大小限制**：支持用户级和组织级配额

### 4. 文件压缩和转码
- **视频处理**：
  - 自动压缩视频文件
  - 生成缩略图和预览
  - 支持多种分辨率转换
  - 添加水印支持
- **图片处理**：
  - 自动压缩和优化
  - 生成不同尺寸缩略图
  - 格式转换（JPEG, PNG, WebP）

### 5. 文件版本管理和历史记录
- **版本控制**：自动创建文件版本
- **版本比较**：支持文件版本对比
- **版本恢复**：可恢复到历史版本
- **变更记录**：记录每次版本变更的详细信息

### 6. CDN集成和加速分发
- **支持的CDN提供商**：
  - Cloudflare
  - AWS CloudFront
  - 阿里云CDN
  - 自定义CDN
- **缓存策略**：可配置的缓存规则
- **内容预加载**：支持内容预加载到CDN边缘节点
- **缓存刷新**：支持主动缓存刷新

### 7. 文件预览和在线播放
- **图片预览**：支持缩放、旋转、全屏查看
- **视频播放**：HTML5视频播放器，支持流媒体
- **音频播放**：在线音频播放器
- **文档预览**：PDF在线预览，支持分页
- **文本预览**：代码高亮的文本预览

### 8. 存储空间管理和配额控制
- **多级配额**：用户级和组织级存储配额
- **实时监控**：存储使用情况实时监控
- **预警机制**：配额接近上限时自动预警
- **统计分析**：详细的存储使用统计报告

## 技术架构

### 后端架构

#### 1. 数据库设计
- **upload_tasks**：上传任务表
- **file_chunks**：文件分片表
- **file_processing_tasks**：文件处理任务表
- **file_versions**：文件版本表
- **file_previews**：文件预览表
- **cdn_configurations**：CDN配置表
- **storage_quotas**：存储配额表

#### 2. 核心服务
- **FileUploadService**：文件上传服务
- **FileValidationService**：文件验证服务
- **VideoProcessingService**：视频处理服务
- **CloudStorageService**：云存储服务
- **FilePreviewService**：文件预览服务
- **FileManagementService**：文件管理服务
- **CDNService**：CDN服务
- **StorageQuotaService**：存储配额服务

#### 3. API接口
- **文件上传接口**：`/api/files/upload/*`
- **文件管理接口**：`/api/files/*`
- **文件预览接口**：`/api/files/:id/preview`
- **文件流接口**：`/api/files/:id/stream`
- **CDN管理接口**：`/api/cdn/*`
- **存储管理接口**：`/api/storage/*`

### 前端架构

#### 1. 组件结构
- **FileUpload**：主要文件上传组件
- **FileUploadProgress**：上传进度组件
- **FilePreview**：文件预览组件
- **FileManagement**：文件管理页面

#### 2. 核心功能
- **拖拽上传**：React Dropzone集成
- **进度跟踪**：WebSocket实时进度更新
- **文件预览**：多格式文件预览支持
- **批量操作**：批量选择和操作

## 配置说明

### 环境变量配置

```bash
# 存储配置
STORAGE_PROVIDER=aws-s3  # local, aws-s3, aliyun-oss
AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=us-east-1
S3_BUCKET=your-bucket-name

# 阿里云OSS配置
OSS_ACCESS_KEY_ID=your_access_key
OSS_SECRET_ACCESS_KEY=your_secret_key
OSS_REGION=oss-cn-hangzhou
OSS_BUCKET=your-bucket-name
OSS_ENDPOINT=https://oss-cn-hangzhou.aliyuncs.com

# 上传配置
UPLOAD_TEMP_DIR=./temp/uploads
UPLOAD_DIR=./uploads
MAX_FILE_SIZE=5368709120  # 5GB in bytes
CHUNK_SIZE=5242880         # 5MB in bytes

# CDN配置
CDN_DOMAIN=cdn.yourdomain.com
CLOUDFLARE_API_TOKEN=your_api_token
CLOUDFLARE_ZONE_ID=your_zone_id

# 安全配置
CLAMAV_ENABLED=true
QUARANTINE_DIR=./quarantine

# FFmpeg配置
FFMPEG_PATH=/usr/bin/ffmpeg
FFPROBE_PATH=/usr/bin/ffprobe
VIDEO_PROCESSING_DIR=./temp/video-processing
THUMBNAIL_DIR=./uploads/thumbnails

# WebSocket配置
WS_PORT=3001
FRONTEND_URL=http://localhost:3000

# 日志配置
LOG_LEVEL=info
LOG_DIR=./logs
```

### 数据库配置

1. **启用必要的扩展**：
```sql
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector";
```

2. **运行数据库迁移**：
```bash
npm run db:migrate
```

3. **应用文件管理架构**：
```bash
psql -d your_database -f database/file_management_schema.sql
```

## 部署指南

### 1. 后端部署

#### 使用Docker
```bash
# 构建镜像
docker build -t ai-training-platform-backend .

# 运行容器
docker run -d \
  --name backend \
  -p 3001:3001 \
  -e NODE_ENV=production \
  -e DATABASE_URL=postgresql://user:password@localhost:5432/dbname \
  -e AWS_ACCESS_KEY_ID=your_key \
  -e AWS_SECRET_ACCESS_KEY=your_secret \
  ai-training-platform-backend
```

#### 使用PM2
```bash
# 安装依赖
npm install

# 构建项目
npm run build

# 启动服务
pm2 start dist/index.js --name "ai-training-backend"

# 查看日志
pm2 logs ai-training-backend
```

### 2. 前端部署

#### 构建生产版本
```bash
cd frontend
npm install
npm run build
```

#### 使用Nginx部署
```nginx
server {
    listen 80;
    server_name yourdomain.com;

    # 前端静态文件
    location / {
        root /var/www/frontend/dist;
        try_files $uri $uri/ /index.html;
    }

    # API代理
    location /api/ {
        proxy_pass http://localhost:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # WebSocket代理
    location /socket.io/ {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
    }
}
```

### 3. 系统依赖

#### 安装FFmpeg（用于视频处理）
```bash
# Ubuntu/Debian
sudo apt update
sudo apt install ffmpeg

# CentOS/RHEL
sudo yum install epel-release
sudo yum install ffmpeg

# macOS
brew install ffmpeg
```

#### 安装ClamAV（用于病毒扫描）
```bash
# Ubuntu/Debian
sudo apt install clamav clamav-daemon

# CentOS/RHEL
sudo yum install clamav clamav-update

# 启动服务
sudo systemctl start clamav-daemon
```

## API文档

### 文件上传API

#### 初始化上传
```http
POST /api/files/upload/initialize
Content-Type: application/json

{
  "fileName": "example.pdf",
  "fileSize": 1024000,
  "mimeType": "application/pdf",
  "organizationId": 1,
  "accessLevel": "private",
  "metadata": {}
}
```

#### 上传分片
```http
POST /api/files/upload/:taskId/chunk
Content-Type: multipart/form-data

chunk: [binary data]
chunkIndex: 0
chunkHash: "sha256_hash"
```

#### 完成上传
```http
POST /api/files/upload/:taskId/complete
Content-Type: application/json

{
  "processVideo": true,
  "videoOptions": {
    "generateThumbnail": true,
    "generatePreview": true,
    "compress": true
  }
}
```

### 文件管理API

#### 搜索文件
```http
GET /api/files/search?query=example&fileType=pdf&page=1&limit=20
```

#### 获取文件信息
```http
GET /api/files/:fileId/details
```

#### 创建文件版本
```http
POST /api/files/:fileId/versions
Content-Type: application/json

{
  "versionName": "v2.0",
  "versionDescription": "Updated version",
  "changeSummary": "Fixed typos"
}
```

### 文件预览API

#### 获取文件预览
```http
GET /api/files/:fileId/preview?width=800&height=600&quality=80&format=jpeg
```

#### 获取预览信息
```http
GET /api/files/:fileId/preview/info
```

#### 流式传输文件
```http
GET /api/files/:fileId/stream
Range: bytes=0-1023
```

## 使用示例

### 前端文件上传示例

```tsx
import { FileUpload } from '@/components/FileUpload/FileUpload';

function MyComponent() {
  const handleUploadComplete = (fileId: number, fileInfo: any) => {
    console.log('File uploaded:', fileId, fileInfo);
  };

  return (
    <FileUpload
      onUploadComplete={handleUploadComplete}
      maxFiles={10}
      maxSize={5 * 1024 * 1024 * 1024} // 5GB
      organizationId={1}
      accessLevel="private"
    />
  );
}
```

### 后端文件上传示例

```javascript
import { fileUploadService } from './services/fileUploadService';

// 初始化上传
const initResult = await fileUploadService.initializeUpload({
  userId: 123,
  fileName: 'large-video.mp4',
  fileSize: 500 * 1024 * 1024, // 500MB
  mimeType: 'video/mp4',
  organizationId: 1,
  accessLevel: 'private'
});

// 分片上传
const chunkSize = 5 * 1024 * 1024; // 5MB
const totalChunks = Math.ceil(file.size / chunkSize);

for (let i = 0; i < totalChunks; i++) {
  const start = i * chunkSize;
  const end = Math.min(start + chunkSize, file.size);
  const chunk = file.slice(start, end);

  await fileUploadService.uploadChunk(
    initResult.taskId,
    i,
    chunk,
    chunkHash
  );
}

// 完成上传
const result = await fileUploadService.completeUpload(initResult.taskId, {
  processVideo: true,
  videoOptions: {
    generateThumbnail: true,
    compress: true,
    resolution: '720p'
  }
});
```

## 性能优化

### 1. 数据库优化
- 为常用查询字段添加索引
- 使用连接池管理数据库连接
- 实现查询结果缓存

### 2. 文件存储优化
- 使用CDN加速文件访问
- 实现文件压缩和优化
- 支持多级存储策略

### 3. 上传性能优化
- 并行分片上传
- 智能分片大小调整
- 网络状况自适应

### 4. 缓存策略
- Redis缓存文件元数据
- CDN缓存静态资源
- 浏览器缓存优化

## 安全考虑

### 1. 文件安全
- 文件类型白名单验证
- 文件内容扫描
- 恶意文件检测

### 2. 访问控制
- JWT身份验证
- 文件权限管理
- API访问限制

### 3. 数据保护
- 文件加密存储
- 传输加密
- 敏感信息脱敏

## 监控和日志

### 1. 系统监控
- 文件上传成功率
- 存储使用情况
- 系统性能指标

### 2. 日志记录
- 上传操作日志
- 错误日志
- 安全审计日志

### 3. 告警机制
- 存储配额告警
- 系统异常告警
- 性能异常告警

## 故障排除

### 常见问题

1. **文件上传失败**
   - 检查网络连接
   - 验证文件类型和大小
   - 检查存储配额

2. **视频处理失败**
   - 确认FFmpeg已正确安装
   - 检查文件格式支持
   - 查看处理日志

3. **CDN配置问题**
   - 验证CDN配置参数
   - 检查域名解析
   - 确认API权限

### 日志查看
```bash
# 查看应用日志
tail -f logs/combined.log

# 查看错误日志
tail -f logs/error.log

# 查看上传日志
tail -f logs/upload.log

# 查看CDN日志
tail -f logs/cdn.log
```

## 扩展开发

### 添加新的存储提供商
1. 实现`CloudStorageService`接口
2. 添加相应的配置参数
3. 更新数据库架构
4. 编写单元测试

### 添加新的文件处理器
1. 创建处理器服务类
2. 实现处理逻辑
3. 注册到文件处理队列
4. 添加配置选项

### 自定义CDN集成
1. 实现`CDNService`接口
2. 添加API集成逻辑
3. 配置缓存规则
4. 测试CDN功能

## 许可证

本项目采用MIT许可证，详见[LICENSE](../LICENSE)文件。

## 贡献指南

欢迎提交Issue和Pull Request来改进这个项目。请确保：

1. 代码符合项目编码规范
2. 添加必要的单元测试
3. 更新相关文档
4. 通过所有CI/CD检查

## 技术支持

如有技术问题，请通过以下方式联系：

- 提交GitHub Issue
- 发送邮件到技术支持团队
- 查看项目文档和FAQ

---

*最后更新：2024年10月*