# GetHelp - Local Development Setup (Without Docker)

## Prerequisites

Install these on your system:

1. **Node.js** (v18 or higher)
   ```bash
   # Check version
   node --version
   npm --version
   ```

2. **PostgreSQL** (v14 or higher)
   ```bash
   # macOS (using Homebrew)
   brew install postgresql@15
   brew services start postgresql@15
   
   # Verify
   psql --version
   ```

3. **Redis** (v6 or higher)
   ```bash
   # macOS (using Homebrew)
   brew install redis
   brew services start redis
   
   # Verify
   redis-cli ping
   # Should return: PONG
   ```

---

## 🚀 Quick Start

### Step 1: Set Up PostgreSQL Database

```bash
# Create database
createdb gethelp

# Or using psql
psql postgres
CREATE DATABASE gethelp;
\q
```

### Step 2: Set Up Backend

```bash
# Navigate to backend directory
cd backend

# Install dependencies
npm install

# Copy environment file
cp .env.example .env
```

### Step 3: Configure Environment Variables

Edit `backend/.env`:

```env
# Application
NODE_ENV=development
PORT=3000
API_VERSION=v1

# Database - Update with your PostgreSQL credentials
DATABASE_URL=postgresql://YOUR_USERNAME@localhost:5432/gethelp?schema=public

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0

# JWT
JWT_SECRET=your-super-secret-jwt-key-change-this
JWT_EXPIRES_IN=7d
JWT_REFRESH_SECRET=your-refresh-token-secret
JWT_REFRESH_EXPIRES_IN=30d

# API Keys
API_KEY_SECRET=your-api-key-secret-for-bot

# AWS (Optional for local dev - can leave as is)
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_S3_BUCKET=gethelp-uploads-local
AWS_SQS_QUEUE_URL=

# Payment Gateway - Razorpay (Get test keys from razorpay.com)
RAZORPAY_KEY_ID=rzp_test_xxxxxxxxxx
RAZORPAY_KEY_SECRET=your-razorpay-secret
RAZORPAY_WEBHOOK_SECRET=your-razorpay-webhook-secret

# OTP Configuration
OTP_LENGTH=6
OTP_EXPIRY_MINUTES=10

# Webhook Configuration
WEBHOOK_RETRY_ATTEMPTS=3
WEBHOOK_TIMEOUT_MS=5000

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# CORS
CORS_ORIGIN=http://localhost:3001,http://localhost:3002

# Logging
LOG_LEVEL=info

# Multi-tenant
DEFAULT_TENANT_ID=default

# Technician Matching
MAX_TECHNICIAN_DISTANCE_KM=10
TECHNICIAN_ASSIGNMENT_TIMEOUT_MINUTES=5
```

**Important:** Replace `YOUR_USERNAME` with your PostgreSQL username (usually your system username on macOS).

### Step 4: Run Database Migrations

```bash
# Generate Prisma client
npx prisma generate

# Run migrations to create tables
npx prisma migrate dev --name init

# (Optional) Open Prisma Studio to view database
npx prisma studio
# Opens at http://localhost:5555
```

### Step 5: Start Backend Server

```bash
# Development mode (with hot reload)
npm run dev

# The API will be available at:
# http://localhost:3000
```

You should see:
```
🚀 Server is running on port 3000
📝 Environment: development
🔗 API Base URL: http://localhost:3000/api/v1
```

---

## 🧪 Testing the API

### 1. Health Check

```bash
curl http://localhost:3000/health
```

Expected response:
```json
{
  "success": true,
  "message": "GetHelp API is running",
  "timestamp": "2024-01-15T10:30:00.000Z",
  "version": "v1"
}
```

### 2. Create a Test Tenant (Using Prisma Studio)

1. Open Prisma Studio: `npx prisma studio`
2. Go to `Tenant` model
3. Click "Add record"
4. Fill in:
   - `name`: "Test Company"
   - `slug`: "test"
   - `isActive`: true
   - `taxPercentage`: 18
   - `currency`: "INR"
5. Save

### 3. Create an Admin User

Using Prisma Studio:
1. Go to `User` model
2. Add record:
   - `tenantId`: (select the tenant you just created)
   - `email`: "admin@test.com"
   - `passwordHash`: (you'll need to hash a password - see below)
   - `firstName`: "Admin"
   - `lastName`: "User"
   - `role`: "ADMIN"
   - `isActive`: true

**To generate password hash:**
```bash
# In backend directory, create a quick script
node -e "const bcrypt = require('bcryptjs'); bcrypt.hash('password123', 10).then(console.log)"
```

Copy the hash and paste it as `passwordHash`.

### 4. Test Login

```bash
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "admin@test.com",
    "password": "password123"
  }'
```

You should get a JWT token in response.

---

## 📁 Project Structure

```
GetHelp/
├── backend/
│   ├── src/              # Source code
│   ├── prisma/           # Database schema
│   ├── logs/             # Application logs
│   ├── package.json
│   └── .env              # Your environment variables
│
├── admin/                # (To be developed)
│   └── package.json
│
└── website/              # (To be developed)
    └── package.json
```

---

## 🛠️ Common Commands

### Backend

```bash
# Install dependencies
npm install

# Development mode (hot reload)
npm run dev

# Build for production
npm run build

# Run production build
npm start

# Run tests
npm test

# Lint code
npm run lint

# Format code
npm run format

# Database commands
npx prisma studio          # Open database GUI
npx prisma migrate dev     # Create new migration
npx prisma migrate reset   # Reset database (WARNING: deletes all data)
npx prisma generate        # Regenerate Prisma client
```

### Database Management

```bash
# View all databases
psql -l

# Connect to gethelp database
psql gethelp

# Common psql commands
\dt                        # List all tables
\d booking                 # Describe booking table
SELECT * FROM "Tenant";    # Query (note: table names are case-sensitive)
\q                         # Quit
```

### Redis

```bash
# Check if Redis is running
redis-cli ping

# Start Redis (if not running)
brew services start redis

# Stop Redis
brew services stop redis

# Redis CLI
redis-cli
> KEYS *                   # List all keys
> GET idempotency:key      # Get value
> FLUSHALL                 # Clear all data (WARNING)
> EXIT
```

---

## 🔧 Troubleshooting

### PostgreSQL Connection Issues

**Error:** `connection refused`
```bash
# Check if PostgreSQL is running
brew services list

# Start PostgreSQL
brew services start postgresql@15

# Check connection
psql postgres -c "SELECT version();"
```

**Error:** `database "gethelp" does not exist`
```bash
# Create the database
createdb gethelp
```

**Error:** `password authentication failed`
```bash
# Update DATABASE_URL in .env with correct username/password
# Default on macOS: postgresql://YOUR_USERNAME@localhost:5432/gethelp
```

### Redis Connection Issues

**Error:** `Redis connection error`
```bash
# Start Redis
brew services start redis

# Test connection
redis-cli ping
```

### Port Already in Use

**Error:** `Port 3000 is already in use`
```bash
# Find process using port 3000
lsof -i :3000

# Kill the process
kill -9 <PID>

# Or change port in .env
PORT=3001
```

### Prisma Issues

**Error:** `Prisma Client not generated`
```bash
npx prisma generate
```

**Error:** `Migration failed`
```bash
# Reset database (WARNING: deletes all data)
npx prisma migrate reset

# Then run migrations again
npx prisma migrate dev
```

---

## 🎯 Next Steps

1. **Seed Database** - Create sample data (technicians, services, categories)
2. **Test APIs** - Use Postman or curl to test booking workflow
3. **Build Frontend** - Develop admin panel and public website
4. **Integration** - Connect WhatsApp bot to APIs

---

## 📝 Sample Data Creation

You can create sample data using Prisma Studio or by writing a seed script.

### Quick Seed Script

Create `backend/prisma/seed.ts`:

```typescript
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  // Create tenant
  const tenant = await prisma.tenant.create({
    data: {
      name: 'Demo Company',
      slug: 'demo',
      isActive: true,
      taxPercentage: 18,
      currency: 'INR',
    },
  });

  // Create category
  const category = await prisma.category.create({
    data: {
      tenantId: tenant.id,
      name: 'Home Services',
      slug: 'home-services',
      isActive: true,
    },
  });

  // Create service
  const service = await prisma.service.create({
    data: {
      tenantId: tenant.id,
      categoryId: category.id,
      name: 'Plumbing',
      slug: 'plumbing',
      basePrice: 500,
      baseDuration: 60,
      hourlyRate: 300,
      isActive: true,
    },
  });

  console.log('Seed data created!');
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
```

Run it:
```bash
npx tsx prisma/seed.ts
```

---

## 🚀 You're All Set!

Your GetHelp backend is now running locally without Docker. You can:

- Access API at `http://localhost:3000`
- View database at `http://localhost:5555` (Prisma Studio)
- Check logs in `backend/logs/` directory

For production deployment, you can still use the Docker setup or deploy directly to a VPS/cloud provider.
