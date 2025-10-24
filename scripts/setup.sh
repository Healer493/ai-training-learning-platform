#!/bin/bash

# AI Training Platform Setup Script
# This script helps set up the development environment

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}[INFO]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

print_step() {
    echo -e "${BLUE}[STEP]${NC} $1"
}

# Function to check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Function to detect OS
detect_os() {
    if [[ "$OSTYPE" == "linux-gnu"* ]]; then
        echo "linux"
    elif [[ "$OSTYPE" == "darwin"* ]]; then
        echo "macos"
    elif [[ "$OSTYPE" == "msys" ]] || [[ "$OSTYPE" == "cygwin" ]]; then
        echo "windows"
    else
        echo "unknown"
    fi
}

# Function to install Node.js
install_nodejs() {
    print_step "Installing Node.js..."

    OS=$(detect_os)

    if command_exists node; then
        NODE_VERSION=$(node --version)
        print_status "Node.js is already installed: $NODE_VERSION"

        # Check if version is 18 or higher
        MAJOR_VERSION=$(echo $NODE_VERSION | cut -d'.' -f1 | sed 's/v//')
        if [ "$MAJOR_VERSION" -lt 18 ]; then
            print_warning "Node.js version $NODE_VERSION is detected. Please upgrade to Node.js 18 or higher."
            return 1
        fi
        return 0
    fi

    case $OS in
        "linux")
            if command_exists curl; then
                print_status "Installing Node.js using NodeSource..."
                curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
                sudo apt-get install -y nodejs
            else
                print_error "curl is required to install Node.js"
                return 1
            fi
            ;;
        "macos")
            if command_exists brew; then
                print_status "Installing Node.js using Homebrew..."
                brew install node@18
            else
                print_warning "Homebrew not found. Please install Node.js manually from https://nodejs.org/"
                return 1
            fi
            ;;
        "windows")
            print_warning "Please install Node.js manually from https://nodejs.org/"
            return 1
            ;;
        *)
            print_error "Unsupported operating system"
            return 1
            ;;
    esac
}

# Function to install Docker
install_docker() {
    print_step "Installing Docker..."

    if command_exists docker; then
        DOCKER_VERSION=$(docker --version)
        print_status "Docker is already installed: $DOCKER_VERSION"
        return 0
    fi

    OS=$(detect_os)

    case $OS in
        "linux")
            print_status "Installing Docker..."
            curl -fsSL https://get.docker.com -o get-docker.sh
            sudo sh get-docker.sh
            sudo usermod -aG docker $USER
            rm get-docker.sh

            # Install Docker Compose
            print_status "Installing Docker Compose..."
            sudo curl -L "https://github.com/docker/compose/releases/latest/download/docker-compose-$(uname -s)-$(uname -m)" -o /usr/local/bin/docker-compose
            sudo chmod +x /usr/local/bin/docker-compose
            ;;
        "macos")
            if command_exists brew; then
                print_status "Installing Docker using Homebrew..."
                brew install --cask docker
            else
                print_warning "Please install Docker Desktop for Mac from https://www.docker.com/products/docker-desktop"
                return 1
            fi
            ;;
        "windows")
            print_warning "Please install Docker Desktop for Windows from https://www.docker.com/products/docker-desktop"
            return 1
            ;;
        *)
            print_error "Unsupported operating system"
            return 1
            ;;
    esac
}

# Function to setup environment file
setup_environment() {
    print_step "Setting up environment file..."

    if [ -f ".env" ]; then
        print_warning ".env file already exists"
        read -p "Do you want to overwrite it? (y/N): " -n 1 -r
        echo
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            return 0
        fi
    fi

    if [ -f ".env.example" ]; then
        cp .env.example .env
        print_status "Created .env file from template"
        print_warning "Please edit .env file with your configuration"
    else
        print_error ".env.example file not found"
        return 1
    fi
}

# Function to install dependencies
install_dependencies() {
    print_step "Installing project dependencies..."

    # Install root dependencies
    if [ -f "package.json" ]; then
        print_status "Installing root dependencies..."
        npm install
    fi

    # Install frontend dependencies
    if [ -d "frontend" ] && [ -f "frontend/package.json" ]; then
        print_status "Installing frontend dependencies..."
        cd frontend
        npm install
        cd ..
    fi

    # Install backend dependencies
    if [ -d "backend" ] && [ -f "backend/package.json" ]; then
        print_status "Installing backend dependencies..."
        cd backend
        npm install
        cd ..
    fi
}

# Function to setup database
setup_database() {
    print_step "Setting up database..."

    if command_exists docker-compose; then
        print_status "Starting database containers..."
        docker-compose -f docker-compose.dev.yml up -d postgres redis

        print_status "Waiting for database to be ready..."
        sleep 10

        print_status "Running database migrations..."
        cd backend
        npx prisma migrate dev --name init
        npx prisma generate
        cd ..

        print_status "Seeding database..."
        cd backend
        npx prisma db seed
        cd ..

        print_status "Database setup completed"
    else
        print_error "Docker Compose is not installed"
        return 1
    fi
}

# Function to create git repository
setup_git() {
    print_step "Setting up Git repository..."

    if [ ! -d ".git" ]; then
        print_status "Initializing Git repository..."
        git init

        # Create .gitignore if it doesn't exist
        if [ ! -f ".gitignore" ]; then
            print_status "Creating .gitignore file..."
            cat > .gitignore << EOF
# Dependencies
node_modules/
npm-debug.log*
yarn-debug.log*
yarn-error.log*

# Environment variables
.env
.env.local
.env.development.local
.env.test.local
.env.production.local

# Build outputs
.next/
dist/
build/

# Logs
logs/
*.log

# Database
*.db
*.sqlite
*.sqlite3

# OS
.DS_Store
Thumbs.db

# IDE
.vscode/
.idea/

# Docker
.dockerignore
EOF
        fi

        print_status "Git repository initialized"
        print_warning "Don't forget to add a remote repository:"
        print_status "  git remote add origin <your-repository-url>"
        print_status "  git add ."
        print_status "  git commit -m \"Initial commit\""
        print_status "  git push -u origin main"
    else
        print_status "Git repository already exists"
    fi
}

# Function to run initial setup
run_setup() {
    print_status "Starting AI Training Platform setup..."

    # Check and install Node.js
    if ! install_nodejs; then
        print_error "Node.js setup failed"
        exit 1
    fi

    # Check and install Docker
    if ! install_docker; then
        print_error "Docker setup failed"
        exit 1
    fi

    # Setup environment file
    setup_environment

    # Install dependencies
    install_dependencies

    # Setup database
    setup_database

    # Setup git repository
    setup_git

    print_status "Setup completed successfully!"
    print_status ""
    print_status "Next steps:"
    print_status "1. Edit .env file with your configuration"
    print_status "2. Start development servers:"
    print_status "   npm run dev"
    print_status "   or"
    print_status "   npm run docker:dev"
    print_status ""
    print_status "Application will be available at:"
    print_status "  Frontend: http://localhost:3000"
    print_status "  Backend: http://localhost:5000"
    print_status ""
    print_status "Default login credentials:"
    print_status "  Admin: admin@example.com / admin123"
    print_status "  Instructor: instructor@example.com / instructor123"
    print_status "  Student: student@example.com / student123"
}

# Function to show help
show_help() {
    echo "AI Training Platform Setup Script"
    echo ""
    echo "Usage: $0 [OPTION]"
    echo ""
    echo "Options:"
    echo "  --nodejs       Install Node.js only"
    echo "  --docker       Install Docker only"
    echo "  --deps         Install dependencies only"
    echo "  --env          Setup environment file only"
    echo "  --db           Setup database only"
    echo "  --git          Setup Git repository only"
    echo "  --help, -h     Show this help message"
    echo ""
    echo "If no option is provided, the script will run the complete setup."
}

# Main script
case "${1:-}" in
    --nodejs)
        install_nodejs
        ;;
    --docker)
        install_docker
        ;;
    --deps)
        install_dependencies
        ;;
    --env)
        setup_environment
        ;;
    --db)
        setup_database
        ;;
    --git)
        setup_git
        ;;
    --help|-h)
        show_help
        ;;
    "")
        run_setup
        ;;
    *)
        print_error "Unknown option: $1"
        show_help
        exit 1
        ;;
esac