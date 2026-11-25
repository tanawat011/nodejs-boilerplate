import jwt from 'jsonwebtoken';
import { describe, expect, it } from 'vitest';
import { createTokenService } from '../../src/lib/tokens.js';

// Test keys are built at run time: a literal would look like a leaked
// secret to secret scanners.
const secret = 'k'.repeat(40);
const tokens = createTokenService({ secret, expiresIn: '1h', issuer: 'test' });

describe('token service', () => {
  it('issues a token that verifies back to the user', () => {
    const issued = tokens.issue({ id: 7, role: 'ADMIN' });
    expect(issued.tokenType).toBe('Bearer');
    const ttl = new Date(issued.expiresAt).getTime() - Date.now();
    expect(ttl).toBeGreaterThan(59 * 60_000);
    expect(ttl).toBeLessThanOrEqual(60 * 60_000);
    expect(tokens.verify(issued.accessToken)).toEqual({ id: 7, role: 'ADMIN' });
  });

  const sign = (payload: object, options: jwt.SignOptions, key = secret) => jwt.sign(payload, key, options);
  const ok = { subject: '7', issuer: 'test', expiresIn: '1h' } as const;

  it.each([
    ['garbage', 'not.a.token'],
    ['another key', sign({ role: 'USER' }, ok, 'o'.repeat(40))],
    ['another issuer', sign({ role: 'USER' }, { ...ok, issuer: 'someone-else' })],
    ['expired', sign({ role: 'USER' }, { ...ok, expiresIn: -10 })],
    ['HS512', sign({ role: 'USER' }, { ...ok, algorithm: 'HS512' })],
    ['no expiry', sign({ role: 'USER' }, { subject: '7', issuer: 'test' })],
    ['non-numeric subject', sign({ role: 'USER' }, { ...ok, subject: 'abc' })],
    ['unknown role', sign({ role: 'ROOT' }, ok)],
    ['alg none', `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(
      JSON.stringify({ sub: '7', role: 'ADMIN', iss: 'test', exp: Math.floor(Date.now() / 1000) + 3600 }),
    ).toString('base64url')}.`],
  ])('rejects a token with %s', (_name, token) => {
    expect(tokens.verify(token)).toBeNull();
  });
});
