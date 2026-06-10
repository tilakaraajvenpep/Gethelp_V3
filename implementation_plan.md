# Implementation Plan - Production-Ready Real-Time Notifications & Claims (Finalized)

This finalized plan details a production-ready real-time notification, scheduling, and direct claim system for technicians. It addresses race conditions, secure authentication over WebSockets, support for multiple tabs, offline handling, sound constraints, and browser notifications.

## Critical Design Elements

> [!IMPORTANT]
> - **Atomic Claim Transaction**: We will use a database transaction with Drizzle to perform an atomic update of `technicianId` and `status` checking that `technicianId IS NULL`. If affected rows = 0, the claim fails gracefully with an "Already Claimed" error.
> - **Secure WebSocket Identity**: The WebSocket connection will authenticate using the JWT access token passed via query parameter (e.g. `ws://host/?token=JWT`). The backend will verify this token, extract the authenticated `userId`, resolve the corresponding `technician.id`, and register the socket to that technician.
> - **Multiple Tabs Support**: Sockets will be stored in a `Map<string, Set<WebSocket>>` (technicianId -> Set of sockets) to ensure all active tabs/devices receive requests and dismissal messages.
> - **Offline & Reconnect Support**: We will create a `BookingOffer` database table. On reconnect or login, the technician app will call a new endpoint `GET /api/v1/technicians/:id/pending-offers` to retrieve active, non-expired offers.
> - **Progressive Sound & Browser Notifications**: Chime sound will be a progressive enhancement. We will also implement the HTML5 browser Notifications API to alert technicians running the app in background tabs.

---

## Proposed Changes

### database

#### [NEW] [BookingOffer Table](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/src/db/schema.ts)
- Add a new table `BookingOffer` to store pending technician notifications:
  - `id`: text, primary key
  - `bookingId`: text, foreign key referencing `Booking.id`
  - `technicianId`: text, foreign key referencing `Technician.id`
  - `status`: text, defaults to `PENDING` (values: `PENDING`, `ACCEPTED`, `DECLINED`, `EXPIRED`, `CLAIMED_BY_OTHER`)
  - `expiresAt`: timestamp
  - `createdAt`: timestamp
  - **Constraint**: Add a `uniqueIndex` representing a UNIQUE constraint on `(bookingId, technicianId)` to prevent duplicate offers.

---

### backend

#### [MODIFY] [WebSocketService.ts](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/src/services/WebSocketService.ts)
- Change client mapping to `technicianClients: Map<string, Set<WebSocket>>` (technicianId -> Set of open sockets).
- During connection, parse the authentication token from request query parameters (`req.url`), verify it via `verifyAccessToken`, query the database to resolve the technician record matching the token's `userId`, and register the socket under the authenticated `technician.id`.
- **Heartbeat Cleanup**: Implement a periodic heartbeat check (every 30 seconds) using WebSocket `ping/pong` to detect and automatically terminate stale or dead connections.
- Provide a helper `sendToTechnician(technicianId, payload)` that iterates over all sockets in the Set and sends the payload.
- Standardize events (`REGISTER`, `NEW_BOOKING_REQUEST`, `BOOKING_CLAIMED`, `BOOKING_ACCEPTED`, `PING`, `PONG`).

#### [MODIFY] [BookingService.ts](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/src/services/BookingService.ts)
- **Notify Eligible Candidates**:
  - In `createBooking`, call `CandidateFinder.findCandidates` to identify available technicians within range who have no conflicts.
  - Set an expiry duration of 90 seconds (`expiresAt = now + 90 seconds`).
  - Insert `BookingOffer` records in the database for each candidate.
  - Send the real-time event `NEW_BOOKING_REQUEST` via WebSocket.
- **Atomic Claim logic in `technicianAccept`**:
  - Perform an atomic update check in Drizzle inside a database transaction:
    ```typescript
    await db.transaction(async (tx) => {
        // Re-validate availability/conflicts inside transaction
        const conflictCheck = await ConflictValidator.checkConflict(technicianId, booking.scheduledDate, ...);
        if (conflictCheck.hasConflict) throw new Error('Schedule conflict detected');

        // Verify offer exists, is pending, and has not expired server-side
        const offer = await tx.query.bookingOffer.findFirst({
            where: and(
                eq(bookingOffer.bookingId, bookingId), 
                eq(bookingOffer.technicianId, technicianId),
                eq(bookingOffer.status, 'PENDING'),
                gt(bookingOffer.expiresAt, new Date().toISOString()) // Server-side expiry check
            )
        });
        if (!offer) {
            throw new Error('Offer has expired or is no longer valid');
        }

        // Atomic claim update
        const updated = await tx.update(booking)
            .set({ technicianId, status: 'CONFIRMED' })
            .where(and(eq(booking.id, bookingId), isNull(booking.technicianId)));
        
        if (updated.rowCount === 0) {
            throw new Error('This service has already been claimed by another technician');
        }

        // Update booking offer status to ACCEPTED
        await tx.update(bookingOffer)
            .set({ status: 'ACCEPTED' })
            .where(and(eq(bookingOffer.bookingId, bookingId), eq(bookingOffer.technicianId, technicianId)));

        // Terminal state cleanup: mark other offers for this booking as CLAIMED_BY_OTHER
        await tx.update(bookingOffer)
            .set({ status: 'CLAIMED_BY_OTHER' })
            .where(and(eq(bookingOffer.bookingId, bookingId), ne(bookingOffer.technicianId, technicianId)));
    });
    ```
  - Retrieve other technician candidates who were offered this booking. Send targeted WebSocket dismissal event `BOOKING_CLAIMED` *only* to their registered sockets.

#### [NEW] [Booking routes and controllers](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/src/controllers/BookingController.ts)
- Add controller and route `GET /api/v1/technicians/:id/pending-offers` to fetch all non-expired `PENDING` booking offers from `BookingOffer` table.
- Filter out expired offers server-side by adding a condition: `expiresAt > new Date().toISOString()`.

---

### technician

#### [MODIFY] [DashboardPage.tsx](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/technician/src/pages/DashboardPage.tsx)
- Pass the stored JWT access token as a query parameter when establishing the WebSocket connection.
- On mount, query `GET /api/v1/technicians/:id/pending-offers` to load any active offers (useful for page reloads or offline reconnections).
- **Notification API Integration**:
  - Request browser notification permissions on dashboard load.
  - Trigger a system notification if a `NEW_BOOKING_REQUEST` arrives and document visibility is hidden.
- **Progressive Sound Alert**:
  - Play periodic synthesized chimes using `AudioContext` Web Audio API.
  - Implement a fallback "Dismiss Alert" or user gesture listener to handle strict autoplay restrictions gracefully.
- **Overlay Pop-up Modal**:
  - Display alert overlay for the booking request with detailed metrics (budget, service type, distance, time left to claim).
  - Implement dynamic countdown based on `expiresAt`. Close popup when timer reaches zero.
  - Clicking **Accept Job** sends request to claim. Close overlay on success, stop sound, and refresh dashboard.
  - Receive `BOOKING_CLAIMED` from socket and close modal automatically if another technician claimed it.

---

## Verification Plan

### Automated Build Checks
- Verify typescript builds:
  `cmd.exe /c npm run build` inside `backend` and `technician` project folders.

### Manual Scenarios
1. **Concurrency Validation**: Simulating concurrent claim requests by sending multiple concurrent HTTP accept calls and verifying that only the first request succeeds (affected rows = 1), while others receive a `400 / Already Claimed` response.
2. **Reconnection Sync**: Receive booking request -> refresh tab -> verify that popup modal reappears loaded from the REST API endpoint.
3. **Sound constraints & Notifications**: Run in background tab -> verify push notification triggers -> focus app -> click to play sound.
