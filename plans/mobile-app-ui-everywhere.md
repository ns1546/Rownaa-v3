# Blueprint: Uber/Pathao-Grade Fluid Mobile App UI Across All Portals & Pages

**Objective:** Transform all 3 portals (`customer-panel.html`, `owner-panel.html`, `admin-panel.html`) and every public, booking, checkout, invoice, registration, and auth page (`css/design.css`, `index.html`, `find-cars.html`, `checkout.html`, `invoice.html`, `login.html`, `login-sliding.html`, `login-cinematic.html`, `register.html`, `driver-register.html`, `owner-register.html`) into a cohesive, native-feeling mobile app UI (Uber / Pathao standard) that adapts fluidly to **all** mobile widths (`320px`–`767px` portrait & landscape) and tablets (`768px`–`1024px`) without breaking any existing DOM IDs, JS hooks, or tests.

---

## 1. Core Architectural & UX Standards (Applied Universally)

1. **Fluid Viewport & Safe-Area Compliance:**
   - Every page `<meta name="viewport">` uses `width=device-width, initial-scale=1.0, viewport-fit=cover` (removing `maximum-scale=1.0, user-scalable=no` in `driver-register.html` for WCAG compliance).
   - Use `min-height: 100dvh` / `height: 100dvh` instead of `100vh` so iOS/Android dynamic browser bars never clip bottom bars or modals.
   - Respect `env(safe-area-inset-top)` and `env(safe-area-inset-bottom)` across sticky topbars, bottom navigation (`height: auto; min-height: calc(64px + env(safe-area-inset-bottom))`), bottom sheets, and sticky CTA bars.
   - Global overflow guard: `html, body { max-width: 100%; overflow-x: hidden; }` and `min-width: 0; overflow-wrap: anywhere;` on flex/grid children.

2. **Zero Fixed-Resolution Assumptions (Fluid `320px`–`1024px`):**
   - Replace hardcoded inline `grid-template-columns: repeat(4, 1fr)`, `1fr 1fr`, `1fr 380px`, `1.8fr 1.2fr 1fr auto`, `320px 1fr`, and `minmax(260px/300px/320px/340px/350px, 1fr)` with responsive CSS classes + fluid `minmax(min(100%, ...), 1fr)` and `clamp()` spacing/typography.
   - Breakpoint strategy:
     - `<= 1024px`: Tablet adaptation (collapsible/compact sidebar or top drawer, 2-col grids, stacked master-detail layouts, fluid drawers).
     - `<= 768px` (and `<= 900px` for editorial/booking pages): Native Mobile App Shell (fixed bottom nav bar, compact `56px` sticky app header, bottom-sheet modals, swipeable horizontal filter/tab rails, stacked card tables, sticky bottom CTA bars).
     - `<= 480px` & `<= 380px`: Ultra-compact phone tuning (`12px–14px` outer gutters, single-column grids, full-bleed bottom sheets, `min(calc(100vw - 24px), 340px)` popovers).
     - `(max-height: 540px) and (max-width: 900px)`: Landscape phone mode (compact `48px` header, scrollable modal/sheet bodies, adaptive map height `min(52dvh, 280px)`).

3. **Touch Targets, iOS Anti-Zoom & Tactile Feedback:**
   - All interactive buttons, pills, tabs, toggles, close (`×`) buttons, and nav items enforce `min-height: 44px` (and `min-width: 44px` for icon controls) on touch viewports.
   - All `<input>`, `<select>`, and `<textarea>` elements use `font-size: 16px` on `<= 900px` viewports to completely eliminate iOS Safari auto-zoom on focus.
   - Add crisp active press feedback (`transform: scale(0.97)` / opacity shift within `120ms`), disable hover-only cursor effects (`#cursor-light`, magnetic/runaway button dodge) on `(hover: none)` / touch devices, and provide `prefers-reduced-motion` fallbacks.

4. **Uber / Pathao Native App Patterns:**
   - **App Bottom Navigation (`.mobile-nav` / `.m-nav`)**: Frosted glass `rgba(10,10,10,0.94)` + `backdrop-filter: blur(20px)`, active top accent indicator pill, synced live notification/pending badges, and an accessible **Account / Profile / Logout / Portal Switch** sheet or drawer so mobile users are never trapped without logout/profile controls.
   - **Bottom-Sheet Modals**: Modals and `.slide-panel` drawers dock cleanly to the bottom on mobile (`border-radius: 22px 22px 0 0`, drag handle indicator, scrollable `max-height: 88dvh` body, sticky safe-area footer, outside-tap & Escape dismiss).
   - **Full-Screen Mobile Map Picker (`#custMapModal`, `#mapModal`)**: `100dvh` sheet on mobile with sticky search + GPS bar, `flex: 1` map canvas, non-overlapping floating controls (`3D`, `Theme`, `Locate`), truncated pin address pill, and sticky safe-area `"Set Location"` footer.
   - **Responsive Data Tables & Cards**: Dense admin/owner tables (`admin-panel.html`, `owner-panel.html`, `invoice.html`) support clean horizontal swipe indicators (`linear-gradient` scroll affordance + touch momentum) AND mobile-friendly stacked layouts where appropriate, fixing `.table-sms` `table-layout: fixed` collapse bug.
   - **Non-Blocking Mobile App Toasts & Swipeable Tab Rails**: Replace hidden scrollbars on multi-tab bars with snap-scroll horizontal rails (`scroll-snap-type: x proximity`) and clear active pill states.

---

## 2. Parallel Execution Lanes (Isolated File Surfaces)

### Lane 0 (Foundation — Serial Prerequisite): Shared Mobile App Design System
- **Files:** `css/mobile-app.css` (new), `js/mobile-ux.js` (new)
- **Deliverables:**
  - Unified mobile tokens, safe-area utilities, fluid bottom-sheet modal styles, frosted bottom-nav enhancements, `44px` touch target rules, `16px` mobile input anti-zoom rules, swipeable tab rail styles, dropdown viewport-clamping, responsive table wrapper scroll affordances, toast notification helper, and mobile drawer/backdrop/Escape lifecycle helpers.
  - Zero ID assumptions: `js/mobile-ux.js` inspects classes/DOM gracefully so every page works independently.

### Lane 1 (Parallel): Customer Portal (`customer-panel.html`)
- **Owner:** Frontend Specialist Agent A
- **Scope:** `customer-panel.html` ONLY
- **Key Fixes:**
  - Update `<meta viewport>` with `viewport-fit=cover`, link `css/mobile-app.css` + `js/mobile-ux.js`.
  - Fix undefined `--text-muted`, `html` font-size & `<16px` inputs on mobile, `44px` touch targets (`.btn-location-action`, `.btn-icon`, `.btn-sm`, `.trip-tab-pill`, `.seg-btn`, map buttons).
  - Fix `.panel` padding (`16px` mobile, `24px` tablet), `.stats-grid` (`2x2` mobile, `1fr` at `<=350px`), `.dash-layout` stack (`<=900px`), `.booking-container` stack (`<=1024px`), `.fleet-grid` (`1fr` mobile, `2` col tablet), `.grid-2` stack (`<=560px`), `.trip-row` fluid width (`min-width: 0`), `#ew-rows-container` mobile stack, field-header GPS/Map button wrap.
  - Fix `#notif-dropdown` & `#role-switcher-dropdown` viewport clipping (`right: 12px`, fluid `min(calc(100vw - 24px), 340px)`).
  - Add mobile sticky bottom booking fare + CTA bar on `#pnl-book`, horizontal swipeable `.svc-tabs` & `#cust-trip-tabs`, mobile profile quick-card + logout access, bottom-sheet styling for `#review-modal-panel` & `#ew-cross-sell-modal`, full-screen `100dvh` mobile map sheet for `#custMapModal`.
  - Fix latent bugs noted in audit: `#frm-tour` GPS calling `'tour'` vs `'hourly'`, `for="cust-booking-promo"` -> `for="cust-promo"`, sidebar Invoices double-highlight.
  - Preserve 100% of DOM IDs, `.mobile-nav`, and `window.*` JS hooks.

### Lane 2 (Parallel): Owner Portal (`owner-panel.html`)
- **Owner:** Frontend Specialist Agent B
- **Scope:** `owner-panel.html` ONLY
- **Key Fixes:**
  - Update `<meta viewport>` with `viewport-fit=cover`, link `css/mobile-app.css` + `js/mobile-ux.js`.
  - Define `--text-muted`, `@keyframes spin`, `.btn-sm`, fix `.st-pending` / `.pending` status badge, fix `16px` mobile input font-size & `>=44px` touch targets.
  - Remove/override inline grid bottlenecks: `#pnl-earnings` 4-col inline KPI grid (`2x2` tablet/phone, `1fr` ultra-narrow), `#pnl-profile` 2-col inline grid (stack `<=900px`), `makeCard()` booking card 4-col inline grid (responsive card layout on mobile/tablet), `#owner-doc-alert-banner` mobile stack, `#pnl-cars` / `#pnl-bookings` / `#pnl-earnings` toolbars wrap cleanly to full-width inputs on mobile.
  - Fix `.cc-docs` wrap, `#notif-dropdown` & `#role-switcher-dropdown` viewport clamping on `320px`, tablet (`769px–1024px`) compact sidebar (`220px`) & `24px` panel padding.
  - Upgrade `.mobile-nav` to safe-area aware with live pending booking badge sync (`#owner-mobile-booking-badge`) + mobile profile/logout access in `#pnl-profile` / header drawer.
  - Convert `#editBusinessModal`, `#addPaymentModal`, `#docRenewModal`, and `#addVehicleModal` into scrollable bottom sheets on mobile, fix `minmax(260px, 1fr)` photo/doc grids to `1fr` on `<560px` and flex upload rows (`min-width: 0`) so zero overflow occurs at `320px`.
  - Convert Owner Payouts table (`#pnl-earnings`) into responsive stacked cards on `<=768px` (or clean mobile card view synced with `renderOwnerBookings()`) while preserving `tbody#owner-payouts` DOM ID.

### Lane 3 (Parallel): Admin Portal (`admin-panel.html` + `js/admin-pricing.js`)
- **Owner:** Frontend Specialist Agent C
- **Scope:** `admin-panel.html`, `js/admin-pricing.js`
- **Key Fixes:**
  - Update `<meta viewport>` with `viewport-fit=cover`, link `css/mobile-app.css` + `js/mobile-ux.js`.
  - Fix undefined `--text-muted`, define `.btn-icon` (`44x44px` on mobile), fix `#btn-inv-add-vehicle` missing `.btn` class, fix `16px` mobile input font-size & `>=44px` tap targets.
  - Fix Mobile "More" Sidebar Drawer: add slide-in drawer CSS class (`.sidebar.mobile-drawer-open`), dark backdrop overlay, close `×` button, Escape & outside-tap dismiss, `100dvh` height so logout is never clipped, and zero sticky inline `display: none` breaking desktop resize! Sync pending badges onto `.mobile-nav`.
  - Fix tablet (`768px–1024px`) layout squeeze (compact `210px` sidebar or drawer toggle + `20px` panel padding).
  - Fix all inline grid/width overflow offenders: `#pnl-pay` 4-col KPI grid, `#pnl-content` 2-col grid, `#pnl-notif` 2-col grid, `#pnl-customer-profile` `320px 1fr` master-detail grid, `#pnl-profile` `minmax(340px, 1fr)`, universe `minmax(300px, 1fr)`, `#admin-cust-search` `width:300px`, non-wrapping toolbars in `#pnl-inventory`, `#pnl-books`, `#pnl-roles`, `#pnl-uni-bookings`, `#pnl-exp`.
  - Fix `.table-sms` `table-layout: fixed` message column collapse bug (`#pnl-notif`), add responsive scroll affordances + sticky first column / card readability across all 17+ tables, fix `#tb-ew-event` column count mismatch in `js/admin-pricing.js`, make `.page-tabs` swipeable rails with scroll affordance.
  - Upgrade all centered modals (`#addStaffModal`, `#planModal`, `#vehicleProfileModal`) and all `.slide-panel` drawers (`#slide-booking`, `#slide-staff-fleet-reg`, etc.) to mobile bottom-sheet / full-width scrollable drawers (`100dvh` / `92dvh`, `min-width: 0` on file+URL rows, `16px` padding, safe-area footers).

### Lane 4 (Parallel): Public, Booking, Checkout, Invoice, Registration & Auth Pages
- **Owner:** Frontend Specialist Agent D
- **Scope:** `css/design.css`, `index.html`, `find-cars.html`, `checkout.html`, `invoice.html`, `login.html`, `login-sliding.html`, `login-cinematic.html`, `register.html`, `driver-register.html`, `owner-register.html`
- **Key Fixes:**
  - `css/design.css` + `index.html`: implement `.nav-center.active` mobile slide-down/fullscreen drawer, `44px` `.nav-burger`, `16px` booking inputs, fix `.bf-wide` (`flex: 1 1 100%` on mobile), `.ts-title` (`flex: none`), `.os-actions` wrap, `.cyc-fleet-grid` fluid `minmax(min(100%, 300px), 1fr)`, hide `#cursor-light` on touch, move/reposition `#floating-portals-pill-wrap` above `.m-nav` on mobile, convert `#portalModal` & `#legalModal` to mobile bottom sheets with `1fr` grids at `320px`, add sticky/accessible mobile booking CTA.
  - `find-cars.html`: collapsible mobile filter drawer/sheet toggle button so vehicles appear immediately above the fold, fix `.fc-grid` `minmax(min(100%, 280px), 1fr)` overflow at `320px`, `16px` inputs, `>=44px` buttons, bottom-sheet `#b-modal`, compact mobile header, mobile bottom nav.
  - `checkout.html`: sticky bottom mobile fare + `"Confirm Booking"` CTA bar (with quick summary expand), compact mobile step progress pill bar (replacing hidden `.step-tracker`), stack `.checkout-wrap` `<=1024px`, fluid `.section-panel` / `.summary-card` padding, wrap `.field-header-actions` & `.ew-cat-row` (`1fr` on `<420px`), `100dvh` full-screen mobile `#mapModal` with flex canvas & safe-area footer, bottom-sheet `#vouchersModal`, `#authGateModal`, `#successScreen` (`max-height: 90dvh; overflow-y: auto`).
  - `invoice.html`: responsive `320px–1024px` card layout, `12px–16px` mobile padding, static/flex `.btn-print` + sticky mobile bottom action bar, `width: 100%` `.summary` on mobile, responsive `.table-wrap` scroll + stacked `.meta-grid`, `16px` lookup input.
  - `login.html` & `register.html`: tighten mobile padding, `44px` tap targets on demo quick-login rows & links, responsive `320px` demo rows.
  - `login-sliding.html`: full mobile & tablet responsive overhaul (`overflow-y: auto; min-height: 100dvh`, stack `.panels-container` as sleek top/bottom mode switch pill + full-width `100%` auth card, hide/reposition `.cinematic-car-wrapper`, disable runaway submit button dodging on touch devices `(hover: none)` / `<= 900px`!).
  - `login-cinematic.html`: `min-height: 100dvh; overflow-y: auto`, fluid card padding (`24px` on `<=480px`), stack `.card-back` `#regPhone` + `#regPasskey` on `<=480px`, disable `#cursor-light` & tilt on touch, add back-to-home nav link.
  - `driver-register.html`: fix `<meta viewport>` (remove `user-scalable=no` / `maximum-scale=1.0`, add `viewport-fit=cover`), `16px` `.f-control` on mobile, `>=44px` `.m-pill` & header pills & upload buttons, `1fr` `.upload-subgrid` at `<=420px`, sticky mobile progress bar + sticky bottom wizard navigation bar, bottom-sheet `#driver-settings-overlay`, fix `#success-correction-container` & `#bypass-mandatory-notice` overflow.
  - `owner-register.html`: responsive mobile nav collapse/compact links (no 4-link overflow), `16px` inputs, `>=44px` GPS/upload/remove buttons, `2x2` `#sv-photo-preview-grid` on mobile, `1fr` `#reg-pricing-preview` on `<480px`, sticky bottom `.w-actions` bar.

### Lane 5 (Final Verification & QA Gate)
- **Actions:**
  1. Run full Jest suite (`npm test`) — verify `02_ui_integrity_suite.test.js`, `08_axe_core_accessibility.test.js`, `requirements-v2.test.js`, and all functional/security suites pass 100%.
  2. Add & run a dedicated automated mobile-UI verification script/test checking across ALL 13 HTML files:
     - Valid `viewport-fit=cover` and NO `user-scalable=no`
     - Shared `css/mobile-app.css` & `js/mobile-ux.js` linked
     - All `getElementById` / `querySelector(#id)` integrity intact
     - Zero hardcoded unguarded `<16px` mobile inputs or uncollapsed wide inline grids
  3. Launch real headless browser / Playwright / Puppeteer verification (if available) or local server check across multiple mobile viewports (`320x568`, `360x800`, `390x844`, `430x932`, `667x375` landscape, `768x1024` tablet) against `customer-panel.html`, `owner-panel.html`, `admin-panel.html`, `index.html`, `find-cars.html`, `checkout.html`, `login-sliding.html` to verify `document.documentElement.scrollWidth <= window.innerWidth` (0px horizontal overflow)!
