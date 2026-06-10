import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import path from 'path';

/**
 * Runs Drizzle migrations programmatically against a target PostgreSQL database.
 * @param connectionString The connection URL of the database.
 * @param isPlatform If true, runs platform-specific migrations. Otherwise, runs tenant-specific migrations.
 */
export async function runMigrationsOnDb(connectionString: string, isPlatform: boolean = false): Promise<void> {
  const pool = new Pool({
    connectionString,
    max: 1, // Minimize connections during migration run
    connectionTimeoutMillis: 10000,
  });

  const dbClient = drizzle(pool);
  
  // Resolve migrations path relative to this file
  const migrationsFolder = isPlatform
    ? path.join(__dirname, 'platform-migrations')
    : path.join(__dirname, 'tenant-migrations');

  console.log(`Running migrations from: ${migrationsFolder} against target database...`);
  
  await migrate(dbClient, { migrationsFolder });
  
  await pool.end();
  console.log('Migrations completed successfully.');
}
