import type { RequestHandler } from 'express';
import { currentUser } from '../middlewares/auth.js';
import type { AuthService, LoginInput, RegisterInput } from '../services/auth.service.js';
import type { UserService } from '../services/user.service.js';
import { successResponse } from '../utils/response.js';

export const createAuthController = (auth: AuthService, users: UserService) => {
  const register: RequestHandler = async (req, res) => {
    successResponse(res, 201, 'User registered successfully', await auth.register(req.body as RegisterInput));
  };

  const login: RequestHandler = async (req, res) => {
    successResponse(res, 200, 'Logged in successfully', await auth.login(req.body as LoginInput));
  };

  const me: RequestHandler = async (req, res) => {
    const user = currentUser(req);
    successResponse(res, 200, 'Current user', await users.getById(user, user.id));
  };

  return { register, login, me };
};
