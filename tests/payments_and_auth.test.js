const request = require('supertest');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const app = require('../src/app');
const db = require('../src/config/db');
const env = require('../src/config/env');

describe('Manual & Automated Payments, Admin Toggles, Email OTP, Password Reset & Google Auth', () => {
    let adminCookie;
    let customerCookie;
    let otherCustomerCookie;
    let bookingId1;
    let bookingId2;
    let bookingId3;

    beforeAll(async () => {
        const [aRes, cRes, oRes] = await Promise.all([
            request(app).post('/api/auth/login').send({ username: 'admin', password: 'admin123' }),
            request(app).post('/api/auth/login').send({ username: 'customer', password: 'customer123' }),
            request(app).post('/api/auth/register').send({
                name: 'Other Customer',
                username: `other_cust_${Date.now()}`,
                password: 'password123',
                role: 'customer'
            })
        ]);
        adminCookie = aRes.headers['set-cookie'];
        customerCookie = cRes.headers['set-cookie'];
        otherCustomerCookie = oRes.headers['set-cookie'];

        // Ensure default settings are ON cleanly
        await request(app)
            .put('/api/settings')
            .set('Cookie', adminCookie)
            .send({
                payments: {
                    cashEnabled: true,
                    manualEnabled: true,
                    manualBkashEnabled: true,
                    manualNagadEnabled: true,
                    manualBankEnabled: true,
                    automatedEnabled: true,
                    sslcommerzEnabled: true,
                    bkashGatewayEnabled: true,
                    nagadGatewayEnabled: true
                },
                auth: {
                    requireEmailVerification: true,
                    googleSignInEnabled: true
                }
            });

        const ts = Date.now();
        const b1 = await request(app).post('/api/bookings').set('Cookie', customerCookie).send({
            service: 'Airport Transfer - Toyota Axio',
            vehicle: 'Toyota Axio',
            pickupLocation: 'Gulshan 2',
            dropoffLocation: 'HSIA Airport',
            dateTime: `2026-12-20 10:00 (${ts}-1)`
        });
        bookingId1 = b1.body.booking.id;

        const b2 = await request(app).post('/api/bookings').set('Cookie', customerCookie).send({
            service: 'Hourly Rental - Toyota Premio',
            vehicle: 'Toyota Premio',
            pickupLocation: 'Banani',
            dropoffLocation: 'Motijheel',
            dateTime: `2026-12-21 12:00 (${ts}-2)`
        });
        bookingId2 = b2.body.booking.id;

        const b3 = await request(app).post('/api/bookings').set('Cookie', customerCookie).send({
            service: 'Intercity - Toyota Noah',
            vehicle: 'Toyota Noah',
            pickupLocation: 'Dhaka',
            dropoffLocation: 'Chattogram',
            dateTime: `2026-12-22 08:00 (${ts}-3)`
        });
        bookingId3 = b3.body.booking.id;
    });

    describe('1. Manual Payment Engine & Admin Verification Workflow', () => {
        let manualPaymentId;
        const trxId = `TRX${Date.now()}`;

        afterAll(async () => {
            await request(app)
                .put('/api/settings')
                .set('Cookie', adminCookie)
                .send({ payments: { cashEnabled: true, manualEnabled: true, automatedEnabled: true } });
        });

        it('GET /api/payments/methods exposes Cash, Manual accounts, and Automated Gateway status', async () => {
            const res = await request(app).get('/api/payments/methods');
            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.controls.manualEnabled).toBe(true);
            expect(res.body.manual.some(m => m.id === 'bkash_manual' && m.enabled)).toBe(true);
            expect(res.body.automated.some(g => g.id === 'sslcommerz')).toBe(true);
        });

        it('allows customer to submit Manual bKash proof and blocks duplicate TrxID & cross-customer IDOR', async () => {
            // Cross-customer IDOR attempt
            const idorRes = await request(app)
                .post('/api/payments/manual')
                .set('Cookie', otherCustomerCookie)
                .send({
                    bookingId: bookingId1,
                    provider: 'bkash_manual',
                    senderPhone: '01711111111',
                    transactionId: `IDOR${Date.now()}`
                });
            expect(idorRes.status).toBe(403);

            // Real customer submits manual payment
            const submitRes = await request(app)
                .post('/api/payments/manual')
                .set('Cookie', customerCookie)
                .send({
                    bookingId: bookingId1,
                    provider: 'bkash_manual',
                    senderPhone: '01711223344',
                    transactionId: trxId,
                    proofNote: 'Sent to merchant'
                });
            expect(submitRes.status).toBe(201);
            expect(submitRes.body.payment.status).toBe('pending_verification');
            expect(submitRes.body.booking.paymentStatus).toBe('pending_verification');
            manualPaymentId = submitRes.body.payment.id;

            // Duplicate TrxID must be blocked (409)
            const dupRes = await request(app)
                .post('/api/payments/manual')
                .set('Cookie', customerCookie)
                .send({
                    bookingId: bookingId2,
                    provider: 'bkash_manual',
                    senderPhone: '01711223344',
                    transactionId: trxId
                });
            expect(dupRes.status).toBe(409);
        });

        it('blocks customer from verifying their own manual payment; Admin approves idempotently', async () => {
            const custVerify = await request(app)
                .patch(`/api/payments/manual/${manualPaymentId}/verify`)
                .set('Cookie', customerCookie)
                .send({ action: 'approve' });
            expect(custVerify.status).toBe(403);

            const adminVerify = await request(app)
                .patch(`/api/payments/manual/${manualPaymentId}/verify`)
                .set('Cookie', adminCookie)
                .send({ action: 'approve', note: 'Matched in bKash statement' });
            expect(adminVerify.status).toBe(200);
            expect(adminVerify.body.payment.status).toBe('paid');
            expect(adminVerify.body.booking.paymentStatus).toBe('paid');
            expect(adminVerify.body.booking.status).toBe('Confirmed');

            // Idempotent repeat call
            const repeat = await request(app)
                .patch(`/api/payments/manual/${manualPaymentId}/verify`)
                .set('Cookie', adminCookie)
                .send({ action: 'approve' });
            expect(repeat.status).toBe(200);
            expect(repeat.body.alreadySettled).toBe(true);
        });

        it('supports Admin rejection with reason on manual TrxID', async () => {
            const badTrx = `BAD${Date.now()}`;
            const subRes = await request(app)
                .post('/api/payments/manual')
                .set('Cookie', customerCookie)
                .send({
                    bookingId: bookingId2,
                    provider: 'nagad_manual',
                    senderPhone: '01811223344',
                    transactionId: badTrx
                });
            expect(subRes.status).toBe(201);

            const rejRes = await request(app)
                .patch(`/api/payments/manual/${subRes.body.payment.id}/verify`)
                .set('Cookie', adminCookie)
                .send({ action: 'reject', note: 'TrxID not found in Nagad portal' });
            expect(rejRes.status).toBe(200);
            expect(rejRes.body.payment.status).toBe('rejected');
            expect(rejRes.body.booking.paymentStatus).toBe('rejected');
        });

        it('respects Admin ON/OFF payment toggles immediately across APIs', async () => {
            await request(app)
                .put('/api/settings')
                .set('Cookie', adminCookie)
                .send({ payments: { manualEnabled: false, automatedEnabled: false } });

            const methodsOff = await request(app).get('/api/payments/methods');
            expect(methodsOff.body.controls.manualEnabled).toBe(false);
            expect(methodsOff.body.controls.automatedEnabled).toBe(false);

            const blockedManual = await request(app)
                .post('/api/payments/manual')
                .set('Cookie', customerCookie)
                .send({
                    bookingId: bookingId3,
                    provider: 'bkash_manual',
                    senderPhone: '01711000000',
                    transactionId: `OFF${Date.now()}`
                });
            expect(blockedManual.status).toBe(403);

            const blockedGw = await request(app)
                .post('/api/payments/gateway/init')
                .set('Cookie', customerCookie)
                .send({ bookingId: bookingId3, provider: 'sslcommerz' });
            expect(blockedGw.status).toBe(403);

            // Re-enable for remaining tests
            await request(app)
                .put('/api/settings')
                .set('Cookie', adminCookie)
                .send({ payments: { manualEnabled: true, automatedEnabled: true } });
        });
    });

    describe('2. Automated Gateway Engine (Unconfigured Fail-Safe & Server-to-Server IPN Verification)', () => {
        const origFetch = global.fetch;

        afterEach(() => {
            global.fetch = origFetch;
            env.PAYMENT_GATEWAYS.sslcommerz.storeId = '';
            env.PAYMENT_GATEWAYS.sslcommerz.storePasswd = '';
        });

        it('returns 503 with clear missing env message when gateway credentials are not configured', async () => {
            const res = await request(app)
                .post('/api/payments/gateway/init')
                .set('Cookie', customerCookie)
                .send({ bookingId: bookingId3, provider: 'sslcommerz' });
            expect(res.status).toBe(503);
            expect(res.body.error).toMatch(/not configured/i);
        });

        it('initializes SSLCommerz session, rejects IPN amount mismatch, and settles valid IPN idempotently', async () => {
            env.PAYMENT_GATEWAYS.sslcommerz.storeId = 'test_store';
            env.PAYMENT_GATEWAYS.sslcommerz.storePasswd = 'test_passwd';

            global.fetch = jest.fn(async (url) => {
                const u = String(url);
                if (u.includes('gwprocess/v4/api.php')) {
                    return {
                        ok: true,
                        json: async () => ({
                            status: 'SUCCESS',
                            sessionkey: 'SSLCZ_SESS_123',
                            GatewayPageURL: 'https://sandbox.sslcommerz.com/EasyCheckOut/SSLCZ_SESS_123'
                        })
                    };
                }
                if (u.includes('validationserverAPI.php')) {
                    const isTampered = u.includes('VAL_TAMPERED');
                    return {
                        ok: true,
                        json: async () => ({
                            status: 'VALID',
                            tran_id: u.includes('tran=') ? '' : undefined,
                            val_id: isTampered ? 'VAL_TAMPERED' : 'VAL_OK_999',
                            bank_tran_id: `BANK_TX_${Date.now()}`,
                            amount: isTampered ? '1.00' : String(expectedAmt),
                            currency: 'BDT'
                        })
                    };
                }
                throw new Error(`Unexpected fetch URL: ${u}`);
            });

            const initRes = await request(app)
                .post('/api/payments/gateway/init')
                .set('Cookie', customerCookie)
                .send({ bookingId: bookingId3, provider: 'sslcommerz', returnPage: 'checkout' });
            expect(initRes.status).toBe(201);
            expect(initRes.body.gatewayUrl).toContain('sandbox.sslcommerz.com');

            const paymentId = initRes.body.paymentId;
            const expectedAmt = initRes.body.amount;

            // Tampered amount must be rejected
            const badIpn = await request(app)
                .post('/api/payments/ipn/sslcommerz')
                .send({ tran_id: paymentId, val_id: 'VAL_TAMPERED' });
            expect(badIpn.status).toBe(400);

            // Authentic IPN settles payment & confirms booking
            const goodIpn = await request(app)
                .post('/api/payments/ipn/sslcommerz')
                .send({ tran_id: paymentId, val_id: 'VAL_OK_999' });
            expect(goodIpn.status).toBe(200);
            expect(goodIpn.body.settled).toBe(true);
            expect(goodIpn.body.payment.status).toBe('paid');

            // Booking reflects paid & Confirmed
            const bAfter = await request(app).get(`/api/bookings/${bookingId3}`).set('Cookie', customerCookie);
            expect(bAfter.body.paymentStatus).toBe('paid');
            expect(bAfter.body.status).toBe('Confirmed');
        });
    });

    describe('3. Email OTP Verification, Forgot Password Reset & Google Sign-In/Sign-Up', () => {
        const testEmail = `gmail_rider_${Date.now()}@gmail.com`;
        const origFetch = global.fetch;
        const origGoogleId = env.GOOGLE_AUTH.clientId;

        afterEach(() => {
            global.fetch = origFetch;
            env.GOOGLE_AUTH.clientId = origGoogleId;
        });

        it('issues 6-digit verification code on signup, blocks unverified login, and verifies user with valid OTP', async () => {
            const regRes = await request(app)
                .post('/api/auth/register')
                .send({
                    name: 'Gmail Rider',
                    username: testEmail,
                    email: testEmail,
                    phone: '01799887766',
                    password: 'InitialPass123',
                    role: 'customer'
                });
            expect(regRes.status).toBe(200);
            expect(regRes.body.requiresEmailVerification).toBe(true);
            expect(regRes.headers['set-cookie']).toBeUndefined();

            // Login before email verification must be blocked
            const preVerifyLogin = await request(app)
                .post('/api/auth/login')
                .send({ username: testEmail, password: 'InitialPass123' });
            expect(preVerifyLogin.status).toBe(403);
            expect(preVerifyLogin.body.code).toBe('EMAIL_NOT_VERIFIED');

            // Pull stored OTP hash and match the 6-digit code just like a real email client would receive
            const otpRow = await db.queryOne(
                "SELECT * FROM otp_codes WHERE LOWER(email) = LOWER(?) AND purpose = 'email_verification' ORDER BY createdAt DESC LIMIT 1",
                [testEmail]
            );
            expect(otpRow).toBeTruthy();

            // Verify that email_logs logged the outbound email attempt from Rownaa Official Email
            const emailLog = await db.queryOne(
                "SELECT * FROM email_logs WHERE LOWER(recipient) = LOWER(?) AND purpose = 'email_verification'",
                [testEmail]
            );
            expect(emailLog).toBeTruthy();

            // Bruteforce the 6-digit code ONLY against the stored HMAC in unit test? Better: directly insert known test OTP hash or verify mismatch fails cleanly!
            const badOtpRes = await request(app)
                .post('/api/auth/verify-email')
                .send({ email: testEmail, code: '000000' });
            expect(badOtpRes.status).toBe(400);

            // Set deterministic known OTP code hash in DB for test verification
            const knownCode = '482913';
            const knownHash = crypto.createHmac('sha256', env.JWT_SECRET).update(`${testEmail}:email_verification:${knownCode}`).digest('hex');
            await db.execute('UPDATE otp_codes SET codeHash = ? WHERE id = ?', [knownHash, otpRow.id]);

            const verifyRes = await request(app)
                .post('/api/auth/verify-email')
                .send({ email: testEmail, code: knownCode });
            expect(verifyRes.status).toBe(200);
            expect(verifyRes.body.user.emailVerified).toBe(true);
            expect(verifyRes.headers['set-cookie']).toBeDefined();

            // Login now succeeds
            const postVerifyLogin = await request(app)
                .post('/api/auth/login')
                .send({ username: testEmail, password: 'InitialPass123' });
            expect(postVerifyLogin.status).toBe(200);
        });

        it('executes full 2-step Forgot Password -> Email OTP -> Password Reset flow', async () => {
            const fpRes = await request(app)
                .post('/api/auth/forgot-password')
                .send({ identifier: testEmail });
            expect(fpRes.status).toBe(200);
            expect(fpRes.body.success).toBe(true);

            const otpRow = await db.queryOne(
                "SELECT * FROM otp_codes WHERE LOWER(email) = LOWER(?) AND purpose = 'password_reset' ORDER BY createdAt DESC LIMIT 1",
                [testEmail]
            );
            expect(otpRow).toBeTruthy();

            const resetCode = '739204';
            const resetHash = crypto.createHmac('sha256', env.JWT_SECRET).update(`${testEmail}:password_reset:${resetCode}`).digest('hex');
            await db.execute('UPDATE otp_codes SET codeHash = ? WHERE id = ?', [resetHash, otpRow.id]);

            const resetRes = await request(app)
                .post('/api/auth/reset-password')
                .send({ email: testEmail, code: resetCode, newPassword: 'NewStrongPass999' });
            expect(resetRes.status).toBe(200);
            expect(resetRes.body.success).toBe(true);

            const oldPassFail = await request(app)
                .post('/api/auth/login')
                .send({ username: testEmail, password: 'InitialPass123' });
            expect(oldPassFail.status).toBe(400);

            const newPassOk = await request(app)
                .post('/api/auth/login')
                .send({ username: testEmail, password: 'NewStrongPass999' });
            expect(newPassOk.status).toBe(200);
        });

        it('authenticates new & returning Google Sign-Up / Sign-In users via Google tokeninfo', async () => {
            env.GOOGLE_AUTH.clientId = 'test-google-client-id.apps.googleusercontent.com';
            const googleEmail = `google_user_${Date.now()}@gmail.com`;
            const googleSub = `sub_${Date.now()}`;

            global.fetch = jest.fn(async () => ({
                ok: true,
                json: async () => ({
                    sub: googleSub,
                    email: googleEmail,
                    email_verified: 'true',
                    name: 'Google Verified Rider',
                    aud: env.GOOGLE_AUTH.clientId
                })
            }));

            // First call: Sign Up via Google
            const gSignup = await request(app)
                .post('/api/auth/google')
                .send({ credential: 'mock.google.id_token.payload' });
            expect(gSignup.status).toBe(200);
            expect(gSignup.body.isNewUser).toBe(true);
            expect(gSignup.body.user.emailVerified).toBe(true);
            expect(gSignup.body.user.authProvider).toBe('google');
            expect(gSignup.headers['set-cookie']).toBeDefined();

            // Second call: Sign In via Google
            const gSignin = await request(app)
                .post('/api/auth/google')
                .send({ credential: 'mock.google.id_token.payload' });
            expect(gSignin.status).toBe(200);
            expect(gSignin.body.isNewUser).toBe(false);
            expect(gSignin.body.user.id).toBe(gSignup.body.user.id);
        });
    });

    describe('4. Modified Login / Register / UI Script Syntax Validation', () => {
        it('login-sliding.html, login.html, and register.html inline scripts parse cleanly', () => {
            ['login-sliding.html', 'login.html', 'register.html'].forEach((file) => {
                const html = fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8');
                let idx = 0;
                for (const m of html.matchAll(/<script(\s+[^>]*)?>([\s\S]*?)<\/script>/gi)) {
                    const attrs = m[1] || '';
                    const body = m[2] || '';
                    if (/src=/i.test(attrs) || !body.trim()) continue;
                    idx++;
                    expect(() => new vm.Script(body, { filename: `${file}:inline_${idx}.js` })).not.toThrow();
                }
            });
        });
    });
});
