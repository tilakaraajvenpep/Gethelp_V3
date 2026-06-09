const { drizzle } = require('drizzle-orm/node-postgres');
const { Pool } = require('pg');
const { CandidateFinder } = require('./dist/engines/technician-allocation/utils/CandidateFinder');

async function main() {
    const url = 'postgresql://postgres:password@localhost:5432/gethelp_tenant_gog';
    const pool = new Pool({ connectionString: url });
    // Combine schema and relations
    const schema = require('./dist/db/schema');
    const relations = require('./dist/db/relations');
    const db = drizzle(pool, { schema: { ...schema, ...relations } });

    const serviceId = '08230169-ed80-4be4-bec4-79ed14ab57eb';
    const dateStr = '2026-06-10';
    const timeStr = '10:00';

    try {
        console.log(`Running findCandidates for Service: ${serviceId}, Date: ${dateStr}, Time: ${timeStr}`);
        const candidates = await CandidateFinder.findCandidates(
            'gog',
            serviceId,
            null, // lat
            null, // lng
            new Date(dateStr),
            timeStr,
            undefined, // excludeBookingId
            undefined, // excludeTechnicianId
            db // tx
        );
        console.log('Candidates found:', candidates);
    } catch (err) {
        console.error('Error running check:', err);
    } finally {
        await pool.end();
    }
}

main();
