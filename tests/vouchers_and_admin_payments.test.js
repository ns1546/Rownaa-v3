const request = require('supertest');
const fs = require('fs');
const path = require('path');
const app = require('../src/app');

describe('Admin-Only Vouchers, Manual Payment Controls & Anti-Demo Guarantees', () => {
    let adminCookie;
    let customerCookie;
    let createdVoucherId;
    let expiredVoucherId;

    beforeAll(async () => {
        const [aRes, cRes] = await Promise.all([
            request(app).post('/api/auth/login').send({ username: 'admin', password: 'admin123' }),
            request(app).post('/api/auth/login').send({ username: 'customer', password: 'customer123' })
        ]);
        adminCookie = aRes.headers['set-cookie'];
        customerCookie = cRes.headers['set-cookie'];
    });

    afterAll(async () => {
        // Restore test-safe defaults so other suites remain unaffected
        if (createdVoucherId) {
            await request(app).delete(`/api/vouchers/${createdVoucherId}`).set('Cookie', adminCookie).catch(() => {});
        }
        if (expiredVoucherId) {
            await request(app).delete(`/api/vouchers/${expiredVoucherId}`).set('Cookie', adminCookie).catch(() => {});
        }
        await request(app)
            .put('/api/settings')
            .set('Cookie', adminCookie)
            .send({
                services: {
                    airport: true,
                    hourly: true,
                    ambulance: true,
                    event_wedding: true,
                    intercity: true,
                    corporate: true,
                    tour: true
                },
                payments: {
                    cashEnabled: true,
                    manualEnabled: true,
                    manualBkashEnabled: true,
                    manualNagadEnabled: true,
                    manualBankEnabled: false,
                    automatedEnabled: false,
                    defaultMethod: 'mfs'
                }
            })
            .catch(() => {});
    });

    describe('1. Admin Voucher CRUD & Enforcement', () => {
        const code = `EIDSPEC${Date.now().toString().slice(-4)}`;
        const expCode = `EXP${Date.now().toString().slice(-4)}`;

        it('blocks customer from listing or creating admin vouchers', async () => {
            const listRes = await request(app).get('/api/vouchers').set('Cookie', customerCookie);
            expect(listRes.status).toBe(403);

            const postRes = await request(app)
                .post('/api/vouchers')
                .set('Cookie', customerCookie)
                .send({ code, title: 'Unauthorized Promo', discountType: 'pct', discountValue: 20 });
            expect(postRes.status).toBe(403);
        });

        it('allows admin to create a capped percentage voucher scoped to airport', async () => {
            const res = await request(app)
                .post('/api/vouchers')
                .set('Cookie', adminCookie)
                .send({
                    code,
                    title: 'Eid Airport Transfer',
                    description: 'Admin test voucher',
                    discountType: 'pct',
                    discountValue: 20,
                    maxDiscount: 300,
                    minFare: 1000,
                    applicableService: 'airport',
                    isActive: true
                });
            expect(res.status).toBe(201);
            expect(res.body.success).toBe(true);
            expect(res.body.voucher.code).toBe(code);
            createdVoucherId = res.body.voucher.id;
        });

        it('exposes admin-created active voucher on GET /api/vouchers/active', async () => {
            const res = await request(app).get('/api/vouchers/active');
            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            const found = (res.body.vouchers || []).find(v => v.code === code);
            expect(found).toBeDefined();
            expect(found.title).toBe('Eid Airport Transfer');
        });

        it('validates cap, minFare, and service scope on POST /api/vouchers/validate', async () => {
            // Valid on airport 2500 -> 20% = 500 capped to 300
            const okRes = await request(app)
                .post('/api/vouchers/validate')
                .send({ code, service: 'airport', amount: 2500 });
            expect(okRes.status).toBe(200);
            expect(okRes.body.valid).toBe(true);
            expect(okRes.body.discountAmount).toBe(300);

            // Wrong service
            const wrongSvc = await request(app)
                .post('/api/vouchers/validate')
                .send({ code, service: 'intercity', amount: 2500 });
            expect(wrongSvc.status).toBe(400);
            expect(wrongSvc.body.valid).toBe(false);

            // Below minFare
            const lowFare = await request(app)
                .post('/api/vouchers/validate')
                .send({ code, service: 'airport', amount: 500 });
            expect(lowFare.status).toBe(400);
            expect(lowFare.body.valid).toBe(false);
        });

        it('rejects expired voucher and paused voucher cleanly', async () => {
            const expRes = await request(app)
                .post('/api/vouchers')
                .set('Cookie', adminCookie)
                .send({
                    code: expCode,
                    title: 'Old Expired Offer',
                    discountType: 'flat',
                    discountValue: 150,
                    expiresAt: '2020-01-01T00:00:00.000Z',
                    isActive: true
                });
            expect(expRes.status).toBe(201);
            expiredVoucherId = expRes.body.voucher.id;

            const valExp = await request(app)
                .post('/api/vouchers/validate')
                .send({ code: expCode, service: 'hourly', amount: 2000 });
            expect(valExp.status).toBe(400);
            expect(valExp.body.valid).toBe(false);

            // Toggle created voucher OFF (paused)
            const togRes = await request(app)
                .patch(`/api/vouchers/${createdVoucherId}/toggle`)
                .set('Cookie', adminCookie);
            expect(togRes.status).toBe(200);
            expect(togRes.body.voucher.isActive).toBe(false);

            const valPaused = await request(app)
                .post('/api/vouchers/validate')
                .send({ code, service: 'airport', amount: 2500 });
            expect(valPaused.status).toBe(400);

            // Reactivate for booking test
            await request(app).patch(`/api/vouchers/${createdVoucherId}/toggle`).set('Cookie', adminCookie);
        });

        it('records voucher redemption on booking creation', async () => {
            const bkRes = await request(app)
                .post('/api/bookings')
                .set('Cookie', customerCookie)
                .send({
                    service: 'airport',
                    vehicle: 'Toyota Axio',
                    pickupLocation: 'Gulshan 2',
                    dropoffLocation: 'HSIA Terminal 1',
                    zone: 'zone3',
                    dateTime: `2026-12-28 09:00 (${Date.now()})`,
                    promoCode: code
                });
            expect(bkRes.status).toBe(201);
            expect(bkRes.body.booking.promoCode).toBe(code);
            expect(bkRes.body.booking.discountAmount).toBeGreaterThan(0);
            expect(bkRes.body.booking.discountAmount).toBeLessThanOrEqual(300);

            const vList = await request(app).get('/api/vouchers').set('Cookie', adminCookie);
            const updatedV = (vList.body.vouchers || []).find(v => v.code === code);
            expect(updatedV.usedCount).toBeGreaterThanOrEqual(1);
        });
    });

    describe('2. Manual Payment Controls & Service Toggles', () => {
        it('returns per-channel accountType, instructions, defaultMethod and keeps gateway hidden when disabled', async () => {
            await request(app)
                .put('/api/settings')
                .set('Cookie', adminCookie)
                .send({
                    payments: {
                        automatedEnabled: false,
                        manualBankEnabled: false,
                        manualBkashNumber: '01888-112233',
                        manualBkashType: 'merchant',
                        manualBkashInstructions: 'Use Make Payment and put booking ref',
                        defaultMethod: 'mfs'
                    }
                });

            const res = await request(app).get('/api/payments/methods');
            expect(res.status).toBe(200);
            expect(res.body.controls.automatedEnabled).toBe(false);
            expect(res.body.anyGatewayConfigured).toBe(false);
            expect(res.body.controls.defaultMethod).toBe('mfs');

            const bkash = res.body.manual.find(m => m.id === 'bkash_manual');
            expect(bkash).toBeDefined();
            expect(bkash.accountNumber).toBe('01888-112233');
            expect(bkash.accountType).toBe('merchant');
            expect(bkash.instructions).toContain('Make Payment');

            const bank = res.body.manual.find(m => m.id === 'bank_manual');
            expect(bank.enabled).toBe(false);
        });

        it('rejects new bookings for a service disabled by Admin', async () => {
            await request(app)
                .put('/api/settings')
                .set('Cookie', adminCookie)
                .send({ services: { tour: false } });
            try {
                const res = await request(app)
                    .post('/api/bookings')
                    .set('Cookie', customerCookie)
                    .send({
                        service: 'tour',
                        routeId: 'rt_cox',
                        pickupLocation: 'Dhaka',
                        dropoffLocation: "Cox's Bazar",
                        dateTime: `2026-12-29 07:00 (${Date.now()})`
                    });
                expect(res.status).toBe(400);
                expect(res.body.error).toMatch(/turned off|disabled/i);
            } finally {
                await request(app)
                    .put('/api/settings')
                    .set('Cookie', adminCookie)
                    .send({ services: { tour: true } });
            }
        });
    });

    describe('3. Anti-Demo HTML & Frontend Asset Hygiene', () => {
        const readHtml = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

        it('checkout.html has no hardcoded merchant numbers or static 5-voucher cards', () => {
            const html = readHtml('checkout.html');
            expect(html).not.toContain('01712-769622');
            expect(html).not.toContain('5 Active');
            expect(html).not.toContain('WELCOME50');
            expect(html).not.toContain('AIRPORTVIP');
            expect(html).not.toContain('INTERCITY10');
            expect(html).toContain('id="bvh-active-count"');
            expect(html).toContain('id="pm-gateway"');
            expect(html).toContain('style="display:none;"');
        });

        it('customer-panel.html has no hardcoded merchant numbers or static VOUCHERS dictionary', () => {
            const html = readHtml('customer-panel.html');
            expect(html).not.toContain('01712-769622');
            expect(html).not.toContain('const VOUCHERS = {');
            expect(html).toContain('/api/vouchers/validate');
            expect(html).toContain('cust-manual-channel-pills');
        });

        it('admin-panel.html exposes Voucher Manager, Payment Account Type/Instructions, Financials & 7 Service Toggles without DEFAULT_PLANS', () => {
            const html = readHtml('admin-panel.html');
            expect(html).toContain('id="pnl-vouchers"');
            expect(html).toContain('id="admin-vouchers-list"');
            expect(html).toContain('id="voucherModal"');
            expect(html).toContain('id="pay-cfg-manualBkashType"');
            expect(html).toContain('id="pay-cfg-manualBkashInstructions"');
            expect(html).toContain('id="fin-cfg-vatPercent"');
            expect(html).toContain('id="svc-toggle-intercity"');
            expect(html).toContain('id="svc-toggle-corporate"');
            expect(html).toContain('id="svc-toggle-tour"');
            expect(html).not.toContain('const DEFAULT_PLANS');
        });

        it('driver-register.html removes hardcoded Google Apps Script PII webhook and bypass notice banner', () => {
            const html = readHtml('driver-register.html');
            expect(html).not.toContain('AKfycbxdX4MS7brwNAnEy3i63mo4X2BTKWi-B91AL3p-MA4qEUVUzp9kfkZehIMLqwmn3sBCvA');
            expect(html).not.toContain('id="bypass-mandatory-notice"');
        });
    });
});
