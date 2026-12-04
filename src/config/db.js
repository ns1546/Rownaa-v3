// ============================================================================
// ROWNAA ENTERPRISE DUAL-ENGINE DATABASE ROUTER
// Supports High-Concurrency PostgreSQL Connection Pool (with strict startup check)
// or crash-safe SQLite3 WAL Mode (with FULL synchronous + WAL checkpointing).
// ============================================================================

const fs = require('fs');
const path = require('path');

let sqliteDb = null;
let pgPool = null;
let currentEngine = 'sqlite';

function getSqliteDb() {
    if (!sqliteDb) {
        sqliteDb = require('../../database');
    }
    return sqliteDb;
}

// String-literal-aware '?' -> '$1, $2' SQL translator for PostgreSQL
function translateSqlPlaceholders(sql) {
    let out = '';
    let index = 1;
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < sql.length; i++) {
        const ch = sql[i];
        const next = sql[i + 1];
        if (ch === "'" && !inDouble) {
            out += ch;
            if (inSingle && next === "'") {
                out += next;
                i++;
            } else {
                inSingle = !inSingle;
            }
        } else if (ch === '"' && !inSingle) {
            inDouble = !inDouble;
            out += ch;
        } else if (ch === '?' && !inSingle && !inDouble) {
            out += `$${index++}`;
        } else {
            out += ch;
        }
    }
    return out;
}

const isPostgresConfigured = Boolean(
    process.env.DB_ENGINE === 'postgres' ||
    process.env.DATABASE_URL ||
    process.env.PG_HOST ||
    process.env.POSTGRES_HOST
);

if (isPostgresConfigured) {
    try {
        const { Pool } = require('pg');
        if (process.env.NODE_ENV === 'production' && !process.env.DATABASE_URL && !process.env.PG_PASSWORD && !process.env.POSTGRES_PASSWORD) {
            throw new Error('PostgreSQL password or DATABASE_URL is required in production');
        }
        const poolConfig = process.env.DATABASE_URL
            ? {
                connectionString: process.env.DATABASE_URL,
                ssl: process.env.PG_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
                max: parseInt(process.env.PG_POOL_SIZE || '25', 10),
                idleTimeoutMillis: 30000,
                connectionTimeoutMillis: 5000
            }
            : {
                host: process.env.PG_HOST || process.env.POSTGRES_HOST || '127.0.0.1',
                port: parseInt(process.env.PG_PORT || process.env.POSTGRES_PORT || '5432', 10),
                user: process.env.PG_USER || process.env.POSTGRES_USER || 'rownaa',
                password: process.env.PG_PASSWORD || process.env.POSTGRES_PASSWORD,
                database: process.env.PG_DATABASE || process.env.POSTGRES_DB || 'rownaa_db',
                max: parseInt(process.env.PG_POOL_SIZE || '25', 10),
                idleTimeoutMillis: 30000,
                connectionTimeoutMillis: 5000
            };

        pgPool = new Pool(poolConfig);
        currentEngine = 'postgres';

        pgPool.on('error', (err) => {
            console.error('[Enterprise-DB] PostgreSQL unexpected idle client error:', err.message);
        });
    } catch (err) {
        if (process.env.NODE_ENV === 'production') {
            throw new Error(`[FATAL] PostgreSQL configured in production but failed to initialize: ${err.message}`);
        }
        console.warn('[Enterprise-DB] Failed to load pg driver in dev/test, falling back to SQLite WAL:', err.message);
        pgPool = null;
        currentEngine = 'sqlite';
    }
} else {
    getSqliteDb();
}

const dbRouter = {
    getEngineName() {
        return currentEngine === 'postgres' ? 'PostgreSQL' : 'SQLite3-WAL';
    },

    isPostgres() {
        return currentEngine === 'postgres' && Boolean(pgPool);
    },

    getDbFilePath() {
        if (currentEngine === 'postgres') return null;
        const db = getSqliteDb();
        return db.getDbPath ? db.getDbPath() : path.resolve(__dirname, '..', '..', process.env.NODE_ENV === 'test' ? 'rownaa.test.db' : 'rownaa.db');
    },

    getPoolStats() {
        if (currentEngine === 'postgres' && pgPool) {
            return {
                engine: 'PostgreSQL',
                isConnected: true,
                totalCount: pgPool.totalCount,
                idleCount: pgPool.idleCount,
                waitingCount: pgPool.waitingCount,
                max: pgPool.options?.max || 25
            };
        }
        const db = getSqliteDb();
        return db.getPoolStats ? db.getPoolStats() : { engine: 'SQLite-WAL', isConnected: true };
    },

    async verifyConnection() {
        if (currentEngine === 'postgres' && pgPool) {
            await pgPool.query('SELECT 1 AS ok');
            return { ok: true, engine: 'PostgreSQL' };
        }
        await getSqliteDb().queryOne('SELECT 1 AS ok');
        return { ok: true, engine: 'SQLite3-WAL' };
    },

    async getDiagnostics() {
        const stats = this.getPoolStats();
        let integrity = 'unknown';
        let dbBytes = 0;
        let walBytes = 0;

        if (currentEngine === 'sqlite') {
            const dbPath = this.getDbFilePath();
            try {
                if (dbPath && fs.existsSync(dbPath)) dbBytes = fs.statSync(dbPath).size;
                if (dbPath && fs.existsSync(`${dbPath}-wal`)) walBytes = fs.statSync(`${dbPath}-wal`).size;
                const row = await this.queryOne('PRAGMA quick_check');
                integrity = row ? (row.quick_check || 'ok') : 'ok';
            } catch (err) {
                integrity = `error: ${err.message}`;
            }
        } else {
            try {
                await pgPool.query('SELECT 1');
                integrity = 'ok';
            } catch (err) {
                integrity = `error: ${err.message}`;
            }
        }

        return {
            ...stats,
            dbBytes,
            walBytes,
            integrity
        };
    },

    async close() {
        if (currentEngine === 'postgres' && pgPool) {
            await pgPool.end();
            return;
        }
        if (sqliteDb && typeof sqliteDb.checkpointAndClose === 'function') {
            await sqliteDb.checkpointAndClose();
        }
    },

    async queryOne(sql, params = []) {
        if (currentEngine === 'postgres' && pgPool) {
            const pgSql = translateSqlPlaceholders(sql);
            const res = await pgPool.query(pgSql, params);
            return res.rows[0] || null;
        }
        return await getSqliteDb().queryOne(sql, params);
    },

    async queryAll(sql, params = []) {
        if (currentEngine === 'postgres' && pgPool) {
            const pgSql = translateSqlPlaceholders(sql);
            const res = await pgPool.query(pgSql, params);
            return res.rows || [];
        }
        return await getSqliteDb().queryAll(sql, params);
    },

    async execute(sql, params = []) {
        if (currentEngine === 'postgres' && pgPool) {
            const pgSql = translateSqlPlaceholders(sql);
            const res = await pgPool.query(pgSql, params);
            return {
                lastID: res.rows[0]?.id || null,
                changes: res.rowCount || 0
            };
        }
        return await getSqliteDb().execute(sql, params);
    },

    async transaction(callback) {
        if (currentEngine === 'postgres' && pgPool) {
            const client = await pgPool.connect();
            try {
                await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
                const txExecutor = {
                    queryOne: async (s, p = []) => {
                        const r = await client.query(translateSqlPlaceholders(s), p);
                        return r.rows[0] || null;
                    },
                    queryAll: async (s, p = []) => {
                        const r = await client.query(translateSqlPlaceholders(s), p);
                        return r.rows || [];
                    },
                    execute: async (s, p = []) => {
                        const r = await client.query(translateSqlPlaceholders(s), p);
                        return { lastID: r.rows[0]?.id || null, changes: r.rowCount || 0 };
                    }
                };
                const result = await callback(txExecutor);
                await client.query('COMMIT');
                return result;
            } catch (err) {
                await client.query('ROLLBACK');
                throw err;
            } finally {
                client.release();
            }
        }
        return await getSqliteDb().transaction(callback);
    }
};

module.exports = dbRouter;
