# 🚀 Quick Start (No Docker)

Get the GetHelp backend running locally in minutes!

## One-Command Setup

```bash
cd backend
./setup.sh
```

This script will:
- ✅ Check prerequisites (Node.js, PostgreSQL, Redis)
- ✅ Start PostgreSQL and Redis if needed
- ✅ Create database
- ✅ Install dependencies
- ✅ Setup environment variables
- ✅ Run migrations
- ✅ Seed sample data
- ✅ Start the server

## Manual Setup

If you prefer to run commands manually:

### 1. Install Prerequisites

**macOS:**
```bash
# Install Homebrew if you don't have it
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Install PostgreSQL
brew install postgresql@15
brew services start postgresql@15

# Install Redis
brew install redis
brew services start redis

# Node.js (if not installed)
brew install node
```

### 2. Setup Database

```bash
# Create database
createdb gethelp

# Navigate to backend
cd backend

# Install dependencies
npm install

# Copy environment file
cp .env.example .env

# Edit .env and update DATABASE_URL with your username
# DATABASE_URL=postgresql://YOUR_USERNAME@localhost:5432/gethelp
```

### 3. Run Migrations & Seed

```bash
# Generate Prisma client
npx prisma generate

# Run migrations
npx prisma migrate dev

# Seed database with sample data
npm run prisma:seed
```

### 4. Start Server

```bash
npm run dev
```

## 🎯 Test the API

```bash
# Health check
curl http://localhost:3000/health

# Login
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.com","password":"admin123"}'
```

## 📊 View Database

```bash
# Open Prisma Studio (database GUI)
npm run prisma:studio
```

Opens at http://localhost:5555

## 🛠️ Common Commands

```bash
# Development
npm run dev              # Start with hot reload
npm run build            # Build for production
npm start                # Run production build

# Database
npm run prisma:studio    # Open database GUI
npm run prisma:seed      # Seed sample data
npx prisma migrate dev   # Create new migration

# Code Quality
npm run lint             # Check code
npm run format           # Format code
npm test                 # Run tests
```

## 📝 Sample Data

After seeding, you'll have:

- **Tenant:** Demo Company
- **Admin:** admin@demo.com / admin123
- **Categories:** Home Services, Beauty & Wellness
- **Services:** Plumbing, Electrical, AC Repair, Salon
- **Sample Customer:** John Doe
- **Sample Technician:** Rajesh Kumar

## 🔧 Troubleshooting

### Port 3000 already in use
```bash
# Change port in .env
PORT=3001
```

### PostgreSQL connection error
```bash
# Start PostgreSQL
brew services start postgresql@15

# Check if running
pg_isready
```

### Redis connection error
```bash
# Start Redis
brew services start redis

# Test connection
redis-cli ping
```

### Reset database
```bash
npx prisma migrate reset
npm run prisma:seed
```

## 📚 Next Steps

1. Explore the API with [Postman](https://www.postman.com/) or curl
2. View database with Prisma Studio
3. Read [LOCAL_SETUP.md](../LOCAL_SETUP.md) for detailed guide
4. Check [README.md](README.md) for API documentation

---

**Need help?** Check the full documentation in [LOCAL_SETUP.md](../LOCAL_SETUP.md)
