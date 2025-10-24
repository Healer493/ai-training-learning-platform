/**
 * AI培训学习平台性能基准测试
 * 用于评估系统优化前后的性能差异
 */

const http = require('http');
const https = require('https');
const { performance } = require('perf_hooks');
const fs = require('fs');
const path = require('path');

// 配置
const CONFIG = {
  baseUrl: process.env.TEST_BASE_URL || 'http://localhost:3001',
  apiBaseUrl: process.env.API_BASE_URL || 'http://localhost:3001/api',
  concurrency: parseInt(process.env.CONCURRENCY) || 10,
  duration: parseInt(process.env.DURATION) || 60, // 秒
  warmupDuration: 10, // 秒
  outputFile: process.env.OUTPUT_FILE || './performance-results.json',
  requests: {
    list: [
      { method: 'GET', path: '/health', weight: 10 },
      { method: 'GET', path: '/api/courses', weight: 20 },
      { method: 'GET', path: '/api/courses/1', weight: 15 },
      { method: 'GET', path: '/api/users/profile', weight: 10, auth: true },
      { method: 'POST', path: '/api/auth/login', weight: 5, body: { email: 'test@example.com', password: 'password123' } },
      { method: 'GET', path: '/api/analytics/dashboard', weight: 10, auth: true },
      { method: 'GET', path: '/api/quizzes', weight: 15 },
      { method: 'GET', path: '/api/quizzes/1/questions', weight: 10, auth: true },
      { method: 'GET', path: '/api/files', weight: 5, auth: true }
    ]
  }
};

// 性能指标收集器
class MetricsCollector {
  constructor() {
    this.reset();
  }

  reset() {
    this.requests = {
      total: 0,
      successful: 0,
      failed: 0,
      timeouts: 0
    };
    this.responseTimes = [];
    this.errors = {};
    this.statusCodes = {};
    this.startTime = null;
    this.endTime = null;
  }

  recordRequest(duration, statusCode, error = null) {
    this.requests.total++;
    this.responseTimes.push(duration);

    if (statusCode) {
      this.statusCodes[statusCode] = (this.statusCodes[statusCode] || 0) + 1;
      if (statusCode >= 200 && statusCode < 400) {
        this.requests.successful++;
      } else {
        this.requests.failed++;
      }
    }

    if (error) {
      if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT') {
        this.requests.timeouts++;
      }
      this.errors[error.message] = (this.errors[error.message] || 0) + 1;
    }
  }

  getStatistics() {
    const responseTimes = this.responseTimes.sort((a, b) => a - b);
    const totalRequests = this.requests.total;
    const successfulRequests = this.requests.successful;
    const failedRequests = this.requests.failed;
    const duration = this.endTime - this.startTime;

    return {
      requests: {
        total: totalRequests,
        successful: successfulRequests,
        failed: failedRequests,
        timeouts: this.requests.timeouts,
        successRate: totalRequests > 0 ? (successfulRequests / totalRequests) * 100 : 0,
        failureRate: totalRequests > 0 ? (failedRequests / totalRequests) * 100 : 0
      },
      responseTime: {
        min: responseTimes.length > 0 ? Math.min(...responseTimes) : 0,
        max: responseTimes.length > 0 ? Math.max(...responseTimes) : 0,
        avg: responseTimes.length > 0 ? responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length : 0,
        p50: this.percentile(responseTimes, 0.5),
        p90: this.percentile(responseTimes, 0.9),
        p95: this.percentile(responseTimes, 0.95),
        p99: this.percentile(responseTimes, 0.99)
      },
      throughput: {
        rps: duration > 0 ? (totalRequests / (duration / 1000)).toFixed(2) : 0,
        duration: duration
      },
      errors: this.errors,
      statusCodes: this.statusCodes
    };
  }

  percentile(arr, p) {
    if (arr.length === 0) return 0;
    const index = Math.ceil(arr.length * p) - 1;
    return arr[index];
  }
}

// HTTP请求客户端
class HttpClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.agent = new http.Agent({
      keepAlive: true,
      maxSockets: 100,
      maxFreeSockets: 10,
      timeout: 30000
    });
  }

  async makeRequest(request) {
    const startTime = performance.now();
    let statusCode = null;
    let error = null;

    try {
      const url = `${this.baseUrl}${request.path}`;
      const options = {
        method: request.method,
        agent: this.agent,
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'Performance-Test/1.0'
        }
      };

      if (request.body) {
        options.body = JSON.stringify(request.body);
        options.headers['Content-Length'] = Buffer.byteLength(options.body);
      }

      if (request.auth) {
        options.headers['Authorization'] = 'Bearer mock-token'; // 在实际测试中需要真实的token
      }

      const response = await this.makeHttpRequest(url, options);
      statusCode = response.statusCode;

      const endTime = performance.now();
      const duration = endTime - startTime;

      return { duration, statusCode, error };
    } catch (err) {
      error = err;
      const endTime = performance.now();
      const duration = endTime - startTime;

      return { duration, statusCode, error };
    }
  }

  makeHttpRequest(url, options) {
    return new Promise((resolve, reject) => {
      const client = url.startsWith('https') ? https : http;
      const req = client.request(url, options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => resolve(res));
      });

      req.on('error', reject);
      req.on('timeout', () => {
        req.destroy();
        reject(new Error('Request timeout'));
      });

      if (options.body) {
        req.write(options.body);
      }
      req.end();
    });
  }
}

// 负载测试执行器
class LoadTestRunner {
  constructor(config) {
    this.config = config;
    this.client = new HttpClient(config.baseUrl);
    this.metrics = new MetricsCollector();
    this.running = false;
  }

  async run() {
    console.log('🚀 Starting performance benchmark...');
    console.log(`📍 Target: ${this.config.baseUrl}`);
    console.log(`⚡ Concurrency: ${this.config.concurrency}`);
    console.log(`⏱️ Duration: ${this.config.duration}s`);
    console.log(`🔥 Warmup: ${this.config.warmupDuration}s`);

    // 预热
    if (this.config.warmupDuration > 0) {
      console.log('\n🔥 Warming up...');
      await this.warmup();
    }

    // 正式测试
    console.log('\n📊 Running benchmark...');
    this.metrics.reset();
    this.metrics.startTime = performance.now();
    this.running = true;

    const workers = [];
    for (let i = 0; i < this.config.concurrency; i++) {
      workers.push(this.worker());
    }

    await Promise.all(workers);
    this.running = false;
    this.metrics.endTime = performance.now();

    console.log('✅ Benchmark completed!');
    return this.metrics.getStatistics();
  }

  async warmup() {
    const warmupMetrics = new MetricsCollector();
    const endTime = Date.now() + (this.config.warmupDuration * 1000);

    while (Date.now() < endTime) {
      const request = this.selectRequest();
      const result = await this.client.makeRequest(request);
      warmupMetrics.recordRequest(result.duration, result.statusCode, result.error);
      await this.delay(10); // 10ms间隔
    }

    console.log(`🔥 Warmup completed: ${warmupMetrics.requests.total} requests`);
  }

  async worker() {
    const endTime = Date.now() + (this.config.duration * 1000);

    while (Date.now() < endTime && this.running) {
      const request = this.selectRequest();
      const result = await this.client.makeRequest(request);
      this.metrics.recordRequest(result.duration, result.statusCode, result.error);
      await this.delay(Math.random() * 50); // 随机延迟0-50ms
    }
  }

  selectRequest() {
    const requests = this.config.requests.list;
    const totalWeight = requests.reduce((sum, req) => sum + req.weight, 0);
    let random = Math.random() * totalWeight;

    for (const request of requests) {
      random -= request.weight;
      if (random <= 0) {
        return request;
      }
    }

    return requests[0];
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// 报告生成器
class ReportGenerator {
  static generateReport(benchmarkResults, testConfig) {
    const timestamp = new Date().toISOString();

    return {
      timestamp,
      testConfig,
      results: benchmarkResults,
      analysis: this.analyzeResults(benchmarkResults),
      recommendations: this.generateRecommendations(benchmarkResults)
    };
  }

  static analyzeResults(results) {
    const analysis = {
      overall: 'good', // excellent, good, fair, poor
      score: 0,
      bottlenecks: [],
      strengths: []
    };

    // 计算性能分数 (0-100)
    let score = 100;

    // 响应时间评分 (40%权重)
    const avgResponseTime = results.responseTime.avg;
    if (avgResponseTime > 1000) {
      score -= 40;
      analysis.bottlenecks.push('Average response time exceeds 1000ms');
    } else if (avgResponseTime > 500) {
      score -= 25;
      analysis.bottlenecks.push('Average response time exceeds 500ms');
    } else if (avgResponseTime < 200) {
      analysis.strengths.push('Excellent response time');
    }

    // 成功率评分 (30%权重)
    const successRate = results.requests.successRate;
    if (successRate < 95) {
      score -= 30 * (1 - successRate / 100);
      analysis.bottlenecks.push(`Low success rate: ${successRate.toFixed(2)}%`);
    } else {
      analysis.strengths.push('High success rate');
    }

    // 吞吐量评分 (20%权重)
    const rps = parseFloat(results.throughput.rps);
    if (rps < 100) {
      score -= 20;
      analysis.bottlenecks.push('Low throughput');
    } else if (rps > 500) {
      analysis.strengths.push('High throughput');
    }

    // P99响应时间评分 (10%权重)
    const p99ResponseTime = results.responseTime.p99;
    if (p99ResponseTime > 2000) {
      score -= 10;
      analysis.bottlenecks.push('P99 response time exceeds 2000ms');
    }

    analysis.score = Math.max(0, Math.round(score));

    // 确定总体评级
    if (analysis.score >= 90) {
      analysis.overall = 'excellent';
    } else if (analysis.score >= 75) {
      analysis.overall = 'good';
    } else if (analysis.score >= 60) {
      analysis.overall = 'fair';
    } else {
      analysis.overall = 'poor';
    }

    return analysis;
  }

  static generateRecommendations(results) {
    const recommendations = [];

    // 响应时间建议
    if (results.responseTime.avg > 500) {
      recommendations.push({
        category: 'Response Time',
        priority: 'high',
        description: 'Average response time is above 500ms',
        actions: [
          'Implement caching for frequently accessed data',
          'Optimize database queries and add indexes',
          'Use CDN for static assets',
          'Enable compression'
        ]
      });
    }

    // 成功率建议
    if (results.requests.successRate < 99) {
      recommendations.push({
        category: 'Reliability',
        priority: 'high',
        description: 'Success rate is below 99%',
        actions: [
          'Investigate and fix error causes',
          'Implement proper error handling',
          'Add circuit breakers for external services',
          'Improve logging and monitoring'
        ]
      });
    }

    // 吞吐量建议
    if (parseFloat(results.throughput.rps) < 200) {
      recommendations.push({
        category: 'Throughput',
        priority: 'medium',
        description: 'Throughput could be improved',
        actions: [
          'Implement connection pooling',
          'Use async processing for non-critical operations',
          'Scale horizontally if needed',
          'Optimize code for better performance'
        ]
      });
    }

    // P99响应时间建议
    if (results.responseTime.p99 > 1500) {
      recommendations.push({
        category: 'Tail Latency',
        priority: 'medium',
        description: 'P99 response time is high',
        actions: [
          'Investigate outliers and slow requests',
          'Implement request timeouts',
          'Use queue systems for heavy operations',
          'Monitor and optimize slow endpoints'
        ]
      });
    }

    return recommendations;
  }
}

// 主执行函数
async function main() {
  try {
    const runner = new LoadTestRunner(CONFIG);
    const results = await runner.run();
    const report = ReportGenerator.generateReport(results, CONFIG);

    // 输出结果到控制台
    console.log('\n📊 BENCHMARK RESULTS');
    console.log('='.repeat(50));
    console.log(`✅ Total Requests: ${results.requests.total}`);
    console.log(`✅ Successful: ${results.requests.successful} (${results.requests.successRate.toFixed(2)}%)`);
    console.log(`❌ Failed: ${results.requests.failed} (${results.requests.failureRate.toFixed(2)}%)`);
    console.log(`⚡ Throughput: ${results.throughput.rps} req/s`);
    console.log(`⏱️ Avg Response Time: ${results.responseTime.avg.toFixed(2)}ms`);
    console.log(`⏱️ P95 Response Time: ${results.responseTime.p95.toFixed(2)}ms`);
    console.log(`⏱️ P99 Response Time: ${results.responseTime.p99.toFixed(2)}ms`);
    console.log(`🎯 Performance Score: ${report.analysis.score}/100 (${report.analysis.overall})`);

    if (report.analysis.bottlenecks.length > 0) {
      console.log('\n⚠️ BOTTLENECKS:');
      report.analysis.bottlenecks.forEach(bottleneck => console.log(`  - ${bottleneck}`));
    }

    if (report.analysis.strengths.length > 0) {
      console.log('\n💪 STRENGTHS:');
      report.analysis.strengths.forEach(strength => console.log(`  - ${strength}`));
    }

    // 保存详细报告
    const reportPath = path.resolve(CONFIG.outputFile);
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    console.log(`\n📄 Detailed report saved to: ${reportPath}`);

    // 生成CSV摘要
    const csvPath = reportPath.replace('.json', '.csv');
    generateCSVSummary(report, csvPath);
    console.log(`📊 CSV summary saved to: ${csvPath}`);

    // 退出码
    if (report.analysis.score < 60) {
      console.log('\n❌ Performance benchmark FAILED (score < 60)');
      process.exit(1);
    } else {
      console.log('\n✅ Performance benchmark PASSED');
      process.exit(0);
    }

  } catch (error) {
    console.error('❌ Benchmark failed:', error);
    process.exit(1);
  }
}

// 生成CSV摘要
function generateCSVSummary(report, csvPath) {
  const csv = [
    'Metric,Value',
    `Total Requests,${report.results.requests.total}`,
    `Success Rate,${report.results.requests.successRate.toFixed(2)}%`,
    `Throughput (req/s),${report.results.throughput.rps}`,
    `Avg Response Time (ms),${report.results.responseTime.avg.toFixed(2)}`,
    `P95 Response Time (ms),${report.results.responseTime.p95.toFixed(2)}`,
    `P99 Response Time (ms),${report.results.responseTime.p99.toFixed(2)}`,
    `Performance Score,${report.analysis.score}`,
    `Overall Rating,${report.analysis.overall}`,
    `Test Duration (s),${(report.results.throughput.duration / 1000).toFixed(2)}`
  ].join('\n');

  fs.writeFileSync(csvPath, csv);
}

// 信号处理
process.on('SIGINT', () => {
  console.log('\n⏹️ Benchmark interrupted by user');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n⏹️ Benchmark terminated');
  process.exit(0);
});

// 运行基准测试
if (require.main === module) {
  main();
}

module.exports = {
  LoadTestRunner,
  ReportGenerator,
  MetricsCollector,
  HttpClient
};