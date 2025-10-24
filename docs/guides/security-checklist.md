# 安全配置清单

## 🎯 概述

本清单提供了AI培训学习平台的全面安全配置指南，涵盖网络安全、应用安全、数据安全和运维安全等各个方面。

## 📋 安全检查清单总览

### 🔴 关键安全项 (必须配置)
- [ ] **SSL/TLS 加密** - 所有服务必须启用HTTPS
- [ ] **数据库安全** - 强密码、访问控制、加密存储
- [ ] **API 安全** - JWT认证、CORS配置、限流保护
- [ ] **系统用户权限** - 非root用户运行、最小权限原则
- [ ] **敏感信息保护** - 环境变量、密钥管理

### 🟡 重要安全项 (强烈推荐)
- [ ] **防火墙配置** - 端口访问控制
- [ ] **入侵检测** - Fail2ban、异常监控
- [ ] **数据备份** - 自动备份、异地存储
- [ ] **日志监控** - 安全日志、异常告警
- [ ] **依赖安全** - 定期更新、漏洞扫描

### 🟢 增强安全项 (建议配置)
- [ ] **DDoS防护** - 流量清洗、限流
- [ ] **安全头部** - HTTP安全头部配置
- [ ] **文件上传安全** - 类型检查、病毒扫描
- [ ] **会话安全** - 超时设置、固定会话
- [ ] **代码安全** - 静态分析、依赖审计

---

## 🌐 网络安全配置

### 1. 防火墙配置

#### UFW (Ubuntu/Debian)
```bash
# 启用防火墙
sudo ufw enable

# 默认策略
sudo ufw default deny incoming
sudo ufw default allow outgoing

# 允许SSH (限制IP)
sudo ufw allow from YOUR_IP to any port 22

# 允许HTTP/HTTPS
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# 允许内部服务端口 (仅内网)
sudo ufw allow from 10.0.0.0/8 to any port 3000
sudo ufw allow from 10.0.0.0/8 to any port 5000

# 拒绝其他端口
sudo ufw deny 5432/tcp  # PostgreSQL
sudo ufw deny 6379/tcp  # Redis

# 查看状态
sudo ufw status verbose
```

#### firewalld (CentOS/RHEL)
```bash
# 启用防火墙
sudo systemctl enable firewalld
sudo systemctl start firewalld

# 默认区域
sudo firewall-cmd --set-default-zone=public

# 允许服务
sudo firewall-cmd --permanent --add-service=ssh
sudo firewall-cmd --permanent --add-service=http
sudo firewall-cmd --permanent --add-service=https

# 限制SSH访问
sudo firewall-cmd --permanent --add-rich-rule='rule family="ipv4" source address="YOUR_IP" service name="ssh" accept'

# 拒绝数据库端口
sudo firewall-cmd --permanent --add-rich-rule='rule family="ipv4" port protocol="tcp" port="5432" reject'
sudo firewall-cmd --permanent --add-rich-rule='rule family="ipv4" port protocol="tcp" port="6379" reject'

# 重载配置
sudo firewall-cmd --reload
```

### 2. SSL/TLS 配置

#### Let's Encrypt 证书
```bash
# 安装 Certbot
sudo apt install -y certbot python3-certbot-nginx

# 获取证书 (多域名)
sudo certbot --nginx -d your-domain.com -d www.your-domain.com -d api.your-domain.com

# 自动续期
sudo crontab -e
# 添加: 0 12 * * * /usr/bin/certbot renew --quiet
```

#### Nginx SSL 配置
```nginx
# /etc/nginx/sites-available/your-domain.com
server {
    listen 443 ssl http2;
    server_name your-domain.com www.your-domain.com;

    # SSL 证书配置
    ssl_certificate /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;

    # SSL 安全配置
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;

    # SSL 会话
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 10m;
    ssl_session_tickets off;

    # HSTS (HTTP严格传输安全)
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;

    # 其他安全头部
    add_header X-Frame-Options DENY always;
    add_header X-Content-Type-Options nosniff always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' https:; frame-ancestors 'none';" always;

    # 其他配置...
}
```

### 3. DDoS 防护

#### Nginx 限流配置
```nginx
# 限制请求频率
http {
    # 限制每个IP每秒10个请求
    limit_req_zone $binary_remote_addr zone=api:10m rate=10r/s;
    limit_req_zone $binary_remote_addr zone=login:10m rate=1r/s;

    # 限制连接数
    limit_conn_zone $binary_remote_addr zone=conn_limit_per_ip:10m;
}

server {
    # 限制连接数 (每个IP最多10个连接)
    limit_conn conn_limit_per_ip 10;

    # API限流
    location /api/ {
        limit_req zone=api burst=20 nodelay;
        proxy_pass http://backend;
    }

    # 登录接口更严格的限流
    location /api/auth/login {
        limit_req zone=login burst=5 nodelay;
        proxy_pass http://backend;
    }
}
```

#### CloudFlare 集成
```bash
# 在 CloudFlare 中配置
1. 启用 DDoS 保护
2. 配置 Web 应用防火墙 (WAF)
3. 设置速率限制
4. 启用 Bot 管理
5. 配置缓存规则
```

---

## 🔐 应用安全配置

### 1. 身份认证和授权

#### JWT 配置
```javascript
// backend/src/config/jwt.ts
export const jwtConfig = {
  secret: process.env.JWT_SECRET, // 至少32字符
  expiresIn: '7d',
  refreshExpiresIn: '30d',
  algorithm: 'HS256',
  issuer: 'ai-training-platform',
  audience: 'ai-training-users'
};

// JWT 验证中间件
export const verifyToken = (req: Request, res: Response, next: NextFunction) => {
  const token = req.headers.authorization?.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }

  try {
    const decoded = jwt.verify(token, jwtConfig.secret);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};
```

#### 密码策略
```javascript
// backend/src/utils/password.ts
import bcrypt from 'bcrypt';
import validator from 'validator';

export const passwordPolicy = {
  minLength: 8,
  maxLength: 128,
  requireUppercase: true,
  requireLowercase: true,
  requireNumbers: true,
  requireSpecialChars: true,
  maxAttempts: 5,
  lockoutDuration: 15 * 60 * 1000 // 15分钟
};

export const validatePassword = (password: string): boolean => {
  if (password.length < passwordPolicy.minLength) return false;
  if (password.length > passwordPolicy.maxLength) return false;
  if (passwordPolicy.requireUppercase && !/[A-Z]/.test(password)) return false;
  if (passwordPolicy.requireLowercase && !/[a-z]/.test(password)) return false;
  if (passwordPolicy.requireNumbers && !/\d/.test(password)) return false;
  if (passwordPolicy.requireSpecialChars && !/[!@#$%^&*(),.?":{}|<>]/.test(password)) return false;
  return true;
};

export const hashPassword = async (password: string): Promise<string> => {
  const saltRounds = 12;
  return bcrypt.hash(password, saltRounds);
};
```

### 2. API 安全

#### CORS 配置
```javascript
// backend/src/middleware/cors.ts
import cors from 'cors';

export const corsOptions = {
  origin: function (origin: string | undefined, callback: Function) {
    const allowedOrigins = [
      'https://your-domain.com',
      'https://www.your-domain.com',
      'https://admin.your-domain.com'
    ];

    // 允许没有 origin 的请求 (如移动应用)
    if (!origin) return callback(null, true);

    if (allowedOrigins.indexOf(origin) !== -1) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  exposedHeaders: ['X-Total-Count'],
  maxAge: 86400 // 24小时
};

export default cors(corsOptions);
```

#### 输入验证
```javascript
// backend/src/middleware/validation.ts
import { body, param, query, validationResult } from 'express-validator';

// 用户注册验证
export const validateUserRegistration = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Valid email required'),
  body('password')
    .isLength({ min: 8, max: 128 })
    .withMessage('Password must be 8-128 characters'),
  body('name')
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Name must be 2-50 characters'),
];

// 课程创建验证
export const validateCourseCreation = [
  body('title')
    .trim()
    .isLength({ min: 1, max: 200 })
    .withMessage('Title is required and max 200 characters'),
  body('description')
    .trim()
    .isLength({ min: 10, max: 2000 })
    .withMessage('Description must be 10-2000 characters'),
  body('category')
    .isIn(['technology', 'business', 'design', 'marketing', 'other'])
    .withMessage('Invalid category'),
];

// 验证结果检查
export const checkValidation = (req: Request, res: Response, next: NextFunction) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      error: 'Validation failed',
      details: errors.array()
    });
  }
  next();
};
```

### 3. 会话安全

#### Redis 会话配置
```javascript
// backend/src/config/session.ts
import session from 'express-session';
import RedisStore from 'connect-redis';
import { createClient } from 'redis';

const redisClient = createClient({
  url: process.env.REDIS_URL,
  password: process.env.REDIS_PASSWORD,
  socket: {
    reconnectStrategy: (retries) => Math.min(retries * 50, 500)
  }
});

export const sessionConfig = {
  store: new RedisStore({ client: redisClient }),
  secret: process.env.SESSION_SECRET,
  name: 'ai-training.sid',
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000, // 24小时
    sameSite: 'strict'
  }
};
```

---

## 🗄️ 数据安全配置

### 1. 数据库安全

#### PostgreSQL 安全配置
```sql
-- 创建专用数据库用户
CREATE USER app_user WITH PASSWORD 'your-secure-password';

-- 授予必要权限
GRANT CONNECT ON DATABASE ai_training_platform TO app_user;
GRANT USAGE ON SCHEMA public TO app_user;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO app_user;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO app_user;

-- 限制默认权限
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO app_user;

-- 创建只读用户 (用于报表)
CREATE USER readonly_user WITH PASSWORD 'readonly-password';
GRANT CONNECT ON DATABASE ai_training_platform TO readonly_user;
GRANT USAGE ON SCHEMA public TO readonly_user;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO readonly_user;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO readonly_user;

-- 启用行级安全 (RLS)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE courses ENABLE ROW LEVEL SECURITY;

-- 创建安全策略
CREATE POLICY user_isolation ON users
    FOR ALL TO app_user
    USING (id = current_setting('app.current_user_id')::uuid);
```

#### 数据库连接安全
```javascript
// backend/src/config/database.ts
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.DATABASE_URL
    }
  },
  log: ['warn', 'error'],
  errorFormat: 'pretty'
});

// 连接池配置
export const dbConfig = {
  connectionLimit: 20,
  acquireTimeoutMillis: 60000,
  createTimeoutMillis: 30000,
  destroyTimeoutMillis: 5000,
  idleTimeoutMillis: 600000,
  reapIntervalMillis: 1000,
  createRetryIntervalMillis: 200
};
```

### 2. 数据加密

#### 敏感数据加密
```javascript
// backend/src/utils/encryption.ts
import crypto from 'crypto';

class EncryptionService {
  private readonly algorithm = 'aes-256-gcm';
  private readonly secretKey = crypto.scryptSync(process.env.ENCRYPTION_KEY!, 'salt', 32);

  encrypt(text: string): { encrypted: string; iv: string; tag: string } {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipher(this.algorithm, this.secretKey);
    cipher.setAAD(Buffer.from('ai-training-platform', 'utf8'));

    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const tag = cipher.getAuthTag();

    return {
      encrypted,
      iv: iv.toString('hex'),
      tag: tag.toString('hex')
    };
  }

  decrypt(encryptedData: { encrypted: string; iv: string; tag: string }): string {
    const decipher = crypto.createDecipher(this.algorithm, this.secretKey);
    decipher.setAAD(Buffer.from('ai-training-platform', 'utf8'));
    decipher.setAuthTag(Buffer.from(encryptedData.tag, 'hex'));

    let decrypted = decipher.update(encryptedData.encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }
}

export const encryptionService = new EncryptionService();
```

#### 文件上传安全
```javascript
// backend/src/middleware/upload.ts
import multer from 'multer';
import path from 'path';
import crypto from 'crypto';

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, './uploads/');
  },
  filename: (req, file, cb) => {
    // 生成随机文件名
    const uniqueSuffix = crypto.randomBytes(16).toString('hex');
    const ext = path.extname(file.originalname);
    cb(null, `${uniqueSuffix}${ext}`);
  }
});

const fileFilter = (req: any, file: Express.Multer.File, cb: any) => {
  const allowedTypes = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'video/mp4',
    'video/webm'
  ];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type'), false);
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
    files: 5 // 最多5个文件
  }
});
```

---

## 🖥️ 系统安全配置

### 1. 用户和权限管理

#### 系统用户配置
```bash
# 创建部署用户
sudo useradd -m -s /bin/bash deploy
sudo usermod -aG sudo deploy

# 设置强密码
sudo passwd deploy

# 配置 sudo 权限
sudo visudo
# 添加: deploy ALL=(ALL) NOPASSWD: /usr/bin/docker, /usr/bin/docker-compose

# 禁用 root SSH 登录
sudo nano /etc/ssh/sshd_config
# 修改: PermitRootLogin no
# 修改: PasswordAuthentication no
# 修改: Port 2222

# 重启 SSH 服务
sudo systemctl restart sshd
```

#### 文件权限配置
```bash
# 设置项目目录权限
sudo chown -R deploy:deploy /opt/ai-training-platform
sudo chmod 755 /opt/ai-training-platform

# 敏感文件权限
chmod 600 .env.production
chmod 600 nginx/ssl/*
chmod 700 scripts/

# 日志目录权限
sudo mkdir -p /var/log/ai-training-platform
sudo chown deploy:deploy /var/log/ai-training-platform
chmod 755 /var/log/ai-training-platform
```

### 2. 入侵检测和防护

#### Fail2ban 配置
```bash
# 安装 Fail2ban
sudo apt install -y fail2ban

# 创建自定义配置
sudo nano /etc/fail2ban/jail.local
```

**fail2ban 配置文件:**
```ini
[DEFAULT]
bantime = 3600
findtime = 600
maxretry = 3
backend = systemd

[sshd]
enabled = true
port = 2222
logpath = /var/log/auth.log
maxretry = 3
bantime = 3600

[nginx-http-auth]
enabled = true
logpath = /var/log/nginx/error.log
maxretry = 3
bantime = 3600

[nginx-limit-req]
enabled = true
logpath = /var/log/nginx/error.log
maxretry = 10
bantime = 600

[api-auth]
enabled = true
logpath = /opt/ai-training-platform/backend/logs/app.log
filter = api-auth
maxretry = 5
bantime = 1800
findtime = 300
```

**自定义过滤器:**
```bash
# 创建 API 认证过滤器
sudo nano /etc/fail2ban/filter.d/api-auth.conf
```

```ini
[Definition]
failregex = ^.*Failed login attempt.*IP:<HOST>.*$
ignoreregex =
```

```bash
# 启动 Fail2ban
sudo systemctl enable fail2ban
sudo systemctl start fail2ban

# 查看状态
sudo fail2ban-client status
sudo fail2ban-client status sshd
```

### 3. 日志监控

#### 安全日志配置
```bash
# 配置 rsyslog
sudo nano /etc/rsyslog.d/ai-training-platform.conf
```

```
# 安全日志
:msg, contains, "Failed login" /var/log/ai-training-platform/auth.log
:msg, contains, "Suspicious activity" /var/log/ai-training-platform/security.log
& stop

# API 访问日志
:msg, contains, "API" /var/log/ai-training-platform/api.log
& stop
```

#### 日志轮转配置
```bash
# 配置日志轮转
sudo nano /etc/logrotate.d/ai-training-platform
```

```
/var/log/ai-training-platform/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 644 deploy deploy
    postrotate
        systemctl reload rsyslog
    endscript
}
```

---

## 🔍 安全监控和审计

### 1. 实时监控

#### 安全监控脚本
```bash
#!/bin/bash
# scripts/security-monitor.sh

LOG_FILE="/var/log/ai-training-platform/security-monitor.log"
DATE=$(date '+%Y-%m-%d %H:%M:%S')

# 检查异常登录
function check_suspicious_logins() {
    suspicious=$(grep "Failed password" /var/log/auth.log | grep "$(date '+%b %d')" | wc -l)
    if [ $suspicious -gt 10 ]; then
        echo "[$DATE] WARNING: $suspicious failed login attempts detected" >> $LOG_FILE
        # 发送告警
        curl -X POST "https://api.telegram.org/bot<token>/sendMessage" \
             -d "chat_id=<chat_id>" \
             -d "text=🚨 Security Alert: $suspicious failed login attempts"
    fi
}

# 检查异常API访问
function check_api_abuse() {
    abuse=$(grep "rate limit" /opt/ai-training-platform/backend/logs/app.log | grep "$(date '+%Y-%m-%d')" | wc -l)
    if [ $abuse -gt 50 ]; then
        echo "[$DATE] WARNING: $abuse API rate limit violations detected" >> $LOG_FILE
    fi
}

# 检查磁盘空间
function check_disk_space() {
    usage=$(df / | awk 'NR==2 {print $5}' | sed 's/%//')
    if [ $usage -gt 85 ]; then
        echo "[$DATE] WARNING: Disk usage at ${usage}%" >> $LOG_FILE
    fi
}

# 执行检查
check_suspicious_logins
check_api_abuse
check_disk_space

echo "[$DATE] Security monitoring completed" >> $LOG_FILE
```

#### 设置定时监控
```bash
# 添加到 crontab
chmod +x scripts/security-monitor.sh

# 每5分钟检查一次
crontab -e
*/5 * * * * /opt/ai-training-platform/scripts/security-monitor.sh
```

### 2. 安全审计

#### 文件完整性检查
```bash
# 安装 AIDE (Advanced Intrusion Detection Environment)
sudo apt install -y aide

# 初始化数据库
sudo aide --init
sudo mv /var/lib/aide/aide.db.new /var/lib/aide/aide.db

# 创建检查脚本
nano scripts/file-integrity-check.sh
```

```bash
#!/bin/bash
# scripts/file-integrity-check.sh

LOG_FILE="/var/log/ai-training-platform/file-integrity.log"
DATE=$(date '+%Y-%m-%d %H:%M:%S')

echo "[$DATE] Starting file integrity check" >> $LOG_FILE

# 执行检查
sudo aide --check >> $LOG_FILE 2>&1

if [ $? -ne 0 ]; then
    echo "[$DATE] WARNING: File integrity changes detected" >> $LOG_FILE
    # 发送告警邮件
    echo "File integrity changes detected on $(hostname)" | mail -s "Security Alert" admin@your-domain.com
fi

echo "[$DATE] File integrity check completed" >> $LOG_FILE
```

#### 依赖漏洞扫描
```bash
# 创建依赖扫描脚本
nano scripts/vulnerability-scan.sh
```

```bash
#!/bin/bash
# scripts/vulnerability-scan.sh

LOG_FILE="/var/log/ai-training-platform/vulnerability-scan.log"
DATE=$(date '+%Y-%m-%d %H:%M:%S')

echo "[$DATE] Starting vulnerability scan" >> $LOG_FILE

# 扫描前端依赖
cd /opt/ai-training-platform/frontend
npm audit --audit-level=moderate >> $LOG_FILE 2>&1

# 扫描后端依赖
cd /opt/ai-training-platform/backend
npm audit --audit-level=moderate >> $LOG_FILE 2>&1

# 扫描 Docker 镜像
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock \
    aquasec/trivy image --format table --exit-code 1 \
    ai-training-platform-backend:latest >> $LOG_FILE 2>&1

echo "[$DATE] Vulnerability scan completed" >> $LOG_FILE
```

---

## 🔄 备份和恢复安全

### 1. 安全备份策略

#### 加密备份脚本
```bash
#!/bin/bash
# scripts/secure-backup.sh

BACKUP_DIR="/opt/ai-training-platform/backups"
DATE=$(date +%Y%m%d_%H%M%S)
ENCRYPTION_KEY="your-backup-encryption-key"

# 创建备份目录
mkdir -p $BACKUP_DIR

# 数据库备份
docker-compose -f docker-compose.prod.yml exec -T postgres pg_dump -U app_user ai_training_platform > $BACKUP_DIR/db_backup_$DATE.sql

# 加密数据库备份
gpg --symmetric --cipher-algo AES256 --compress-algo 1 --s2k-mode 3 \
    --s2k-digest-algo SHA512 --s2k-count 65536 --force-mdc \
    --passphrase "$ENCRYPTION_KEY" \
    --output $BACKUP_DIR/db_backup_$DATE.sql.gpg \
    $BACKUP_DIR/db_backup_$DATE.sql

# 删除未加密的备份
rm $BACKUP_DIR/db_backup_$DATE.sql

# 文件备份并加密
tar -czf - backend/uploads/ | \
    gpg --symmetric --cipher-algo AES256 --compress-algo 1 --s2k-mode 3 \
        --s2k-digest-algo SHA512 --s2k-count 65536 --force-mdc \
        --passphrase "$ENCRYPTION_KEY" \
        --output $BACKUP_DIR/files_backup_$DATE.tar.gz.gpg

# 配置文件备份
tar -czf - nginx/ssl/ .env.production | \
    gpg --symmetric --cipher-algo AES256 --compress-algo 1 --s2k-mode 3 \
        --s2k-digest-algo SHA512 --s2k-count 65536 --force-mdc \
        --passphrase "$ENCRYPTION_KEY" \
        --output $BACKUP_DIR/config_backup_$DATE.tar.gz.gpg

# 删除7天前的备份
find $BACKUP_DIR -name "*.gpg" -mtime +7 -delete

echo "Secure backup completed: $DATE"
```

### 2. 灾难恢复

#### 恢复流程
```bash
#!/bin/bash
# scripts/disaster-recovery.sh

BACKUP_FILE=$1
ENCRYPTION_KEY="your-backup-encryption-key"

if [ -z "$BACKUP_FILE" ]; then
    echo "Usage: $0 <backup_file>"
    exit 1
fi

echo "Starting disaster recovery..."

# 停止服务
docker-compose -f docker-compose.prod.yml down

# 解密并恢复数据库
echo "Restoring database..."
gpg --decrypt --passphrase "$ENCRYPTION_KEY" $BACKUP_FILE | \
    docker-compose -f docker-compose.prod.yml exec -T postgres psql -U app_user ai_training_platform

# 恢复文件
echo "Restoring files..."
# 根据需要恢复其他文件

# 重启服务
echo "Starting services..."
docker-compose -f docker-compose.prod.yml up -d

# 验证恢复
sleep 60
./scripts/health-check.sh

echo "Disaster recovery completed"
```

---

## 📋 安全检查清单

### 部署前检查
- [ ] 所有默认密码已更改
- [ ] SSL证书已安装并配置
- [ ] 防火墙规则已配置
- [ ] 非root用户已创建
- [ ] 文件权限已正确设置
- [ ] 环境变量已加密存储
- [ ] 数据库用户权限已限制
- [ ] API认证已配置
- [ ] 日志记录已启用
- [ ] 备份策略已实施

### 运行时检查 (每周)
- [ ] 检查安全日志异常
- [ ] 验证SSL证书有效期
- [ ] 检查系统更新
- [ ] 扫描依赖漏洞
- [ ] 审查用户权限
- [ ] 检查备份完整性
- [ ] 监控系统资源使用
- [ ] 验证防火墙规则
- [ ] 检查异常登录尝试
- [ ] 审查API访问日志

### 月度安全审计
- [ ] 全面漏洞扫描
- [ ] 渗透测试
- [ ] 代码安全审计
- [ ] 配置审查
- [ ] 访问控制审查
- [ ] 事件响应演练
- [ ] 备份恢复测试
- [ ] 安全培训
- [ ] 策略更新
- [ ] 合规性检查

---

## 🚨 事件响应流程

### 1. 安全事件分类

#### 高危事件 (立即响应)
- 数据泄露
- 系统被入侵
- 勒索软件攻击
- 服务完全不可用

#### 中危事件 (4小时内响应)
- 异常登录活动
- DDoS攻击
- API滥用
- 敏感信息意外暴露

#### 低危事件 (24小时内响应)
- 扫描和探测
- 配置错误
- 软件漏洞
- 性能异常

### 2. 应急响应步骤

1. **检测和识别**
   - 监控告警触发
   - 确认事件真实性
   - 评估影响范围
   - 记录事件详情

2. **遏制和控制**
   - 隔离受影响系统
   - 阻断恶意流量
   - 更改访问凭证
   - 保存证据

3. **根除和恢复**
   - 清除恶意软件
   - 修复安全漏洞
   - 恢复正常服务
   - 加强防护措施

4. **事后总结**
   - 分析事件原因
   - 改进安全措施
   - 更新响应流程
   - 培训团队成员

---

## 📞 紧急联系

### 安全团队
- **安全负责人**: [姓名] - [电话] - [邮箱]
- **技术负责人**: [姓名] - [电话] - [邮箱]
- **运维团队**: [团队] - [热线] - [邮箱]

### 外部支持
- **24小时安全热线**: [电话号码]
- **法律顾问**: [联系方式]
- **监管机构**: [联系方式]

---

*文档版本: v2.0*
*最后更新: 2025-10-24*
*安全审查周期: 每月*
*维护团队: AI培训学习平台安全团队*