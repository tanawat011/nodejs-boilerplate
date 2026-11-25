import { describe, expect, it } from 'vitest';
import { loadConfig } from '../../src/config/index.js';

const base = {
  DATABASE_URL: 'mysql://app:pw@localhost:13306/app',
  JWT_SECRET: 'g'.repeat(40), // built at run time, not a secret-looking literal
};

describe('loadConfig', () => {
  it('applies safe defaults', () => {
    const config = loadConfig(base);
    expect(config).toMatchObject({
      env: 'development',
      port: 3000,
      jwt: { expiresIn: '1h', issuer: 'nodejs-boilerplate' },
      bcryptRounds: 12,
      corsOrigins: [],
      trustProxy: false,
      rateLimit: { apiPerMinute: 100, authPerMinute: 10 },
    });
  });

  it('parses lists and proxy settings', () => {
    const config = loadConfig({
      ...base,
      CORS_ORIGINS: ' https://a.example , https://b.example,,',
      TRUST_PROXY: '1',
    });
    expect(config.corsOrigins).toEqual(['https://a.example', 'https://b.example']);
    expect(config.trustProxy).toBe(1);
    expect(loadConfig({ ...base, TRUST_PROXY: '10.0.0.0/8' }).trustProxy).toBe('10.0.0.0/8');
  });

  it('treats empty variables as unset', () => {
    expect(loadConfig({ ...base, PORT: '', BCRYPT_ROUNDS: '' }).port).toBe(3000);
  });

  it.each([
    ['missing JWT_SECRET', { DATABASE_URL: base.DATABASE_URL }, /JWT_SECRET/],
    ['short JWT_SECRET', { ...base, JWT_SECRET: 'too-short' }, /JWT_SECRET/],
    ['missing DATABASE_URL', { JWT_SECRET: base.JWT_SECRET }, /DATABASE_URL/],
    ['non-MySQL DATABASE_URL', { ...base, DATABASE_URL: 'postgres://x@y/z' }, /DATABASE_URL/],
    ['weak bcrypt', { ...base, BCRYPT_ROUNDS: '6' }, /BCRYPT_ROUNDS/],
    ['bad expiry', { ...base, JWT_EXPIRES_IN: 'soon' }, /JWT_EXPIRES_IN/],
    [
      'example secret in production',
      { ...base, NODE_ENV: 'production', JWT_SECRET: 'change-me-to-a-random-string-of-at-least-32-characters' },
      /example value/,
    ],
  ])('refuses %s', (_name, env, message) => {
    expect(() => loadConfig(env)).toThrow(message);
  });

  it('allows the example secret outside production', () => {
    expect(() =>
      loadConfig({ ...base, JWT_SECRET: 'dev-only-insecure-jwt-secret-do-not-use-in-production' }),
    ).not.toThrow();
  });
});
