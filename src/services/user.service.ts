import { Role } from '../generated/prisma/enums.js';
import type { AuthUser } from '../lib/tokens.js';
import { DuplicateError, type User, type UserChanges, type UserRepository } from '../repositories/user.repository.js';
import { ApiError } from '../utils/apiError.js';

export type SafeUser = Omit<User, 'password'>;

export const toSafeUser = (user: User): SafeUser => {
  const { password: _password, ...safe } = user;
  return safe;
};

export interface UpdateUserInput {
  email?: string;
  username?: string;
  fullName?: string | null;
  role?: Role;
  isActive?: boolean;
}

export interface UserService {
  getById(actor: AuthUser, id: number): Promise<SafeUser>;
  list(actor: AuthUser, page: number, limit: number): Promise<{ users: SafeUser[]; total: number }>;
  update(actor: AuthUser, id: number, input: UpdateUserInput): Promise<SafeUser>;
  remove(actor: AuthUser, id: number): Promise<void>;
}

const isAdmin = (actor: AuthUser): boolean => actor.role === Role.ADMIN;

/** Users may act on their own account; admins on any account. */
const ensureAccess = (actor: AuthUser, id: number): void => {
  if (!isAdmin(actor) && actor.id !== id) throw ApiError.forbidden('Insufficient permissions');
};

export const createUserService = ({ users }: { users: UserRepository }): UserService => {
  const find = async (id: number): Promise<User> => {
    const user = await users.findById(id);
    if (!user) throw ApiError.notFound('User not found');
    return user;
  };

  return {
    async getById(actor, id) {
      ensureAccess(actor, id);
      return toSafeUser(await find(id));
    },

    async list(actor, page, limit) {
      if (!isAdmin(actor)) throw ApiError.forbidden('Insufficient permissions');
      const { users: rows, total } = await users.list((page - 1) * limit, limit);
      return { users: rows.map(toSafeUser), total };
    },

    async update(actor, id, input) {
      ensureAccess(actor, id);
      if ((input.role !== undefined || input.isActive !== undefined) && !isAdmin(actor)) {
        throw ApiError.forbidden('Only admins can change role or isActive');
      }

      const current = await find(id);
      const changes: UserChanges = { ...input };

      if (input.email !== undefined) {
        changes.email = input.email.trim().toLowerCase();
        if (changes.email !== current.email && (await users.findByEmail(changes.email))) {
          throw ApiError.conflict('Email already exists');
        }
      }
      if (input.username !== undefined && input.username !== current.username) {
        if (await users.findByUsername(input.username)) throw ApiError.conflict('Username already exists');
      }

      try {
        const updated = await users.update(id, changes);
        if (!updated) throw ApiError.notFound('User not found');
        return toSafeUser(updated);
      } catch (err) {
        if (err instanceof DuplicateError) throw ApiError.conflict('User already exists');
        throw err;
      }
    },

    async remove(actor, id) {
      ensureAccess(actor, id);
      if (!(await users.delete(id))) throw ApiError.notFound('User not found');
    },
  };
};
