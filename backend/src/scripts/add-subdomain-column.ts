import * as dotenv from 'dotenv';
dotenv.config();

import { Pool } from 'pg';

async function main() {
    const databaseUrl = process.env.DATABASE_URL;
    if (!databaseUrl) {
        console.error('❌ DATABASE_URL is not set in environment.');
        process.exit(1);
    }

    console.log('🔌 Connecting to platform database...');
    const pool = new Pool({
        connectionString: databaseUrl,
    });

    try {
        // 1. Add subdomain and customDomain columns (nullable first so we can backfill)
        console.log('🛠️ Adding "subdomain" and "customDomain" columns to "Tenant" table...');
        await pool.query(`
            ALTER TABLE "Tenant" 
            ADD COLUMN IF NOT EXISTS "subdomain" TEXT,
            ADD COLUMN IF NOT EXISTS "customDomain" TEXT;
        `);
        console.log('✅ Columns added.');

        // 2. Backfill: set subdomain = slug for existing tenants
        console.log('🔄 Backfilling "subdomain" values with current "slug" values...');
        const backfillResult = await pool.query(`
            UPDATE "Tenant"
            SET "subdomain" = LOWER(TRIM("slug"))
            WHERE "subdomain" IS NULL OR "subdomain" = '';
        `);
        console.log(`✅ Backfilled ${backfillResult.rowCount} tenants.`);

        // 3. Alter subdomain to be NOT NULL
        console.log('🔒 Altering "subdomain" to NOT NULL...');
        await pool.query(`
            ALTER TABLE "Tenant"
            ALTER COLUMN "subdomain" SET NOT NULL;
        `);
        console.log('✅ Column "subdomain" set to NOT NULL.');

        // 4. Create unique constraints/indexes on subdomain and customDomain
        console.log('🗝️ Creating unique constraints for "subdomain" and "customDomain"...');
        
        // Check if constraint exists, if not, add it
        await pool.query(`
            DROP INDEX IF EXISTS "Tenant_subdomain_key";
            CREATE UNIQUE INDEX "Tenant_subdomain_key" ON "Tenant" ("subdomain");
            
            DROP INDEX IF EXISTS "Tenant_customDomain_key";
            CREATE UNIQUE INDEX "Tenant_customDomain_key" ON "Tenant" ("customDomain");
        `);
        console.log('✅ Unique constraints created successfully.');

        console.log('\n🎉 Database migration finished successfully!\n');
    } catch (err: any) {
        console.error('❌ Migration failed:', err.message);
        console.error(err);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

main();
