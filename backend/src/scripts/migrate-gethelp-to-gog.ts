/**
 * Migration Script: gethelp  →  gethelp_tenant_gog
 *
 * Copies all tenant data from the legacy "gethelp" database
 * into the new "gethelp_tenant_gog" tenant database.
 *
 * Run with:
 *   npx ts-node src/scripts/migrate-gethelp-to-gog.ts
 *
 * Strategy:
 *  1. Disables FK constraints on target (session_replication_role = replica)
 *  2. Clears existing target data (TRUNCATE in reverse FK order)
 *  3. Copies only columns that EXIST IN BOTH source and target (handles schema drift)
 *  4. Re-enables FK constraints
 */

import * as dotenv from 'dotenv';
dotenv.config();

import { Pool, PoolClient } from 'pg';

// ─── Connection Setup ──────────────────────────────────────────────────────────

const dbUrl = new URL(process.env.DATABASE_URL!);
const baseConn = {
    host: dbUrl.hostname,
    port: parseInt(dbUrl.port || '5432'),
    user: dbUrl.username,
    password: decodeURIComponent(dbUrl.password),
};

const sourcePool = new Pool({ ...baseConn, database: 'gethelp' });
const targetPool = new Pool({ ...baseConn, database: 'gethelp_tenant_gog' });

// ─── Table order (parents before children for inserts) ────────────────────────
const TABLES_IN_ORDER = [
    'Tenant',
    'Category',
    'Service',
    'Addon',
    'Customer',
    'Technician',
    'TechnicianService',
    'TechnicianAvailability',
    'TechnicianLeave',
    'Booking',
    'BookingBid',
    'BookingAddon',
    'BookingEvent',
    'OtpVerification',
    'ScheduleConflict',
    'TechnicianCancellation',
    'Payment',
    'Payout',
    'WebhookLog',
    'AuditLog',
    'Document',
];

// Reverse order for truncation (children before parents)
const TABLES_IN_REVERSE = [...TABLES_IN_ORDER].reverse();

// ─── Helpers ───────────────────────────────────────────────────────────────────

async function getTableNames(pool: Pool): Promise<string[]> {
    const res = await pool.query(
        `SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`
    );
    return res.rows.map((r: any) => r.tablename);
}

async function getColumns(pool: Pool, table: string): Promise<string[]> {
    const res = await pool.query(
        `SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1
         ORDER BY ordinal_position`,
        [table]
    );
    return res.rows.map((r: any) => r.column_name);
}

async function getRowCount(pool: Pool, table: string): Promise<number> {
    const res = await pool.query(`SELECT COUNT(*) FROM "${table}"`);
    return parseInt(res.rows[0].count, 10);
}

async function truncateTable(client: PoolClient, table: string): Promise<void> {
    await client.query(`TRUNCATE TABLE "${table}" CASCADE`);
}

async function copyTable(
    sourcePool: Pool,
    targetClient: PoolClient,
    table: string,
    commonCols: string[]
): Promise<{ copied: number; failed: number }> {
    const srcRes = await sourcePool.query(
        `SELECT ${commonCols.map(c => `"${c}"`).join(', ')} FROM "${table}"`
    );

    if (srcRes.rows.length === 0) return { copied: 0, failed: 0 };

    const colList = commonCols.map(c => `"${c}"`).join(', ');
    let copied = 0;
    let failed = 0;

    for (const row of srcRes.rows) {
        const values = commonCols.map((_, i) => `$${i + 1}`).join(', ');
        const rowValues = commonCols.map(c => row[c]);

        try {
            await targetClient.query(
                `INSERT INTO "${table}" (${colList}) VALUES (${values})`,
                rowValues
            );
            copied++;
        } catch (err: any) {
            console.warn(`\n  ⚠️  Row failed in "${table}": ${err.message.split('\n')[0]}`);
            failed++;
        }
    }

    return { copied, failed };
}

// ─── Main ──────────────────────────────────────────────────────────────────────

async function main() {
    console.log('═══════════════════════════════════════════════════════════');
    console.log('  Migration: gethelp  →  gethelp_tenant_gog');
    console.log('═══════════════════════════════════════════════════════════\n');

    let targetClient: PoolClient | null = null;

    try {
        // 1. Test connections
        console.log('🔌 Testing connections...');
        await sourcePool.query('SELECT 1');
        console.log('  ✅ Source connected: gethelp');
        targetClient = await targetPool.connect();
        await targetClient.query('SELECT 1');
        console.log('  ✅ Target connected: gethelp_tenant_gog\n');

        // 2. Discover tables in both DBs
        const sourceTables = await getTableNames(sourcePool);
        const targetTables = await getTableNames(targetPool);

        const tablesToMigrate = TABLES_IN_ORDER.filter(
            t => sourceTables.includes(t) && targetTables.includes(t)
        );

        // Also catch any tables not in our ordered list
        const extraTables = sourceTables.filter(
            t => targetTables.includes(t) && !TABLES_IN_ORDER.includes(t)
        );
        if (extraTables.length > 0) {
            console.log(`ℹ️  Extra tables (migrated last): ${extraTables.join(', ')}\n`);
            tablesToMigrate.push(...extraTables);
        }

        const missingInTarget = sourceTables.filter(t => !targetTables.includes(t));
        if (missingInTarget.length > 0) {
            console.log(`⚠️  Tables in source only (skipped): ${missingInTarget.join(', ')}\n`);
        }

        // 3. Disable FK constraints on target session
        console.log('🔓 Disabling FK constraints on target session...');
        await targetClient.query(`SET session_replication_role = 'replica'`);
        console.log('  ✅ FK constraints disabled\n');

        // 4. Truncate target tables (reverse order: children first)
        console.log('🗑️  Clearing existing data from target tables...');
        const reversedToMigrate = [...tablesToMigrate].filter(t =>
            TABLES_IN_REVERSE.includes(t)
        ).sort((a, b) => TABLES_IN_REVERSE.indexOf(a) - TABLES_IN_REVERSE.indexOf(b));

        for (const table of [...reversedToMigrate, ...extraTables.reverse()]) {
            const count = await getRowCount(targetPool, table);
            if (count > 0) {
                await truncateTable(targetClient, table);
                console.log(`  🗑️  Cleared "${table}" (${count} rows removed)`);
            }
        }
        console.log();

        // 5. Migrate each table
        console.log(`🚀 Migrating ${tablesToMigrate.length} tables...\n`);
        console.log('─'.repeat(61));

        const summary: {
            table: string;
            srcRows: number;
            copied: number;
            failed: number;
            skippedCols: string[];
        }[] = [];

        for (const table of tablesToMigrate) {
            const srcRows = await getRowCount(sourcePool, table);
            process.stdout.write(`  📦 ${table.padEnd(34)} [${String(srcRows).padStart(3)} rows] → `);

            if (srcRows === 0) {
                console.log('empty, skipped');
                summary.push({ table, srcRows: 0, copied: 0, failed: 0, skippedCols: [] });
                continue;
            }

            // Build intersection of columns (handles schema drift)
            const srcCols = await getColumns(sourcePool, table);
            const tgtCols = await getColumns(targetPool, table);
            const commonCols = srcCols.filter(c => tgtCols.includes(c));
            const skippedCols = srcCols.filter(c => !tgtCols.includes(c));

            const { copied, failed } = await copyTable(
                sourcePool,
                targetClient,
                table,
                commonCols
            );

            console.log(`copied: ${copied}${failed > 0 ? `, failed: ${failed}` : ''}`);
            summary.push({ table, srcRows, copied, failed, skippedCols });
        }

        // 6. Re-enable FK constraints
        console.log('\n🔒 Re-enabling FK constraints...');
        await targetClient.query(`SET session_replication_role = 'origin'`);
        console.log('  ✅ FK constraints restored\n');

        // 7. Print summary
        console.log('═'.repeat(61));
        console.log('  MIGRATION SUMMARY');
        console.log('═'.repeat(61));

        let totalCopied = 0;
        let totalFailed = 0;

        for (const s of summary) {
            const icon = s.srcRows === 0 ? '⬜' : s.failed === 0 ? '✅' : s.copied > 0 ? '⚠️ ' : '❌';
            let line = `  ${icon}  ${s.table.padEnd(34)} +${s.copied} / ${s.srcRows} rows`;
            if (s.failed > 0) line += ` (${s.failed} failed)`;
            if (s.skippedCols.length > 0) line += `\n       ↳ skipped cols: ${s.skippedCols.join(', ')}`;
            console.log(line);
            totalCopied += s.copied;
            totalFailed += s.failed;
        }

        console.log('─'.repeat(61));
        console.log(`  Total rows copied : ${totalCopied}`);
        if (totalFailed > 0) console.log(`  Total rows failed : ${totalFailed}`);
        console.log('═'.repeat(61));

        if (totalFailed === 0) {
            console.log('\n✅ Migration completed successfully with no errors!\n');
        } else {
            console.log(`\n⚠️  Migration completed with ${totalFailed} row failure(s). Check warnings above.\n`);
        }

    } catch (error: any) {
        // Re-enable FK constraints on failure too
        if (targetClient) {
            try { await targetClient.query(`SET session_replication_role = 'origin'`); } catch (_) {}
        }
        console.error('\n❌ Migration failed:', error.message);
        console.error(error);
        process.exit(1);
    } finally {
        if (targetClient) targetClient.release();
        await sourcePool.end();
        await targetPool.end();
    }
}

main();
