/**
 * 性能测试结果比较工具
 * 用于比较优化前后的性能差异
 */

const fs = require('fs');
const path = require('path');

class ResultComparator {
  constructor() {
    this.comparisonMetrics = [
      'requests.total',
      'requests.successRate',
      'throughput.rps',
      'responseTime.avg',
      'responseTime.p95',
      'responseTime.p99',
      'analysis.score'
    ];
  }

  compare(beforeFile, afterFile, outputFile = null) {
    try {
      // 读取测试结果
      const before = this.loadResult(beforeFile);
      const after = this.loadResult(afterFile);

      if (!before || !after) {
        throw new Error('Could not load one or both result files');
      }

      // 生成比较报告
      const comparison = this.generateComparison(before, after);

      // 输出结果
      this.printComparison(comparison);

      // 保存比较报告
      if (outputFile) {
        this.saveComparison(comparison, outputFile);
        console.log(`\n📄 Comparison report saved to: ${outputFile}`);
      }

      return comparison;
    } catch (error) {
      console.error('❌ Comparison failed:', error.message);
      throw error;
    }
  }

  loadResult(filePath) {
    try {
      const fullPath = path.resolve(filePath);
      if (!fs.existsSync(fullPath)) {
        console.error(`❌ File not found: ${fullPath}`);
        return null;
      }

      const content = fs.readFileSync(fullPath, 'utf8');
      return JSON.parse(content);
    } catch (error) {
      console.error(`❌ Error loading file ${filePath}:`, error.message);
      return null;
    }
  }

  generateComparison(before, after) {
    const comparison = {
      timestamp: new Date().toISOString(),
      beforeFile: path.basename(before.testConfig?.outputFile || 'before'),
      afterFile: path.basename(after.testConfig?.outputFile || 'after'),
      summary: {
        overallImprovement: 'unknown',
        scoreImprovement: 0,
        significantImprovements: [],
        regressions: [],
        neutral: []
      },
      metrics: {},
      recommendations: []
    };

    // 比较各项指标
    for (const metric of this.comparisonMetrics) {
      const beforeValue = this.getNestedValue(before.results, metric);
      const afterValue = this.getNestedValue(after.results, metric);

      if (beforeValue !== null && afterValue !== null) {
        const change = this.calculateChange(beforeValue, afterValue);
        const changePercent = ((afterValue - beforeValue) / beforeValue * 100);

        comparison.metrics[metric] = {
          before: beforeValue,
          after: afterValue,
          change: change,
          changePercent: changePercent,
          improvement: this.isImprovement(metric, changePercent)
        };

        // 分类变化
        if (Math.abs(changePercent) >= 5) { // 显著变化阈值5%
          if (comparison.metrics[metric].improvement) {
            comparison.summary.significantImprovements.push({
              metric,
              changePercent,
              before: beforeValue,
              after: afterValue
            });
          } else {
            comparison.summary.regressions.push({
              metric,
              changePercent,
              before: beforeValue,
              after: afterValue
            });
          }
        } else {
          comparison.summary.neutral.push({
            metric,
            changePercent,
            before: beforeValue,
            after: afterValue
          });
        }
      }
    }

    // 计算分数改进
    const beforeScore = before.analysis?.score || 0;
    const afterScore = after.analysis?.score || 0;
    comparison.summary.scoreImprovement = afterScore - beforeScore;

    // 确定总体改进
    if (comparison.summary.significantImprovements.length > comparison.summary.regressions.length) {
      comparison.summary.overallImprovement = 'improved';
    } else if (comparison.summary.regressions.length > comparison.summary.significantImprovements.length) {
      comparison.summary.overallImprovement = 'regressed';
    } else {
      comparison.summary.overallImprovement = 'neutral';
    }

    // 生成建议
    comparison.recommendations = this.generateRecommendations(comparison);

    return comparison;
  }

  getNestedValue(obj, path) {
    return path.split('.').reduce((current, key) => {
      return current && current[key] !== undefined ? current[key] : null;
    }, obj);
  }

  calculateChange(before, after) {
    if (typeof before === 'number' && typeof after === 'number') {
      return after - before;
    }
    return 0;
  }

  isImprovement(metric, changePercent) {
    // 对于某些指标，负值表示改进（如响应时间）
    const improvementMetrics = [
      'responseTime.avg',
      'responseTime.p95',
      'responseTime.p99'
    ];

    if (improvementMetrics.some(m => metric.includes(m))) {
      return changePercent < 0; // 响应时间降低是改进
    }

    // 对于其他指标，正值表示改进
    return changePercent > 0;
  }

  generateRecommendations(comparison) {
    const recommendations = [];

    // 基于分数改进的建议
    if (comparison.summary.scoreImprovement > 10) {
      recommendations.push({
        type: 'success',
        title: 'Excellent Performance Improvement',
        message: `Performance score improved by ${comparison.summary.scoreImprovement} points`,
        actions: [
          'Consider this optimization successful',
          'Document the changes made',
          'Monitor if improvements are sustained'
        ]
      });
    } else if (comparison.summary.scoreImprovement < -5) {
      recommendations.push({
        type: 'warning',
        title: 'Performance Regression Detected',
        message: `Performance score decreased by ${Math.abs(comparison.summary.scoreImprovement)} points`,
        actions: [
          'Investigate the cause of performance degradation',
          'Consider rolling back changes if necessary',
          'Review recent code changes and configurations'
        ]
      });
    }

    // 基于具体指标的建议
    for (const improvement of comparison.summary.significantImprovements) {
      if (improvement.metric.includes('responseTime')) {
        recommendations.push({
          type: 'success',
          title: 'Response Time Improved',
          message: `${improvement.metric} improved by ${Math.abs(improvement.changePercent).toFixed(1)}%`,
          actions: [
            'The optimization successfully reduced response times',
            'Continue monitoring to ensure sustained improvement'
          ]
        });
      } else if (improvement.metric.includes('throughput')) {
        recommendations.push({
          type: 'success',
          title: 'Throughput Improved',
          message: `Throughput increased by ${improvement.changePercent.toFixed(1)}%`,
          actions: [
            'System can handle more concurrent requests',
            'Consider capacity planning based on new throughput'
          ]
        });
      }
    }

    // 基于回归的建议
    for (const regression of comparison.summary.regressions) {
      if (regression.metric.includes('responseTime')) {
        recommendations.push({
          type: 'error',
          title: 'Response Time Regression',
          message: `${regression.metric} increased by ${Math.abs(regression.changePercent).toFixed(1)}%`,
          actions: [
            'Investigate the cause of increased response times',
            'Check for new database queries or inefficient code',
            'Review recent changes that might affect performance'
          ]
        });
      } else if (regression.metric.includes('successRate')) {
        recommendations.push({
          type: 'error',
          title: 'Success Rate Regression',
          message: `Success rate decreased by ${Math.abs(regression.changePercent).toFixed(1)}%`,
          actions: [
            'Investigate increased error rates',
          'Check logs for error patterns',
            'Review recent changes to error handling'
          ]
        });
      }
    }

    return recommendations;
  }

  printComparison(comparison) {
    console.log('\n📊 PERFORMANCE COMPARISON REPORT');
    console.log('='.repeat(60));
    console.log(`📅 Generated: ${comparison.timestamp}`);
    console.log(`📁 Before: ${comparison.beforeFile}`);
    console.log(`📁 After: ${comparison.afterFile}`);
    console.log(`🎯 Overall: ${comparison.summary.overallImprovement.toUpperCase()}`);
    console.log(`📈 Score Change: ${comparison.summary.scoreImprovement > 0 ? '+' : ''}${comparison.summary.scoreImprovement}`);

    // 指标比较表格
    console.log('\n📋 METRICS COMPARISON:');
    console.log('Metric'.padEnd(25) + 'Before'.padEnd(15) + 'After'.padEnd(15) + 'Change'.padEnd(15) + 'Status');
    console.log('-'.repeat(80));

    for (const [metric, data] of Object.entries(comparison.metrics)) {
      const status = data.improvement ? '✅ Improved' : '❌ Regressed';
      const changeStr = `${data.changePercent > 0 ? '+' : ''}${data.changePercent.toFixed(1)}%`;

      console.log(
        metric.padEnd(25) +
        this.formatValue(data.before).padEnd(15) +
        this.formatValue(data.after).padEnd(15) +
        changeStr.padEnd(15) +
        status
      );
    }

    // 显著改进
    if (comparison.summary.significantImprovements.length > 0) {
      console.log('\n✅ SIGNIFICANT IMPROVEMENTS:');
      comparison.summary.significantImprovements.forEach(improvement => {
        console.log(`  • ${improvement.metric}: ${Math.abs(improvement.changePercent).toFixed(1)}% improvement`);
      });
    }

    // 回归
    if (comparison.summary.regressions.length > 0) {
      console.log('\n❌ REGRESSIONS:');
      comparison.summary.regressions.forEach(regression => {
        console.log(`  • ${regression.metric}: ${Math.abs(regression.changePercent).toFixed(1)}% regression`);
      });
    }

    // 建议
    if (comparison.recommendations.length > 0) {
      console.log('\n💡 RECOMMENDATIONS:');
      comparison.recommendations.forEach((rec, index) => {
        const icon = rec.type === 'success' ? '✅' : rec.type === 'warning' ? '⚠️' : '❌';
        console.log(`\n${index + 1}. ${icon} ${rec.title}`);
        console.log(`   ${rec.message}`);
        if (rec.actions && rec.actions.length > 0) {
          rec.actions.forEach(action => {
            console.log(`   • ${action}`);
          });
        }
      });
    }
  }

  formatValue(value) {
    if (typeof value === 'number') {
      if (value > 1000) {
        return value.toFixed(1);
      } else if (value > 10) {
        return value.toFixed(2);
      } else {
        return value.toFixed(3);
      }
    } else if (typeof value === 'boolean') {
      return value ? 'true' : 'false';
    }
    return String(value);
  }

  saveComparison(comparison, outputFile) {
    const fullPath = path.resolve(outputFile);
    fs.writeFileSync(fullPath, JSON.stringify(comparison, null, 2));
  }
}

// 生成HTML报告
class HTMLReportGenerator {
  static generateHTMLReport(comparison, outputPath) {
    const html = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Performance Comparison Report</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; background: #f5f5f5; }
        .container { max-width: 1200px; margin: 0 auto; background: white; padding: 20px; border-radius: 8px; box-shadow: 0 2px 10px rgba(0,0,0,0.1); }
        h1 { color: #333; border-bottom: 2px solid #007bff; padding-bottom: 10px; }
        h2 { color: #555; margin-top: 30px; }
        .summary { background: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0; }
        .improved { color: #28a745; }
        .regressed { color: #dc3545; }
        .neutral { color: #6c757d; }
        table { width: 100%; border-collapse: collapse; margin: 20px 0; }
        th, td { padding: 12px; text-align: left; border-bottom: 1px solid #ddd; }
        th { background: #f8f9fa; font-weight: bold; }
        .metric { font-family: monospace; }
        .recommendation { margin: 10px 0; padding: 10px; border-left: 4px solid #007bff; background: #f8f9fa; }
        .success { border-left-color: #28a745; }
        .warning { border-left-color: #ffc107; }
        .error { border-left-color: #dc3545; }
        .status-improved { background: #d4edda; color: #155724; }
        .status-regressed { background: #f8d7da; color: #721c24; }
    </style>
</head>
<body>
    <div class="container">
        <h1>🚀 Performance Comparison Report</h1>

        <div class="summary">
            <h2>📊 Summary</h2>
            <p><strong>Generated:</strong> ${comparison.timestamp}</p>
            <p><strong>Before File:</strong> ${comparison.beforeFile}</p>
            <p><strong>After File:</strong> ${comparison.afterFile}</p>
            <p><strong>Overall Result:</strong> <span class="${comparison.summary.overallImprovement}">${comparison.summary.overallImprovement.toUpperCase()}</span></p>
            <p><strong>Score Change:</strong> <span class="${comparison.summary.scoreImprovement >= 0 ? 'improved' : 'regressed'}">${comparison.summary.scoreImprovement > 0 ? '+' : ''}${comparison.summary.scoreImprovement}</span></p>
        </div>

        <h2>📈 Metrics Comparison</h2>
        <table>
            <thead>
                <tr>
                    <th>Metric</th>
                    <th>Before</th>
                    <th>After</th>
                    <th>Change</th>
                    <th>Status</th>
                </tr>
            </thead>
            <tbody>
                ${Object.entries(comparison.metrics).map(([metric, data]) => `
                    <tr>
                        <td class="metric">${metric}</td>
                        <td>${this.formatValue(data.before)}</td>
                        <td>${this.formatValue(data.after)}</td>
                        <td>${data.changePercent > 0 ? '+' : ''}${data.changePercent.toFixed(1)}%</td>
                        <td class="${data.improvement ? 'status-improved' : 'status-regressed'}">
                            ${data.improvement ? '✅ Improved' : '❌ Regressed'}
                        </td>
                    </tr>
                `).join('')}
            </tbody>
        </table>

        ${comparison.summary.significantImprovements.length > 0 ? `
        <h2>✅ Significant Improvements</h2>
        <ul>
            ${comparison.summary.significantImprovements.map(imp => `
                <li><strong>${imp.metric}:</strong> ${Math.abs(imp.changePercent).toFixed(1)}% improvement (${this.formatValue(imp.before)} → ${this.formatValue(imp.after)})</li>
            `).join('')}
        </ul>
        ` : ''}

        ${comparison.summary.regressions.length > 0 ? `
        <h2>❌ Regressions</h2>
        <ul>
            ${comparison.summary.regressions.map(reg => `
                <li><strong>${reg.metric}:</strong> ${Math.abs(reg.changePercent).toFixed(1)}% regression (${this.formatValue(reg.before)} → ${this.formatValue(reg.after)})</li>
            `).join('')}
        </ul>
        ` : ''}

        ${comparison.recommendations.length > 0 ? `
        <h2>💡 Recommendations</h2>
        ${comparison.recommendations.map(rec => `
            <div class="recommendation ${rec.type}">
                <h3>${rec.type === 'success' ? '✅' : rec.type === 'warning' ? '⚠️' : '❌'} ${rec.title}</h3>
                <p>${rec.message}</p>
                ${rec.actions ? `
                    <ul>
                        ${rec.actions.map(action => `<li>${action}</li>`).join('')}
                    </ul>
                ` : ''}
            </div>
        `).join('')}
        ` : ''}
    </div>
</body>
</html>`;

    fs.writeFileSync(outputPath, html);
    return outputPath;
  }

  static formatValue(value) {
    if (typeof value === 'number') {
      if (value > 1000) {
        return value.toFixed(1);
      } else if (value > 10) {
        return value.toFixed(2);
      } else {
        return value.toFixed(3);
      }
    }
    return String(value);
  }
}

// 命令行接口
function main() {
  const args = process.argv.slice(2);

  if (args.length < 2) {
    console.log('Usage: node compare-results.js <before-file> <after-file> [output-file]');
    console.log('');
    console.log('Example:');
    console.log('  node compare-results.js before-optimization.json after-optimization.json comparison.json');
    console.log('  node compare-results.js before.json after.json comparison.html --html');
    process.exit(1);
  }

  const [beforeFile, afterFile, outputFile] = args;
  const isHTML = outputFile && outputFile.endsWith('.html');

  try {
    const comparator = new ResultComparator();
    const comparison = comparator.compare(beforeFile, afterFile, outputFile && !isHTML ? outputFile : null);

    if (isHTML) {
      const htmlPath = HTMLReportGenerator.generateHTMLReport(comparison, outputFile);
      console.log(`\n🌐 HTML report saved to: ${htmlPath}`);
    }

    // 设置退出码
    if (comparison.summary.overallImprovement === 'regressed') {
      console.log('\n❌ Performance regression detected');
      process.exit(1);
    } else if (comparison.summary.overallImprovement === 'improved') {
      console.log('\n✅ Performance improved');
      process.exit(0);
    } else {
      console.log('\n⚖️ Performance neutral');
      process.exit(0);
    }

  } catch (error) {
    console.error('❌ Comparison failed:', error.message);
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  ResultComparator,
  HTMLReportGenerator
};