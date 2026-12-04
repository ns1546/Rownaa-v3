const { randomUUID } = require('crypto');
const db = require('../../config/db');
const driversService = require('./drivers.service');
const { AppError } = require('../../middlewares/errorHandler');
const { sanitizePlainText } = require('../../utils/sanitize');

function parseNumericPrice(priceStr) {
    if (priceStr === null || priceStr === undefined) return 0;
    const num = Number(String(priceStr).replace(/[^\d.]/g, ''));
    return Number.isFinite(num) ? num : 0;
}

function mostFrequent(items) {
    const counts = new Map();
    let best = null;
    let bestCount = 0;
    for (const item of items) {
        if (!item) continue;
        const c = (counts.get(item) || 0) + 1;
        counts.set(item, c);
        if (c > bestCount) {
            best = item;
            bestCount = c;
        }
    }
    return best;
}

class DriverActivityService {
    async recordObservation({
        driverId,
        bookingId = null,
        activityType = 'DRIVER_ADMIN_NOTE',
        title,
        description = '',
        status = null,
        actorId = null,
        actorRole = null
    }) {
        if (!driverId || !title) return null;
        const id = `dact-${randomUUID().slice(0, 12)}`;
        const createdAt = new Date().toISOString();
        await db.execute(
            `INSERT INTO customer_activities (
                id, customerId, bookingId, activityType, title, description,
                status, actorId, actorRole, createdAt
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                id,
                `driver:${driverId}`,
                bookingId ? String(bookingId) : null,
                String(activityType),
                String(title),
                String(description || ''),
                status ? String(status) : null,
                actorId ? String(actorId) : null,
                actorRole ? String(actorRole) : null,
                createdAt
            ]
        );
        return { id, driverId, bookingId, activityType, title, description, createdAt };
    }

    async getDriverFullProfile(driverId, requestingUser) {
        const driver = await driversService.getDriverById(driverId, requestingUser);
        const userRow = await db.queryOne(
            `SELECT id, name, username, email, avatar, status, phone, createdAt
             FROM users WHERE id = ? OR (phone IS NOT NULL AND phone = ?) LIMIT 1`,
            [driver.userId || driver.id, driver.phone || null]
        );

        const bookings = await db.queryAll(
            `SELECT * FROM bookings
             WHERE deletedAt IS NULL
               AND (driverId = ? OR (? IS NOT NULL AND driverPhone = ?) OR (? IS NOT NULL AND driverName = ?))
             ORDER BY createdAt DESC`,
            [driver.id, driver.phone || null, driver.phone || null, driver.name || null, driver.name || null]
        );

        const bookingIds = bookings.map(b => b.id).filter(Boolean);
        let reviews = [];
        if (bookingIds.length > 0) {
            const placeholders = bookingIds.map(() => '?').join(',');
            reviews = await db.queryAll(
                `SELECT * FROM reviews WHERE bookingId IN (${placeholders}) ORDER BY createdAt DESC`,
                bookingIds
            );
        }

        const storedNotes = await db.queryAll(
            `SELECT * FROM customer_activities WHERE customerId = ? ORDER BY createdAt DESC LIMIT 200`,
            [`driver:${driver.id}`]
        );

        const synthesized = bookings.map(b => ({
            id: `dhist-${b.id}`,
            driverId: driver.id,
            bookingId: b.id,
            activityType: 'TRIP_ASSIGNED',
            title: `${b.service || 'Trip'} · ${b.vehicle || 'Vehicle'}`,
            description: `${b.pickupLocation || 'Pickup'} → ${b.dropoffLocation || 'Destination'} · Customer: ${b.customerName || 'Guest'} (${b.price || '৳0'})`,
            status: b.status || 'Pending',
            actorRole: 'system',
            createdAt: b.createdAt || new Date().toISOString()
        }));

        const activities = [...storedNotes, ...synthesized].sort((a, b) =>
            String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
        );

        let completedTrips = 0;
        let activeTrips = 0;
        let cancelledTrips = 0;
        let totalVolume = 0;
        const services = [];

        for (const b of bookings) {
            const st = String(b.status || '').toLowerCase();
            if (st === 'completed') completedTrips++;
            else if (st === 'cancelled' || st === 'rejected') cancelledTrips++;
            else activeTrips++;

            if (st !== 'cancelled' && st !== 'rejected') {
                totalVolume += parseNumericPrice(b.price);
            }
            if (b.service) services.push(b.service);
        }

        const ratings = reviews.map(r => Number(r.rating)).filter(n => Number.isFinite(n) && n > 0);
        const avgRating = ratings.length > 0
            ? Number((ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1))
            : null;
        const complaintsCount = reviews.filter(r =>
            String(r.sentiment || '').toLowerCase() === 'negative' ||
            String(r.category || '').toLowerCase() === 'complaint' ||
            (Number(r.rating) > 0 && Number(r.rating) <= 2)
        ).length;

        return {
            driver: {
                ...driver,
                email: driver.email || userRow?.email || null,
                avatar: driver.photo || userRow?.avatar || null,
                accountStatus: userRow?.status || driver.status || 'pending'
            },
            stats: {
                totalTrips: bookings.length,
                completedTrips,
                activeTrips,
                cancelledTrips,
                totalVolume,
                topService: mostFrequent(services) || 'N/A',
                lastTripAt: bookings[0]?.createdAt || null,
                reviewsCount: reviews.length,
                complaintsCount,
                averageRating: avgRating
            },
            bookings,
            reviews,
            activities
        };
    }

    async addAdminNote(driverId, note, adminUser) {
        const cleanNote = sanitizePlainText(note, '');
        if (!cleanNote) {
            throw new AppError('Observation note text is required', 400);
        }
        const driver = await driversService.getDriverById(driverId, adminUser);
        if (!driver) {
            throw new AppError('Driver not found', 404);
        }
        return await this.recordObservation({
            driverId: driver.id,
            activityType: 'DRIVER_ADMIN_NOTE',
            title: 'Admin Observation Note',
            description: cleanNote,
            actorId: adminUser?.userId || 'admin',
            actorRole: adminUser?.role || 'admin'
        });
    }
}

module.exports = new DriverActivityService();
