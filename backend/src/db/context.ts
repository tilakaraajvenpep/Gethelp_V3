import { AsyncLocalStorage } from 'async_hooks';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as tenantSchema from './tenant-schema';

export type TenantDrizzleClient = NodePgDatabase<typeof tenantSchema>;

const tenantDbStorage = new AsyncLocalStorage<TenantDrizzleClient>();

export function runWithTenantDb<T>(dbClient: TenantDrizzleClient, callback: () => T): T {
    return tenantDbStorage.run(dbClient, callback);
}

export function getTenantDb(): TenantDrizzleClient | undefined {
    return tenantDbStorage.getStore();
}
