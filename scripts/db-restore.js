require('dotenv').config();
const backupManager = require('../src/infrastructure/backupManager');
const db = require('../src/config/db');

async function main() {
    const args = process.argv.slice(2);
    const id = args.find(a => !a.startsWith('--')) || null;
    const isDrill = args.includes('--drill') || !args.includes('--apply');
    if (isDrill) {
        const drill = await backupManager.runRestoreDrill(id, 'cli-drill');
        console.log('[DB-Restore-Drill] Passed:', JSON.stringify(drill, null, 2));
    } else {
        if (!id) throw new Error('Specify a backup ID to restore cleanly: node scripts/db-restore.js <backupId> --apply');
        const restored = await backupManager.restoreFromBackup(id, 'cli-restore');
        console.log('[DB-Restore] Completed:', JSON.stringify(restored, null, 2));
    }
    await db.close();
}

main().catch((err) => {
    console.error('[DB-Restore] Error:', err.message);
    process.exit(1);
});
