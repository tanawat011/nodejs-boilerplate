import 'dotenv/config';
import { createApp } from './app.js';
import { loadConfig } from './config/index.js';
import logger from './config/logger.js';
import { createPrismaClient } from './lib/prisma.js';
import { createPrismaUserRepository } from './repositories/prisma-user.repository.js';

const config = loadConfig();
const prisma = createPrismaClient(config.databaseUrl);
const app = createApp({ config, users: createPrismaUserRepository(prisma) });

const server = app.listen(config.port, () => {
  logger.info(`Server listening on port ${config.port} (${config.env})`);
});

let shuttingDown = false;
const shutdown = (signal: string): void => {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`${signal} received, shutting down`);

  const timer = setTimeout(() => {
    logger.error('Could not close connections in time, forcing exit');
    process.exit(1);
  }, 10_000);
  timer.unref();

  server.close((err) => {
    if (err) logger.error('Error while closing the server', err);
    void prisma.$disconnect().finally(() => process.exit(err ? 1 : 0));
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
