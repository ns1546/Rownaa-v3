const request = require('supertest');
const fs = require('fs');
const path = require('path');
const app = require('../src/app');
const db = require('../src/config/db');
const smsService = require('../src/modules/sms/sms.service');
const emailService = require('../src/infrastructure/emailService');

describe('5-Area Deep Security Hardening Regression Suite', () => {
    let adminCookie;
    let customerCookie;

    beforeAll(async () => {
        const [aRes, cRes] = await Promise.all([
            request(app).post('/api/auth/login').send({ username: 'admin', password: 'admin123' }),
            request(app).post('/api/auth/login').send({ username: 'customer', password: 'customer123' })
        ]);
        adminCookie = aRes.headers['set-cookie'];
        customerCookie = cRes.headers['set-cookie'];
    });

    describe('1. Login Attempts, Account Lockout & Reset Cooldown', () => {
        const lockUser = `lock_test_${Date.now()}`;

        beforeAll(async () => {
            await request(app).post('/api/auth/register').send({
                name: 'Lockout User',
                username: lockUser,
                email: `${lockUser}@example.com`,
                password: 'StrongPassword123',
                role: 'customer'
            });
        });

        it('locks target account after 5 consecutive failed logins regardless of IP', async () => {
            for (let i = 0; i < 5; i++) {
                const res = await request(app)
                    .post('/api/auth/login')
                    .send({ username: lockUser, password: 'WrongPassword123' });
                expect(res.status).toBe(400);
                expect(res.body.error).toBe('Invalid credentials');
            }

            const lockedRes = await request(app)
                .post('/api/auth/login')
                .send({ username: lockUser, password: 'StrongPassword123' });
            expect(lockedRes.status).toBe(429);
            expect(lockedRes.body.error).toMatch(/Too many failed login attempts/i);
        });

        it('enforces cooldown on repeated forgot-password OTP requests', async () => {
            const fpUser = `fp_cool_${Date.now()}`;
            await request(app).post('/api/auth/register').send({
                name: 'Cooldown User',
                username: fpUser,
                email: `${fpUser}@example.com`,
                password: 'StrongPassword123',
                role: 'customer'
            });

            const first = await request(app)
                .post('/api/auth/forgot-password')
                .send({ identifier: `${fpUser}@example.com` });
            expect(first.status).toBe(200);

            const second = await request(app)
                .post('/api/auth/forgot-password')
                .send({ identifier: `${fpUser}@example.com` });
            expect(second.status).toBe(429);
        });
    });

    describe('2. Password Validation & OTP Redaction in Logs', () => {
        it('rejects whitespace-only passwords on registration', async () => {
            const res = await request(app)
                .post('/api/auth/register')
                .send({
                    name: 'Space Pass',
                    username: `sp_${Date.now()}`,
                    password: '      ',
                    role: 'customer'
                });
            expect(res.status).toBe(400);
        });

        it('redacts 6-digit OTPs from sms_logs and email_logs / email subject', async () => {
            const secretCode = '839201';
            const phone = `017${Date.now().toString().slice(-8)}`;
            const smsRec = await smsService.dispatch({
                recipient: phone,
                recipientRole: 'customer',
                message: `Rownaa Verification Code: ${secretCode}`,
                type: 'verification_otp'
            });
            expect(smsRec.message).not.toContain(secretCode);
            expect(smsRec.message).toContain('******');

            const emailAddr = `otp_log_${Date.now()}@example.com`;
            await emailService.sendVerificationCode({
                email: emailAddr,
                name: 'OTP Check',
                code: secretCode
            });
            const loggedEmail = await db.queryOne(
                'SELECT subject FROM email_logs WHERE LOWER(recipient) = LOWER(?) ORDER BY createdAt DESC LIMIT 1',
                [emailAddr]
            );
            expect(loggedEmail).toBeTruthy();
            expect(loggedEmail.subject).not.toContain(secretCode);
        });
    });

    describe('3. Server-Side Validation, Static Traversal & Fare Tampering', () => {
        it('blocks normalized static traversal to backend files with 403', async () => {
            const r1 = await request(app).get('//src/config/env.js');
            expect(r1.status).toBe(403);
            const r2 = await request(app).get('/assets/../src/config/env.js');
            expect(r2.status).toBe(403);
            const r3 = await request(app).get('/rownaa-web/index.html');
            expect(r3.status).toBe(403);
        });

        it('ignores client-supplied advancePaid when customer confirms quote', async () => {
            const createRes = await request(app)
                .post('/api/bookings')
                .set('Cookie', customerCookie)
                .send({
                    service: 'Event & Wedding',
                    serviceType: 'event_wedding',
                    subType: 'wedding_guest',
                    pickupLocation: 'Gulshan 2, Dhaka',
                    dropoffLocation: 'Banani, Dhaka',
                    vehicleRows: [{ category: 'sedan_economy', quantity: 2 }],
                    dateTime: `2027-01-12 10:00 (${Date.now()})`
                });
            expect(createRes.status).toBe(201);
            const bkId = createRes.body.id;

            const quoteRes = await request(app)
                .patch(`/api/bookings/${bkId}/quote`)
                .set('Cookie', adminCookie)
                .send({ carFare: 20000, advancePercent: 25 });
            expect(quoteRes.status).toBe(200);
            const realAdvance = quoteRes.body.booking.advanceAmount;
            expect(realAdvance).toBe(5000);

            const confirmRes = await request(app)
                .post(`/api/bookings/${bkId}/confirm-quote`)
                .set('Cookie', customerCookie)
                .send({ paymentMethod: 'bKash', advancePaid: 1 });
            expect(confirmRes.status).toBe(400); // strict Zod schema rejects unknown advancePaid!
        });

        it('rejects SVG data URIs in homepage banner settings and driver KYC upload', async () => {
            const badBanner = await request(app)
                .put('/api/settings')
                .set('Cookie', adminCookie)
                .send({ homepage: { bannerImage: 'data:image/svg+xml,<svg onload=alert(1)>' } });
            expect(badBanner.status).toBe(400);

            const badDrv = await request(app)
                .post('/api/drivers/apply')
                .send({
                    name: 'Test Driver',
                    phone: `018${Date.now().toString().slice(-8)}`,
                    photo: 'data:image/svg+xml;base64,PHN2Zy8+'
                });
            expect(badDrv.status).toBe(400);
        });

        it('rejects payoutMethod type XSS characters and validates reviews strictly', async () => {
            const badPm = await request(app)
                .put('/api/users/payout-methods')
                .set('Cookie', customerCookie)
                .send({ type: "bKash');alert(1);//", account: '01711112222' });
            expect(badPm.status).toBe(400);

            const badRev = await request(app)
                .post('/api/reviews')
                .set('Cookie', customerCookie)
                .send({ comment: 'Missing rating field' });
            expect(badRev.status).toBe(400);
        });
    });

    describe('4. Error Hygiene, Enumeration & RBAC Continuity', () => {
        it('returns clean 400 on malformed JSON without internal error leaks', async () => {
            const res = await request(app)
                .post('/api/auth/login')
                .set('Content-Type', 'application/json')
                .send('{"username": "admin",');
            expect(res.status).toBe(400);
            expect(res.body.error).toBe('Malformed JSON request payload.');
        });

        it('uses generic non-enumerating errors on email verification & resend', async () => {
            const vRes = await request(app)
                .post('/api/auth/verify-email')
                .send({ email: `nonexistent_${Date.now()}@example.com`, code: '123456' });
            expect(vRes.status).toBe(400);
            expect(vRes.body.error).toBe('Invalid verification code or account.');

            const rRes = await request(app)
                .post('/api/auth/resend-verification')
                .send({ identifier: 'admin' });
            expect(rRes.status).toBe(200);
            expect(rRes.body.alreadyVerified).toBeUndefined();
            expect(rRes.body.message).toMatch(/eligible unverified account/i);
        });

        it('strips non-admin approvalStatus on POST /api/fleet-registry/owner-add-vehicle', async () => {
            const ownerUser = `pend_own_${Date.now()}`;
            const regRes = await request(app).post('/api/auth/register').send({
                name: 'Pending Partner',
                username: ownerUser,
                password: 'StrongPassword123',
                role: 'owner'
            });
            expect(regRes.status).toBe(200);
            const pendCookie = regRes.headers['set-cookie'];

            const addRes = await request(app)
                .post('/api/fleet-registry/owner-add-vehicle')
                .set('Cookie', pendCookie)
                .send({ name: 'Rogue Car', category: 'Sedan', baseRate: 100, approvalStatus: 'approved' });
            expect(addRes.status).toBe(201);
            expect(addRes.body.vehicle.approvalStatus).toBe('pending');
        });

        it('blocks linking existing customer account via POST /api/drivers', async () => {
            const custPhone = `019${Date.now().toString().slice(-8)}`;
            await request(app).post('/api/auth/register').send({
                name: 'Victim Customer',
                username: `vic_${Date.now()}`,
                phone: custPhone,
                password: 'StrongPassword123',
                role: 'customer'
            });

            const drvRes = await request(app)
                .post('/api/drivers')
                .set('Cookie', adminCookie)
                .send({ name: 'Hijack Driver', phone: custPhone });
            expect(drvRes.status).toBe(409);
        });
    });

    describe('5. Frontend HttpOnly Session Hygiene (No JWT in localStorage)', () => {
        const readFile = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

        it('auth scripts no longer persist JWT tokens in localStorage', () => {
            for (const f of ['js/auth.js', 'login-sliding.html', 'login.html', 'register.html', 'checkout.html', 'owner-register.html']) {
                const src = readFile(f);
                expect(src).not.toContain("localStorage.setItem('rownaa_token'");
                expect(src).not.toContain('localStorage.setItem("rownaa_token"');
            }
        });
    });
});
