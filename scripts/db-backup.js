require('dotenv').config();
const backupManager = require('../src/infrastructure/backupManager');
const db = require('../src/config/db');

async function main() {
    const res = await backupManager.createBackup({
        triggeredBy: 'cli',
        notes: process.argv.slice(2).join(' ') || 'CLI hot backup'
    });
    console.log('[DB-Backup] Encrypted backup created:', JSON.stringify(res, null, 2));
    await db.close();
}

main().catch((err) => {
    console.error('[DB-Backup] Error:', err.message);
    process.exit(1);
});
