import type { Request, RequestHandler } from 'express';
import { currentUser } from '../middlewares/auth.js';
import type { UpdateUserInput, UserService } from '../services/user.service.js';
import { paginatedResponse, successResponse } from '../utils/response.js';

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

/** Reads ?page and ?limit; bad values fall back to defaults, limit is capped. */
export const pagination = (req: Request): { page: number; limit: number } => {
  const page = Number(req.query.page);
  const limit = Number(req.query.limit);
  return {
    page: Number.isInteger(page) && page > 0 ? page : 1,
    limit: Number.isInteger(limit) && limit > 0 ? Math.min(limit, MAX_LIMIT) : DEFAULT_LIMIT,
  };
};

export const createUserController = (users: UserService) => {
  const list: RequestHandler = async (req, res) => {
    const { page, limit } = pagination(req);
    const result = await users.list(currentUser(req), page, limit);
    paginatedResponse(res, result.users, page, limit, result.total);
  };

  const getById: RequestHandler = async (req, res) => {
    const user = await users.getById(currentUser(req), Number(req.params.id));
    successResponse(res, 200, 'User retrieved successfully', user);
  };

  const update: RequestHandler = async (req, res) => {
    const user = await users.update(currentUser(req), Number(req.params.id), req.body as UpdateUserInput);
    successResponse(res, 200, 'User updated successfully', user);
  };

  const remove: RequestHandler = async (req, res) => {
    await users.remove(currentUser(req), Number(req.params.id));
    successResponse(res, 200, 'User deleted successfully', null);
  };

  return { list, getById, update, remove };
};
