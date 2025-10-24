#!/bin/bash

# AI培训学习平台性能基准测试脚本
# 用于自动化性能测试流程

set -e  # 遇到错误立即退出

# 配置
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
RESULTS_DIR="$PROJECT_ROOT/performance-results"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 日志函数
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

log_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

log_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

log_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# 检查依赖
check_dependencies() {
    log_info "Checking dependencies..."

    # 检查Node.js
    if ! command -v node &> /dev/null; then
        log_error "Node.js is not installed"
        exit 1
    fi

    # 检查npm
    if ! command -v npm &> /dev/null; then
        log_error "npm is not installed"
        exit 1
    fi

    # 检查curl（用于健康检查）
    if ! command -v curl &> /dev/null; then
        log_warning "curl is not installed, health check will be skipped"
    fi

    log_success "Dependencies check passed"
}

# 创建结果目录
setup_results_dir() {
    mkdir -p "$RESULTS_DIR"
    log_info "Results directory created: $RESULTS_DIR"
}

# 检查服务状态
check_service_health() {
    local url="$1"
    local max_attempts=30
    local attempt=1

    log_info "Checking service health at: $url"

    while [ $attempt -le $max_attempts ]; do
        if curl -f -s "$url" > /dev/null 2>&1; then
            log_success "Service is healthy"
            return 0
        fi

        log_warning "Health check attempt $attempt/$max_attempts failed"
        sleep 2
        ((attempt++))
    done

    log_error "Service health check failed after $max_attempts attempts"
    return 1
}

# 启动服务（如果需要）
start_services() {
    log_info "Starting services..."

    # 检查后端服务是否运行
    if ! curl -f -s "http://localhost:3001/health" > /dev/null 2>&1; then
        log_info "Backend service not running, starting..."
        cd "$PROJECT_ROOT/backend"

        # 检查是否安装了依赖
        if [ ! -d "node_modules" ]; then
            log_info "Installing backend dependencies..."
            npm install
        fi

        # 启动后端服务（后台运行）
        npm run dev > "$RESULTS_DIR/backend.log" 2>&1 &
        BACKEND_PID=$!
        echo $BACKEND_PID > "$RESULTS_DIR/backend.pid"

        # 等待服务启动
        sleep 10

        if ! check_service_health "http://localhost:3001/health"; then
            log_error "Failed to start backend service"
            exit 1
        fi
    else
        log_info "Backend service is already running"
    fi
}

# 停止服务
stop_services() {
    log_info "Stopping services..."

    # 停止后端服务
    if [ -f "$RESULTS_DIR/backend.pid" ]; then
        BACKEND_PID=$(cat "$RESULTS_DIR/backend.pid")
        if kill -0 $BACKEND_PID 2>/dev/null; then
            log_info "Stopping backend service (PID: $BACKEND_PID)"
            kill $BACKEND_PID
            sleep 5
        fi
        rm -f "$RESULTS_DIR/backend.pid"
    fi
}

# 运行性能基准测试
run_benchmark() {
    local test_name="$1"
    local description="$2"
    local output_file="$RESULTS_DIR/${test_name}_${TIMESTAMP}.json"

    log_info "Running benchmark: $description"
    log_info "Output file: $output_file"

    # 设置环境变量
    export TEST_BASE_URL="http://localhost:3001"
    export API_BASE_URL="http://localhost:3001/api"
    export OUTPUT_FILE="$output_file"
    export CONCURRENCY="${CONCURRENCY:-10}"
    export DURATION="${DURATION:-60}"

    # 运行基准测试
    cd "$SCRIPT_DIR"
    node performance-benchmark.js

    if [ $? -eq 0 ]; then
        log_success "Benchmark completed successfully: $description"

        # 显示简要结果
        if [ -f "$output_file" ]; then
            echo ""
            log_info "Quick results for $description:"
            node -e "
                const results = JSON.parse(require('fs').readFileSync('$output_file', 'utf8'));
                console.log('  Score:', results.analysis.score + '/100 (' + results.analysis.overall + ')');
                console.log('  Throughput:', results.results.throughput.rps + ' req/s');
                console.log('  Avg Response Time:', results.results.responseTime.avg.toFixed(2) + 'ms');
                console.log('  Success Rate:', results.results.requests.successRate.toFixed(2) + '%');
            "
        fi

        return 0
    else
        log_error "Benchmark failed: $description"
        return 1
    fi
}

# 比较测试结果
compare_results() {
    local before_file="$1"
    local after_file="$2"
    local comparison_name="$3"

    if [ ! -f "$before_file" ] || [ ! -f "$after_file" ]; then
        log_error "Result files not found for comparison"
        return 1
    fi

    local comparison_file="$RESULTS_DIR/comparison_${comparison_name}_${TIMESTAMP}.json"
    local html_file="$RESULTS_DIR/comparison_${comparison_name}_${TIMESTAMP}.html"

    log_info "Comparing results..."

    # 生成JSON比较报告
    cd "$SCRIPT_DIR"
    node compare-results.js "$before_file" "$after_file" "$comparison_file"

    # 生成HTML比较报告
    node -e "
        const ResultComparator = require('./compare-results.js');
        const comparison = JSON.parse(require('fs').readFileSync('$comparison_file', 'utf8'));
        const HTMLReportGenerator = require('./compare-results.js').HTMLReportGenerator;
        HTMLReportGenerator.generateHTMLReport(comparison, '$html_file');
    "

    log_success "Comparison report generated:"
    log_info "  JSON: $comparison_file"
    log_info "  HTML: $html_file"
}

# 生成汇总报告
generate_summary_report() {
    log_info "Generating summary report..."

    local summary_file="$RESULTS_DIR/summary_${TIMESTAMP}.md"

    cat > "$summary_file" << EOF
# Performance Benchmark Summary

**Generated:** $(date)
**Test Environment:** Local Development

## Test Results

EOF

    # 添加各个测试的结果摘要
    find "$RESULTS_DIR" -name "*_${TIMESTAMP}.json" -not -name "comparison_*" | sort | while read -r file; do
        local test_name=$(basename "$file" ".json" | sed "s/_${TIMESTAMP}$//")
        echo "" >> "$summary_file"
        echo "### $test_name" >> "$summary_file"
        echo "" >> "$summary_file"

        node -e "
            const results = JSON.parse(require('fs').readFileSync('$file', 'utf8'));
            console.log('- **Score:**', results.analysis.score + '/100 (' + results.analysis.overall + ')');
            console.log('- **Throughput:**', results.results.throughput.rps + ' req/s');
            console.log('- **Avg Response Time:**', results.results.responseTime.avg.toFixed(2) + 'ms');
            console.log('- **P95 Response Time:**', results.results.responseTime.p95.toFixed(2) + 'ms');
            console.log('- **Success Rate:**', results.results.requests.successRate.toFixed(2) + '%');
            console.log('- **Total Requests:**', results.results.requests.total);
        " >> "$summary_file"
    done

    # 添加比较结果
    find "$RESULTS_DIR" -name "comparison_*_${TIMESTAMP}.json" | sort | while read -r file; do
        local comparison_name=$(basename "$file" ".json" | sed "s/comparison_//" | sed "s/_${TIMESTAMP}$//")
        echo "" >> "$summary_file"
        echo "### Comparison: $comparison_name" >> "$summary_file"
        echo "" >> "$summary_file"

        node -e "
            const comparison = JSON.parse(require('fs').readFileSync('$file', 'utf8'));
            console.log('- **Overall Result:**', comparison.summary.overallImprovement);
            console.log('- **Score Change:**', (comparison.summary.scoreImprovement > 0 ? '+' : '') + comparison.summary.scoreImprovement);
            console.log('- **Significant Improvements:**', comparison.summary.significantImprovements.length);
            console.log('- **Regressions:**', comparison.summary.regressions.length);
        " >> "$summary_file"
    done

    log_success "Summary report generated: $summary_file"
}

# 清理函数
cleanup() {
    log_info "Cleaning up..."
    stop_services
    log_success "Cleanup completed"
}

# 设置信号处理
trap cleanup EXIT INT TERM

# 主函数
main() {
    local command="${1:-run}"

    case "$command" in
        "setup")
            check_dependencies
            setup_results_dir
            ;;

        "start")
            check_dependencies
            setup_results_dir
            start_services
            ;;

        "stop")
            stop_services
            ;;

        "run")
            check_dependencies
            setup_results_dir
            start_services

            # 运行基准测试
            local baseline_file="$RESULTS_DIR/baseline_${TIMESTAMP}.json"
            run_benchmark "baseline" "Current Performance (Baseline)" "$baseline_file"

            # 生成报告
            generate_summary_report

            log_success "All benchmarks completed successfully!"
            ;;

        "compare")
            local before_file="$2"
            local after_file="$3"
            local comparison_name="$4"

            if [ -z "$before_file" ] || [ -z "$after_file" ]; then
                log_error "Usage: $0 compare <before-file> <after-file> [comparison-name]"
                exit 1
            fi

            check_dependencies
            setup_results_dir
            compare_results "$before_file" "$after_file" "${comparison_name:-comparison}"
            ;;

        "report")
            local results_dir="${2:-$RESULTS_DIR}"
            check_dependencies
            generate_summary_report
            ;;

        *)
            echo "Usage: $0 {setup|start|stop|run|compare <before> <after> [name]|report [dir]}"
            echo ""
            echo "Commands:"
            echo "  setup   - Check dependencies and create directories"
            echo "  start   - Start services"
            echo "  stop    - Stop services"
            echo "  run     - Run full benchmark suite"
            echo "  compare - Compare two benchmark results"
            echo "  report  - Generate summary report"
            echo ""
            echo "Examples:"
            echo "  $0 run                    # Run all benchmarks"
            echo "  $0 compare before.json after.json optimization"
            echo "  CONCURRENCY=20 DURATION=120 $0 run"
            exit 1
            ;;
    esac
}

# 执行主函数
main "$@"