import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Used by the Prisma CLI (generate, migrate). The app itself connects through
// the MariaDB driver adapter in src/lib/prisma.ts.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: {
    // `prisma generate` does not connect, so it works without a URL
    // (e.g. during `npm ci` in Docker or CI).
    url: process.env.DATABASE_URL ?? '',
  },
});
