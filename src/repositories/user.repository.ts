import type { Role, User } from '../generated/prisma/client.js';

export type { User };

export interface NewUser {
  email: string;
  username: string;
  password: string;
  fullName?: string | null;
}

export interface UserChanges {
  email?: string;
  username?: string;
  fullName?: string | null;
  role?: Role;
  isActive?: boolean;
}

/** Thrown when a unique column (email, username) already holds the value. */
export class DuplicateError extends Error {
  constructor() {
    super('Duplicate value for a unique field');
    this.name = 'DuplicateError';
  }
}

/** Data access for users. Services depend on this interface, not on Prisma. */
export interface UserRepository {
  findById(id: number): Promise<User | null>;
  findByEmail(email: string): Promise<User | null>;
  findByUsername(username: string): Promise<User | null>;
  list(skip: number, take: number): Promise<{ users: User[]; total: number }>;
  create(data: NewUser): Promise<User>;
  /** Returns null when the user does not exist. */
  update(id: number, data: UserChanges): Promise<User | null>;
  /** Returns false when the user does not exist. */
  delete(id: number): Promise<boolean>;
  /** Throws when the database is unreachable. */
  ping(): Promise<void>;
}
