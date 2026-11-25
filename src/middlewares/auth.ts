import type { Request, RequestHandler } from 'express';
import type { Role } from '../generated/prisma/enums.js';
import type { AuthUser, TokenService } from '../lib/tokens.js';
import { ApiError } from '../utils/apiError.js';

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

/** Requires a valid "Authorization: Bearer <token>" header; sets req.user. */
export const authenticate =
  (tokens: TokenService): RequestHandler =>
  (req, _res, next) => {
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      throw ApiError.unauthorized('Access token is required');
    }
    const user = tokens.verify(token);
    if (!user) throw ApiError.unauthorized('Invalid or expired token');
    req.user = user;
    next();
  };

/** Allows the request only for the given roles. Use after authenticate. */
export const authorize =
  (...roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      throw ApiError.forbidden('Insufficient permissions');
    }
    next();
  };

/** The authenticated user. Only call behind authenticate. */
export const currentUser = (req: Request): AuthUser => {
  if (!req.user) throw ApiError.unauthorized();
  return req.user;
};
