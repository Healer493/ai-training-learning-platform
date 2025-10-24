#!/bin/bash

# AI Training Platform Deployment Script
# This script handles the deployment of the AI Training Platform

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
PROJECT_NAME="ai-training-platform"
BACKUP_DIR="/opt/backups"
LOG_FILE="/var/log/${PROJECT_NAME}-deploy.log"

# Function to print colored output
print_status() {
    echo -e "${GREEN}[INFO]${NC} $1" | tee -a "$LOG_FILE"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1" | tee -a "$LOG_FILE"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1" | tee -a "$LOG_FILE"
}

# Function to check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Function to create backup
create_backup() {
    print_status "Creating backup..."

    # Create backup directory if it doesn't exist
    sudo mkdir -p "$BACKUP_DIR"

    # Backup database
    if docker ps | grep -q "${PROJECT_NAME}-db"; then
        print_status "Backing up database..."
        docker exec ${PROJECT_NAME}-db pg_dump -U postgres ai_training_platform > "${BACKUP_DIR}/db_backup_$(date +%Y%m%d_%H%M%S).sql"
        print_status "Database backup completed"
    fi

    # Backup application files
    if [ -d "/opt/${PROJECT_NAME}" ]; then
        print_status "Backing up application files..."
        sudo tar -czf "${BACKUP_DIR}/app_backup_$(date +%Y%m%d_%H%M%S).tar.gz" -C "/opt" "${PROJECT_NAME}"
        print_status "Application backup completed"
    fi
}

# Function to check prerequisites
check_prerequisites() {
    print_status "Checking prerequisites..."

    # Check if Docker is installed
    if ! command_exists docker; then
        print_error "Docker is not installed. Please install Docker first."
        exit 1
    fi

    # Check if Docker Compose is installed
    if ! command_exists docker-compose; then
        print_error "Docker Compose is not installed. Please install Docker Compose first."
        exit 1
    fi

    # Check if .env file exists
    if [ ! -f ".env" ]; then
        print_warning ".env file not found. Creating from template..."
        if [ -f ".env.example" ]; then
            cp .env.example .env
            print_warning "Please edit .env file with your configuration before proceeding."
            exit 1
        else
            print_error ".env.example file not found. Please create .env file manually."
            exit 1
        fi
    fi

    print_status "Prerequisites check completed"
}

# Function to build and deploy
deploy_application() {
    print_status "Building and deploying application..."

    # Stop existing containers
    print_status "Stopping existing containers..."
    docker-compose down

    # Pull latest changes (if in git repository)
    if [ -d ".git" ]; then
        print_status "Pulling latest changes..."
        git pull origin main
    fi

    # Build new images
    print_status "Building Docker images..."
    docker-compose build --no-cache

    # Start services
    print_status "Starting services..."
    docker-compose up -d

    # Wait for services to be ready
    print_status "Waiting for services to be ready..."
    sleep 30

    # Run database migrations
    print_status "Running database migrations..."
    docker-compose exec backend npm run db:migrate

    # Seed database if needed
    if [ "$1" = "--seed" ]; then
        print_status "Seeding database..."
        docker-compose exec backend npm run db:seed
    fi

    print_status "Deployment completed successfully"
}

# Function to health check
health_check() {
    print_status "Performing health check..."

    # Check backend health
    for i in {1..10}; do
        if curl -f http://localhost:5000/health >/dev/null 2>&1; then
            print_status "Backend health check passed"
            break
        else
            if [ $i -eq 10 ]; then
                print_error "Backend health check failed"
                exit 1
            fi
            print_warning "Backend not ready, waiting... ($i/10)"
            sleep 10
        fi
    done

    # Check frontend health
    for i in {1..10}; do
        if curl -f http://localhost:3000 >/dev/null 2>&1; then
            print_status "Frontend health check passed"
            break
        else
            if [ $i -eq 10 ]; then
                print_error "Frontend health check failed"
                exit 1
            fi
            print_warning "Frontend not ready, waiting... ($i/10)"
            sleep 10
        fi
    done

    print_status "All health checks passed"
}

# Function to show logs
show_logs() {
    print_status "Showing recent logs..."
    docker-compose logs --tail=50
}

# Function to cleanup old containers and images
cleanup() {
    print_status "Cleaning up old Docker resources..."

    # Remove stopped containers
    docker container prune -f

    # Remove unused images
    docker image prune -f

    # Remove unused volumes (be careful with this)
    # docker volume prune -f

    print_status "Cleanup completed"
}

# Main deployment function
main() {
    print_status "Starting deployment of AI Training Platform..."
    print_status "Deployment started at $(date)"

    # Check prerequisites
    check_prerequisites

    # Create backup
    create_backup

    # Deploy application
    deploy_application "$@"

    # Health check
    health_check

    # Cleanup
    cleanup

    # Show logs
    show_logs

    print_status "Deployment completed successfully at $(date)"
    print_status "Application is now running at:"
    print_status "  Frontend: http://localhost:3000"
    print_status "  Backend: http://localhost:5000"
    print_status "  API: http://localhost:5000/api"
}

# Handle script arguments
case "${1:-}" in
    --seed)
        main --seed
        ;;
    --backup-only)
        create_backup
        ;;
    --health-check)
        health_check
        ;;
    --logs)
        show_logs
        ;;
    --cleanup)
        cleanup
        ;;
    --help|-h)
        echo "Usage: $0 [OPTION]"
        echo "Options:"
        echo "  --seed         Seed database after deployment"
        echo "  --backup-only  Create backup only"
        echo "  --health-check Perform health check only"
        echo "  --logs         Show recent logs"
        echo "  --cleanup      Cleanup Docker resources"
        echo "  --help, -h     Show this help message"
        exit 0
        ;;
    "")
        main
        ;;
    *)
        print_error "Unknown option: $1"
        echo "Use --help for available options"
        exit 1
        ;;
esac