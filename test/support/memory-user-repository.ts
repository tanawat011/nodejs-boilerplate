import { DuplicateError, type User, type UserRepository } from '../../src/repositories/user.repository.js';

/**
 * In-memory UserRepository for unit tests. Enforces unique email / username
 * like the database does.
 */
export class MemoryUserRepository implements UserRepository {
  private rows = new Map<number, User>();
  private nextId = 1;
  private clock = Date.UTC(2026, 0, 1);
  /** When set, every call rejects with it (to test error paths). */
  failWith: Error | null = null;

  private guard(): void {
    if (this.failWith) throw this.failWith;
  }

  private taken(user: Partial<User>, exceptId?: number): boolean {
    return [...this.rows.values()].some(
      (u) => u.id !== exceptId && (u.email === user.email || u.username === user.username),
    );
  }

  async findById(id: number) {
    this.guard();
    return this.rows.get(id) ?? null;
  }

  async findByEmail(email: string) {
    this.guard();
    return [...this.rows.values()].find((u) => u.email === email) ?? null;
  }

  async findByUsername(username: string) {
    this.guard();
    return [...this.rows.values()].find((u) => u.username === username) ?? null;
  }

  async list(skip: number, take: number) {
    this.guard();
    const all = [...this.rows.values()].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return { users: all.slice(skip, skip + take), total: all.length };
  }

  async create(data: Parameters<UserRepository['create']>[0]) {
    this.guard();
    if (this.taken(data)) throw new DuplicateError();
    this.clock += 1000;
    const user: User = {
      id: this.nextId++,
      email: data.email,
      username: data.username,
      password: data.password,
      fullName: data.fullName ?? null,
      role: 'USER',
      isActive: true,
      createdAt: new Date(this.clock),
      updatedAt: new Date(this.clock),
    };
    this.rows.set(user.id, user);
    return user;
  }

  async update(id: number, data: Parameters<UserRepository['update']>[1]) {
    this.guard();
    const current = this.rows.get(id);
    if (!current) return null;
    const next: User = { ...current, ...data, updatedAt: new Date((this.clock += 1000)) };
    if (this.taken(next, id)) throw new DuplicateError();
    this.rows.set(id, next);
    return next;
  }

  async delete(id: number) {
    this.guard();
    return this.rows.delete(id);
  }

  async ping() {
    this.guard();
  }

  /** Test helper: change a stored user directly. */
  set(id: number, changes: Partial<User>): void {
    const current = this.rows.get(id);
    if (current) this.rows.set(id, { ...current, ...changes });
  }
}
