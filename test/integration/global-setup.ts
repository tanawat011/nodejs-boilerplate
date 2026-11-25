import { execFileSync } from 'node:child_process';
import type { TestProject } from 'vitest/node';
import { createPrismaClient } from '../../src/lib/prisma.js';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}

/**
 * Creates a throwaway database on the server in TEST_DATABASE_URL, applies the
 * migrations with `prisma migrate deploy`, and drops it after the run.
 * TEST_DATABASE_URL needs a user that may CREATE / DROP DATABASE, e.g.
 *   mysql://root:root-password@127.0.0.1:13306/mysql?allowPublicKeyRetrieval=true
 */
export default async function setup(project: TestProject) {
  const adminUrl = process.env.TEST_DATABASE_URL;
  if (!adminUrl) throw new Error('TEST_DATABASE_URL is not set (see README, Testing)');

  const name = `nb_test_${Date.now()}`;
  const admin = createPrismaClient(adminUrl);
  await admin.$executeRawUnsafe(`CREATE DATABASE \`${name}\``);

  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  const databaseUrl = url.toString();

  execFileSync('npx', ['prisma', 'migrate', 'deploy'], {
    env: { ...process.env, DATABASE_URL: databaseUrl },
    stdio: 'pipe',
  });
  project.provide('databaseUrl', databaseUrl);

  return async () => {
    await admin.$executeRawUnsafe(`DROP DATABASE IF EXISTS \`${name}\``);
    await admin.$disconnect();
  };
}
