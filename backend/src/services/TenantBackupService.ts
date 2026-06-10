import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import { decryptPassword } from '../utils/crypto';

export class TenantBackupService {
    /**
     * Creates a compressed custom format database dump for a tenant.
     * @param tenantSlug The tenant slug
     * @param registry Registry details including database credentials
     * @returns Path of the created backup file
     */
    static async backupTenant(tenantSlug: string, registry: any): Promise<string> {
        const password = decryptPassword(registry.encryptedPassword);
        
        // Ensure backups directory exists
        const backupsDir = path.join(process.cwd(), 'backups');
        if (!fs.existsSync(backupsDir)) {
            fs.mkdirSync(backupsDir, { recursive: true });
        }

        const backupPath = path.join(backupsDir, `${tenantSlug}-${Date.now()}.dump`);

        return new Promise((resolve, reject) => {
            const processArgs = [
                '-Fc', // Custom compressed format
                '--host', registry.host,
                '--port', registry.port.toString(),
                '--username', registry.username,
                '--dbname', registry.databaseName,
                '-f', backupPath
            ];

            // Use spawn instead of exec to prevent command injection
            const dumpProcess = spawn('pg_dump', processArgs, {
                env: { ...process.env, PGPASSWORD: password }
            });

            let errorMsg = '';
            dumpProcess.stderr.on('data', (data) => {
                errorMsg += data.toString();
            });

            dumpProcess.on('error', (err) => {
                reject(err);
            });

            dumpProcess.on('close', (code) => {
                if (code === 0) {
                    resolve(backupPath);
                } else {
                    reject(new Error(`pg_dump failed with code ${code}. Error: ${errorMsg}`));
                }
            });
        });
    }

    /**
     * Restores a database dump to a tenant database.
     * @param registry Registry details including database credentials
     * @param backupFilePath Path of the backup dump file to restore
     */
    static async restoreTenant(registry: any, backupFilePath: string): Promise<void> {
        const password = decryptPassword(registry.encryptedPassword);

        if (!fs.existsSync(backupFilePath)) {
            throw new Error(`Backup file not found at path: ${backupFilePath}`);
        }

        return new Promise((resolve, reject) => {
            const processArgs = [
                '--clean', // Clean (drop) database objects before recreating
                '--no-owner', // Do not output commands to set ownership
                '--host', registry.host,
                '--port', registry.port.toString(),
                '--username', registry.username,
                '--dbname', registry.databaseName,
                backupFilePath
            ];

            // Use spawn instead of exec to prevent command injection
            const restoreProcess = spawn('pg_restore', processArgs, {
                env: { ...process.env, PGPASSWORD: password }
            });

            let errorMsg = '';
            restoreProcess.stderr.on('data', (data) => {
                errorMsg += data.toString();
            });

            restoreProcess.on('error', (err) => {
                reject(err);
            });

            restoreProcess.on('close', (code) => {
                if (code === 0) {
                    resolve();
                } else {
                    reject(new Error(`pg_restore failed with code ${code}. Error: ${errorMsg}`));
                }
            });
        });
    }
}
