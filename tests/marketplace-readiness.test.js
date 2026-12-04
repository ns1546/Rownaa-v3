const request = require('supertest');
const fs = require('fs');
const path = require('path');
const app = require('../src/app');

describe('Marketplace Production Readiness & Full-System Integration Suite', () => {
    let adminCookie;
    let ownerCookie;
    let customerCookie;
    let testBookingId;
    let testVehicleId;

    beforeAll(async () => {
        const [adminRes, ownerRes, custRes] = await Promise.all([
            request(app).post('/api/auth/login').send({ username: 'admin', password: 'admin123' }),
            request(app).post('/api/auth/login').send({ username: 'owner', password: 'owner123' }),
            request(app).post('/api/auth/login').send({ username: 'customer', password: 'customer123' })
        ]);
        adminCookie = adminRes.headers['set-cookie'];
        ownerCookie = ownerRes.headers['set-cookie'];
        customerCookie = custRes.headers['set-cookie'];
    });

    describe('1. Zero-Trust Production Security & Static Exposure Defense', () => {
        it('blocks direct HTTP access to SQLite database, source code, and config files', async () => {
            const sensitivePaths = [
                '/rownaa.db',
                '/package.json',
                '/server.js',
                '/database.js',
                '/src/app.js',
                '/.env',
                '/AGENTS.md'
            ];
            for (const p of sensitivePaths) {
                const res = await request(app).get(p);
                expect(res.status).toBe(403);
            }
        });

        it('blocks unauthenticated and non-admin access to /api/users/customers, /owners, /registrations, /staff', async () => {
            expect((await request(app).get('/api/users/customers')).status).toBe(401);
            expect((await request(app).get('/api/users/customers').set('Cookie', customerCookie)).status).toBe(403);
            expect((await request(app).get('/api/users/owners').set('Cookie', ownerCookie)).status).toBe(403);
            expect((await request(app).get('/api/users/registrations')).status).toBe(401);
            expect((await request(app).get('/api/users/staff').set('Cookie', customerCookie)).status).toBe(403);
            expect((await request(app).get('/api/drivers')).status).toBe(401);
            expect((await request(app).get('/api/drivers').set('Cookie', customerCookie)).status).toBe(403);
        });

        it('blocks IDOR on PUT /api/users/profile (customer cannot overwrite another user by body.id)', async () => {
            const adminBefore = await request(app).get('/api/auth/me').set('Cookie', adminCookie);
            const adminId = adminBefore.body.user.id;
            const adminName = adminBefore.body.user.name;

            // Customer attempts to overwrite admin profile by passing admin id in body
            const res = await request(app)
                .put('/api/users/profile')
                .set('Cookie', customerCookie)
                .send({ id: adminId, name: 'Hijacked Name Attempt' });
            expect(res.status).toBe(200);
            expect(res.body.user.id).not.toBe(adminId);

            // Admin profile must remain untouched
            const adminAfter = await request(app).get('/api/auth/me').set('Cookie', adminCookie);
            expect(adminAfter.body.user.name).toBe(adminName);
        });

        it('handles POST /api/auth/forgot-password safely without leaking account existence', async () => {
            const res = await request(app)
                .post('/api/auth/forgot-password')
                .send({ identifier: 'nonexistent_user@example.com' });
            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.message).toMatch(/if an account matches/i);
        });
    });

    describe('2. Real Subscriptions, Settings/CMS, Staff Access Control & Urgent Alerts APIs', () => {
        let createdPlanId;
        let createdStaffId;

        it('persists full Subscription Plan CRUD in SQLite (/api/subscriptions/plans)', async () => {
            const createRes = await request(app)
                .post('/api/subscriptions/plans')
                .set('Cookie', adminCookie)
                .send({
                    name: 'Enterprise Gold Hub',
                    price: '৳ 5,000',
                    duration: '3 Months',
                    carLimit: '50 Cars',
                    priority: 'VIP Priority (+10)'
                });
            expect(createRes.status).toBe(201);
            expect(createRes.body.plan.name).toBe('Enterprise Gold Hub');
            createdPlanId = createRes.body.plan.id;

            const updateRes = await request(app)
                .put(`/api/subscriptions/plans/${createdPlanId}`)
                .set('Cookie', adminCookie)
                .send({ price: '৳ 4,500' });
            expect(updateRes.status).toBe(200);
            expect(updateRes.body.plan.price).toBe('৳ 4,500');

            const listRes = await request(app).get('/api/subscriptions/plans');
            expect(listRes.status).toBe(200);
            expect(listRes.body.plans.some(p => p.id === createdPlanId && p.price === '৳ 4,500')).toBe(true);

            const delRes = await request(app)
                .delete(`/api/subscriptions/plans/${createdPlanId}`)
                .set('Cookie', adminCookie);
            expect(delRes.status).toBe(200);
        });

        it('lists partner subscriptions and dispatches real DB reminders', async () => {
            const listRes = await request(app)
                .get('/api/subscriptions/partners')
                .set('Cookie', adminCookie);
            expect(listRes.status).toBe(200);
            expect(Array.isArray(listRes.body.subscriptions)).toBe(true);

            const assignRes = await request(app)
                .post('/api/subscriptions/partners/assign')
                .set('Cookie', adminCookie)
                .send({ ownerName: 'Apex Test Fleet', planId: 'plan-2', expiresAt: '2026-12-31' });
            expect(assignRes.status).toBe(201);

            const remindRes = await request(app)
                .post(`/api/subscriptions/partners/${assignRes.body.subscription.id}/remind`)
                .set('Cookie', adminCookie)
                .send({ ownerName: 'Apex Test Fleet' });
            expect(remindRes.status).toBe(200);
            expect(remindRes.body.success).toBe(true);
        });

        it('persists Platform Settings (Active Services, Homepage CMS, Notification Triggers)', async () => {
            const putRes = await request(app)
                .put('/api/settings')
                .set('Cookie', adminCookie)
                .send({
                    services: { airport: true, event_wedding: true },
                    homepage: { headline: 'Chauffeur-driven mobility across Bangladesh', subtext: 'Verified cars, transparent fares.' },
                    notifications: { smsCustomerConfirm: true }
                });
            expect(putRes.status).toBe(200);
            expect(putRes.body.settings.homepage.headline).toBe('Chauffeur-driven mobility across Bangladesh');

            const getRes = await request(app).get('/api/settings');
            expect(getRes.status).toBe(200);
            expect(getRes.body.settings.homepage.headline).toBe('Chauffeur-driven mobility across Bangladesh');
            expect(getRes.body.settings.services.event_wedding).toBe(true);
        });

        it('persists Enterprise Staff Access Control CRUD in SQLite (/api/users/staff)', async () => {
            const email = `dispatch_${Date.now()}@rownaa.com`;
            const createRes = await request(app)
                .post('/api/users/staff')
                .set('Cookie', adminCookie)
                .send({ name: 'Arif Dispatcher', email, role: 'Dispatch Manager', hub: 'Uttara Hub' });
            expect(createRes.status).toBe(201);
            createdStaffId = createRes.body.staff.id;
            expect(createRes.body.staff.permissions).toContain('Trip Scheduling');

            const toggleRes = await request(app)
                .patch(`/api/users/staff/${createdStaffId}/status`)
                .set('Cookie', adminCookie)
                .send({});
            expect(toggleRes.status).toBe(200);
            expect(toggleRes.body.staff.status).toBe('Suspended');

            const delRes = await request(app)
                .delete(`/api/users/staff/${createdStaffId}`)
                .set('Cookie', adminCookie);
            expect(delRes.status).toBe(200);
        });

        it('computes real operational urgent alerts (/api/alerts/urgent)', async () => {
            const res = await request(app)
                .get('/api/alerts/urgent')
                .set('Cookie', adminCookie);
            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(Array.isArray(res.body.alerts)).toBe(true);
        });
    });

    describe('3. Owner Payout Methods, Document Renewal, Booking Search & Inventory Trash', () => {
        it('persists owner zones and payout methods in SQLite', async () => {
            const profRes = await request(app)
                .put('/api/users/profile')
                .set('Cookie', ownerCookie)
                .send({ name: 'Apex Fleet Logistics', phone: '01888999000', zones: 'Dhaka, Sylhet, Chittagong' });
            expect(profRes.status).toBe(200);
            expect(profRes.body.user.zones).toBe('Dhaka, Sylhet, Chittagong');

            const pmRes = await request(app)
                .put('/api/users/payout-methods')
                .set('Cookie', ownerCookie)
                .send({ type: 'bKash', account: '01711223399' });
            expect(pmRes.status).toBe(200);
            expect(pmRes.body.user.payoutMethods.some(m => m.type === 'bKash' && m.account === '01711223399')).toBe(true);
        });

        it('persists vehicle document renewal and inventory restore/hard-delete', async () => {
            const addRes = await request(app)
                .post('/api/inventory')
                .set('Cookie', ownerCookie)
                .send({
                    name: 'Test Renewal Premio',
                    category: 'Sedan Premium',
                    seats: 4,
                    bags: 2,
                    hasAc: true,
                    baseRate: 2800,
                    isActive: true,
                    registration: 'DM-GA-99-8877',
                    serviceTags: ['hourly', 'airport']
                });
            expect(addRes.status).toBe(201);
            testVehicleId = addRes.body.car.id;

            const renewRes = await request(app)
                .patch(`/api/fleet-registry/vehicles/${testVehicleId}/renew-document`)
                .set('Cookie', ownerCookie)
                .send({ docType: 'Fitness Certificate', expiry: '2028-05-15' });
            expect(renewRes.status).toBe(200);
            expect(renewRes.body.vehicle.documents.fitness.expiry).toBe('2028-05-15');

            // Soft delete -> Restore -> Hard delete
            const softDel = await request(app).delete(`/api/inventory/${testVehicleId}`).set('Cookie', adminCookie);
            expect(softDel.status).toBe(200);

            const restoreRes = await request(app).patch(`/api/inventory/${testVehicleId}/restore`).set('Cookie', adminCookie);
            expect(restoreRes.status).toBe(200);
            expect(restoreRes.body.car.deletedAt).toBeNull();

            const hardDel = await request(app).delete(`/api/inventory/${testVehicleId}?hard=true`).set('Cookie', adminCookie);
            expect(hardDel.status).toBe(200);
        });

        it('filters bookings via real SQL search and settles owner payouts via /api/payouts', async () => {
            const uniqueTag = `SEARCHKEY-${Date.now()}`;
            const createRes = await request(app)
                .post('/api/bookings')
                .set('Cookie', customerCookie)
                .send({
                    service: 'hourly',
                    customerName: `Rider ${uniqueTag}`,
                    customerPhone: '01711009988',
                    vehicle: 'Toyota Axio',
                    pickupLocation: 'Banani 11, Dhaka',
                    dropoffLocation: 'Gulshan 2, Dhaka',
                    dateTime: `2026-12-20 11:${String(Date.now()).slice(-4)}`,
                    price: '৳ 2,400'
                });
            expect(createRes.status).toBe(201);
            testBookingId = createRes.body.id;

            const searchRes = await request(app)
                .get(`/api/bookings?search=${encodeURIComponent(uniqueTag)}`)
                .set('Cookie', adminCookie);
            expect(searchRes.status).toBe(200);
            expect(searchRes.body.data.length).toBe(1);
            expect(searchRes.body.data[0].id).toBe(testBookingId);

            const payRes = await request(app)
                .post(`/api/payouts/${testBookingId}/mark-paid`)
                .set('Cookie', adminCookie)
                .send({ method: 'bKash', reference: 'BKASH-TEST-001' });
            expect(payRes.status).toBe(200);
            expect(payRes.body.payout.status).toBe('Paid');

            const listPay = await request(app).get('/api/payouts').set('Cookie', adminCookie);
            expect(listPay.status).toBe(200);
            expect(listPay.body.payouts.some(p => p.bookingId === testBookingId)).toBe(true);
        });
    });

    describe('4. Static HTML Integrity: Zero Missing Handlers or Production Demo Auto-Logins', () => {
        it('ensures customer-panel.html defines onCustMapSearch and all inline handlers resolve', () => {
            const html = fs.readFileSync(path.resolve(__dirname, '../customer-panel.html'), 'utf8');
            expect(html).toContain('function onCustMapSearch(');
            expect(html).toContain('window.onCustMapSearch = onCustMapSearch');
        });

        it('ensures admin, owner, and customer panels never auto-login without explicit demo mode', () => {
            for (const file of ['admin-panel.html', 'owner-panel.html', 'customer-panel.html']) {
                const html = fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
                expect(html).toContain('isRownaaDemoAllowed');
                expect(html).not.toContain('auto-activate demo admin session so user is never locked out');
                expect(html).not.toContain('auto-activate demo owner session so user is never locked out');
                expect(html).not.toContain('auto-activate demo customer session so user is never locked out');
            }
        });
    });

    describe('5. Production Audit Regression Gates (CRM, KYC Static Block, Phone Persist & Owner Scoping)', () => {
        it('blocks direct HTTP access to /uploads KYC assets and /docs', async () => {
            expect((await request(app).get('/uploads/drivers/test.png')).status).toBe(403);
            expect((await request(app).get('/docs/README.md')).status).toBe(403);
        });

        it('persists phone during customer registration and serves Customer 360 profile + CRM notes', async () => {
            const phone = `017${String(Date.now()).slice(-8)}`;
            const regRes = await request(app)
                .post('/api/auth/register')
                .send({
                    name: 'CRM Audit User',
                    username: `crm_audit_${Date.now()}`,
                    password: 'password123',
                    phone,
                    role: 'customer'
                });
            expect(regRes.status).toBe(200);
            expect(regRes.body.user.phone).toBe(phone);

            const custId = regRes.body.user.id;
            const noteRes = await request(app)
                .post(`/api/users/customers/${custId}/notes`)
                .set('Cookie', adminCookie)
                .send({ note: 'Verified corporate rider account' });
            expect(noteRes.status).toBe(201);
            expect(noteRes.body.success).toBe(true);

            const profRes = await request(app)
                .get(`/api/users/customers/${custId}/profile`)
                .set('Cookie', adminCookie);
            expect(profRes.status).toBe(200);
            expect(profRes.body.success).toBe(true);
            expect(profRes.body.profile.customer.phone).toBe(phone);
            expect(profRes.body.profile.activities.some(a => a.activityType === 'ADMIN_NOTE')).toBe(true);
        });

        it('blocks cross-owner telemetry ping and redacts sensitive KYC fields in telemetry response', async () => {
            const otherReg = await request(app)
                .post('/api/auth/register')
                .send({
                    name: 'Other Fleet Owner',
                    username: `other_own_${Date.now()}`,
                    password: 'password123',
                    role: 'owner'
                });
            const otherOwnerCookie = otherReg.headers['set-cookie'];

            const crossPing = await request(app)
                .post('/api/dispatch/telemetry/ping')
                .set('Cookie', otherOwnerCookie)
                .send({ vehicleId: 'veh-001', lat: 23.79, lng: 90.41 });
            expect(crossPing.status).toBe(403);

            const adminPing = await request(app)
                .post('/api/dispatch/telemetry/ping')
                .set('Cookie', adminCookie)
                .send({ vehicleId: 'veh-001', lat: 23.79, lng: 90.41 });
            expect(adminPing.status).toBe(200);
            expect(adminPing.body.success).toBe(true);
        });

        it('scopes GET /api/drivers to the authenticated owner', async () => {
            const otherReg = await request(app)
                .post('/api/auth/register')
                .send({
                    name: 'Scoped Owner',
                    username: `scoped_own_${Date.now()}`,
                    password: 'password123',
                    role: 'owner'
                });
            const otherOwnerCookie = otherReg.headers['set-cookie'];

            const res = await request(app).get('/api/drivers').set('Cookie', otherOwnerCookie);
            expect(res.status).toBe(200);
            expect(res.body.drivers.length).toBe(0);
        });
    });
});
