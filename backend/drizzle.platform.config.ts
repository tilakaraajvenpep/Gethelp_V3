import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';
dotenv.config();

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/platform-schema.ts',
  out: './src/db/platform-migrations',
  dbCredentials: {
    url: process.env.DATABASE_URL!, // Points to platform DB in development
  },
  verbose: true,
  strict: true,
});
