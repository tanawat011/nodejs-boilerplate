import bcrypt from 'bcryptjs';
import type { IssuedToken, TokenService } from '../lib/tokens.js';
import { DuplicateError, type UserRepository } from '../repositories/user.repository.js';
import { ApiError } from '../utils/apiError.js';
import { toSafeUser, type SafeUser } from './user.service.js';

/** bcrypt only reads the first 72 bytes; longer passwords are refused. */
const MAX_PASSWORD_BYTES = 72;

export interface RegisterInput {
  email: string;
  username: string;
  password: string;
  fullName?: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthService {
  register(input: RegisterInput): Promise<SafeUser>;
  login(input: LoginInput): Promise<IssuedToken & { user: SafeUser }>;
}

export const normaliseEmail = (email: string): string => email.trim().toLowerCase();

export const createAuthService = (deps: {
  users: UserRepository;
  tokens: TokenService;
  bcryptRounds: number;
}): AuthService => {
  const { users, tokens, bcryptRounds } = deps;
  // Compared against when the email is unknown, so a failed login takes the
  // same time whether or not the account exists.
  const dummyHash = bcrypt.hashSync('timing-equaliser', bcryptRounds);

  return {
    async register(input) {
      if (Buffer.byteLength(input.password, 'utf8') > MAX_PASSWORD_BYTES) {
        throw ApiError.validation([{ field: 'password', message: 'password must be at most 72 bytes' }]);
      }
      const email = normaliseEmail(input.email);

      if (await users.findByEmail(email)) throw ApiError.conflict('Email already exists');
      if (await users.findByUsername(input.username)) throw ApiError.conflict('Username already exists');

      try {
        const user = await users.create({
          email,
          username: input.username,
          password: await bcrypt.hash(input.password, bcryptRounds),
          fullName: input.fullName ?? null,
        });
        return toSafeUser(user);
      } catch (err) {
        // Lost a race with a concurrent registration.
        if (err instanceof DuplicateError) throw ApiError.conflict('User already exists');
        throw err;
      }
    },

    async login(input) {
      const user = await users.findByEmail(normaliseEmail(input.email));
      if (!user) {
        await bcrypt.compare(input.password, dummyHash);
        throw ApiError.unauthorized('Invalid email or password');
      }
      if (!(await bcrypt.compare(input.password, user.password))) {
        throw ApiError.unauthorized('Invalid email or password');
      }
      if (!user.isActive) throw ApiError.forbidden('Account is disabled');

      return { ...tokens.issue({ id: user.id, role: user.role }), user: toSafeUser(user) };
    },
  };
};
