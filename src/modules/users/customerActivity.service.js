const { randomUUID } = require('crypto');
const db = require('../../config/db');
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

class CustomerActivityService {
    /**
     * Persist a customer car-booking or account activity event.
     */
    async recordActivity({
        customerId,
        bookingId = null,
        activityType,
        title,
        description = '',
        serviceType = null,
        vehicleName = null,
        pickupLocation = null,
        dropoffLocation = null,
        amount = null,
        status = null,
        actorId = null,
        actorRole = null,
        metadata = null
    }) {
        if (!customerId || !activityType || !title) return null;
        try {
            const id = `act-${randomUUID().slice(0, 12)}`;
            const createdAt = new Date().toISOString();
            const metadataJson = metadata ? JSON.stringify(metadata) : null;

            await db.execute(
                `INSERT INTO customer_activities (
                    id, customerId, bookingId, activityType, title, description,
                    serviceType, vehicleName, pickupLocation, dropoffLocation,
                    amount, status, actorId, actorRole, metadataJson, createdAt
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    id,
                    String(customerId),
                    bookingId ? String(bookingId) : null,
                    String(activityType),
                    String(title),
                    description ? String(description) : '',
                    serviceType ? String(serviceType) : null,
                    vehicleName ? String(vehicleName) : null,
                    pickupLocation ? String(pickupLocation) : null,
                    dropoffLocation ? String(dropoffLocation) : null,
                    amount !== null && amount !== undefined ? String(amount) : null,
                    status ? String(status) : null,
                    actorId ? String(actorId) : null,
                    actorRole ? String(actorRole) : null,
                    metadataJson,
                    createdAt
                ]
            );
            return { id, customerId, bookingId, activityType, title, createdAt };
        } catch (err) {
            console.warn('[CustomerActivity] Failed to record activity:', err.message);
            return null;
        }
    }

    /**
     * Build a complete 360-degree profile for a single customer, including
     * personal info, aggregated car booking KPIs, all bookings, reviews/complaints,
     * and the complete chronological activity timeline.
     */
    async getCustomerFullProfile(customerId) {
        const user = await db.queryOne(
            `SELECT id, name, username, email, avatar, role, status, phone, zones, createdAt
             FROM users WHERE id = ?`,
            [customerId]
        );
        if (!user) {
            throw new AppError('Customer profile not found', 404);
        }

        const cleanName = sanitizePlainText(user.name, user.username || 'Customer');
        const bookings = await db.queryAll(
            `SELECT * FROM bookings
             WHERE (deletedAt IS NULL)
               AND (customerId = ? OR (? IS NOT NULL AND customerPhone = ?))
             ORDER BY createdAt DESC`,
            [user.id, user.phone || null, user.phone || null]
        );

        const reviews = await db.queryAll(
            `SELECT * FROM reviews WHERE customerId = ? ORDER BY createdAt DESC`,
            [user.id]
        );

        const storedActivities = await db.queryAll(
            `SELECT * FROM customer_activities WHERE customerId = ? ORDER BY createdAt DESC LIMIT 200`,
            [user.id]
        );

        // Ensure historical bookings without explicit activity rows still appear in timeline
        const loggedBookingIds = new Set(
            storedActivities
                .filter(a => a.bookingId && a.activityType === 'BOOKING_CREATED')
                .map(a => a.bookingId)
        );
        const synthesized = [];
        for (const b of bookings) {
            if (!loggedBookingIds.has(b.id)) {
                synthesized.push({
                    id: `hist-${b.id}`,
                    customerId: user.id,
                    bookingId: b.id,
                    activityType: 'BOOKING_CREATED',
                    title: `Booked ${b.service || 'Car Service'} (${b.vehicle || 'Standard'})`,
                    description: `${b.pickupLocation || 'Pickup'} → ${b.dropoffLocation || 'Destination'} · Scheduled: ${b.dateTime || 'N/A'}`,
                    serviceType: b.service || null,
                    vehicleName: b.vehicle || null,
                    pickupLocation: b.pickupLocation || null,
                    dropoffLocation: b.dropoffLocation || null,
                    amount: b.price || null,
                    status: b.status || 'Pending',
                    actorId: user.id,
                    actorRole: 'customer',
                    metadataJson: null,
                    createdAt: b.createdAt || new Date().toISOString()
                });
            }
        }

        const activities = [...storedActivities, ...synthesized].sort((a, b) =>
            String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
        );

        // Compute KPIs
        let completedTrips = 0;
        let activeBookings = 0;
        let cancelledBookings = 0;
        let totalSpent = 0;
        const services = [];
        const vehicles = [];

        for (const b of bookings) {
            const st = String(b.status || '').toLowerCase();
            if (st === 'completed') completedTrips++;
            else if (st === 'cancelled' || st === 'rejected') cancelledBookings++;
            else activeBookings++;

            if (st !== 'cancelled' && st !== 'rejected') {
                totalSpent += parseNumericPrice(b.price);
            }
            if (b.service) services.push(b.service);
            if (b.vehicle) vehicles.push(b.vehicle);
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
            customer: {
                ...user,
                name: cleanName
            },
            stats: {
                totalBookings: bookings.length,
                completedTrips,
                activeBookings,
                cancelledBookings,
                totalSpent,
                favoriteService: mostFrequent(services) || 'N/A',
                favoriteVehicle: mostFrequent(vehicles) || 'N/A',
                lastBookingAt: bookings[0]?.createdAt || null,
                reviewsCount: reviews.length,
                complaintsCount,
                averageRatingGiven: avgRating
            },
            bookings,
            reviews,
            activities
        };
    }

    async addAdminNote(customerId, note, adminUser) {
        const cleanNote = sanitizePlainText(note, '');
        if (!cleanNote) {
            throw new AppError('Note text is required', 400);
        }
        const user = await db.queryOne('SELECT id FROM users WHERE id = ?', [customerId]);
        if (!user) {
            throw new AppError('Customer not found', 404);
        }
        return await this.recordActivity({
            customerId,
            activityType: 'ADMIN_NOTE',
            title: 'Admin CRM Note Added',
            description: cleanNote,
            actorId: adminUser?.userId || 'admin',
            actorRole: adminUser?.role || 'admin'
        });
    }
}

module.exports = new CustomerActivityService();
