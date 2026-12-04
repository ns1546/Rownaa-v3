require('dotenv').config();
const db = require('../src/config/db');
const { POSTGRES_DDL } = require('../src/config/postgresSchema');

async function main() {
    if (!db.isPostgres()) {
        console.error('[Migrate-Postgres] Set DB_ENGINE=postgres or DATABASE_URL in .env before running PostgreSQL migration.');
        process.exit(1);
    }
    await db.verifyConnection();
    console.log('[Migrate-Postgres] Connected to PostgreSQL. Creating schema...');
    const statements = POSTGRES_DDL.split(';').map(s => s.trim()).filter(Boolean);
    for (const stmt of statements) {
        await db.execute(stmt);
    }
    console.log(`[Migrate-Postgres] Executed ${statements.length} DDL statements cleanly.`);
    await db.close();
}

main().catch((err) => {
    console.error('[Migrate-Postgres] Failed:', err.message);
    process.exit(1);
});
