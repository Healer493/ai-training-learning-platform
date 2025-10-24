# 监控配置指南

## 🎯 概述

本指南详细介绍AI培训学习平台的全面监控方案，包括基础设施监控、应用性能监控、业务指标监控和日志管理。

## 📊 监控架构概览

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   数据收集       │────│   数据存储       │────│   可视化展示     │
│   (Node Exporter) │ │   (Prometheus)   │ │   (Grafana)      │
│   (App Metrics)  │ │   (InfluxDB)     │ │   (Kibana)       │
│   (Log Agents)   │ │   (Elasticsearch) │ │   (Custom UI)    │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                                │
                    ┌───────────▼───────────┐
                    │     告警系统          │
                    │  (AlertManager)       │
                    │  (PagerDuty)          │
                    │  (Slack/Email)        │
                    └───────────────────────┘
```

---

## 🏗️ 监控系统部署

### 1. Prometheus + Grafana 部署

#### docker-compose.monitoring.yml
```yaml
version: '3.8'

services:
  # Prometheus 监控系统
  prometheus:
    image: prom/prometheus:latest
    container_name: ai-training-prometheus
    restart: unless-stopped
    ports:
      - "9090:9090"
    volumes:
      - ./monitoring/prometheus.yml:/etc/prometheus/prometheus.yml:ro
      - ./monitoring/rules:/etc/prometheus/rules:ro
      - prometheus_data:/prometheus
    command:
      - '--config.file=/etc/prometheus/prometheus.yml'
      - '--storage.tsdb.path=/prometheus'
      - '--web.console.libraries=/etc/prometheus/console_libraries'
      - '--web.console.templates=/etc/prometheus/consoles'
      - '--storage.tsdb.retention.time=30d'
      - '--web.enable-lifecycle'
      - '--web.enable-admin-api'
    networks:
      - monitoring-network
    healthcheck:
      test: ["CMD", "wget", "--quiet", "--tries=1", "--spider", "http://localhost:9090/-/healthy"]
      interval: 30s
      timeout: 10s
      retries: 3

  # Grafana 可视化
  grafana:
    image: grafana/grafana:latest
    container_name: ai-training-grafana
    restart: unless-stopped
    ports:
      - "3001:3000"
    environment:
      GF_SECURITY_ADMIN_PASSWORD: ${GRAFANA_PASSWORD}
      GF_INSTALL_PLUGINS: grafana-clock-panel,grafana-simple-json-datasource,grafana-piechart-panel
      GF_SMTP_ENABLED: true
      GF_SMTP_HOST: ${SMTP_HOST}
      GF_SMTP_USER: ${SMTP_USER}
      GF_SMTP_PASSWORD: ${SMTP_PASSWORD}
      GF_SMTP_FROM_ADDRESS: ${FROM_EMAIL}
    volumes:
      - grafana_data:/var/lib/grafana
      - ./monitoring/grafana/provisioning:/etc/grafana/provisioning:ro
      - ./monitoring/grafana/dashboards:/var/lib/grafana/dashboards:ro
    depends_on:
      - prometheus
    networks:
      - monitoring-network
    healthcheck:
      test: ["CMD", "wget", "--quiet", "--tries=1", "--spider", "http://localhost:3000/api/health"]
      interval: 30s
      timeout: 10s
      retries: 3

  # AlertManager 告警管理
  alertmanager:
    image: prom/alertmanager:latest
    container_name: ai-training-alertmanager
    restart: unless-stopped
    ports:
      - "9093:9093"
    volumes:
      - ./monitoring/alertmanager.yml:/etc/alertmanager/alertmanager.yml:ro
      - alertmanager_data:/alertmanager
    command:
      - '--config.file=/etc/alertmanager/alertmanager.yml'
      - '--storage.path=/alertmanager'
      - '--web.external-url=http://localhost:9093'
    networks:
      - monitoring-network
    healthcheck:
      test: ["CMD", "wget", "--quiet", "--tries=1", "--spider", "http://localhost:9093/-/healthy"]
      interval: 30s
      timeout: 10s
      retries: 3

  # Node Exporter 系统指标
  node-exporter:
    image: prom/node-exporter:latest
    container_name: ai-training-node-exporter
    restart: unless-stopped
    ports:
      - "9100:9100"
    volumes:
      - /proc:/host/proc:ro
      - /sys:/host/sys:ro
      - /:/rootfs:ro
    command:
      - '--path.procfs=/host/proc'
      - '--path.rootfs=/rootfs'
      - '--path.sysfs=/host/sys'
      - '--collector.filesystem.mount-points-exclude=^/(sys|proc|dev|host|etc)($$|/)'
    networks:
      - monitoring-network

  # cAdvisor 容器指标
  cadvisor:
    image: gcr.io/cadvisor/cadvisor:latest
    container_name: ai-training-cadvisor
    restart: unless-stopped
    ports:
      - "8080:8080"
    volumes:
      - /:/rootfs:ro
      - /var/run:/var/run:rw
      - /sys:/sys:ro
      - /var/lib/docker/:/var/lib/docker:ro
      - /dev/disk/:/dev/disk:ro
    privileged: true
    devices:
      - /dev/kmsg
    networks:
      - monitoring-network

  # Redis Exporter
  redis-exporter:
    image: oliver006/redis_exporter:latest
    container_name: ai-training-redis-exporter
    restart: unless-stopped
    ports:
      - "9121:9121"
    environment:
      REDIS_ADDR: redis://redis:6379
      REDIS_PASSWORD: ${REDIS_PASSWORD}
    depends_on:
      - redis
    networks:
      - monitoring-network

  # PostgreSQL Exporter
  postgres-exporter:
    image: prometheuscommunity/postgres-exporter:latest
    container_name: ai-training-postgres-exporter
    restart: unless-stopped
    ports:
      - "9187:9187"
    environment:
      DATA_SOURCE_NAME: postgresql://${DB_USER}:${DB_PASSWORD}@postgres:5432/${DB_NAME}?sslmode=disable
    depends_on:
      - postgres
    networks:
      - monitoring-network

volumes:
  prometheus_data:
    driver: local
  grafana_data:
    driver: local
  alertmanager_data:
    driver: local

networks:
  monitoring-network:
    driver: bridge
```

### 2. Prometheus 配置

#### monitoring/prometheus.yml
```yaml
global:
  scrape_interval: 15s
  evaluation_interval: 15s
  external_labels:
    cluster: 'ai-training-platform'
    replica: 'prometheus-1'

# 告警规则文件
rule_files:
  - "rules/*.yml"

# 告警管理器配置
alerting:
  alertmanagers:
    - static_configs:
        - targets:
          - alertmanager:9093

# 监控目标配置
scrape_configs:
  # Prometheus 自身监控
  - job_name: 'prometheus'
    static_configs:
      - targets: ['localhost:9090']
    scrape_interval: 30s
    metrics_path: '/metrics'

  # 系统指标监控
  - job_name: 'node-exporter'
    static_configs:
      - targets: ['node-exporter:9100']
    scrape_interval: 30s

  # 容器指标监控
  - job_name: 'cadvisor'
    static_configs:
      - targets: ['cadvisor:8080']
    scrape_interval: 30s
    metrics_path: '/metrics'

  # 应用后端监控
  - job_name: 'backend'
    static_configs:
      - targets: ['backend:5000']
    scrape_interval: 15s
    metrics_path: '/metrics'
    basic_auth:
      username: ${METRICS_USERNAME}
      password: ${METRICS_PASSWORD}

  # 应用前端监控
  - job_name: 'frontend'
    static_configs:
      - targets: ['frontend:3000']
    scrape_interval: 30s
    metrics_path: '/api/metrics'

  # Nginx 监控
  - job_name: 'nginx'
    static_configs:
      - targets: ['nginx:80']
    scrape_interval: 30s
    metrics_path: '/nginx_status'

  # Redis 监控
  - job_name: 'redis'
    static_configs:
      - targets: ['redis-exporter:9121']
    scrape_interval: 30s

  # PostgreSQL 监控
  - job_name: 'postgres'
    static_configs:
      - targets: ['postgres-exporter:9187']
    scrape_interval: 30s

  # Docker 服务发现
  - job_name: 'docker-services'
    dockerswarm_sd_configs:
      - host: unix:///var/run/docker.sock
        role: tasks
    relabel_configs:
      - source_labels: [__meta_dockerswarm_task_name]
        regex: (ai-training-.*)
        action: keep
      - source_labels: [__meta_dockerswarm_task_labels_prometheus_scrape]
        regex: "true"
        action: keep
```

### 3. 告警规则配置

#### monitoring/rules/alerts.yml
```yaml
groups:
  # 系统告警规则
  - name: system-alerts
    rules:
      - alert: HighCPUUsage
        expr: 100 - (avg by(instance) (irate(node_cpu_seconds_total{mode="idle"}[5m])) * 100) > 80
        for: 5m
        labels:
          severity: warning
          service: system
        annotations:
          summary: "High CPU usage on {{ $labels.instance }}"
          description: "CPU usage is {{ $value }}% for more than 5 minutes"

      - alert: HighMemoryUsage
        expr: (1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) * 100 > 85
        for: 5m
        labels:
          severity: warning
          service: system
        annotations:
          summary: "High memory usage on {{ $labels.instance }}"
          description: "Memory usage is {{ $value }}% for more than 5 minutes"

      - alert: DiskSpaceLow
        expr: (1 - (node_filesystem_avail_bytes{fstype!="tmpfs"} / node_filesystem_size_bytes{fstype!="tmpfs"})) * 100 > 85
        for: 10m
        labels:
          severity: critical
          service: system
        annotations:
          summary: "Low disk space on {{ $labels.instance }}"
          description: "Disk usage is {{ $value }}% on {{ $labels.mountpoint }}"

  # 应用告警规则
  - name: application-alerts
    rules:
      - alert: HighErrorRate
        expr: rate(http_requests_total{status=~"5.."}[5m]) / rate(http_requests_total[5m]) * 100 > 5
        for: 5m
        labels:
          severity: critical
          service: application
        annotations:
          summary: "High error rate in {{ $labels.service }}"
          description: "Error rate is {{ $value }}% for more than 5 minutes"

      - alert: HighResponseTime
        expr: histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m])) > 1
        for: 5m
        labels:
          severity: warning
          service: application
        annotations:
          summary: "High response time in {{ $labels.service }}"
          description: "95th percentile response time is {{ $value }}s"

      - alert: ServiceDown
        expr: up == 0
        for: 1m
        labels:
          severity: critical
          service: application
        annotations:
          summary: "Service {{ $labels.job }} is down"
          description: "{{ $labels.instance }} has been down for more than 1 minute"

  # 数据库告警规则
  - name: database-alerts
    rules:
      - alert: PostgreSQLConnectionsHigh
        expr: pg_stat_activity_count > 80
        for: 5m
        labels:
          severity: warning
          service: database
        annotations:
          summary: "High number of PostgreSQL connections"
          description: "PostgreSQL has {{ $value }} active connections"

      - alert: RedisMemoryHigh
        expr: redis_memory_used_bytes / redis_memory_max_bytes * 100 > 85
        for: 10m
        labels:
          severity: warning
          service: database
        annotations:
          summary: "Redis memory usage is high"
          description: "Redis memory usage is {{ $value }}%"

  # 业务告警规则
  - name: business-alerts
    rules:
      - alert: UserRegistrationsLow
        expr: rate(user_registrations_total[1h]) < 0.1
        for: 2h
        labels:
          severity: warning
          service: business
        annotations:
          summary: "Low user registration rate"
          description: "User registration rate is {{ $value }} per hour"

      - alert: CourseEnrollmentsLow
        expr: rate(course_enrollments_total[1h]) < 0.5
        for: 1h
        labels:
          severity: warning
          service: business
        annotations:
          summary: "Low course enrollment rate"
          description: "Course enrollment rate is {{ $value }} per hour"
```

---

## 📈 应用性能监控 (APM)

### 1. 后端监控配置

#### 监控中间件
```typescript
// backend/src/middleware/monitoring.ts
import { Request, Response, NextFunction } from 'express';
import prometheus from 'prom-client';

// 创建 Prometheus 指标
const httpRequestDuration = new prometheus.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 7, 10]
});

const httpRequestTotal = new prometheus.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code']
});

const activeConnections = new prometheus.Gauge({
  name: 'websocket_connections_active',
  help: 'Number of active WebSocket connections'
});

const databaseConnections = new prometheus.Gauge({
  name: 'database_connections_active',
  help: 'Number of active database connections'
});

const businessMetrics = {
  userRegistrations: new prometheus.Counter({
    name: 'user_registrations_total',
    help: 'Total number of user registrations'
  }),
  courseEnrollments: new prometheus.Counter({
    name: 'course_enrollments_total',
    help: 'Total number of course enrollments'
  }),
  lessonCompletions: new prometheus.Counter({
    name: 'lesson_completions_total',
    help: 'Total number of lesson completions'
  })
};

// HTTP 请求监控中间件
export const httpMetrics = (req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();

  res.on('finish', () => {
    const duration = (Date.now() - start) / 1000;
    const route = req.route ? req.route.path : req.path;

    httpRequestDuration
      .labels(req.method, route, res.statusCode.toString())
      .observe(duration);

    httpRequestTotal
      .labels(req.method, route, res.statusCode.toString())
      .inc();
  });

  next();
};

// 数据库连接监控
export const dbMetrics = {
  updateConnectionCount: (count: number) => {
    databaseConnections.set(count);
  }
};

// 业务指标监控
export const businessMetricsService = {
  recordUserRegistration: () => {
    businessMetrics.userRegistrations.inc();
  },

  recordCourseEnrollment: () => {
    businessMetrics.courseEnrollments.inc();
  },

  recordLessonCompletion: () => {
    businessMetrics.lessonCompletions.inc();
  }
};

// 指标端点
export const metricsEndpoint = async (req: Request, res: Response) => {
  res.set('Content-Type', prometheus.register.contentType);
  res.end(await prometheus.register.metrics());
};
```

#### 集成监控中间件
```typescript
// backend/src/app.ts
import express from 'express';
import { httpMetrics, metricsEndpoint } from './middleware/monitoring';

const app = express();

// 应用监控中间件
app.use(httpMetrics);

// 指标端点 (需要认证)
app.get('/metrics',
  authenticateMetrics, // 自定义认证中间件
  metricsEndpoint
);

// 健康检查端点
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: process.env.npm_package_version
  });
});
```

### 2. 前端监控配置

#### 性能监控
```typescript
// frontend/src/lib/monitoring.ts
export class PerformanceMonitor {
  private static instance: PerformanceMonitor;
  private metrics: Map<string, number[]> = new Map();

  static getInstance(): PerformanceMonitor {
    if (!PerformanceMonitor.instance) {
      PerformanceMonitor.instance = new PerformanceMonitor();
    }
    return PerformanceMonitor.instance;
  }

  // 页面加载时间
  measurePageLoad(pageName: string) {
    if (typeof window !== 'undefined') {
      window.addEventListener('load', () => {
        const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming;
        const loadTime = navigation.loadEventEnd - navigation.fetchStart;
        this.recordMetric(`page_load_${pageName}`, loadTime);
      });
    }
  }

  // API 请求时间
  measureApiCall(apiEndpoint: string): () => void {
    const startTime = performance.now();
    return () => {
      const duration = performance.now() - startTime;
      this.recordMetric(`api_call_${apiEndpoint}`, duration);
    };
  }

  // 用户交互时间
  measureUserInteraction(action: string) {
    const startTime = performance.now();
    return () => {
      const duration = performance.now() - startTime;
      this.recordMetric(`user_interaction_${action}`, duration);
    };
  }

  // Core Web Vitals
  measureCoreWebVitals() {
    if (typeof window !== 'undefined') {
      // LCP (Largest Contentful Paint)
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const lastEntry = entries[entries.length - 1];
        this.recordMetric('lcp', lastEntry.startTime);
      }).observe({ entryTypes: ['largest-contentful-paint'] });

      // FID (First Input Delay)
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        entries.forEach((entry) => {
          if (entry instanceof PerformanceEventTiming) {
            this.recordMetric('fid', entry.processingStart - entry.startTime);
          }
        });
      }).observe({ entryTypes: ['first-input'] });

      // CLS (Cumulative Layout Shift)
      let clsValue = 0;
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        entries.forEach((entry) => {
          if (!entry.hadRecentInput) {
            clsValue += entry.value;
          }
        });
        this.recordMetric('cls', clsValue);
      }).observe({ entryTypes: ['layout-shift'] });
    }
  }

  private recordMetric(name: string, value: number) {
    if (!this.metrics.has(name)) {
      this.metrics.set(name, []);
    }
    this.metrics.get(name)!.push(value);

    // 发送到后端
    this.sendMetric(name, value);
  }

  private async sendMetric(name: string, value: number) {
    try {
      await fetch('/api/metrics', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name,
          value,
          timestamp: Date.now(),
          userAgent: navigator.userAgent,
          url: window.location.href
        })
      });
    } catch (error) {
      console.error('Failed to send metric:', error);
    }
  }

  // 获取指标统计
  getMetricsStats() {
    const stats: Record<string, { avg: number; min: number; max: number; count: number }> = {};

    this.metrics.forEach((values, name) => {
      const avg = values.reduce((a, b) => a + b, 0) / values.length;
      const min = Math.min(...values);
      const max = Math.max(...values);

      stats[name] = { avg, min, max, count: values.length };
    });

    return stats;
  }
}

// 使用示例
const monitor = PerformanceMonitor.getInstance();

// 监控页面加载
monitor.measurePageLoad('dashboard');

// 监控 API 调用
const endApiCall = monitor.measureApiCall('/api/courses');
// ... API 调用
endApiCall();

// 监控用户交互
const endInteraction = monitor.measureUserInteraction('button_click');
// ... 用户操作
endInteraction();
```

---

## 📊 日志管理系统

### 1. ELK Stack 部署

#### docker-compose.logging.yml
```yaml
version: '3.8'

services:
  # Elasticsearch
  elasticsearch:
    image: docker.elastic.co/elasticsearch/elasticsearch:8.5.0
    container_name: ai-training-elasticsearch
    restart: unless-stopped
    environment:
      - discovery.type=single-node
      - xpack.security.enabled=false
      - "ES_JAVA_OPTS=-Xms1g -Xmx1g"
      - xpack.security.enrollment.enabled=false
    ports:
      - "9200:9200"
      - "9300:9300"
    volumes:
      - elasticsearch_data:/usr/share/elasticsearch/data
    networks:
      - logging-network

  # Logstash
  logstash:
    image: docker.elastic.co/logstash/logstash:8.5.0
    container_name: ai-training-logstash
    restart: unless-stopped
    ports:
      - "5044:5044"
      - "5000:5000/tcp"
      - "5000:5000/udp"
      - "9600:9600"
    environment:
      LS_JAVA_OPTS: "-Xmx1g -Xms1g"
    volumes:
      - ./logging/logstash.conf:/usr/share/logstash/pipeline/logstash.conf:ro
      - ./logging/logstash.yml:/usr/share/logstash/config/logstash.yml:ro
    depends_on:
      - elasticsearch
    networks:
      - logging-network

  # Kibana
  kibana:
    image: docker.elastic.co/kibana/kibana:8.5.0
    container_name: ai-training-kibana
    restart: unless-stopped
    ports:
      - "5601:5601"
    environment:
      ELASTICSEARCH_HOSTS: http://elasticsearch:9200
      XPACK_SECURITY_ENABLED: false
    depends_on:
      - elasticsearch
    networks:
      - logging-network

  # Filebeat (日志收集)
  filebeat:
    image: docker.elastic.co/beats/filebeat:8.5.0
    container_name: ai-training-filebeat
    restart: unless-stopped
    user: root
    volumes:
      - ./logging/filebeat.yml:/usr/share/filebeat/filebeat.yml:ro
      - /var/log:/var/log:ro
      - /opt/ai-training-platform/backend/logs:/app/logs:ro
      - /var/lib/docker/containers:/var/lib/docker/containers:ro
      - /var/run/docker.sock:/var/run/docker.sock:ro
    depends_on:
      - logstash
    networks:
      - logging-network

volumes:
  elasticsearch_data:
    driver: local

networks:
  logging-network:
    driver: bridge
```

### 2. Logstash 配置

#### logging/logstash.conf
```ruby
input {
  beats {
    port => 5044
  }

  tcp {
    port => 5000
    codec => json
  }

  udp {
    port => 5000
    codec => json
  }
}

filter {
  # 处理应用日志
  if [fields][service] == "ai-training-platform" {
    # 解析时间戳
    date {
      match => [ "timestamp", "ISO8601" ]
    }

    # 解析日志级别
    if [message] =~ /ERROR/ {
      mutate {
        add_tag => [ "error" ]
      }
    } else if [message] =~ /WARN/ {
      mutate {
        add_tag => [ "warning" ]
      }
    }

    # 提取请求信息
    if [message] =~ /\[(GET|POST|PUT|DELETE)\]/ {
      grok {
        match => {
          "message" => "\[%{WORD:http_method}\] %{GREEDYDATA:request_path} - %{NUMBER:response_code} - %{NUMBER:response_time}ms"
        }
      }
    }
  }

  # 处理 Docker 容器日志
  if [docker] {
    mutate {
      add_field => { "container_name" => "%{docker][container][name]}" }
    }

    # 解析容器日志格式
    if [message] =~ /^\{.*\}$/ {
      json {
        source => "message"
      }
    }
  }

  # 处理系统日志
  if [fields][logtype] == "syslog" {
    grok {
      match => {
        "message" => "%{SYSLOGBASE}"
      }
    }
  }

  # 添加地理位置信息 (如果有IP地址)
  if [client_ip] {
    geoip {
      source => "client_ip"
      target => "geoip"
    }
  }
}

output {
  elasticsearch {
    hosts => ["elasticsearch:9200"]
    index => "ai-training-platform-%{+YYYY.MM.dd}"
  }

  # 错误日志单独索引
  if "error" in [tags] {
    elasticsearch {
      hosts => ["elasticsearch:9200"]
      index => "ai-training-platform-errors-%{+YYYY.MM.dd}"
    }
  }

  # 调试输出 (开发环境)
  if [@metadata][debug] {
    stdout {
      codec => rubydebug
    }
  }
}
```

### 3. Filebeat 配置

#### logging/filebeat.yml
```yaml
filebeat.inputs:
  # 应用日志
  - type: log
    enabled: true
    paths:
      - /app/logs/*.log
    fields:
      service: ai-training-platform
      environment: production
    multiline.pattern: '^\d{4}-\d{2}-\d{2}'
    multiline.negate: true
    multiline.match: after

  # Docker 容器日志
  - type: container
    enabled: true
    paths:
      - '/var/lib/docker/containers/*/*.log'
    processors:
      - add_docker_metadata:
          host: "unix:///var/run/docker.sock"

  # 系统日志
  - type: syslog
    enabled: true
    protocol.udp:
      host: "localhost:514"
    fields:
      logtype: syslog
      environment: production

# 输出到 Logstash
output.logstash:
  hosts: ["logstash:5044"]

# 日志处理
processors:
  - add_host_metadata:
      when.not.contains.tags: forwarded
  - add_docker_metadata: ~
  - add_kubernetes_metadata: ~

# 日志级别配置
logging.level: info
logging.to_files: true
logging.files:
  path: /var/log/filebeat
  name: filebeat
  keepfiles: 7
  permissions: 0644
```

---

## 📱 Grafana 仪表板配置

### 1. 系统监控仪表板

#### 系统概览仪表板 JSON
```json
{
  "dashboard": {
    "title": "AI Training Platform - System Overview",
    "tags": ["system", "overview"],
    "timezone": "browser",
    "panels": [
      {
        "title": "CPU Usage",
        "type": "stat",
        "targets": [
          {
            "expr": "100 - (avg by(instance) (irate(node_cpu_seconds_total{mode=\"idle\"}[5m])) * 100)",
            "legendFormat": "{{instance}}"
          }
        ],
        "fieldConfig": {
          "defaults": {
            "unit": "percent",
            "thresholds": {
              "steps": [
                {"color": "green", "value": null},
                {"color": "yellow", "value": 70},
                {"color": "red", "value": 85}
              ]
            }
          }
        }
      },
      {
        "title": "Memory Usage",
        "type": "stat",
        "targets": [
          {
            "expr": "(1 - (node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes)) * 100",
            "legendFormat": "Memory"
          }
        ],
        "fieldConfig": {
          "defaults": {
            "unit": "percent",
            "thresholds": {
              "steps": [
                {"color": "green", "value": null},
                {"color": "yellow", "value": 75},
                {"color": "red", "value": 90}
              ]
            }
          }
        }
      },
      {
        "title": "Disk Usage",
        "type": "piechart",
        "targets": [
          {
            "expr": "node_filesystem_size_bytes - node_filesystem_avail_bytes",
            "legendFormat": "{{mountpoint}}"
          }
        ]
      },
      {
        "title": "Network Traffic",
        "type": "graph",
        "targets": [
          {
            "expr": "rate(node_network_receive_bytes_total[5m])",
            "legendFormat": "RX - {{device}}"
          },
          {
            "expr": "rate(node_network_transmit_bytes_total[5m])",
            "legendFormat": "TX - {{device}}"
          }
        ]
      }
    ]
  }
}
```

### 2. 应用性能仪表板

#### APM 仪表板配置
```json
{
  "dashboard": {
    "title": "AI Training Platform - Application Performance",
    "tags": ["application", "performance"],
    "panels": [
      {
        "title": "Request Rate",
        "type": "graph",
        "targets": [
          {
            "expr": "rate(http_requests_total[5m])",
            "legendFormat": "{{method}} {{route}}"
          }
        ]
      },
      {
        "title": "Response Time",
        "type": "graph",
        "targets": [
          {
            "expr": "histogram_quantile(0.50, rate(http_request_duration_seconds_bucket[5m]))",
            "legendFormat": "50th percentile"
          },
          {
            "expr": "histogram_quantile(0.95, rate(http_request_duration_seconds_bucket[5m]))",
            "legendFormat": "95th percentile"
          },
          {
            "expr": "histogram_quantile(0.99, rate(http_request_duration_seconds_bucket[5m]))",
            "legendFormat": "99th percentile"
          }
        ]
      },
      {
        "title": "Error Rate",
        "type": "stat",
        "targets": [
          {
            "expr": "rate(http_requests_total{status_code=~\"5..\"}[5m]) / rate(http_requests_total[5m]) * 100",
            "legendFormat": "Error Rate"
          }
        ]
      },
      {
        "title": "Active Database Connections",
        "type": "stat",
        "targets": [
          {
            "expr": "database_connections_active",
            "legendFormat": "Active Connections"
          }
        ]
      }
    ]
  }
}
```

---

## 🚨 告警配置

### 1. AlertManager 配置

#### monitoring/alertmanager.yml
```yaml
global:
  smtp_smarthost: '${SMTP_HOST}:${SMTP_PORT}'
  smtp_from: '${FROM_EMAIL}'
  smtp_auth_username: '${SMTP_USER}'
  smtp_auth_password: '${SMTP_PASSWORD}'

templates:
  - '/etc/alertmanager/templates/*.tmpl'

# 路由配置
route:
  group_by: ['alertname', 'cluster', 'service']
  group_wait: 10s
  group_interval: 10s
  repeat_interval: 1h
  receiver: 'web.hook'
  routes:
    # 系统告警
    - match:
        severity: critical
        service: system
      receiver: 'critical-alerts'
      group_wait: 5s
      repeat_interval: 30m

    # 应用告警
    - match:
        severity: critical
        service: application
      receiver: 'critical-alerts'
      group_wait: 5s
      repeat_interval: 15m

    # 业务告警
    - match:
        severity: warning
        service: business
      receiver: 'business-alerts'
      group_wait: 30s
      repeat_interval: 2h

# 接收器配置
receivers:
  # 关键告警 (多渠道通知)
  - name: 'critical-alerts'
    email_configs:
      - to: 'admin@your-domain.com'
        subject: '[CRITICAL] {{ .GroupLabels.alertname }} - AI Training Platform'
        body: |
          {{ range .Alerts }}
          Alert: {{ .Annotations.summary }}
          Description: {{ .Annotations.description }}
          Labels: {{ range .Labels.SortedPairs }}{{ .Name }}={{ .Value }} {{ end }}
          {{ end }}
    slack_configs:
      - api_url: '${SLACK_WEBHOOK_URL}'
        channel: '#alerts'
        title: '🚨 Critical Alert'
        text: '{{ range .Alerts }}{{ .Annotations.summary }}{{ end }}'
    webhook_configs:
      - url: 'http://pagerduty-webhook/alert'
        send_resolved: true

  # 业务告警 (邮件通知)
  - name: 'business-alerts'
    email_configs:
      - to: 'business-team@your-domain.com'
        subject: '[WARNING] {{ .GroupLabels.alertname }} - Business Alert'
        body: |
          {{ range .Alerts }}
          Alert: {{ .Annotations.summary }}
          Description: {{ .Annotations.description }}
          {{ end }}

  # 默认 Webhook
  - name: 'web.hook'
    webhook_configs:
      - url: 'http://localhost:5001/webhooks/alertmanager'
        send_resolved: true

# 抑制规则
inhibit_rules:
  - source_match:
      severity: 'critical'
    target_match:
      severity: 'warning'
    equal: ['alertname', 'cluster', 'service']
```

### 2. 告警模板

#### monitoring/templates/alert.tmpl
```
{{ define "slack.default.title" }}
{{ .CommonAnnotations.summary }}
{{ end }}

{{ define "slack.default.text" }}
{{ range .Alerts }}
{{ .Annotations.description }}
{{ if .Labels.instance }}Instance: {{ .Labels.instance }}{{ end }}
{{ if .Labels.job }}Job: {{ .Labels.job }}{{ end }}
{{ end }}
{{ end }}

{{ define "email.default.subject" }}
[{{ .Status | toUpper }}] {{ .GroupLabels.alertname }} - AI Training Platform
{{ end }}

{{ define "email.default.html" }}
<!DOCTYPE html>
<html>
<head>
    <title>AI Training Platform Alert</title>
    <style>
        body { font-family: Arial, sans-serif; }
        .alert { margin: 10px 0; padding: 10px; border-radius: 5px; }
        .critical { background-color: #ffebee; border-left: 5px solid #f44336; }
        .warning { background-color: #fff3e0; border-left: 5px solid #ff9800; }
        .info { background-color: #e8f5e8; border-left: 5px solid #4caf50; }
        .label { font-weight: bold; }
    </style>
</head>
<body>
    <h2>🚨 Alert Notification</h2>

    {{ range .Alerts }}
    <div class="alert {{ .Labels.severity }}">
        <h3>{{ .Annotations.summary }}</h3>
        <p>{{ .Annotations.description }}</p>

        <p><strong>Details:</strong></p>
        <ul>
            <li><span class="label">Severity:</span> {{ .Labels.severity }}</li>
            <li><span class="label">Service:</span> {{ .Labels.service }}</li>
            {{ if .Labels.instance }}<li><span class="label">Instance:</span> {{ .Labels.instance }}</li>{{ end }}
            {{ if .Labels.job }}<li><span class="label">Job:</span> {{ .Labels.job }}</li>{{ end }}
            <li><span class="label">Time:</span> {{ .StartsAt.Format "2006-01-02 15:04:05" }}</li>
        </ul>
    </div>
    {{ end }}

    <p><small>This alert was generated by AI Training Platform monitoring system.</small></p>
</body>
</html>
{{ end }}
```

---

## 🔧 监控最佳实践

### 1. 指标设计原则

#### 黄金指标
- **延迟 (Latency)**: 请求响应时间
- **流量 (Traffic)**: 系统负载量
- **错误 (Errors)**: 错误率
- **饱和度 (Saturation)**: 资源使用率

#### 自定义业务指标
```typescript
// 业务指标示例
const businessMetrics = {
  // 用户指标
  dailyActiveUsers: new prometheus.Gauge({
    name: 'daily_active_users',
    help: 'Number of daily active users'
  }),

  // 学习指标
  coursesInProgress: new prometheus.Gauge({
    name: 'courses_in_progress',
    help: 'Number of courses currently in progress'
  }),

  learningEffectiveness: new prometheus.Histogram({
    name: 'learning_effectiveness_score',
    help: 'Learning effectiveness score',
    buckets: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0]
  }),

  // AI 功能指标
  aiQueriesTotal: new prometheus.Counter({
    name: 'ai_queries_total',
    help: 'Total number of AI queries',
    labelNames: ['query_type', 'status']
  }),

  aiResponseTime: new prometheus.Histogram({
    name: 'ai_response_time_seconds',
    help: 'AI query response time in seconds',
    buckets: [0.1, 0.5, 1, 2, 5, 10, 30]
  })
};
```

### 2. 日志记录规范

#### 结构化日志格式
```typescript
// 日志格式标准
interface LogEntry {
  timestamp: string;      // ISO 8601 格式
  level: 'debug' | 'info' | 'warn' | 'error';
  service: string;        // 服务名称
  version: string;        // 服务版本
  requestId?: string;     // 请求追踪ID
  userId?: string;        // 用户ID (如果有)
  message: string;        // 日志消息
  metadata?: Record<string, any>; // 额外元数据
  error?: {               // 错误信息 (如果有)
    name: string;
    message: string;
    stack: string;
  };
}

// 日志记录器实现
export class StructuredLogger {
  private context: Record<string, any>;

  constructor(context: Record<string, any> = {}) {
    this.context = context;
  }

  private log(level: string, message: string, metadata: Record<string, any> = {}) {
    const logEntry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: level as any,
      service: process.env.SERVICE_NAME || 'ai-training-platform',
      version: process.env.npm_package_version || '1.0.0',
      message,
      metadata: { ...this.context, ...metadata }
    };

    console.log(JSON.stringify(logEntry));
  }

  debug(message: string, metadata?: Record<string, any>) {
    this.log('debug', message, metadata);
  }

  info(message: string, metadata?: Record<string, any>) {
    this.log('info', message, metadata);
  }

  warn(message: string, metadata?: Record<string, any>) {
    this.log('warn', message, metadata);
  }

  error(message: string, error?: Error, metadata?: Record<string, any>) {
    this.log('error', message, {
      ...metadata,
      error: error ? {
        name: error.name,
        message: error.message,
        stack: error.stack
      } : undefined
    });
  }

  withContext(context: Record<string, any>): StructuredLogger {
    return new StructuredLogger({ ...this.context, ...context });
  }
}

// 使用示例
const logger = new StructuredLogger({ component: 'user-service' });

logger.info('User logged in', { userId: '12345', ip: '192.168.1.1' });
logger.error('Database connection failed', new Error('Connection timeout'), { retries: 3 });
```

### 3. 性能监控优化

#### 采样策略
```typescript
// 性能监控采样配置
const monitoringConfig = {
  // 采样率配置
  samplingRates: {
    // 生产环境低采样率
    production: {
      traces: 0.1,      // 10% 采样
      metrics: 1.0,      // 100% 指标
      logs: 0.5         // 50% 日志
    },
    // 开发环境高采样率
    development: {
      traces: 1.0,      // 100% 采样
      metrics: 1.0,      // 100% 指标
      logs: 1.0         // 100% 日志
    }
  },

  // 基于重要性的采样
  importanceSampling: {
    critical: 1.0,       // 关键操作 100% 采样
    important: 0.5,      // 重要操作 50% 采样
    normal: 0.1,         // 普通操作 10% 采样
    low: 0.01           // 低优先级操作 1% 采样
  }
};

// 采样决策函数
function shouldSample(operation: string, importance: string): boolean {
  const config = monitoringConfig.samplingRates[process.env.NODE_ENV || 'development'];
  const rate = monitoringConfig.importanceSampling[importance] || config.traces;

  return Math.random() < rate;
}
```

---

## 📋 监控检查清单

### 部署检查
- [ ] Prometheus 服务正常启动
- [ ] Grafana 连接 Prometheus
- [ ] 所有 Exporter 正常工作
- [ ] 告警规则已加载
- [ ] AlertManager 配置正确
- [ ] 通知渠道测试通过
- [ ] 日志收集正常运行
- [ ] 仪表板显示正常数据

### 配置检查
- [ ] 数据保留策略配置
- [ ] 告警阈值设置合理
- [ ] 通知路由配置正确
- [ ] 访问权限设置
- [ ] 备份策略配置
- [ ] 性能优化配置

### 运行监控 (每日)
- [ ] 检查系统状态仪表板
- [ ] 查看告警通知
- [ ] 检查日志错误
- [ ] 监控资源使用
- [ ] 验证备份完整性

### 定期维护 (每周)
- [ ] 检查告警规则有效性
- [ ] 更新仪表板配置
- [ ] 清理历史数据
- [ ] 优化存储空间
- [ ] 测试通知渠道

### 月度审查
- [ ] 监控系统性能评估
- [ ] 告警策略优化
- [ ] 新增监控指标
- [ ] 团队培训更新
- [ ] 文档更新维护

---

## 📞 监控支持

### 技术支持
- **监控负责人**: [姓名] - [联系方式]
- **告警响应团队**: [团队] - [联系方式]
- **技术支持热线**: [电话号码]

### 文档资源
- [Prometheus 官方文档](https://prometheus.io/docs/)
- [Grafana 文档](https://grafana.com/docs/)
- [ELK Stack 文档](https://www.elastic.co/guide/)

---

*文档版本: v2.0*
*最后更新: 2025-10-24*
*维护团队: AI培训学习平台运维团队*