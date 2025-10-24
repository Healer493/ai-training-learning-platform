# Deployment Guide

## Overview

This guide covers deploying the AI Training Platform to various environments using Docker and Docker Compose.

## Prerequisites

- Docker 20.10+
- Docker Compose 2.0+
- Git
- Server with at least 4GB RAM and 2 CPU cores
- Domain name (for production)

## Environment Types

### Development
- Local development environment
- Hot reloading enabled
- Debug mode on
- Seed data included

### Staging
- Production-like environment
- For testing before production
- Separate database
- Real data (anonymized)

### Production
- Live production environment
- Optimized for performance
- SSL/TLS enabled
- Monitoring and logging

## Environment Variables

### Required Variables

```env
# Database
DATABASE_URL="postgresql://username:password@host:5432/dbname"
DB_HOST="localhost"
DB_PORT="5432"
DB_NAME="ai_training_platform"
DB_USER="postgres"
DB_PASSWORD="your-secure-password"

# Authentication
JWT_SECRET="your-super-secure-jwt-secret-at-least-32-characters"
JWT_EXPIRES_IN="7d"
JWT_REFRESH_EXPIRES_IN="30d"

# OpenAI
OPENAI_API_KEY="your-openai-api-key"

# Application
NODE_ENV="production"
PORT="5000"
FRONTEND_URL="https://your-domain.com"
BACKEND_URL="https://api.your-domain.com"

# Redis (optional)
REDIS_URL="redis://username:password@host:6379"
REDIS_PASSWORD="your-redis-password"

# Email (optional)
SMTP_HOST="smtp.gmail.com"
SMTP_PORT="587"
SMTP_USER="your-email@gmail.com"
SMTP_PASSWORD="your-app-password"
FROM_EMAIL="noreply@your-domain.com"

# File Upload
MAX_FILE_SIZE="10485760"  # 10MB
UPLOAD_PATH="/app/uploads"

# Logging
LOG_LEVEL="info"
LOG_FILE="/app/logs/app.log"
```

## Deployment Methods

### 1. Docker Compose (Recommended)

#### Production Deployment

1. **Clone the repository**:
   ```bash
   git clone <repository-url>
   cd ai-training-platform
   ```

2. **Configure environment**:
   ```bash
   cp .env.example .env
   # Edit .env with your production values
   ```

3. **Generate SSL certificates** (optional):
   ```bash
   mkdir -p nginx/ssl
   # Use Let's Encrypt or your own certificates
   openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
     -keyout nginx/ssl/key.pem \
     -out nginx/ssl/cert.pem
   ```

4. **Deploy**:
   ```bash
   # Using deployment script
   chmod +x scripts/deploy.sh
   ./scripts/deploy.sh

   # Or manually
   docker-compose -f docker-compose.yml up -d --build
   ```

5. **Verify deployment**:
   ```bash
   # Check services
   docker-compose ps

   # Check logs
   docker-compose logs -f

   # Health check
   curl https://your-domain.com/health
   ```

#### Development Deployment

```bash
# Using development configuration
docker-compose -f docker-compose.dev.yml up -d

# Or use npm script
npm run docker:dev
```

### 2. Manual Deployment

#### Backend Deployment

1. **Build the application**:
   ```bash
   cd backend
   npm ci --only=production
   npm run build
   ```

2. **Setup database**:
   ```bash
   # Run migrations
   npx prisma migrate deploy
   npx prisma generate
   ```

3. **Start the application**:
   ```bash
   npm start
   ```

#### Frontend Deployment

1. **Build the application**:
   ```bash
   cd frontend
   npm ci --only=production
   npm run build
   ```

2. **Serve the application**:
   ```bash
   npm start
   # Or use a web server like Nginx
   ```

### 3. Cloud Platform Deployment

#### AWS

**Using AWS ECS**:
1. Create ECS cluster
2. Define task definitions
3. Create services
4. Set up Application Load Balancer
5. Configure SSL certificates

**Using AWS Elastic Beanstalk**:
1. Create application
2. Deploy using Docker platform
3. Configure environment variables
4. Set up load balancer and SSL

#### Google Cloud Platform

**Using Cloud Run**:
1. Containerize applications
2. Push to Google Container Registry
3. Deploy to Cloud Run
4. Configure domain and SSL

**Using GKE**:
1. Create Kubernetes cluster
2. Deploy using Helm charts
3. Configure ingress and SSL
4. Set up monitoring

#### DigitalOcean

**Using App Platform**:
1. Connect repository
2. Configure build and deployment
3. Set environment variables
4. Add custom domain

**Using Kubernetes**:
1. Create DigitalOcean Kubernetes cluster
2. Deploy using kubectl
3. Configure load balancer
4. Set up SSL with cert-manager

## Nginx Configuration

### Basic Configuration

```nginx
events {
    worker_connections 1024;
}

http {
    upstream backend {
        server backend:5000;
    }

    upstream frontend {
        server frontend:3000;
    }

    server {
        listen 80;
        server_name your-domain.com;
        return 301 https://$server_name$request_uri;
    }

    server {
        listen 443 ssl http2;
        server_name your-domain.com;

        ssl_certificate /etc/nginx/ssl/cert.pem;
        ssl_certificate_key /etc/nginx/ssl/key.pem;

        location /api/ {
            proxy_pass http://backend;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
        }

        location / {
            proxy_pass http://frontend;
            proxy_set_header Host $host;
            proxy_set_header X-Real-IP $remote_addr;
            proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
            proxy_set_header X-Forwarded-Proto $scheme;
        }
    }
}
```

### Advanced Configuration

- Rate limiting
- Caching
- Gzip compression
- Security headers
- WebSocket support
- File upload handling

## Database Management

### PostgreSQL Setup

1. **Install PostgreSQL**:
   ```bash
   # Ubuntu/Debian
   sudo apt update
   sudo apt install postgresql postgresql-contrib

   # CentOS/RHEL
   sudo yum install postgresql-server postgresql-contrib
   ```

2. **Create database and user**:
   ```sql
   CREATE DATABASE ai_training_platform;
   CREATE USER app_user WITH PASSWORD 'secure_password';
   GRANT ALL PRIVILEGES ON DATABASE ai_training_platform TO app_user;
   ```

3. **Enable pgvector extension**:
   ```sql
   \c ai_training_platform
   CREATE EXTENSION IF NOT EXISTS vector;
   ```

### Database Backups

1. **Automated backups**:
   ```bash
   # Create backup script
   cat > backup.sh << 'EOF'
   #!/bin/bash
   DATE=$(date +%Y%m%d_%H%M%S)
   pg_dump -h localhost -U app_user ai_training_platform > backup_$DATE.sql
   # Keep only last 7 days of backups
   find . -name "backup_*.sql" -mtime +7 -delete
   EOF

   chmod +x backup.sh
   ```

2. **Cron job for backups**:
   ```bash
   # Edit crontab
   crontab -e

   # Add backup job (runs daily at 2 AM)
   0 2 * * * /path/to/backup.sh
   ```

### Database Migration

```bash
# Deploy migrations
npx prisma migrate deploy

# Generate client
npx prisma generate

# Check migration status
npx prisma migrate status
```

## SSL/TLS Configuration

### Let's Encrypt (Recommended)

1. **Install Certbot**:
   ```bash
   sudo apt install certbot python3-certbot-nginx
   ```

2. **Generate certificates**:
   ```bash
   sudo certbot --nginx -d your-domain.com -d www.your-domain.com
   ```

3. **Auto-renewal**:
   ```bash
   # Test renewal
   sudo certbot renew --dry-run

   # Auto-renewal is already configured via cron
   ```

### Custom Certificates

```bash
# Generate private key
openssl genrsa -out private.key 2048

# Generate certificate signing request
openssl req -new -key private.key -out certificate.csr

# Generate self-signed certificate (for development)
openssl x509 -req -days 365 -in certificate.csr -signkey private.key -out certificate.crt
```

## Monitoring and Logging

### Application Monitoring

1. **Health checks**:
   ```bash
   # Backend health
   curl https://your-domain.com/health

   # Frontend health
   curl https://your-domain.com
   ```

2. **Application metrics**:
   - Response time
   - Error rate
   - Resource usage
   - Database performance

### Log Management

1. **Configure logging levels**:
   ```env
   LOG_LEVEL="info"
   LOG_FILE="/app/logs/app.log"
   ```

2. **Log rotation**:
   ```bash
   # Configure logrotate
   sudo nano /etc/logrotate.d/ai-training-platform

   /app/logs/*.log {
       daily
       missingok
       rotate 30
       compress
       delaycompress
       notifempty
       copytruncate
   }
   ```

3. **Centralized logging**:
   - ELK Stack (Elasticsearch, Logstash, Kibana)
   - Splunk
   - Datadog
   - Papertrail

### Performance Monitoring

1. **Application performance monitoring (APM)**:
   - New Relic
   - Datadog APM
   - AppDynamics
   - Sentry

2. **Infrastructure monitoring**:
   - Prometheus + Grafana
   - Datadog Infrastructure
   - AWS CloudWatch
   - Google Cloud Monitoring

## Scaling

### Horizontal Scaling

1. **Load balancer setup**:
   - Multiple backend instances
   - Database connection pooling
   - Session storage (Redis)

2. **Container orchestration**:
   - Kubernetes
   - Docker Swarm
   - ECS

### Database Scaling

1. **Read replicas**:
   - Separate read and write operations
   - Improve read performance

2. **Database sharding**:
   - Distribute data across multiple servers
   - Improve write performance

### Caching Strategy

1. **Application caching**:
   - Redis for session storage
   - Memcached for data caching

2. **CDN**:
   - CloudFlare
   - AWS CloudFront
   - Google Cloud CDN

## Security

### Network Security

1. **Firewall configuration**:
   ```bash
   # UFW (Ubuntu)
   sudo ufw allow ssh
   sudo ufw allow 80
   sudo ufw allow 443
   sudo ufw enable
   ```

2. **DDoS protection**:
   - CloudFlare
   - AWS Shield
   - Imperva

### Application Security

1. **Security headers**:
   ```nginx
   add_header X-Frame-Options DENY;
   add_header X-Content-Type-Options nosniff;
   add_header X-XSS-Protection "1; mode=block";
   add_header Strict-Transport-Security "max-age=63072000";
   ```

2. **Input validation**:
   - Sanitize all user inputs
   - Validate file uploads
   - Rate limiting

3. **Secrets management**:
   - AWS Secrets Manager
   - HashiCorp Vault
   - Environment variables

## Backup and Recovery

### Backup Strategy

1. **Database backups**:
   - Daily automated backups
   - Point-in-time recovery
   - Cross-region replication

2. **File backups**:
   - User uploads
   - Configuration files
   - SSL certificates

3. **Application backups**:
   - Docker images
   - Source code snapshots

### Recovery Procedures

1. **Database recovery**:
   ```bash
   # Restore from backup
   psql -h localhost -U app_user ai_training_platform < backup_20231201_020000.sql
   ```

2. **Application recovery**:
   - Redeploy from container registry
   - Restore configuration
   - Update DNS if needed

### Disaster Recovery

1. **Multi-region deployment**
2. **Automated failover**
3. **Regular testing**
4. **Documentation and runbooks**

## Troubleshooting

### Common Issues

1. **Container won't start**:
   ```bash
   # Check logs
   docker-compose logs <service>

   # Check resource usage
   docker stats

   # Restart service
   docker-compose restart <service>
   ```

2. **Database connection issues**:
   ```bash
   # Test connection
   psql -h localhost -U app_user -d ai_training_platform

   # Check database logs
   docker-compose logs postgres
   ```

3. **SSL certificate issues**:
   ```bash
   # Check certificate validity
   openssl x509 -in cert.pem -text -noout

   # Test SSL configuration
   openssl s_client -connect your-domain.com:443
   ```

### Performance Issues

1. **High memory usage**:
   - Check for memory leaks
   - Optimize database queries
   - Add caching

2. **Slow response times**:
   - Enable query logging
   - Add database indexes
   - Optimize images and static assets

### Getting Help

1. Check application logs
2. Monitor system resources
3. Review configuration
4. Consult documentation
5. Contact support team

## Maintenance

### Regular Tasks

1. **Weekly**:
   - Check for security updates
   - Review logs for errors
   - Monitor performance metrics

2. **Monthly**:
   - Update dependencies
   - Review backup procedures
   - Perform security audit

3. **Quarterly**:
   - Capacity planning
   - Disaster recovery testing
   - Performance optimization

### Updates and Patches

1. **Application updates**:
   ```bash
   # Pull latest changes
   git pull origin main

   # Update dependencies
   npm update

   # Redeploy
   ./scripts/deploy.sh
   ```

2. **System updates**:
   ```bash
   # Update system packages
   sudo apt update && sudo apt upgrade

   # Update Docker
   sudo apt update
   sudo apt install docker-ce docker-ce-cli containerd.io
   ```

This deployment guide provides comprehensive instructions for deploying the AI Training Platform in various environments. Adjust the configurations based on your specific requirements and infrastructure.