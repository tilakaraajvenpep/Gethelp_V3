import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';
dotenv.config();

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/tenant-schema.ts',
  out: './src/db/tenant-migrations',
  dbCredentials: {
    url: process.env.DATABASE_URL!, // Placeholder for introspection/generation; real connections are resolved dynamically
  },
  verbose: true,
  strict: true,
});
