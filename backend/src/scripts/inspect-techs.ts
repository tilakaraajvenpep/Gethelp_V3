import { runWithTenantDb } from '../db/context';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from '../db/schema';
import * as relations from '../db/relations';
import { config } from '../config';

async function inspect(tenantName: string, databaseName: string) {
    console.log(`\n=========================================`);
    console.log(`Inspecting Database: ${databaseName} (${tenantName})`);
    console.log(`=========================================`);

    const dbUrl = new URL(config.databaseUrl);
    const connectionString = `${dbUrl.protocol}//${dbUrl.username}:${encodeURIComponent(dbUrl.password)}@${dbUrl.host}/${databaseName}`;
    const pool = new Pool({ connectionString });
    const dbClient: any = drizzle(pool, { schema: { ...schema, ...relations } });

    try {
        await runWithTenantDb(dbClient, async () => {
            const techs = await dbClient.query.technician.findMany({
                with: {
                    technicianServices: true,
                    technicianAvailabilities: true,
                }
            });

            console.log(`Total Technicians: ${techs.length}`);
            for (const tech of techs) {
                console.log(`\nTechnician: ${tech.firstName} ${tech.lastName} (${tech.id})`);
                console.log(`- Status: ${tech.status}`);
                console.log(`- isAvailable: ${tech.isAvailable}`);
                console.log(`- isVerified: ${tech.isVerified}`);
                console.log(`- Services assigned:`, tech.technicianServices.map((s: any) => s.serviceId));
                console.log(`- Availabilities:`, tech.technicianAvailabilities.map((a: any) => 
                    `Day ${a.dayOfWeek}: ${a.startTime}-${a.endTime} (Active: ${a.isActive}, weekStartDate: ${a.weekStartDate})`
                ));
            }
        });
    } catch (err) {
        console.error('Error inspecting:', err);
    } finally {
        await pool.end();
    }
}

async function main() {
    await inspect('demo', 'gethelp_tenant_demo');
    await inspect('gog', 'gethelp_tenant_gog');
    process.exit(0);
}

main();
