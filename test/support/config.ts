import type { Config } from '../../src/config/index.js';

export const testConfig = (overrides: Partial<Config> = {}): Config => ({
  env: 'test',
  port: 0,
  version: 'test',
  databaseUrl: 'mysql://unused@localhost/unused',
  jwt: { secret: 'k'.repeat(40), expiresIn: '1h', issuer: 'test' },
  bcryptRounds: 4, // fast; production uses >= 10 (validated by loadConfig)
  corsOrigins: [],
  trustProxy: false,
  rateLimit: { apiPerMinute: 1000, authPerMinute: 1000 },
  logLevel: 'error',
  ...overrides,
});
