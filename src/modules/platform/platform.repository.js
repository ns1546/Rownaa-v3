const db = require('../../config/db');

class PlatformRepository {
    // --- Subscription Plans ---
    async listPlans() {
        return await db.queryAll('SELECT * FROM subscription_plans ORDER BY createdAt ASC');
    }

    async findPlanById(id) {
        return await db.queryOne('SELECT * FROM subscription_plans WHERE id = ?', [id]);
    }

    async createPlan(plan) {
        await db.execute(
            `INSERT INTO subscription_plans (id, name, price, duration, carLimit, priority, status, createdAt, updatedAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [plan.id, plan.name, plan.price, plan.duration, plan.carLimit, plan.priority, plan.status, plan.createdAt, plan.updatedAt]
        );
        return this.findPlanById(plan.id);
    }

    async updatePlan(id, updates) {
        const existing = await this.findPlanById(id);
        if (!existing) return null;
        const m = { ...existing, ...updates, updatedAt: new Date().toISOString() };
        await db.execute(
            `UPDATE subscription_plans SET name = ?, price = ?, duration = ?, carLimit = ?, priority = ?, status = ?, updatedAt = ? WHERE id = ?`,
            [m.name, m.price, m.duration, m.carLimit, m.priority, m.status, m.updatedAt, id]
        );
        return this.findPlanById(id);
    }

    async deletePlan(id) {
        const res = await db.execute('DELETE FROM subscription_plans WHERE id = ?', [id]);
        return res.changes > 0;
    }

    // --- Partner Subscriptions ---
    async listPartnerSubscriptions() {
        return await db.queryAll('SELECT * FROM partner_subscriptions ORDER BY createdAt DESC');
    }

    async findPartnerSubById(id) {
        return await db.queryOne('SELECT * FROM partner_subscriptions WHERE id = ?', [id]);
    }

    async upsertPartnerSub(sub) {
        await db.execute(
            `INSERT INTO partner_subscriptions (id, ownerId, ownerName, planId, planName, startedAt, expiresAt, status, lastRemindedAt, createdAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(id) DO UPDATE SET
               ownerId = excluded.ownerId,
               ownerName = excluded.ownerName,
               planId = excluded.planId,
               planName = excluded.planName,
               startedAt = excluded.startedAt,
               expiresAt = excluded.expiresAt,
               status = excluded.status,
               lastRemindedAt = excluded.lastRemindedAt`,
            [sub.id, sub.ownerId || null, sub.ownerName, sub.planId || null, sub.planName, sub.startedAt, sub.expiresAt, sub.status, sub.lastRemindedAt || null, sub.createdAt]
        );
        return this.findPartnerSubById(sub.id);
    }

    async markPartnerReminded(id, ts) {
        await db.execute('UPDATE partner_subscriptions SET lastRemindedAt = ? WHERE id = ?', [ts, id]);
        return this.findPartnerSubById(id);
    }

    // --- Platform Settings / CMS / Triggers ---
    async getAllSettings() {
        const rows = await db.queryAll('SELECT * FROM platform_settings');
        const map = {};
        for (const r of rows) {
            try {
                map[r.settingKey] = JSON.parse(r.valueJson);
            } catch (_) {
                map[r.settingKey] = r.valueJson;
            }
        }
        return map;
    }

    async setSetting(key, value, updatedBy = 'admin') {
        const now = new Date().toISOString();
        const valueJson = JSON.stringify(value);
        await db.execute(
            `INSERT INTO platform_settings (settingKey, valueJson, updatedAt, updatedBy)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(settingKey) DO UPDATE SET valueJson = excluded.valueJson, updatedAt = excluded.updatedAt, updatedBy = excluded.updatedBy`,
            [key, valueJson, now, updatedBy]
        );
        return value;
    }

    // --- Owner Payouts Ledger ---
    async listPayouts(ownerId = null) {
        if (ownerId) {
            return await db.queryAll('SELECT * FROM payouts WHERE ownerId = ? ORDER BY paidAt DESC', [ownerId]);
        }
        return await db.queryAll('SELECT * FROM payouts ORDER BY paidAt DESC');
    }

    async findPayoutByBookingId(bookingId) {
        return await db.queryOne('SELECT * FROM payouts WHERE bookingId = ?', [bookingId]);
    }

    async createOrUpdatePayout(p) {
        await db.execute(
            `INSERT INTO payouts (id, bookingId, ownerId, carFare, commission, netAmount, method, reference, status, paidAt, paidBy, createdAt)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(bookingId) DO UPDATE SET
               status = excluded.status,
               method = excluded.method,
               reference = excluded.reference,
               paidAt = excluded.paidAt,
               paidBy = excluded.paidBy`,
            [p.id, p.bookingId, p.ownerId || null, p.carFare, p.commission, p.netAmount, p.method, p.reference || null, p.status, p.paidAt, p.paidBy || null, p.createdAt]
        );
        return this.findPayoutByBookingId(p.bookingId);
    }
}

module.exports = new PlatformRepository();
