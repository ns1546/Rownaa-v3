const db = require('../../config/db');

function formatAuthUser(r) {
    if (!r) return null;
    let payoutMethods = [];
    if (r.payoutMethodsJson) {
        try { payoutMethods = JSON.parse(r.payoutMethodsJson); } catch (_) { payoutMethods = []; }
    }
    return {
        id: r.id,
        name: r.name,
        username: r.username,
        email: r.email || null,
        emailVerified: r.emailVerified === undefined || r.emailVerified === null ? true : Boolean(r.emailVerified),
        authProvider: r.authProvider || 'local',
        role: r.role,
        status: r.status,
        phone: r.phone,
        zones: r.zones || 'Dhaka',
        payoutMethods,
        createdAt: r.createdAt
    };
}

class AuthRepository {
    async findByUsername(username) {
        if (!username) return null;
        return await db.queryOne('SELECT * FROM users WHERE LOWER(username) = LOWER(?)', [String(username).trim()]);
    }

    async findByEmail(email) {
        if (!email) return null;
        return await db.queryOne('SELECT * FROM users WHERE LOWER(email) = LOWER(?)', [String(email).trim()]);
    }

    async findByGoogleId(googleId) {
        if (!googleId) return null;
        return await db.queryOne('SELECT * FROM users WHERE googleId = ?', [googleId]);
    }

    async findByIdentifier(identifier) {
        const clean = String(identifier || '').trim();
        if (!clean) return null;
        return await db.queryOne(
            'SELECT * FROM users WHERE username = ? OR LOWER(email) = LOWER(?) OR phone = ?',
            [clean, clean, clean]
        );
    }

    async findById(id) {
        const row = await db.queryOne(
            'SELECT id, name, username, email, emailVerified, authProvider, role, status, phone, zones, payoutMethodsJson, createdAt FROM users WHERE id = ?',
            [id]
        );
        return formatAuthUser(row);
    }

    async create({
        id,
        name,
        username,
        email = null,
        password,
        role,
        status,
        phone,
        emailVerified = 1,
        authProvider = 'local',
        googleId = null,
        createdAt
    }) {
        await db.execute(
            `INSERT INTO users (id, name, username, email, password, role, status, phone, emailVerified, authProvider, googleId, createdAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                id,
                name,
                username,
                email ? String(email).trim().toLowerCase() : null,
                password,
                role,
                status,
                phone || null,
                emailVerified ? 1 : 0,
                authProvider,
                googleId || null,
                createdAt
            ]
        );
        return this.findById(id);
    }

    async markEmailVerified(userId, email = null) {
        if (email) {
            await db.execute('UPDATE users SET emailVerified = 1, email = COALESCE(email, ?) WHERE id = ?', [email, userId]);
        } else {
            await db.execute('UPDATE users SET emailVerified = 1 WHERE id = ?', [userId]);
        }
        return this.findById(userId);
    }

    async linkGoogleAccount(userId, googleId, email) {
        await db.execute(
            'UPDATE users SET googleId = COALESCE(googleId, ?), email = COALESCE(email, ?), emailVerified = 1 WHERE id = ?',
            [googleId, email ? String(email).trim().toLowerCase() : null, userId]
        );
        return this.findById(userId);
    }

    // --- OTP Verification & Reset Codes ---
    async createOtp({ id, userId = null, email, purpose, codeHash, expiresAt, createdAt }) {
        await db.execute(
            'UPDATE otp_codes SET usedAt = ? WHERE LOWER(email) = LOWER(?) AND purpose = ? AND usedAt IS NULL',
            [createdAt, email, purpose]
        );
        await db.execute(
            `INSERT INTO otp_codes (id, userId, email, purpose, codeHash, attempts, expiresAt, createdAt)
             VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
            [id, userId, String(email).trim().toLowerCase(), purpose, codeHash, expiresAt, createdAt]
        );
    }

    async findLatestActiveOtp(email, purpose) {
        return await db.queryOne(
            `SELECT * FROM otp_codes
             WHERE LOWER(email) = LOWER(?) AND purpose = ? AND usedAt IS NULL
             ORDER BY createdAt DESC LIMIT 1`,
            [String(email || '').trim().toLowerCase(), purpose]
        );
    }

    async incrementOtpAttempts(id) {
        await db.execute('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = ?', [id]);
    }

    async markOtpUsed(id) {
        await db.execute('UPDATE otp_codes SET usedAt = ? WHERE id = ?', [new Date().toISOString(), id]);
    }
}

module.exports = new AuthRepository();
