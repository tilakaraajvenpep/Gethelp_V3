# Payment Service Integration Package
# GetHelp Platform — Razorpay Integration
# Prepared: 2026-06-10

## Overview

This package contains the complete Razorpay payment integration for the GetHelp platform.
It supports two payment modes selected by the customer during booking:

| Mode    | Flow                                                                 |
|---------|----------------------------------------------------------------------|
| ONLINE  | Creates a Razorpay hosted payment link → customer pays → webhook confirms booking |
| OFFLINE | Directly records the booking as paid (cash/UPI collected on-site)   |

---

## Folder Structure

```
payment-service-package/
│
├── backend/
│   ├── services/
│   │   └── PaymentService.ts       ← Core payment logic (MAIN FILE)
│   └── routes/
│       └── payment.routes.ts       ← Express API routes for payment endpoints
│
├── frontend/
│   └── booking-status/
│       └── [id]/
│           └── page.tsx            ← Next.js callback page after Razorpay payment
│
└── README.md                       ← This file
```

---

## Backend Integration

### 1. Install Dependency

```bash
npm install razorpay
```

### 2. Environment Variables

Add these to your `.env` file:

```env
# Razorpay Keys (get from https://dashboard.razorpay.com/app/keys)
RAZORPAY_KEY_ID=rzp_test_xDp4iQDpmrSjsL
RAZORPAY_KEY_SECRET=mDLxFCfBNzBwpR33RliORFIN
RAZORPAY_WEBHOOK_SECRET=your-razorpay-webhook-secret

# Frontend URL (used for Razorpay callback redirect)
FRONTEND_URL=http://localhost:3002
```

### 3. Register the Config

In your `config.ts` (or equivalent), ensure Razorpay keys are accessible:

```typescript
export const config = {
    razorpay: {
        keyId: process.env.RAZORPAY_KEY_ID!,
        keySecret: process.env.RAZORPAY_KEY_SECRET!,
    },
    // ... other config
};
```

### 4. Copy the Service File

Copy `backend/services/PaymentService.ts` to:
```
src/services/PaymentService.ts
```

The service depends on the following existing app services (already in the app):
- `../db` — Drizzle ORM database instance
- `../db/schema` — `booking`, `payment`, `payout`, `bookingEvent` tables
- `../config` — app config (Razorpay keys)
- `./WebhookService` — for notifying payment/payout events
- `./PricingService` — `calculateBookingPrice(bookingId)` and `calculatePayout(paymentId, feePercent)`
- `../config/logger` — Winston logger
- `../utils/eventBus` — EventEmitter for analytics events

### 5. Copy the Routes File

Copy `backend/routes/payment.routes.ts` to:
```
src/routes/payment.routes.ts
```

Then register it in your main Express `app.ts` / `index.ts`:

```typescript
import paymentRoutes from './routes/payment.routes';
app.use('/api/v1/payments', paymentRoutes);
```

---

## API Endpoints

### POST `/api/v1/payments/create-link`
Creates a Razorpay hosted payment link for a booking.

**Headers required:**
- `x-api-key: sk_<your-key>` (API key auth)
- `x-tenant-slug: <tenant-slug>` (tenant identification)

**Request Body:**
```json
{ "bookingId": "uuid-of-the-booking" }
```

**Success Response:**
```json
{
  "success": true,
  "data": {
    "paymentLink": "https://rzp.io/rzp/xxxxxxx"
  }
}
```

**Error Response:**
```json
{
  "success": false,
  "error": "Razorpay error description here"
}
```

After the customer pays, Razorpay redirects to:
```
FRONTEND_URL/booking-status/<bookingId>?razorpay_payment_link_status=paid&razorpay_payment_id=pay_xxx&...
```

---

### POST `/api/v1/payments/record-offline`
Records a cash or UPI payment directly (no Razorpay, marks booking paid immediately).

**Request Body:**
```json
{
  "bookingId": "uuid-of-the-booking",
  "amount": 500.00,
  "paymentMode": "CASH",
  "metadata": {}
}
```

**paymentMode values:** `CASH` | `UPI` | `ONLINE`

**Success Response:**
```json
{
  "success": true,
  "data": { "paymentId": "uuid-of-new-payment-record" },
  "message": "Payment recorded successfully"
}
```

---

## Webhook (Razorpay → Your Server)

To auto-confirm bookings when payment succeeds, configure a Razorpay webhook:

1. Go to **Razorpay Dashboard → Webhooks → Add New Webhook**
2. Set URL to: `https://your-api-domain.com/api/v1/payments/webhook`
3. Select event: `payment_link.paid`
4. Set the **Webhook Secret** and add it to your `.env` as `RAZORPAY_WEBHOOK_SECRET`

Add this route in `payment.routes.ts`:

```typescript
import crypto from 'crypto';

router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    const signature = req.headers['x-razorpay-signature'] as string;
    const secret   = process.env.RAZORPAY_WEBHOOK_SECRET!;

    const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(req.body)
        .digest('hex');

    if (signature !== expectedSignature) {
        return res.status(400).json({ error: 'Invalid signature' });
    }

    const event   = JSON.parse(req.body.toString());
    const payload = event.payload;

    await PaymentService.handleRazorpayWebhook(event.event, payload);
    res.json({ received: true });
});
```

---

## Frontend Integration

### 1. Copy the Callback Page

Copy `frontend/booking-status/[id]/page.tsx` to your Next.js app at:
```
src/app/booking-status/[id]/page.tsx
```

This page:
- Is the landing page after Razorpay payment (Razorpay redirects here)
- Reads `razorpay_payment_link_status` query param
- Shows success ✅ or failure ❌ UI
- Auto-redirects to `/status?bookingId=<id>` after 4 seconds

### 2. BookingWizard Integration

In the booking wizard, trigger payment after booking creation:

```typescript
// After booking is created:
if (paymentMode === 'ONLINE') {
    const paymentResponse = await api.post('/payments/create-link', {
        bookingId: bookingData.id
    });
    if (paymentResponse.data.success) {
        // Redirect customer to Razorpay hosted checkout
        window.location.href = paymentResponse.data.data.paymentLink;
    } else {
        throw new Error(paymentResponse.data.error || 'Failed to generate payment link');
    }
} else {
    // OFFLINE: booking is confirmed immediately, no payment gateway needed
    setBookingSuccess(true);
}
```

---

## Phone Number Formatting

Razorpay requires phone numbers in **E.164 format** (`+919876543210`).
The `sanitizePhone()` private method in `PaymentService.ts` handles all these cases automatically:

| Input           | Output            |
|-----------------|-------------------|
| `9876543210`    | `+919876543210`   |
| `09876543210`   | `+919876543210`   |
| `919876543210`  | `+919876543210`   |
| `+919876543210` | `+919876543210`   |

> ⚠️ **Important:** Razorpay also rejects numbers with all-recurring digits (e.g. `9999999999`).
> Ensure your customer phone numbers are real, valid Indian mobile numbers.

---

## Payment Flow Diagram

```
Customer selects "Pay Online"
         │
         ▼
POST /api/v1/payments/create-link
         │
         ▼
PaymentService.createPaymentLink()
  ├─ Fetch booking + customer from DB
  ├─ Calculate price via PricingService
  ├─ Sanitize phone to E.164
  ├─ Call Razorpay API → get short_url
  ├─ Insert PENDING payment record in DB
  └─ Return short_url to frontend
         │
         ▼
Frontend redirects customer to Razorpay page
         │
         ▼ (customer pays)
Razorpay redirects to:
  FRONTEND_URL/booking-status/<bookingId>?razorpay_payment_link_status=paid
         │
         ▼
booking-status/[id]/page.tsx shows success screen
  └─ Auto-redirects to /status?bookingId=<id>
         │
         ▼ (async, via webhook)
POST /api/v1/payments/webhook
         │
         ▼
PaymentService.handleRazorpayWebhook('payment_link.paid', payload)
  ├─ Update payment → SUCCESS
  ├─ Update booking → CONFIRMED
  ├─ Insert BookingEvent (CONFIRMED)
  ├─ Notify via WebhookService
  ├─ Create technician payout record
  └─ Emit PaymentCaptured analytics event
```

---

## Razorpay Test Credentials

```
Key ID:     rzp_test_xDp4iQDpmrSjsL
Key Secret: mDLxFCfBNzBwpR33RliORFIN
```

Test card for payments:
```
Card Number: 4111 1111 1111 1111
Expiry:      Any future date
CVV:         Any 3 digits
Name:        Any name
OTP:         1234 (on Razorpay test page)
```

---

## Files Summary

| File | Purpose |
|------|---------|
| `backend/services/PaymentService.ts` | Core business logic — Razorpay link creation, offline payments, webhook handling, payout management |
| `backend/routes/payment.routes.ts` | Express router — exposes `/create-link` and `/record-offline` REST endpoints |
| `frontend/booking-status/[id]/page.tsx` | Next.js page — Razorpay callback landing page shown to customer after payment |
