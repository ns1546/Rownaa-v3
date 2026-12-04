const fs = require('fs');
const path = require('path');
const vm = require('vm');
const request = require('supertest');
const cheerio = require('cheerio');
const app = require('../src/app');
const db = require('../src/config/db');
const cryptoVault = require('../src/utils/cryptoVault');
const backupManager = require('../src/infrastructure/backupManager');
const smsService = require('../src/modules/sms/sms.service');

const ROOT_DIR = path.resolve(__dirname, '..');

describe('Production Database Resilience, Field Encryption, Backup/Restore Drill & Security Audit', () => {
    let adminCookie;
    let customerCookie;
    let ownerCookie;
    const createdBackupFiles = [];

    beforeAll(async () => {
        const [aRes, cRes, oRes] = await Promise.all([
            request(app).post('/api/auth/login').send({ username: 'admin', password: 'admin123' }),
            request(app).post('/api/auth/login').send({ username: 'customer', password: 'customer123' }),
            request(app).post('/api/auth/login').send({ username: 'owner', password: 'owner123' })
        ]);
        adminCookie = aRes.headers['set-cookie'];
        customerCookie = cRes.headers['set-cookie'];
        ownerCookie = oRes.headers['set-cookie'];
    });

    afterAll(() => {
        for (const f of createdBackupFiles) {
            try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch (_) {}
            try { if (fs.existsSync(`${f}.manifest.json`)) fs.unlinkSync(`${f}.manifest.json`); } catch (_) {}
        }
    });

    describe('1. AES-256-GCM Field & Backup Encryption Vault', () => {
        test('encryptField and decryptField roundtrip plaintext and AAD context safely', () => {
            const nid = '19952610451234567';
            const cipher = cryptoVault.encryptField(nid, 'owner:nid:usr-1');
            expect(cipher).toMatch(/^enc:v1:/);
            expect(cipher).not.toContain(nid);
            expect(cryptoVault.decryptField(cipher, 'owner:nid:usr-1')).toBe(nid);
            expect(cryptoVault.decryptField(cipher, 'wrong:aad')).toBe('[Encrypted]');
        });

        test('encryptBuffer and decryptBuffer pack and verify AES-256-GCM snapshots', () => {
            const raw = Buffer.from('ROWNA_TEST_DB_PAYLOAD_12345');
            const packed = cryptoVault.encryptBuffer(raw);
            expect(packed.subarray(0, 5).toString('utf8')).toBe('RWNB1');
            expect(cryptoVault.decryptBuffer(packed).equals(raw)).toBe(true);
            expect(() => cryptoVault.decryptBuffer(Buffer.from('bad'))).toThrow();
        });

        test('Non-admin users receive redacted KYC fields on fleet registry endpoints', async () => {
            const listRes = await request(app)
                .get('/api/fleet-registry/drivers')
                .set('Cookie', ownerCookie);
            expect(listRes.statusCode).toBe(200);
            if (Array.isArray(listRes.body.drivers) && listRes.body.drivers.length > 0) {
                const drv = listRes.body.drivers[0];
                expect(drv.nidNumber).toBeUndefined();
                expect(drv.tinNumber).toBeUndefined();
                expect(drv.nidFront).toBeUndefined();
                expect(drv.payoutDetails).toBeUndefined();
            }
        });
    });

    describe('2. Hot Encrypted Backup, Restore Drill, Tamper Check & Diagnostics', () => {
        let hotBackupId;
        let hotBackupFilePath;

        test('Blocks unauthenticated and non-admin access to system diagnostics, backups, and audit logs', async () => {
            const unauth = await request(app).get('/api/settings/system/diagnostics');
            expect(unauth.statusCode).toBe(401);

            const custDiag = await request(app).get('/api/settings/system/diagnostics').set('Cookie', customerCookie);
            expect(custDiag.statusCode).toBe(403);

            const custBackups = await request(app).get('/api/settings/db/backups').set('Cookie', customerCookie);
            expect(custBackups.statusCode).toBe(403);

            const custTrigger = await request(app).post('/api/settings/db/backup').set('Cookie', customerCookie).send({});
            expect(custTrigger.statusCode).toBe(403);

            const custAudit = await request(app).get('/api/settings/audit-logs').set('Cookie', customerCookie);
            expect(custAudit.statusCode).toBe(403);
        });

        test('Admin can inspect live database, security & integration readiness diagnostics', async () => {
            const res = await request(app)
                .get('/api/settings/system/diagnostics')
                .set('Cookie', adminCookie);
            expect(res.statusCode).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.diagnostics.database).toHaveProperty('engine');
            expect(res.body.diagnostics.database).toHaveProperty('integrity');
            expect(res.body.diagnostics.security).toHaveProperty('kycEncryptionKeyConfigured');
            expect(res.body.diagnostics.integrations).toHaveProperty('smtpConfigured');
            expect(res.body.diagnostics.integrations).toHaveProperty('smsConfigured');
            expect(res.body.diagnostics.integrations).toHaveProperty('googleOAuthConfigured');
            expect(smsService.normalizeBdPhone('01712-769622')).toBe('8801712769622');
            expect(smsService.normalizeBdPhone('+880 1811-223344')).toBe('8801811223344');
            expect(smsService.normalizeBdPhone('01700000000')).toBeNull();
            expect(typeof smsService.notifyAdmin).toBe('function');
        }, 15000);

        test('Admin creates AES-256-GCM hot backup and passes non-destructive Restore Drill', async () => {
            const createRes = await request(app)
                .post('/api/settings/db/backup')
                .set('Cookie', adminCookie)
                .send({ notes: 'Jest automated hot backup verification' });

            expect(createRes.statusCode).toBe(201);
            expect(createRes.body.success).toBe(true);
            const b = createRes.body.backup;
            expect(b).toBeDefined();
            expect(b.status).toBe('success');
            expect(b.encrypted).toBeTruthy();
            expect(b.integrityStatus).toBe('ok');
            expect(b.sha256).toMatch(/^[a-f0-9]{64}$/);
            expect(fs.existsSync(b.filePath)).toBe(true);
            expect(fs.existsSync(`${b.filePath}.manifest.json`)).toBe(true);

            hotBackupId = b.id;
            hotBackupFilePath = b.filePath;
            createdBackupFiles.push(b.filePath);

            const listRes = await request(app)
                .get('/api/settings/db/backups')
                .set('Cookie', adminCookie);
            expect(listRes.statusCode).toBe(200);
            expect(listRes.body.backups.some(x => x.id === hotBackupId)).toBe(true);

            const drillRes = await request(app)
                .post(`/api/settings/db/backups/${hotBackupId}/drill`)
                .set('Cookie', adminCookie);
            expect(drillRes.statusCode).toBe(200);
            expect(drillRes.body.success).toBe(true);
            expect(drillRes.body.drill.integrity).toBe('ok');
            const counts = drillRes.body.drill.tableCounts || drillRes.body.drill.counts;
            expect(counts.users).toBeGreaterThanOrEqual(1);

            const custDl = await request(app)
                .get(`/api/settings/db/backups/${hotBackupId}/download`)
                .set('Cookie', customerCookie);
            expect(custDl.statusCode).toBe(403);

            const adminDl = await request(app)
                .get(`/api/settings/db/backups/${hotBackupId}/download`)
                .set('Cookie', adminCookie);
            expect(adminDl.statusCode).toBe(200);
            expect(adminDl.headers['content-disposition']).toContain('attachment');
            expect(Buffer.from(adminDl.body).subarray(0, 5).toString('utf8')).toBe('RWNB1');
        }, 15000);

        test('Tampered backup snapshot is rejected by checksum verification in Restore Drill', async () => {
            const orig = fs.readFileSync(hotBackupFilePath);
            try {
                const tampered = Buffer.from(orig);
                tampered[tampered.length - 1] ^= 0xff;
                fs.writeFileSync(hotBackupFilePath, tampered);

                await expect(backupManager.runRestoreDrill(hotBackupId, 'jest-auditor'))
                    .rejects.toThrow(/checksum mismatch/i);
            } finally {
                fs.writeFileSync(hotBackupFilePath, orig);
            }
        });

        test('Immutable audit logs record BACKUP_CREATED and RESTORE_DRILL_PASSED events', async () => {
            const auditRes = await request(app)
                .get('/api/settings/audit-logs?limit=25')
                .set('Cookie', adminCookie);
            expect(auditRes.statusCode).toBe(200);
            expect(auditRes.body.success).toBe(true);
            const actions = auditRes.body.logs.map(l => l.action);
            expect(actions).toContain('BACKUP_CREATED');
            expect(actions).toContain('RESTORE_DRILL_PASSED');
        });
    });

    describe('3. Public Review Gate, Partner Registration Email Persistence & Zero Demo Credential Leaks', () => {
        test('Unauthenticated POST /api/reviews is rejected with 401', async () => {
            const res = await request(app)
                .post('/api/reviews')
                .send({ rating: 5, comment: 'Unauthorized test review' });
            expect(res.statusCode).toBe(401);
        });

        test('Partner fleet registration persists owner recovery email cleanly', async () => {
            const ts = Date.now();
            const phone = `017${String(ts).slice(-8)}`;
            const email = `partner_${ts}@example.com`;
            const res = await request(app)
                .post('/api/fleet-registry/register')
                .send({
                    registrationCase: 'case_1',
                    serviceDomain: 'car',
                    email,
                    password: 'PartnerPassword@2026',
                    owner: {
                        name: 'Prod Test Partner',
                        phone,
                        licenseNumber: `DL-PROD-${ts}`,
                        nidNumber: `1990${String(ts).slice(-9)}`,
                        payoutMethod: 'bKash',
                        payoutDetails: { accountNumber: phone }
                    },
                    vehicle: {
                        name: 'Toyota Premio 2022',
                        category: 'sedan_standard',
                        vehicleType: 'car',
                        registration: `DM-GA-99-${String(ts).slice(-4)}`,
                        seats: 4
                    }
                });

            expect(res.statusCode).toBe(201);
            expect(res.body.success).toBe(true);
            expect(res.body.user).toBeDefined();
            expect(res.body.user.email).toBe(email);

            const dbRow = await db.queryOne('SELECT email, nidNumber FROM users u LEFT JOIN drivers d ON d.ownerId = u.id WHERE u.id = ?', [res.body.user.id]);
            expect(dbRow.email).toBe(email);
            expect(dbRow.nidNumber).toMatch(/^enc:v1:/);
        });

        test('Production HTML portals contain zero exposed demo credentials or portal bypass widgets', () => {
            const prodPages = [
                'index.html',
                'admin-panel.html',
                'owner-panel.html',
                'customer-panel.html',
                'driver-panel.html',
                'login.html',
                'login-sliding.html',
                'checkout.html',
                'driver-register.html',
                'owner-register.html'
            ];
            const forbiddenPatterns = [
                /admin123/,
                /owner123/,
                /customer123/,
                /id=["']portalModal["']/,
                /id=["']role-switcher-dropdown["']/,
                /switchPortalDirect/,
                /id=["']demo-personas-bar["']/,
                /id=["']login-demo-cred-box["']/,
                /id=["']setting-bypass-mandatory["']/
            ];

            for (const page of prodPages) {
                const html = fs.readFileSync(path.join(ROOT_DIR, page), 'utf8');
                for (const rx of forbiddenPatterns) {
                    expect({ page, pattern: rx.source, matched: rx.test(html) })
                        .toEqual({ page, pattern: rx.source, matched: false });
                }
            }
        });

        test('driver-panel.html passes script syntax, DOM ID resolution, and accessibility label checks', () => {
            const html = fs.readFileSync(path.join(ROOT_DIR, 'driver-panel.html'), 'utf8');
            const $ = cheerio.load(html);

            $('script').each((_, el) => {
                if ($(el).attr('src')) return;
                const code = $(el).html() || '';
                expect(() => new vm.Script(code)).not.toThrow();
            });

            const ids = new Set([
                ...[...html.matchAll(/getElementById\(['"]([^'"]+)['"]\)/g)].map(m => m[1]),
                ...[...html.matchAll(/querySelector\(['"]#([^'" .,>:)]+)['"]\)/g)].map(m => m[1])
            ]);
            const missing = [...ids].filter(id => !new RegExp(`id=["']${id}["']`).test(html));
            expect(missing).toEqual([]);

            $('input:not([type="hidden"]), select, textarea').each((_, el) => {
                const id = $(el).attr('id');
                const aria = $(el).attr('aria-label') || $(el).attr('aria-labelledby');
                const hasLabel = id ? $(`label[for="${id}"]`).length > 0 : false;
                expect(Boolean(aria || hasLabel)).toBe(true);
            });
        });

        test('admin-panel.html contains Database Ops console & single definition of renderAdminSystemOps', () => {
            const html = fs.readFileSync(path.join(ROOT_DIR, 'admin-panel.html'), 'utf8');
            expect(html).toContain('id="admin-db-ops-card"');
            expect(html).toContain('id="btn-create-db-backup"');
            expect(html).toContain('id="admin-db-backups-tbody"');
            expect(html).toContain('id="admin-audit-logs-tbody"');
            expect(html).toContain("#regs-sub-tabs .pt-item:nth-child(5)");
            const defs = html.match(/async function renderAdminSystemOps\(/g) || [];
            expect(defs.length).toBe(1);
        });
    });

    describe('4. Deep Audit Security, Connectivity & Silent-Failure Regression Guards', () => {
        test('POST /api/fleet-registry/owner-add-vehicle forces approvalStatus=pending, blocks PUT escalation, and scopes pending GET', async () => {
            const ts = Date.now();
            const phone = `017${String(ts).slice(-8)}`;
            const pendReg = await request(app)
                .post('/api/fleet-registry/register')
                .send({
                    registrationCase: 'case_1',
                    serviceDomain: 'car',
                    email: `pend_partner_${ts}@example.com`,
                    password: 'Password123!',
                    owner: {
                        name: 'Pending Partner Audit',
                        phone,
                        licenseNumber: `DL-PEND-${ts}`,
                        nidNumber: `1991${String(ts).slice(-9)}`,
                        payoutMethod: 'bKash',
                        payoutDetails: { accountNumber: phone }
                    },
                    vehicle: {
                        name: 'Pending Seed Premio',
                        category: 'sedan_standard',
                        vehicleType: 'car',
                        registration: `DM-PD-${String(ts).slice(-4)}`,
                        seats: 4
                    }
                });
            expect(pendReg.statusCode).toBe(201);
            const pendCookie = pendReg.headers['set-cookie'];

            const addRes = await request(app)
                .post('/api/fleet-registry/owner-add-vehicle')
                .set('Cookie', pendCookie)
                .send({
                    registrationCase: 'case_1',
                    vehicle: {
                        name: 'Audit Test Corolla',
                        category: 'sedan_standard',
                        vehicleType: 'car',
                        baseRate: 2500,
                        approvalStatus: 'approved',
                        registration: `DHK-AUD-${ts}`
                    }
                });
            expect(addRes.statusCode).toBe(201);
            const car = addRes.body.vehicle;
            expect(car.approvalStatus).toBe('pending');

            const escalateRes = await request(app)
                .put(`/api/inventory/${encodeURIComponent(car.id)}`)
                .set('Cookie', pendCookie)
                .send({ approvalStatus: 'approved' });
            expect(escalateRes.statusCode).toBe(200);
            expect((escalateRes.body.car || escalateRes.body).approvalStatus).toBe('pending');

            const ownGet = await request(app)
                .get(`/api/inventory/${encodeURIComponent(car.id)}`)
                .set('Cookie', pendCookie);
            expect(ownGet.statusCode).toBe(200);

            const publicGet = await request(app).get(`/api/inventory/${encodeURIComponent(car.id)}`);
            expect([403, 404]).toContain(publicGet.statusCode);
        });

        test('POST /api/payments/manual and /api/payments/gateway/init reject client underpayment', async () => {
            const uid = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            const bkRes = await request(app)
                .post('/api/bookings')
                .set('Cookie', customerCookie)
                .send({
                    service: 'Hourly Rental',
                    serviceType: 'hourly',
                    vehicle: 'Toyota Premio',
                    category: 'sedan_standard',
                    pickupLocation: `Gulshan ${uid}, Dhaka`,
                    dropoffLocation: 'Banani, Dhaka',
                    zone: 'Dhaka',
                    dateTime: `2028-01-15 ${uid}`
                });
            expect([200, 201]).toContain(bkRes.statusCode);
            const bookingId = bkRes.body.id || (bkRes.body.booking && bkRes.body.booking.id);
            expect(bookingId).toBeTruthy();

            const underManual = await request(app)
                .post('/api/payments/manual')
                .set('Cookie', customerCookie)
                .send({
                    bookingId,
                    provider: 'bkash_manual',
                    amount: 1,
                    senderPhone: '01711111111',
                    transactionId: 'UNDERPAY99'
                });
            expect(underManual.statusCode).toBe(400);

            await request(app)
                .put('/api/settings')
                .set('Cookie', adminCookie)
                .send({ payments: { automatedEnabled: true, sslcommerzEnabled: true } });

            const underGateway = await request(app)
                .post('/api/payments/gateway/init')
                .set('Cookie', customerCookie)
                .send({
                    bookingId,
                    provider: 'sslcommerz',
                    amount: 1
                });
            expect(underGateway.statusCode).toBe(400);

            await request(app)
                .put('/api/settings')
                .set('Cookie', adminCookie)
                .send({ payments: { automatedEnabled: false } });
        });

        test('GET /api/notifications as admin includes system admin alerts', async () => {
            const sysTitle = `Audit Admin Alert ${Date.now()}`;
            await db.execute(
                `INSERT INTO notifications (id, userId, title, message, type, isRead, createdAt)
                 VALUES (?, 'admin', ?, 'System alert verification', 'info', 0, ?)`,
                [`ntf-audit-${Date.now()}`, sysTitle, new Date().toISOString()]
            );

            const res = await request(app)
                .get('/api/notifications')
                .set('Cookie', adminCookie);
            expect(res.statusCode).toBe(200);
            const list = res.body.notifications || [];
            expect(list.some(n => n.title === sysTitle)).toBe(true);
        });

        test('eventBus.unsubscribe removes wrapped subscribe listener', async () => {
            const eventBus = require('../src/infrastructure/eventBus');
            let calls = 0;
            const handler = () => { calls++; };
            const evt = `audit.test.${Date.now()}`;

            eventBus.subscribe(evt, handler);
            await eventBus.publish(evt, { ok: true }, false);
            await new Promise(r => setImmediate(r));
            expect(calls).toBe(1);

            eventBus.unsubscribe(evt, handler);
            await eventBus.publish(evt, { ok: true }, false);
            await new Promise(r => setImmediate(r));
            expect(calls).toBe(1);
        });

        test('GET /api/telemetry does not leak internal filesystem dbPath', async () => {
            const res = await request(app).get('/api/telemetry');
            expect(res.statusCode).toBe(200);
            expect(JSON.stringify(res.body)).not.toContain('dbPath');
        });

        test('GET /api/reviews redacts customerId for anonymous callers and blocks cross-user review spoofing', async () => {
            const ts = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
            const bkRes = await request(app)
                .post('/api/bookings')
                .set('Cookie', customerCookie)
                .send({
                    service: 'Hourly Rental',
                    serviceType: 'hourly',
                    vehicle: `HiAce Review ${ts}`,
                    category: 'hiace',
                    pickupLocation: `Dhanmondi ${ts}, Dhaka`,
                    dropoffLocation: 'Uttara, Dhaka',
                    zone: 'Dhaka',
                    dateTime: `2028-02-18 ${ts}`
                });
            expect([200, 201]).toContain(bkRes.statusCode);
            const custBookingId = bkRes.body.id || (bkRes.body.booking && bkRes.body.booking.id);
            expect(custBookingId).toBeTruthy();

            const spoofRes = await request(app)
                .post('/api/reviews')
                .set('Cookie', ownerCookie)
                .send({
                    bookingId: custBookingId,
                    rating: 5,
                    comment: 'Spoof attempt'
                });
            expect(spoofRes.statusCode).toBe(403);

            const ownRev = await request(app)
                .post('/api/reviews')
                .set('Cookie', customerCookie)
                .send({
                    bookingId: custBookingId,
                    rating: 5,
                    comment: 'Genuine customer test trip review'
                });
            expect([200, 201]).toContain(ownRev.statusCode);

            const anonList = await request(app).get('/api/reviews');
            expect(anonList.statusCode).toBe(200);
            const list = anonList.body.reviews || [];
            expect(list.length).toBeGreaterThan(0);
            for (const r of list) {
                expect(r.customerId).toBeUndefined();
                expect(r.adminRespondedBy).toBeUndefined();
            }
        });

        test('pricing-data.js reports failure on !res.ok and driver-panel.html parses data.data || data.bookings', () => {
            const pricingSrc = fs.readFileSync(path.join(ROOT_DIR, 'js/pricing-data.js'), 'utf8');
            expect(pricingSrc).toContain('window.lastPricingSaveError');
            expect(pricingSrc).toContain('return null;');

            const driverSrc = fs.readFileSync(path.join(ROOT_DIR, 'driver-panel.html'), 'utf8');
            expect(driverSrc).toContain('Array.isArray(data.data)');
            expect(driverSrc).toContain('data.bookings');
        });

        test('BulkSMSBD dispatches strictly for customer OTP engine; skips non-OTP notifications, Admin, and Fleet Owners', async () => {
            const otpSms = await smsService.dispatch({
                recipient: '01712345001',
                recipientRole: 'customer',
                message: 'Rownaa Verification Code: 123456',
                type: 'verification_otp'
            });
            expect(otpSms.status).toBe('Delivered');

            const resetOtpSms = await smsService.dispatch({
                recipient: '01712345001',
                recipientRole: 'customer',
                message: 'Rownaa Password Reset Code: 654321',
                type: 'password_reset_otp'
            });
            expect(resetOtpSms.status).toBe('Delivered');

            const bookingSms = await smsService.dispatch({
                recipient: '01712345001',
                recipientRole: 'customer',
                message: 'Non-OTP booking notification should skip BulkSMSBD',
                type: 'booking_confirmation'
            });
            expect(bookingSms.status).toBe('Skipped (OTP-Only BulkSMS Policy)');

            const adminSms = await smsService.dispatch({
                recipient: '01712345002',
                recipientRole: 'admin',
                message: 'Admin should skip SMS',
                type: 'verification_otp'
            });
            expect(adminSms.status).toBe('Skipped (Customer-Only SMS)');

            const ownerSms = await smsService.dispatch({
                recipient: '01712345003',
                recipientRole: 'owner',
                message: 'Owner should skip SMS',
                type: 'verification_otp'
            });
            expect(ownerSms.status).toBe('Skipped (Customer-Only SMS)');

            const notifyRes = await smsService.notifyAdmin({ message: 'No admin SMS' });
            expect(notifyRes).toBeNull();

            const ts = Date.now();
            const ownerEmail = `no_otp_owner_${ts}@gmail.com`;
            const ownerReg = await request(app)
                .post('/api/auth/register')
                .send({
                    name: 'Zero Code Fleet Owner',
                    username: ownerEmail,
                    email: ownerEmail,
                    phone: `018${String(ts).slice(-8)}`,
                    password: 'OwnerPassword123!',
                    role: 'owner'
                });
            expect(ownerReg.statusCode).toBe(200);
            expect(ownerReg.body.requiresEmailVerification).toBe(false);
            expect(ownerReg.body.token).toBeTruthy();

            const ownerOtp = await db.queryOne(
                'SELECT * FROM otp_codes WHERE LOWER(email) = LOWER(?)',
                [ownerEmail]
            );
            expect(ownerOtp).toBeNull();

            const ownerLogin = await request(app)
                .post('/api/auth/login')
                .send({ username: ownerEmail, password: 'OwnerPassword123!' });
            expect(ownerLogin.statusCode).toBe(200);
            expect(ownerLogin.body.token).toBeTruthy();
        });

        test('Admin can update profile Gmail/username and assign new passwords via PUT /api/users/:id/password', async () => {
            const profBefore = await request(app)
                .get('/api/users/profile')
                .set('Cookie', adminCookie);
            expect(profBefore.statusCode).toBe(200);
            expect(profBefore.body.user).toHaveProperty('isDefaultPassword');
            expect(profBefore.body.user).toHaveProperty('requiresSecuritySetup');

            const adminGmail = `admin_ops_${Date.now()}@gmail.com`;
            const profUpd = await request(app)
                .put('/api/users/profile')
                .set('Cookie', adminCookie)
                .send({ name: 'Rownaa Admin Ops', email: adminGmail });
            expect(profUpd.statusCode).toBe(200);
            expect(profUpd.body.user.email).toBe(adminGmail);

            const custAssignBlocked = await request(app)
                .put('/api/users/cust-1/password')
                .set('Cookie', customerCookie)
                .send({ newPassword: 'HackedPassword99' });
            expect(custAssignBlocked.statusCode).toBe(403);

            const targetUserReg = await request(app)
                .post('/api/auth/register')
                .send({
                    name: 'Staff Target User',
                    username: `staff_target_${Date.now()}`,
                    password: 'InitialUserPass1!',
                    role: 'customer'
                });
            expect(targetUserReg.statusCode).toBe(200);
            const targetId = targetUserReg.body.user.id;
            const targetUsername = targetUserReg.body.user.username;

            const assignRes = await request(app)
                .put(`/api/users/${encodeURIComponent(targetId)}/password`)
                .set('Cookie', adminCookie)
                .send({ newPassword: 'AssignedProdPass#2026' });
            expect(assignRes.statusCode).toBe(200);
            expect(assignRes.body.success).toBe(true);

            const loginNewRes = await request(app)
                .post('/api/auth/login')
                .send({ username: targetUsername, password: 'AssignedProdPass#2026' });
            expect(loginNewRes.statusCode).toBe(200);
            expect(loginNewRes.body.token).toBeTruthy();

            const adminHtml = fs.readFileSync(path.join(ROOT_DIR, 'admin-panel.html'), 'utf8');
            expect(adminHtml).toContain('id="adm-prof-email"');
            expect(adminHtml).toContain('id="adm-prof-username-input"');
            expect(adminHtml).toContain('id="assignUserPwdModal"');
        });
    });

    describe('5. 4-Step Wipe + Auto-Backup, Upload Restore, Zero-Flash Auth Guard & Multi-Portal Passwords', () => {
        test('All 4 portals implement zero-flash auth-checking CSS guard before redirect', () => {
            const portals = [
                'admin-panel.html',
                'owner-panel.html',
                'customer-panel.html',
                'driver-panel.html'
            ];
            for (const file of portals) {
                const html = fs.readFileSync(path.join(ROOT_DIR, file), 'utf8');
                expect(html).toContain('id="auth-prehide"');
                expect(html).toContain('auth-checking');
                expect(html).toContain("classList.remove('auth-checking')");
            }
        });

        test('All 4 portals expose password controls and Admin exposes 4-step wipe + upload restore', () => {
            const adminHtml = fs.readFileSync(path.join(ROOT_DIR, 'admin-panel.html'), 'utf8');
            expect(adminHtml).toContain('Password Security');
            expect(adminHtml).toContain('Bcrypt Encrypted');
            expect(adminHtml).toContain('id="wipeDataWizardModal"');
            expect(adminHtml).toContain('id="btn-open-wipe-wizard"');
            expect(adminHtml).toContain('id="btn-upload-restore-backup"');
            expect(adminHtml).toContain('id="db-restore-file-input"');
            expect(adminHtml).toContain('id="adm-pwd-current"');

            const ownerHtml = fs.readFileSync(path.join(ROOT_DIR, 'owner-panel.html'), 'utf8');
            expect(ownerHtml).toContain('id="owner-pwd-current"');
            expect(ownerHtml).toContain('id="owner-pwd-new"');
            expect(ownerHtml).toContain('id="owner-pwd-confirm"');
            expect(ownerHtml).toContain('id="btnOwnerUpdatePwd"');

            const customerHtml = fs.readFileSync(path.join(ROOT_DIR, 'customer-panel.html'), 'utf8');
            expect(customerHtml).toContain('id="cust-pwd-current"');
            expect(customerHtml).toContain('id="cust-pwd-new"');
            expect(customerHtml).toContain('id="cust-pwd-confirm"');
            expect(customerHtml).toContain('id="btnUpdateCustPassword"');

            const driverHtml = fs.readFileSync(path.join(ROOT_DIR, 'driver-panel.html'), 'utf8');
            expect(driverHtml).toContain('id="drv-curr-pass"');
            expect(driverHtml).toContain('id="drv-new-pass"');
        });

        test('Users can change their own password via PUT /api/auth/password with currentPassword validation', async () => {
            const uname = `pwd_self_${Date.now()}`;
            const regRes = await request(app)
                .post('/api/auth/register')
                .send({
                    name: 'Self Password User',
                    username: uname,
                    password: 'OldSelfPass123!',
                    role: 'customer'
                });
            expect(regRes.statusCode).toBe(200);
            const userCookie = regRes.headers['set-cookie'];

            const badCurr = await request(app)
                .put('/api/auth/password')
                .set('Cookie', userCookie)
                .send({ currentPassword: 'WrongPassword!', newPassword: 'NewSelfPass456!' });
            expect([400, 401, 403]).toContain(badCurr.statusCode);

            const okChange = await request(app)
                .put('/api/auth/password')
                .set('Cookie', userCookie)
                .send({ currentPassword: 'OldSelfPass123!', newPassword: 'NewSelfPass456!' });
            expect(okChange.statusCode).toBe(200);
            expect(okChange.body.success).toBe(true);

            const loginNew = await request(app)
                .post('/api/auth/login')
                .send({ username: uname, password: 'NewSelfPass456!' });
            expect(loginNew.statusCode).toBe(200);
            expect(loginNew.body.token).toBeTruthy();
        });

        test('POST /api/settings/db/wipe & /restore-upload enforce RBAC, 4-step checks, and valid encrypted files', async () => {
            const custWipe = await request(app)
                .post('/api/settings/db/wipe')
                .set('Cookie', customerCookie)
                .send({
                    confirmBackupAck: true,
                    currentPassword: 'customer123',
                    confirmPhrase: 'DELETE ALL DATA',
                    stepToken: 'STEP4_CONFIRMED'
                });
            expect(custWipe.statusCode).toBe(403);

            const badStepPhrase = await request(app)
                .post('/api/settings/db/wipe')
                .set('Cookie', adminCookie)
                .send({
                    confirmBackupAck: true,
                    currentPassword: 'admin123',
                    confirmPhrase: 'WRONG PHRASE',
                    stepToken: 'STEP4_CONFIRMED'
                });
            expect(badStepPhrase.statusCode).toBe(400);

            const badPwd = await request(app)
                .post('/api/settings/db/wipe')
                .set('Cookie', adminCookie)
                .send({
                    confirmBackupAck: true,
                    currentPassword: 'definitely-wrong-password',
                    confirmPhrase: 'DELETE ALL DATA',
                    stepToken: 'STEP4_CONFIRMED'
                });
            expect(badPwd.statusCode).toBe(403);

            const custUpload = await request(app)
                .post('/api/settings/db/restore-upload')
                .set('Cookie', customerCookie)
                .send({ fileName: 'fake.bak.enc', fileBase64: Buffer.from('NOT_VALID_ENCRYPTED_PAYLOAD').toString('base64') });
            expect(custUpload.statusCode).toBe(403);

            const badUpload = await request(app)
                .post('/api/settings/db/restore-upload')
                .set('Cookie', adminCookie)
                .send({ fileName: 'corrupt.bak.enc', fileBase64: Buffer.from('CORRUPT_BACKUP_BYTES_123456').toString('base64') });
            expect(badUpload.statusCode).toBe(400);
        });

        test('End-to-end 4-Step Wipe creates encrypted backup and Upload Restore brings deleted data back', async () => {
            const os = require('os');
            const { execFileSync } = require('child_process');
            const sandboxDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rownaa-wipe-test-'));
            const tempDb = path.join(sandboxDir, 'isolated.db');
            const tempBackups = path.join(sandboxDir, 'backups');
            fs.mkdirSync(tempBackups, { recursive: true });

            try {
                const env = {
                    ...process.env,
                    NODE_ENV: 'test',
                    JWT_SECRET: 'super_secret_local_dev_key_123',
                    DB_PATH: tempDb,
                    TEST_DB_PATH: tempDb,
                    BACKUP_DIR: tempBackups
                };

                execFileSync(process.execPath, [path.join(ROOT_DIR, 'seed.js')], { env, stdio: 'pipe' });

                const script = `
                    const fs = require('fs');
                    const path = require('path');
                    const request = require('supertest');
                    const app = require('./src/app');
                    const db = require('./src/config/db');
                    (async () => {
                        const login = await request(app).post('/api/auth/login').send({ username: 'admin', password: 'admin123' });
                        if (login.statusCode !== 200) throw new Error('Login failed: ' + login.statusCode);
                        const cookie = login.headers['set-cookie'];
                        const beforeUsers = await db.queryOne('SELECT COUNT(*) as c FROM users');
                        const beforeBookings = await db.queryOne('SELECT COUNT(*) as c FROM bookings');
                        if (beforeUsers.c < 2 || beforeBookings.c < 1) throw new Error('Seed counts too low');

                        const wipe = await request(app).post('/api/settings/db/wipe').set('Cookie', cookie).send({
                            confirmBackupAck: true,
                            currentPassword: 'admin123',
                            confirmPhrase: 'DELETE ALL DATA',
                            stepToken: 'STEP4_CONFIRMED'
                        });
                        if (wipe.statusCode !== 200 || !wipe.body.wiped) throw new Error('Wipe failed: ' + JSON.stringify(wipe.body));

                        const afterUsers = await db.queryOne('SELECT COUNT(*) as c FROM users');
                        const afterBookings = await db.queryOne('SELECT COUNT(*) as c FROM bookings');
                        const adminStillExists = await db.queryOne("SELECT role FROM users WHERE username = 'admin'");
                        if (afterUsers.c !== 1 || afterBookings.c !== 0 || !adminStillExists) {
                            throw new Error('Wipe counts invalid: users=' + afterUsers.c + ' bookings=' + afterBookings.c);
                        }

                        const encPath = path.join(process.env.BACKUP_DIR, wipe.body.backupFileName);
                        if (!fs.existsSync(encPath)) throw new Error('Auto backup file missing: ' + encPath);
                        const fileBase64 = fs.readFileSync(encPath).toString('base64');

                        const restore = await request(app).post('/api/settings/db/restore-upload').set('Cookie', cookie).send({
                            fileName: wipe.body.backupFileName,
                            fileBase64
                        });
                        if (restore.statusCode !== 200 || !restore.body.restored) throw new Error('Restore failed: ' + JSON.stringify(restore.body));

                        const restoredUsers = await db.queryOne('SELECT COUNT(*) as c FROM users');
                        const restoredBookings = await db.queryOne('SELECT COUNT(*) as c FROM bookings');
                        if (restoredUsers.c !== beforeUsers.c || restoredBookings.c !== beforeBookings.c) {
                            throw new Error('Restore counts mismatch: ' + restoredUsers.c + '/' + restoredBookings.c);
                        }
                        console.log(JSON.stringify({
                            ok: true,
                            beforeUsers: beforeUsers.c,
                            afterUsers: afterUsers.c,
                            restoredUsers: restoredUsers.c,
                            beforeBookings: beforeBookings.c,
                            afterBookings: afterBookings.c,
                            restoredBookings: restoredBookings.c,
                            backupFileName: wipe.body.backupFileName
                        }));
                        process.exit(0);
                    })().catch(err => { console.error(err); process.exit(1); });
                `;

                const out = execFileSync(process.execPath, ['-e', script], { cwd: ROOT_DIR, env, encoding: 'utf8', stdio: 'pipe' });
                const result = JSON.parse(out.trim().split('\n').pop());
                expect(result.ok).toBe(true);
                expect(result.afterUsers).toBe(1);
                expect(result.afterBookings).toBe(0);
                expect(result.restoredUsers).toBe(result.beforeUsers);
                expect(result.restoredBookings).toBe(result.beforeBookings);
                expect(result.backupFileName).toMatch(/\.bak\.enc$/);
            } finally {
                fs.rmSync(sandboxDir, { recursive: true, force: true });
            }
        }, 25000);
    });
});
