# GetHelp - Service Booking Platform Backend

A comprehensive SaaS platform for service booking with WhatsApp bot integration, built with Node.js, Express, TypeScript, and PostgreSQL.

## 🚀 Features

- **Multi-tenant Architecture** - Support multiple businesses with isolated data
- **WhatsApp Bot Integration** - External bot handles conversations via APIs
- **Intelligent Technician Matching** - Distance-based, availability-aware assignment
- **Comprehensive Booking Lifecycle** - From creation to completion with OTP verification
- **Flexible Pricing Engine** - Base price + hourly rates + add-ons + tax
- **Payment Integration** - Razorpay/Stripe with online and offline payments
- **Webhook System** - Reliable delivery with retry logic and signature verification
- **Payout Management** - Automated technician payout calculations
- **Audit Logging** - Complete audit trail for all operations

## 📋 Prerequisites

- Node.js >= 18.0.0
- PostgreSQL >= 14
- Redis >= 6
- npm >= 9.0.0

## 🛠️ Installation

### 1. Clone the repository

```bash
git clone <repository-url>
cd GetHelp/backend
```

### 2. Install dependencies

```bash
npm install
```

### 3. Set up environment variables

```bash
cp .env.example .env
```

Edit `.env` with your configuration:

```env
DATABASE_URL=postgresql://user:password@localhost:5432/gethelp
REDIS_HOST=localhost
REDIS_PORT=6379
JWT_SECRET=your-secret-key
RAZORPAY_KEY_ID=your-razorpay-key
RAZORPAY_KEY_SECRET=your-razorpay-secret
```

### 4. Run database migrations

```bash
npx prisma migrate dev
```

### 5. Generate Prisma client

```bash
npx prisma generate
```

### 6. Start development server

```bash
npm run dev
```

The API will be available at `http://localhost:3000`

## 🐳 Docker Setup

### Using Docker Compose (Recommended for Development)

```bash
docker-compose up -d
```

This will start:
- PostgreSQL on port 5432
- Redis on port 6379
- Backend API on port 3000

### Run migrations in Docker

```bash
docker-compose exec backend npx prisma migrate deploy
```

## 📚 API Documentation

### Base URL

```
http://localhost:3000/api/v1
```

### Authentication

#### For WhatsApp Bot (API Key)
```
Headers:
  X-API-Key: sk_your_api_key
  X-Tenant-ID: tenant_id
```

#### For Admin Panel (JWT)
```
Headers:
  Authorization: Bearer <jwt_token>
```

### Core Endpoints

#### Bookings

- `POST /bookings` - Create booking
- `GET /bookings/:id` - Get booking details
- `PATCH /bookings/:id/accept` - Technician accepts
- `PATCH /bookings/:id/reject` - Technician rejects
- `PATCH /bookings/:id/reached` - Mark technician reached
- `PATCH /bookings/:id/start` - Start job
- `POST /bookings/:id/addons` - Request addon
- `PATCH /bookings/:id/addons/:addonId/approve` - Approve addon
- `PATCH /bookings/:id/complete` - Complete job
- `POST /bookings/:id/verify-otp` - Verify OTP
- `PATCH /bookings/:id/cancel` - Cancel booking

#### Services

- `GET /services` - List all services
- `GET /services/:id` - Get service details

#### Payments

- `POST /payments/create-link` - Create payment link
- `POST /payments/record-offline` - Record cash/UPI payment

#### Webhooks

- `POST /webhooks/razorpay` - Razorpay webhook handler

#### Authentication

- `POST /auth/login` - Admin login

## 🔄 Booking Workflow

1. **Create Booking** - WhatsApp bot creates booking via API
2. **Auto-assign Technician** - System finds best match based on location/availability
3. **Technician Accept/Reject** - Bot notifies technician, receives response
4. **Job Execution** - Track: reached → started → completed
5. **Add-ons** - Technician requests, customer approves via bot
6. **OTP Verification** - System generates OTP, bot sends to customer
7. **Payment** - Online (payment link) or offline (cash/UPI)
8. **Payout** - Admin approves, system processes technician payment

## 🧪 Testing

### Run unit tests

```bash
npm test
```

### Run integration tests

```bash
npm run test:integration
```

### Run with coverage

```bash
npm test -- --coverage
```

## 📦 Database Schema

Key models:
- **Tenant** - Multi-tenant support
- **User** - Admin users
- **Technician** - Service providers
- **Customer** - End users
- **Service** - Available services
- **Booking** - Service bookings
- **Payment** - Payment records
- **Payout** - Technician payouts
- **WebhookLog** - Webhook delivery logs
- **AuditLog** - System audit trail

View schema: `prisma/schema.prisma`

## 🔐 Security

- JWT authentication for admin panel
- API key authentication for WhatsApp bot
- HMAC SHA-256 webhook signature verification
- Bcrypt password hashing
- Rate limiting
- Helmet.js security headers
- CORS configuration
- SQL injection prevention (Prisma ORM)

## 🚢 Deployment

### Build for production

```bash
npm run build
```

### Start production server

```bash
npm start
```

### Environment Variables

See `.env.example` for all required variables.

## 📊 Monitoring

- Logs: `logs/` directory
- Winston logger with file and console transports
- CloudWatch integration (when deployed on AWS)
- Health check endpoint: `GET /health`

## 🤝 Contributing

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

## 📝 License

MIT

## 🆘 Support

For issues and questions, please open a GitHub issue.

---

Built with ❤️ for GetHelp SaaS Platform
