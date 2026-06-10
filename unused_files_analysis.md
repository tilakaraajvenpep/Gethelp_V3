# GetHelp Project – Unused & Unnecessary Files Analysis

## Project Overview

The GetHelp platform is a **multi-module SaaS service booking app** with four sub-projects:

| Module | Stack | Port |
|--------|-------|------|
| `backend/` | Node.js + Express + Prisma + TypeScript | 3000 |
| `admin/` | React + Vite + TypeScript + TailwindCSS | 3001 |
| `website/` | Next.js + TypeScript + TailwindCSS | 3002 |
| `technician/` | React + Vite + TypeScript + TailwindCSS | 3003 |

---

## 🔴 Definitely Unnecessary – Safe to Delete

These files have no import references, serve no runtime purpose, and were clearly created as one-off debugging/testing/dev utilities.

### Backend – Debug & One-Off Scripts (Root Level)

All the following `.js` files at `backend/` root were created for **manual database inspection/testing during development**. They are NOT imported anywhere, not referenced in `package.json` scripts, and serve zero production purpose.

| File | Purpose | Reason to Delete |
|------|---------|-----------------|
| [`activate-tenant.js`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/activate-tenant.js) | Activates a hardcoded `demo` tenant | One-off migration helper, hardcoded slug |
| [`approve_all_pending.js`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/approve_all_pending.js) | Approves all payouts via API + Prisma | Dev test with hardcoded tenant/tech IDs |
| [`check_bookings.js`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/check_bookings.js) | Dumps all bookings to console | Debug script only |
| [`check_payouts.js`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/check_payouts.js) | Dumps all payouts to console | Debug script only |
| [`check_tech_stats.js`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/check_tech_stats.js) | Checks specific technician earnings | Hardcoded technician & tenant UUIDs |
| [`check_techs.js`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/check_techs.js) | Lists all technicians | Debug script only |
| [`check_tenant_fee.js`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/check_tenant_fee.js) | Lists tenant platform fee % | Debug script only |
| [`check_users.js`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/check_users.js) | Lists admin users | Debug script only |
| [`fix_techs.js`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/fix_techs.js) | Patches technician lat/lng to Mumbai | Data fix with hardcoded values |
| [`reset_to_pending.js`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/reset_to_pending.js) | Resets payouts with hardcoded tenant ID | Hardcoded UUID, dev use only |
| [`reset-test-data.ts`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/reset-test-data.ts) | Wipes and re-seeds test data | Dev testing utility only |
| [`test-user.js`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/test-user.js) | Checks a specific admin user | Calls `process.exit(0)` twice (bug), dev only |
| [`test_approve_api.js`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/test_approve_api.js) | Tests payout approve endpoint | Hardcoded UUIDs, dev test |
| [`test_new_payout_model.js`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/test_new_payout_model.js) | Tests new payout model logic | Dev test only |

### Backend – Internal Debug Scripts

| File | Purpose | Reason to Delete |
|------|---------|-----------------|
| [`src/scripts/debug-categories.ts`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/src/scripts/debug-categories.ts) | Dumps tenants + categories to console | Pure debug, not used in production |
| [`src/scripts/delete-camdew.ts`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/src/scripts/delete-camdew.ts) | Deletes specific tenant "CamDew" | One-off data cleanup, project-specific |

### Backend – Build Artifact (Text File)

| File | Reason to Delete |
|------|-----------------|
| [`build_output.txt`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/build_output.txt) | Build error log — a text file committed by accident. Not a source file. Should be in `.gitignore`. |

### Root Level – Prototype HTML

| File | Reason to Delete |
|------|-----------------|
| [`gethelp-technician-window_ex.html`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/gethelp-technician-window_ex.html) | A standalone static prototype/mockup of the Technician app UI (no backend connection). The actual Technician app exists at `technician/`. This is a design prototype only. |

### OS Metadata Files

These are macOS file system metadata files — completely useless on Windows and should never be committed to source control:

| File |
|------|
| [`GetHelp/.DS_Store`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/.DS_Store) |
| [`GetHelp/admin/.DS_Store`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/admin/.DS_Store) |
| [`GetHelp/backend/.DS_Store`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/.DS_Store) |
| [`GetHelp/technician/.DS_Store`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/technician/.DS_Store) |
| [`GetHelp/website/.DS_Store`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/website/.DS_Store) |

### Technician App – Unused CSS File

| File | Reason |
|------|--------|
| [`technician/src/App.css`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/technician/src/App.css) | **Not imported anywhere** — neither in `main.tsx` nor `App.tsx`. It contains only the default Vite scaffold CSS (`.logo`, `.card`, `.read-the-docs`). The app uses `index.css` instead. |

### Technician App – Unreferenced Page

| File | Reason |
|------|--------|
| [`technician/src/pages/LoginPage.tsx`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/technician/src/pages/LoginPage.tsx) | **Never imported or routed** — `App.tsx` defines routes for `AboutPage`, `DashboardPage`, `EarningsPage`, `ProfilePage`, and `NotFoundPage`. `LoginPage` is completely missing from the router. Login is handled via `AboutPage`. |

### Admin App – Unrouted Page

| File | Reason |
|------|--------|
| [`admin/src/pages/WebhooksPage.tsx`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/admin/src/pages/WebhooksPage.tsx) | **Never imported in `App.tsx`** — All other pages are imported and routed in App.tsx. `WebhooksPage` is an orphan — it exists but is never shown. |
| [`admin/src/pages/superadmin/PlatformBookingsPage.tsx`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/admin/src/pages/superadmin/PlatformBookingsPage.tsx) | **Never imported anywhere in the admin module** — Super Admin routes only register `SuperDashboardPage`, `TenantsPage`, and `PlatformSettingsPage`. This page is unreachable. |

---

## 🟡 Review Before Deleting – Likely Unnecessary

These files serve a legitimate purpose during setup/development but may not be needed going forward.

### Backend – Setup Scripts

| File | Notes |
|------|-------|
| [`src/scripts/seed-admin.ts`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/src/scripts/seed-admin.ts) | Seeds an initial admin user. Useful for fresh setup but shouldn't be in production builds. Keep if used via `npm run` script, otherwise delete. |
| [`src/scripts/seed-categories.ts`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/src/scripts/seed-categories.ts) | Seeds categories. Same as above. The main `prisma/seed.ts` already exists for this purpose. |
| [`src/scripts/seed-technician.ts`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/src/scripts/seed-technician.ts) | Seeds a demo technician. Overlaps with `prisma/seed.ts`. |
| [`backend/setup.sh`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/setup.sh) | Shell script for Linux/macOS setup — irrelevant on Windows. Keep for cross-platform team use only. |

### Documentation Overload

The project has **5 markdown documentation files** at the root level, which is excessive for a single project:

| File | Notes |
|------|-------|
| [`START_HERE.md`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/START_HERE.md) | Very minimal — just points to other docs. Redundant. |
| [`BEGINNER_GUIDE.md`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/BEGINNER_GUIDE.md) | Overlaps with `LOCAL_SETUP.md` and `README.md`. |
| [`COMPLETION_STATUS.md`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/COMPLETION_STATUS.md) | Development progress tracker — not needed in production. |
| [`LOCAL_SETUP.md`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/LOCAL_SETUP.md) | Useful, but content can be merged into `README.md`. |
| `backend/QUICKSTART.md` | Setup guide — merge into root README if possible. |

---

## 🟢 Files That Look Unused But Should Be Kept

| File | Why Keep |
|------|---------|
| [`backend/jest.config.js`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/jest.config.js) | Used by `npm test`. Keep for future test suite. |
| [`backend/src/utils/idempotency.ts`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/src/utils/idempotency.ts) | Used by `middleware/idempotency.ts` which is applied globally. |
| [`backend/prisma/seed.ts`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/backend/prisma/seed.ts) | Referenced in `package.json` `prisma.seed` — canonical seeder. |
| [`admin/src/components/ThemeToggle.tsx`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/admin/src/components/ThemeToggle.tsx) | **IS used** — imported by both `Layout.tsx` and `SuperAdminLayout.tsx`. |
| [`admin/src/hooks/useTheme.ts`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/admin/src/hooks/useTheme.ts) | Used by `ThemeToggle.tsx`. |
| [`start-all.bat`](file:///c:/nitesh_n/Project/Newgethelp/GetHelp/start-all.bat) | Useful Windows dev launcher for all 4 services. |

---

## Summary Count

| Category | Count |
|----------|-------|
| 🔴 Safe to Delete – Debug/test scripts | 14 |
| 🔴 Safe to Delete – Unused pages/components | 4 |
| 🔴 Safe to Delete – OS metadata (.DS_Store) | 5 |
| 🔴 Safe to Delete – Prototype HTML | 1 |
| 🔴 Safe to Delete – Build artifact | 1 |
| 🟡 Review before deleting | 8 |
| **Total flagged** | **~33 files** |

---

## Recommended Actions

1. **Add `.DS_Store` to `.gitignore`** at the root level immediately.
2. **Delete all `check_*.js`, `fix_*.js`, `test_*.js`, `reset_*.js`, `activate-tenant.js`** from the backend root.
3. **Delete `build_output.txt`** — add `*.txt` or specific name to `.gitignore`.
4. **Remove `gethelp-technician-window_ex.html`** from root — it's a mockup, not production code.
5. **Remove `technician/src/App.css`** — not imported anywhere.
6. **Remove or route `WebhooksPage.tsx` and `PlatformBookingsPage.tsx`** in admin.
7. **Remove or route `LoginPage.tsx`** in technician, or wire it up properly.
8. **Consolidate docs** into a single `README.md`.
