#!/bin/bash

# GetHelp - Complete Automated Setup
# This script installs everything and sets up the entire backend

set -e

echo "╔════════════════════════════════════════════════════════════╗"
echo "║         GetHelp Backend - Automated Setup                  ║"
echo "║         This will install everything you need!             ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}📋 Step 1/7: Checking Homebrew...${NC}"
if ! command -v brew &> /dev/null; then
    echo "   Installing Homebrew (this may take 3-5 minutes)..."
    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
    
    # Add Homebrew to PATH
    if [[ -f "/opt/homebrew/bin/brew" ]]; then
        echo 'eval "$(/opt/homebrew/bin/brew shellenv)"' >> ~/.zprofile
        eval "$(/opt/homebrew/bin/brew shellenv)"
    fi
    echo -e "${GREEN}✅ Homebrew installed${NC}"
else
    echo -e "${GREEN}✅ Homebrew already installed${NC}"
fi

echo ""
echo -e "${BLUE}📋 Step 2/7: Installing Node.js...${NC}"
if ! command -v node &> /dev/null; then
    brew install node
    echo -e "${GREEN}✅ Node.js installed${NC}"
else
    echo -e "${GREEN}✅ Node.js already installed ($(node --version))${NC}"
fi

echo ""
echo -e "${BLUE}📋 Step 3/7: Installing PostgreSQL...${NC}"
if ! command -v psql &> /dev/null; then
    brew install postgresql@15
    echo -e "${GREEN}✅ PostgreSQL installed${NC}"
else
    echo -e "${GREEN}✅ PostgreSQL already installed${NC}"
fi

echo ""
echo -e "${BLUE}📋 Step 4/7: Installing Redis...${NC}"
if ! command -v redis-cli &> /dev/null; then
    brew install redis
    echo -e "${GREEN}✅ Redis installed${NC}"
else
    echo -e "${GREEN}✅ Redis already installed${NC}"
fi

echo ""
echo -e "${BLUE}📋 Step 5/7: Starting services...${NC}"
brew services start postgresql@15 2>/dev/null || true
brew services start redis 2>/dev/null || true
sleep 3
echo -e "${GREEN}✅ Services started${NC}"

echo ""
echo -e "${BLUE}📋 Step 6/7: Setting up database...${NC}"
if ! psql -lqt | cut -d \| -f 1 | grep -qw gethelp; then
    createdb gethelp
    echo -e "${GREEN}✅ Database created${NC}"
else
    echo -e "${GREEN}✅ Database already exists${NC}"
fi

echo ""
echo -e "${BLUE}📋 Step 7/7: Setting up backend...${NC}"

# Install dependencies
if [ ! -d "node_modules" ]; then
    echo "   Installing dependencies (this may take 2-3 minutes)..."
    npm install
fi

# Setup .env
if [ ! -f ".env" ]; then
    cp .env.example .env
    USERNAME=$(whoami)
    if [[ "$OSTYPE" == "darwin"* ]]; then
        sed -i '' "s|DATABASE_URL=postgresql://user:password@localhost:5432/gethelp|DATABASE_URL=postgresql://$USERNAME@localhost:5432/gethelp|g" .env
    fi
fi

# Prisma setup
npx prisma generate
npx prisma migrate dev --name init --skip-generate 2>/dev/null || true

# Seed database
npm run prisma:seed

echo ""
echo "╔════════════════════════════════════════════════════════════╗"
echo "║                  🎉 SETUP COMPLETE! 🎉                     ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""
echo -e "${GREEN}✅ All dependencies installed${NC}"
echo -e "${GREEN}✅ Database created and configured${NC}"
echo -e "${GREEN}✅ Sample data loaded${NC}"
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo -e "${YELLOW}📝 Admin Login:${NC}"
echo "   Email: admin@demo.com"
echo "   Password: admin123"
echo ""
echo -e "${YELLOW}🔗 URLs:${NC}"
echo "   API: http://localhost:3000"
echo "   Health: http://localhost:3000/health"
echo "   Database GUI: http://localhost:5555 (run: npm run prisma:studio)"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo -e "${BLUE}🚀 Starting server...${NC}"
echo ""

npm run dev
