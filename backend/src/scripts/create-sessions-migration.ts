import * as dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.join(__dirname, '../../.env') });

import { Pool } from 'pg';

async function main() {
    const dbUrl = process.env.DATABASE_URL;
    if (!dbUrl) {
        console.error('DATABASE_URL environment variable is not defined!');
        process.exit(1);
    }

    console.log(`Connecting to database to run UserSession migration...`);
    const pool = new Pool({ connectionString: dbUrl });

    try {
        const client = await pool.connect();
        
        console.log('Creating "UserSession" table...');
        await client.query(`
            CREATE TABLE IF NOT EXISTS "UserSession" (
                "id" TEXT PRIMARY KEY NOT NULL,
                "userId" TEXT NOT NULL,
                "tenantId" TEXT,
                "role" TEXT NOT NULL,
                "currentRefreshId" TEXT NOT NULL,
                "previousRefreshId" TEXT,
                "sessionVersion" INTEGER DEFAULT 1 NOT NULL,
                "rotatedAt" TIMESTAMP(3),
                "sessionExpiresAt" TIMESTAMP(3) NOT NULL,
                "revokedAt" TIMESTAMP(3),
                "revokedReason" TEXT,
                "userAgent" TEXT,
                "deviceName" TEXT,
                "ipAddress" TEXT,
                "lastUsedAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
                "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
            );
        `);
        console.log('✔ "UserSession" table created successfully.');

        console.log('Creating UserSession indexes...');
        await client.query('CREATE INDEX IF NOT EXISTS "UserSession_userId_idx" ON "UserSession" ("userId");');
        await client.query('CREATE INDEX IF NOT EXISTS "UserSession_tenantId_idx" ON "UserSession" ("tenantId");');
        await client.query('CREATE INDEX IF NOT EXISTS "UserSession_userTenant_idx" ON "UserSession" ("userId", "tenantId");');
        await client.query('CREATE UNIQUE INDEX IF NOT EXISTS "UserSession_currentRefreshId_unique" ON "UserSession" ("currentRefreshId") WHERE "revokedAt" IS NULL;');
        await client.query('CREATE INDEX IF NOT EXISTS "UserSession_previousRefreshId_idx" ON "UserSession" ("previousRefreshId");');
        await client.query('CREATE INDEX IF NOT EXISTS "UserSession_expiresAt_idx" ON "UserSession" ("sessionExpiresAt");');
        await client.query('CREATE INDEX IF NOT EXISTS "UserSession_revokedAt_idx" ON "UserSession" ("revokedAt");');
        await client.query('CREATE INDEX IF NOT EXISTS "UserSession_active_userId_idx" ON "UserSession" ("userId") WHERE "revokedAt" IS NULL;');
        console.log('✔ All indexes created successfully.');

        client.release();
        console.log('✔ Migration finished successfully.');
    } catch (error) {
        console.error('Migration failed:', error);
        process.exit(1);
    } finally {
        await pool.end();
    }
}

main().catch(console.error);
