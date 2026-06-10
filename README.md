# GetHelp - Complete SaaS Platform

## 🎯 Project Overview

GetHelp is a comprehensive Urban Company-style service booking platform with WhatsApp bot integration. The platform consists of:

1. **Backend API** - Node.js/Express/TypeScript REST API
2. **Admin Panel** - React-based management dashboard
3. **Public Website** - Next.js customer-facing website
4. **WhatsApp Bot Integration** - External bot communicates via APIs

## 📁 Project Structure

```
GetHelp/
├── backend/                 # Node.js/Express API
│   ├── src/
│   │   ├── config/         # Configuration files
│   │   ├── middleware/     # Express middleware
│   │   ├── routes/         # API routes
│   │   ├── controllers/    # Request handlers
│   │   ├── services/       # Business logic
│   │   ├── utils/          # Utility functions
│   │   └── index.ts        # Application entry
│   ├── prisma/
│   │   └── schema.prisma   # Database schema
│   ├── tests/              # Unit & integration tests
│   ├── Dockerfile
│   ├── docker-compose.yml
│   └── package.json
│
├── admin/                   # React Admin Panel
│   ├── src/
│   │   ├── pages/          # Page components
│   │   ├── components/     # Reusable components
│   │   ├── api/            # API client
│   │   ├── hooks/          # Custom hooks
│   │   └── main.tsx        # Entry point
│   ├── Dockerfile
│   └── package.json
│
├── website/                 # Next.js Public Website
│   ├── src/
│   │   ├── app/            # Next.js app directory
│   │   └── components/     # React components
│   ├── Dockerfile
│   └── package.json
│
└── terraform/               # AWS Infrastructure
    ├── modules/
    │   ├── vpc/
    │   ├── rds/
    │   ├── ecs/
    │   ├── alb/
    │   └── ...
    └── main.tf
```

## 🏗️ Architecture

### Backend Components

#### Database Models (20+ tables)
- **Multi-tenancy**: Tenant, User
- **Service Providers**: Technician, TechnicianAvailability, TechnicianService
- **Services**: Category, Service, Addon
- **Customers**: Customer
- **Bookings**: Booking, BookingEvent, BookingAddon
- **Verification**: OtpVerification
- **Payments**: Payment, Payout
- **System**: WebhookLog, AuditLog

#### Core Services

1. **BookingService** - Complete booking lifecycle management
   - Create, assign, accept/reject, track, complete
   - Add-on management
   - Status transitions

2. **TechnicianMatchingService** - Intelligent assignment
   - Distance-based matching
   - Availability checking
   - Rating-based prioritization
   - Conflict detection

3. **OTPService** - Verification system
   - 6-digit OTP generation
   - Secure hashing (bcrypt)
   - Expiry management (10 minutes)
   - Attempt limiting (3 max)

4. **PricingService** - Billing calculations
   - Base price + hourly rates
   - Pro-rata extra time calculation
   - Add-ons aggregation
   - Tax calculation
   - Payout computation (80/20 split)

5. **PaymentService** - Payment processing
   - Razorpay integration
   - Payment link generation
   - Offline payment recording (cash/UPI)
   - Webhook handling
   - Payout management

6. **WebhookService** - External notifications
   - HMAC SHA-256 signature
   - Retry logic (exponential backoff)
   - Event logging
   - Multiple event types

#### API Endpoints

**Booking APIs** (for WhatsApp bot)
```
POST   /api/v1/bookings                    # Create booking
GET    /api/v1/bookings/:id                # Get details
PATCH  /api/v1/bookings/:id/accept         # Technician accepts
PATCH  /api/v1/bookings/:id/reject         # Technician rejects
PATCH  /api/v1/bookings/:id/reached        # Mark reached
PATCH  /api/v1/bookings/:id/start          # Start job
POST   /api/v1/bookings/:id/addons         # Request addon
PATCH  /api/v1/bookings/:id/addons/:id/approve  # Approve addon
PATCH  /api/v1/bookings/:id/complete       # Complete job
POST   /api/v1/bookings/:id/verify-otp     # Verify OTP
PATCH  /api/v1/bookings/:id/cancel         # Cancel booking
```

**Payment APIs**
```
POST   /api/v1/payments/create-link        # Generate payment link
POST   /api/v1/payments/record-offline     # Record cash/UPI
```

**Service APIs**
```
GET    /api/v1/services                    # List services
GET    /api/v1/services/:id                # Service details
```

**Webhook APIs**
```
POST   /api/v1/webhooks/razorpay           # Payment webhook
```

**Admin APIs**
```
POST   /api/v1/auth/login                  # Admin login
GET    /api/v1/admin/dashboard             # Dashboard data
```

### Authentication & Security

1. **Multi-layer Authentication**
   - JWT for admin panel
   - API keys for WhatsApp bot
   - Webhook signature verification

2. **Security Features**
   - Helmet.js security headers
   - CORS configuration
   - Rate limiting
   - SQL injection prevention (Prisma)
   - Password hashing (bcrypt)
   - HMAC signatures for webhooks

3. **Multi-tenancy**
   - Tenant isolation via middleware
   - Subdomain or header-based routing
   - Separate webhook URLs per tenant

## 🔄 Complete Booking Workflow

### 1. Booking Creation
```
Customer → WhatsApp Bot → API: POST /bookings
↓
System creates booking with PENDING status
↓
Auto-assign technician based on:
  - Distance (Haversine formula)
  - Availability (day/time slots)
  - Service capability
  - No conflicts
↓
Status: ASSIGNED
↓
Webhook → Bot → Notify technician
```

### 2. Technician Response
```
Technician → WhatsApp Bot → API: PATCH /bookings/:id/accept
↓
Status: CONFIRMED
↓
OR
↓
Technician → WhatsApp Bot → API: PATCH /bookings/:id/reject
↓
Reassign to next best technician
↓
Webhook → Bot → Notify new technician
```

### 3. Job Execution
```
Technician reaches → API: PATCH /bookings/:id/reached
Status: TECHNICIAN_REACHED
↓
Technician starts → API: PATCH /bookings/:id/start
Status: IN_PROGRESS
Track start time
↓
(Optional) Technician requests addon → API: POST /bookings/:id/addons
Webhook → Bot → Request customer approval
Customer approves → API: PATCH /bookings/:id/addons/:id/approve
```

### 4. Completion & Verification
```
Technician completes → API: PATCH /bookings/:id/complete
Input: actualDurationMinutes
↓
System calculates:
  - Extra time charges (pro-rata)
  - Add-ons total
  - Subtotal
  - Tax
  - Total amount
↓
Generate 6-digit OTP (hashed)
Webhook → Bot → Send OTP to customer
↓
Technician enters OTP → API: POST /bookings/:id/verify-otp
↓
If valid:
  Status: COMPLETED
  otpVerified: true
```

### 5. Payment Processing
```
Option A: Online Payment
  Bot → API: POST /payments/create-link
  ↓
  Razorpay payment link generated
  ↓
  Customer pays → Razorpay webhook → API
  ↓
  Payment status: SUCCESS
  ↓
  Create payout record (80% to technician)

Option B: Offline Payment
  Technician collects cash/UPI
  ↓
  Bot → API: POST /payments/record-offline
  ↓
  Payment status: SUCCESS
  ↓
  Create payout record
```

### 6. Payout Management
```
Payment successful → Payout created
Status: PENDING
↓
Admin reviews → Approves
Status: APPROVED
↓
System processes transfer
Status: PROCESSING → COMPLETED
```

## 💰 Pricing Calculation Example

```javascript
Service: Plumbing
Base Price: ₹500
Base Duration: 60 minutes
Hourly Rate: ₹300
Tax: 18%

Actual Duration: 90 minutes
Add-ons: 
  - Extra pipe fitting: ₹200
  - Sealant: ₹150

Calculation:
  Base Price: ₹500
  Extra Time: (90 - 60) = 30 min
  Extra Charge: (₹300 / 60) × 30 = ₹150
  Add-ons Total: ₹200 + ₹150 = ₹350
  
  Subtotal: ₹500 + ₹150 + ₹350 = ₹1,000
  Tax (18%): ₹180
  Total: ₹1,180

Payout:
  Platform Fee (20%): ₹236
  Technician Payout: ₹944
```

## 🔐 Webhook Integration

### Outbound Webhooks (System → WhatsApp Bot)

**Events:**
- `technician.assigned` - Technician assigned to booking
- `otp.send` - OTP generated for customer
- `addon.approval_request` - Customer approval needed
- `payment.success` - Payment completed

**Payload Structure:**
```json
{
  "event": "technician.assigned",
  "data": {
    "bookingId": "uuid",
    "bookingNumber": "BK123ABC",
    "technician": {
      "id": "uuid",
      "name": "John Doe",
      "phone": "+919876543210"
    },
    "customer": { ... },
    "service": { ... },
    "scheduledDate": "2024-01-15",
    "scheduledTime": "14:00",
    "address": "123 Main St"
  },
  "timestamp": "2024-01-15T10:30:00Z",
  "tenantId": "tenant-uuid"
}
```

**Headers:**
```
Content-Type: application/json
X-Tenant-ID: tenant-uuid
X-Webhook-Signature: hmac-sha256-signature
```

**Signature Verification:**
```javascript
const crypto = require('crypto');
const signature = crypto
  .createHmac('sha256', webhookSecret)
  .update(JSON.stringify(payload))
  .digest('hex');
```

### Inbound Webhooks (Payment Gateway → System)

**Razorpay Payment Success:**
```
POST /api/v1/webhooks/razorpay
X-Razorpay-Signature: signature

{
  "event": "payment_link.paid",
  "payload": {
    "payment_link": { "id": "plink_xxx" },
    "payment": { "id": "pay_xxx", "amount": 118000 }
  }
}
```

## 🚀 Deployment

### Local Development

```bash
# Backend
cd backend
npm install
cp .env.example .env
docker-compose up -d
npx prisma migrate dev
npm run dev

# Admin Panel
cd admin
npm install
npm run dev

# Website
cd website
npm install
npm run dev
```

### Production (AWS)

**Infrastructure Components:**
- VPC with public/private subnets
- RDS PostgreSQL Multi-AZ
- ElastiCache Redis
- ECS Fargate (3 services: backend, admin, website)
- Application Load Balancer with HTTPS
- S3 for file storage
- SQS for async tasks
- CloudWatch for monitoring
- Secrets Manager for credentials
- Route53 for DNS

**Deployment:**
```bash
cd terraform
terraform init
terraform plan
terraform apply
```

## 📊 Key Features Implemented

✅ Multi-tenant architecture
✅ Complete booking lifecycle
✅ Intelligent technician matching
✅ OTP verification system
✅ Flexible pricing engine
✅ Payment integration (Razorpay)
✅ Webhook system with retry
✅ Payout management
✅ Authentication & authorization
✅ API documentation
✅ Docker containerization
✅ Database migrations
✅ Error handling
✅ Logging system
✅ Idempotency support

## 🔧 Technology Stack

**Backend:**
- Node.js 18+
- Express.js
- TypeScript
- Prisma ORM
- PostgreSQL
- Redis
- JWT
- Bcrypt

**Frontend:**
- React 18
- TypeScript
- Vite / Next.js
- TanStack Query
- Axios
- Tailwind CSS

**Infrastructure:**
- Docker
- AWS ECS Fargate
- Terraform
- GitHub Actions

**Payment:**
- Razorpay
- Stripe (alternative)

## 📝 Next Steps

To complete the full system:

1. **Admin Panel** - Build complete CRUD interfaces
2. **Public Website** - Create landing page and booking form
3. **Testing** - Write comprehensive test suites
4. **Terraform** - Complete AWS infrastructure modules
5. **CI/CD** - Set up GitHub Actions pipelines
6. **Documentation** - OpenAPI/Swagger specs
7. **Monitoring** - CloudWatch dashboards and alarms

---

**Status:** Backend core implementation complete with all critical business logic, APIs, and integrations. Frontend scaffolding created. Ready for full frontend development and AWS deployment.
