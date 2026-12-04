# Rownaa Project File Map

Quick reference for finding any file in the project.

## 1. Portals (Core Dashboards)
- `customer-panel.html` — Customer Portal (Overview, Book Ride, My Trips, Fleet, Profile)
- `owner-panel.html` — Fleet Owner Portal (Home, Bookings, My Fleet/Cars, Earnings, Profile)
- `admin-panel.html` — Super Admin Command Center (Dash, Registrations, Bookings, Payments, Fleet Inventory, Pricing, SMS)

## 2. Public & Auth Pages
- `index.html` — Main landing page
- `find-cars.html` — Vehicle browse, filter & sort page
- `checkout.html` — Booking checkout & confirmation page
- `invoice.html` — Printable/viewable trip invoice
- `login-sliding.html` — Primary login / signup page
- `login.html` / `login-cinematic.html` / `register.html` — Alternate auth views
- `driver-register.html` — Driver / chauffeur onboarding wizard
- `owner-register.html` — Fleet partner registration page

## 3. Shared Frontend Assets
- `css/mobile-app.css` — Unified mobile & tablet UI stylesheet across all portals & pages
- `js/mobile-ux.js` — Shared mobile drawers, popover dismiss, card-table converter, and toasts
- `js/state.js` / `js/auth.js` — Client state hydration, session & RBAC helpers
- `desktop.css` / `mobile.css` / `main.js` — Core landing page styles & scripts
- `assets/` — Images and static media

## 4. Backend & Database
- `server.js` — Main Express + Socket.io server entry point
- `src/` — Backend routes, controllers, services, middleware, and app setup
- `services/` — Domain services (pricing, notifications, etc.)
- `db/` & `prisma/` — Database connection, schema, and migrations
- `database.js` / `seed.js` — SQLite helpers and test/dev data seeder

## 5. Tests & Verification
- `tests/` — Jest unit, integration, security, and web-testing-engine suites (`npm test`)

## 6. Documentation & Archives
- `docs/audits/` — Enterprise & security audit reports
- `docs/specs/` — Pricing & developer specifications (`.pdf`, `.docx`, extracted `.txt`)
- `docs/plans/` — Historical phase implementation plans
- `scripts/legacy/` — One-off migration/patch scripts and Google Sheets webhook
- `scratch/` — Temporary verification scripts, mobile screenshots, and `scratch/archives/`
