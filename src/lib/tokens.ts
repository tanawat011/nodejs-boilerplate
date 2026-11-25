import jwt, { type SignOptions } from 'jsonwebtoken';
import { Role } from '../generated/prisma/enums.js';

export interface AuthUser {
  id: number;
  role: Role;
}

export interface IssuedToken {
  accessToken: string;
  tokenType: 'Bearer';
  expiresAt: string;
}

export interface TokenService {
  issue(user: AuthUser): IssuedToken;
  /** Returns the user in a valid token, or null for any invalid token. */
  verify(token: string): AuthUser | null;
}

const ALGORITHM = 'HS256';
const ROLES = new Set<string>(Object.values(Role));

/**
 * HS256 access tokens. Verification pins the algorithm and issuer and
 * requires an expiry, a numeric subject and a known role.
 */
export const createTokenService = (opts: { secret: string; expiresIn: string; issuer: string }): TokenService => ({
  issue(user) {
    const accessToken = jwt.sign({ role: user.role }, opts.secret, {
      algorithm: ALGORITHM,
      subject: String(user.id),
      issuer: opts.issuer,
      expiresIn: opts.expiresIn as SignOptions['expiresIn'],
    });
    const { exp } = jwt.decode(accessToken) as { exp: number };
    return { accessToken, tokenType: 'Bearer', expiresAt: new Date(exp * 1000).toISOString() };
  },

  verify(token) {
    try {
      const payload = jwt.verify(token, opts.secret, {
        algorithms: [ALGORITHM],
        issuer: opts.issuer,
      });
      if (typeof payload !== 'object' || payload.exp === undefined) return null;
      const id = Number(payload.sub);
      const role = (payload as { role?: unknown }).role;
      if (!Number.isSafeInteger(id) || id <= 0 || typeof role !== 'string' || !ROLES.has(role)) return null;
      return { id, role: role as Role };
    } catch {
      return null;
    }
  },
});
