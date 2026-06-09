import { drizzle, NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as platformSchema from './platform-schema';
import * as schema from './schema';
import * as relations from './relations';
import * as analyticsSchema from './analytics-schema';
import { getTenantDb } from './context';
import { config } from '../config';

// 1. Central Platform Database Pool & Drizzle client
export const platformPool = new Pool({
    connectionString: config.databaseUrl,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
});

export const platformDb = drizzle(platformPool, { schema: platformSchema });

// Derive analytics database URL from central database config
const getAnalyticsDbUrl = () => {
    try {
        const dbUrl = new URL(config.databaseUrl);
        dbUrl.pathname = '/gethelp_analytics';
        return dbUrl.toString();
    } catch {
        return config.databaseUrl;
    }
};

export const analyticsDatabaseUrl = getAnalyticsDbUrl();

export const analyticsPool = new Pool({
    connectionString: analyticsDatabaseUrl,
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
});

export const analyticsDb = drizzle(analyticsPool, { schema: analyticsSchema });

// Type for Tenant Database client
export type TenantDrizzleClient = NodePgDatabase<typeof schema & typeof relations>;

// 2. Dynamic Tenant DB Proxy Client
// This Proxy routes all Drizzle queries to the active tenant database from AsyncLocalStorage context.
export const db = new Proxy({} as any, {
    get(_target, prop, receiver) {
        const tenantDb = getTenantDb();
        if (!tenantDb) {
            throw new Error(`No tenant database context found in AsyncLocalStorage for property: ${String(prop)}`);
        }
        const value = Reflect.get(tenantDb, prop, receiver);
        if (typeof value === 'function') {
            return value.bind(tenantDb);
        }
        return value;
    }
}) as unknown as TenantDrizzleClient;

export type DrizzleDB = TenantDrizzleClient;
export type DrizzleTx = any; // Will match dynamic transaction context
export type DrizzleClient = TenantDrizzleClient | DrizzleTx;

export default db;
