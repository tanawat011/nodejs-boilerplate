import { Router } from 'express';
import type { RequestHandler } from 'express';
import { authenticate, authorize } from '../middlewares/auth.js';
import { validateBody, validateParams } from '../middlewares/validate.js';
import { createAuthController } from '../controllers/auth.controller.js';
import { createUserController } from '../controllers/user.controller.js';
import type { TokenService } from '../lib/tokens.js';
import type { AuthService } from '../services/auth.service.js';
import type { UserService } from '../services/user.service.js';
import { idParamSchema, loginSchema, registerSchema, updateUserSchema } from '../validations/user.validation.js';

export interface RouteDeps {
  tokens: TokenService;
  auth: AuthService;
  users: UserService;
  authLimiter: RequestHandler;
}

/** Routes mounted under /api/v1. */
export const createRoutes = ({ tokens, auth, users, authLimiter }: RouteDeps): Router => {
  const router = Router();
  const requireAuth = authenticate(tokens);
  const authC = createAuthController(auth, users);
  const userC = createUserController(users);
  const id = validateParams(idParamSchema);

  router.post('/auth/register', authLimiter, validateBody(registerSchema), authC.register);
  router.post('/auth/login', authLimiter, validateBody(loginSchema), authC.login);
  router.get('/auth/me', requireAuth, authC.me);

  router.get('/users', requireAuth, authorize('ADMIN'), userC.list);
  router.get('/users/:id', requireAuth, id, userC.getById);
  router.patch('/users/:id', requireAuth, id, validateBody(updateUserSchema), userC.update);
  router.delete('/users/:id', requireAuth, id, userC.remove);

  return router;
};
