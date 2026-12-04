const request = require('supertest');
const fs = require('fs');
const path = require('path');
const app = require('../src/app');
const db = require('../src/config/db');

describe('Busy-Day Cross-Panel Full-System Chain & Security Regression Suite', () => {
    let adminCookie;
    const stamp = `${Date.now()}${Math.floor(Math.random() * 900 + 100)}`;

    beforeAll(async () => {
        const res = await request(app)
            .post('/api/auth/login')
            .send({ username: 'admin', password: 'admin123' });
        adminCookie = res.headers['set-cookie'];
    });

    test('Security: Static /backups/*.bak.enc & .manifest.json files are blocked unauthenticated (403)', async () => {
        const encRes = await request(app).get('/backups/rownaa-test-sample.bak.enc');
        expect(encRes.statusCode).toBe(403);

        const manRes = await request(app).get('/backups/rownaa-test-sample.bak.enc.manifest.json');
        expect(manRes.statusCode).toBe(403);
    });

    test('Full Busy-Day Lifecycle: Solo Driver + Owner + Vehicle + Booking + Manual Payment + Dispatch + Complete + Review + Payout + Revocation', async () => {
        // 1. Public Solo Driver applies via /api/drivers/apply (no auth needed)
        const drvPhone = `018${stamp.slice(-8)}`;
        const drvPass = 'DriverPass#2026';
        const drvApply = await request(app)
            .post('/api/drivers/apply')
            .send({
                name: 'Rafiq Chauffeur',
                phone: drvPhone,
                password: drvPass,
                licenseNumber: `DL-${stamp.slice(-6)}`,
                nidNumber: '19920102030405060',
                vehicleAssigned: 'Seeking Assigned Car'
            });
        expect(drvApply.statusCode).toBe(201);
        expect(drvApply.body.success).toBe(true);
        expect(drvApply.body.driver.id).toBeTruthy();
        expect(drvApply.body.driver.userId).toBeTruthy();
        const driverId = drvApply.body.driver.id;

        // 2. Fleet Owner registers via /api/fleet-registry/register over plain HTTP
        const ownerPhone = `017${stamp.slice(-8)}`;
        const ownerPass = 'OwnerBusy#2026';
        const ownerReg = await request(app)
            .post('/api/fleet-registry/register')
            .send({
                registrationCase: 'case_3',
                serviceDomain: 'car',
                password: ownerPass,
                email: `owner_${stamp}@example.com`,
                organization: {
                    name: `Dhaka Prime Fleet ${stamp}`,
                    address: 'Gulshan 2, Dhaka',
                    ownerName: 'Kamrul Owner',
                    phone: ownerPhone,
                    tradeLicenseNumber: `TL-${stamp.slice(-5)}`,
                    ownerNidNumber: '19881234567890123'
                },
                drivers: [
                    {
                        name: 'Fleet Driver 1',
                        phone: `019${stamp.slice(-8)}`,
                        licenseNumber: `FDL-${stamp.slice(-5)}`
                    }
                ],
                vehicles: [
                    {
                        name: `BusyDay Premio ${stamp.slice(-4)}`,
                        category: 'sedan_standard',
                        vehicleType: 'car',
                        registration: `DM-GA-${stamp.slice(-4)}`,
                        seats: 4,
                        primaryDriverIndex: -1
                    }
                ]
            });
        expect(ownerReg.statusCode).toBe(201);
        expect(ownerReg.body.token).toBeTruthy();
        expect(ownerReg.body.vehicles[0].primaryDriverId).toBeNull(); // Standby Pool (-1) preserved!
        const ownerCookie = ownerReg.headers['set-cookie'];
        // Cookie on plain HTTP should NOT carry "; Secure"
        if (Array.isArray(ownerCookie)) {
            expect(ownerCookie.some(c => /;\s*Secure\b/i.test(c))).toBe(false);
        }
        const ownerId = ownerReg.body.user.id;
        const orgId = ownerReg.body.organization.id;
        const vehId = ownerReg.body.vehicles[0].id;
        const orgDriverId = ownerReg.body.drivers[0].id;

        // 3. Owner vehicle registration via /api/fleet-registry/owner-add-vehicle forces approvalStatus='pending'
        const ownerAddCar = await request(app)
            .post('/api/fleet-registry/owner-add-vehicle')
            .set('Cookie', ownerCookie)
            .send({
                name: `Owner Direct ${stamp.slice(-4)}`,
                category: 'sedan_standard',
                vehicleType: 'car',
                registration: `DM-KHA-${stamp.slice(-4)}`,
                baseRate: 2800
            });
        expect(ownerAddCar.statusCode).toBe(201);
        expect(ownerAddCar.body.vehicle.approvalStatus).toBe('pending');
        const directVehId = ownerAddCar.body.vehicle.id;

        // 4. Admin approves Organization (syncs owner status) + direct Vehicle + Solo Driver (syncs driver status)
        const appOrg = await request(app)
            .patch(`/api/fleet-registry/organizations/${orgId}/approve`)
            .set('Cookie', adminCookie)
            .send({ approvalStatus: 'approved', cascade: true });
        expect(appOrg.statusCode).toBe(200);
        const syncedOwnerUser = await db.queryOne('SELECT status FROM users WHERE id = ?', [ownerId]);
        expect(syncedOwnerUser.status).toBe('approved');

        const appDirectVeh = await request(app)
            .patch(`/api/fleet-registry/vehicles/${directVehId}/approve`)
            .set('Cookie', adminCookie)
            .send({ approvalStatus: 'approved' });
        expect(appDirectVeh.statusCode).toBe(200);

        const appDrv = await request(app)
            .patch(`/api/fleet-registry/drivers/${driverId}/approve`)
            .set('Cookie', adminCookie)
            .send({ approvalStatus: 'approved' });
        expect(appDrv.statusCode).toBe(200);
        const syncedDrvUser = await db.queryOne('SELECT status FROM users WHERE id = ?', [driverId]);
        expect(syncedDrvUser.status).toBe('approved');

        // 5. Customer registers & logs in -> creates booking -> submits manual payment
        const custUser = `busy_cust_${stamp}`;
        const custReg = await request(app)
            .post('/api/auth/register')
            .send({
                name: 'Tariq Customer',
                username: custUser,
                password: 'CustBusy#2026',
                phone: `016${stamp.slice(-8)}`,
                role: 'customer'
            });
        expect(custReg.statusCode).toBe(200);
        let custCookie = custReg.headers['set-cookie'];
        let custToken = custReg.body.token;

        const bookRes = await request(app)
            .post('/api/bookings')
            .set('Cookie', custCookie)
            .send({
                service: 'Airport Transfer',
                vehicle: ownerAddCar.body.vehicle.name,
                vehicleId: directVehId,
                ownerId,
                customerName: 'Tariq Customer',
                customerPhone: `016${stamp.slice(-8)}`,
                pickupLocation: 'Gulshan 2, Dhaka',
                dropoffLocation: 'Hazrat Shahjalal Airport',
                dateTime: `2026-12-20 11:00`,
                zone: 'zone3',
                promoCode: 'CASHBACK100'
            });
        expect(bookRes.statusCode).toBe(201);
        const bookingId = bookRes.body.booking.id;

        const trxId = `BUSYTRX${stamp.slice(-6)}`;
        const payRes = await request(app)
            .post('/api/payments/manual')
            .set('Cookie', custCookie)
            .send({
                bookingId,
                provider: 'bkash_manual',
                senderPhone: `016${stamp.slice(-8)}`,
                transactionId: trxId
            });
        expect(payRes.statusCode).toBe(201);
        const paymentId = payRes.body.payment.id;

        // 6. Admin verifies payment -> assigns approved solo Driver to standalone vehicle (and Case 3 enforces org matching)
        const verifyPay = await request(app)
            .patch(`/api/payments/manual/${paymentId}/verify`)
            .set('Cookie', adminCookie)
            .send({ action: 'approve', note: 'Verified in busy-day test' });
        expect(verifyPay.statusCode).toBe(200);
        expect(verifyPay.body.booking.paymentStatus).toBe('paid');
        expect(verifyPay.body.booking.status).toBe('Confirmed');

        const blockedCrossOrg = await request(app)
            .patch(`/api/bookings/${bookingId}/assign`)
            .set('Cookie', adminCookie)
            .send({ vehicleId: vehId, driverId });
        expect(blockedCrossOrg.statusCode).toBe(403);

        const sameOrgAssign = await request(app)
            .patch(`/api/bookings/${bookingId}/assign`)
            .set('Cookie', adminCookie)
            .send({ vehicleId: vehId, driverId: orgDriverId });
        expect(sameOrgAssign.statusCode).toBe(200);

        // Standalone platform vehicle created by Admin accepts solo freelance driver cleanly
        const standaloneCarRes = await request(app)
            .post('/api/inventory')
            .set('Cookie', adminCookie)
            .send({
                name: `Rownaa Platform Camry ${stamp.slice(-4)}`,
                category: 'Sedan Premium',
                baseRate: 3000,
                isActive: true
            });
        expect(standaloneCarRes.statusCode).toBe(201);
        const standaloneCarId = standaloneCarRes.body.car.id;

        const soloBookRes = await request(app)
            .post('/api/bookings')
            .set('Cookie', custCookie)
            .send({
                service: 'Hourly',
                vehicle: standaloneCarRes.body.car.name,
                vehicleId: standaloneCarId,
                customerName: 'Tariq Customer',
                customerPhone: `016${stamp.slice(-8)}`,
                pickupLocation: 'Banani, Dhaka',
                dropoffLocation: 'Motijheel, Dhaka',
                dateTime: `2026-12-21 09:00`
            });
        expect(soloBookRes.statusCode).toBe(201);
        const soloBookingId = soloBookRes.body.booking.id;

        const assignRes = await request(app)
            .patch(`/api/bookings/${soloBookingId}/assign`)
            .set('Cookie', adminCookie)
            .send({ vehicleId: standaloneCarId, driverId });
        expect(assignRes.statusCode).toBe(200);

        // Set driverBalance manually as in quoted flow and verify Driver sees it & starts/completes trip
        await db.execute('UPDATE bookings SET driverBalance = 1500 WHERE id = ?', [soloBookingId]);

        const drvLogin = await request(app)
            .post('/api/auth/login')
            .send({ username: drvPhone, password: drvPass });
        expect(drvLogin.statusCode).toBe(200);
        const drvCookie = drvLogin.headers['set-cookie'];

        const drvList = await request(app)
            .get('/api/bookings?limit=100')
            .set('Cookie', drvCookie);
        expect(drvList.statusCode).toBe(200);
        const myTrip = (drvList.body.data || []).find(b => b.id === soloBookingId);
        expect(myTrip).toBeTruthy();
        expect(Number(myTrip.driverBalance)).toBe(1500);

        const drvStart = await request(app)
            .patch(`/api/bookings/${soloBookingId}/status`)
            .set('Cookie', drvCookie)
            .send({ status: 'In Progress' });
        expect(drvStart.statusCode).toBe(200);
        expect(drvStart.body.booking.status).toBe('In Progress');

        const drvComplete = await request(app)
            .patch(`/api/bookings/${soloBookingId}/status`)
            .set('Cookie', drvCookie)
            .send({ status: 'Completed' });
        expect(drvComplete.statusCode).toBe(200);
        expect(drvComplete.body.booking.status).toBe('Completed');

        // 7. Customer reviews completed solo trip & Admin settles Owner Payout for org trip
        const revRes = await request(app)
            .post('/api/reviews')
            .set('Cookie', custCookie)
            .send({
                bookingId: soloBookingId,
                rating: 5,
                comment: 'Smooth chauffeur pickup!',
                userFeeling: 'Very satisfied!'
            });
        expect(revRes.statusCode).toBe(201);

        const payoutSettle = await request(app)
            .post(`/api/payouts/${bookingId}/mark-paid`)
            .set('Cookie', adminCookie)
            .send({ method: 'bKash', reference: `PAYOUT-${stamp.slice(-5)}` });
        expect(payoutSettle.statusCode).toBe(200);

        const ownerPayouts = await request(app)
            .get('/api/payouts')
            .set('Cookie', ownerCookie);
        expect(ownerPayouts.statusCode).toBe(200);
        expect(ownerPayouts.body.payouts.some(p => p.bookingId === bookingId && p.status === 'Paid')).toBe(true);

        // 8. Token revocation checks: password change invalidates old Bearer token immediately
        const chgPwd = await request(app)
            .put('/api/auth/password')
            .set('Authorization', `Bearer ${custToken}`)
            .send({ currentPassword: 'CustBusy#2026', newPassword: 'CustBusyNew#2026' });
        expect(chgPwd.statusCode).toBe(200);

        const staleMe = await request(app)
            .get('/api/me')
            .set('Authorization', `Bearer ${custToken}`);
        expect(staleMe.statusCode).toBe(401);

        // 9. Sub-staff RBAC guard: Dispatch Manager cannot reset Super Admin password or wipe DB
        const staffEmail = `dispatch_${stamp}@rownaa.com`;
        const createStaff = await request(app)
            .post('/api/users/staff')
            .set('Cookie', adminCookie)
            .send({
                name: 'Ops Staff',
                email: staffEmail,
                role: 'Dispatch Manager',
                password: 'StaffPass#2026'
            });
        expect(createStaff.statusCode).toBe(201);

        const staffLogin = await request(app)
            .post('/api/auth/login')
            .send({ username: staffEmail, password: 'StaffPass#2026' });
        expect(staffLogin.statusCode).toBe(200);
        const staffCookie = staffLogin.headers['set-cookie'];

        const subStaffAttackPwd = await request(app)
            .put('/api/users/usr-admin-1/password')
            .set('Cookie', staffCookie)
            .send({ newPassword: 'HijackSuperAdmin1' });
        expect(subStaffAttackPwd.statusCode).toBe(403);

        const subStaffAttackWipe = await request(app)
            .post('/api/settings/db/wipe')
            .set('Cookie', staffCookie)
            .send({
                confirmBackupAck: true,
                currentPassword: 'StaffPass#2026',
                confirmPhrase: 'DELETE ALL DATA',
                stepToken: 'STEP4_CONFIRMED'
            });
        expect(subStaffAttackWipe.statusCode).toBe(403);
    }, 30000);
});
