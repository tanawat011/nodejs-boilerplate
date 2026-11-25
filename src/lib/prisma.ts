import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import { PrismaClient } from '../generated/prisma/client.js';

/**
 * Creates a Prisma client over the MariaDB driver adapter, which also speaks
 * to MySQL. Accepts mysql:// or mariadb:// URLs; query parameters are passed
 * to the driver (e.g. ?allowPublicKeyRetrieval=true for MySQL 8 without TLS,
 * or ?connectionLimit=10).
 */
export const createPrismaClient = (databaseUrl: string): PrismaClient =>
  new PrismaClient({ adapter: new PrismaMariaDb(databaseUrl) });

export type { PrismaClient };
