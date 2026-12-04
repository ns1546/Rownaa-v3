const { randomUUID } = require('crypto');
const db = require('../config/db');

class AuditLogger {
    async log({ actorId = 'system', actorRole = 'system', action, entityType, entityId = null, summary = '', metadata = null, ip = null }, tx = null) {
        if (!action || !entityType) return null;
        const exec = tx || db;
        const id = `aud-${randomUUID().slice(0, 12)}`;
        const createdAt = new Date().toISOString();
        const metadataJson = metadata ? JSON.stringify(metadata) : null;
        try {
            await exec.execute(
                `INSERT INTO audit_logs (id, actorId, actorRole, action, entityType, entityId, summary, metadataJson, ip, createdAt)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [id, actorId, actorRole, action, entityType, entityId, String(summary || '').slice(0, 500), metadataJson, ip, createdAt]
            );
            return id;
        } catch (err) {
            if (process.env.NODE_ENV !== 'test') {
                console.error('[AuditLogger] Failed to write audit log:', err.message);
            }
            return null;
        }
    }

    async list({ limit = 100, offset = 0, entityType, action } = {}) {
        let sql = 'SELECT * FROM audit_logs WHERE 1=1';
        const params = [];
        if (entityType) {
            sql += ' AND entityType = ?';
            params.push(entityType);
        }
        if (action) {
            sql += ' AND action = ?';
            params.push(action);
        }
        sql += ' ORDER BY createdAt DESC LIMIT ? OFFSET ?';
        params.push(Math.min(200, Math.max(1, Number(limit) || 100)), Math.max(0, Number(offset) || 0));
        return await db.queryAll(sql, params);
    }
}

module.exports = new AuditLogger();
