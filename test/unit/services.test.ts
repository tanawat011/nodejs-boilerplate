import bcrypt from 'bcryptjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTokenService } from '../../src/lib/tokens.js';
import type { AuthUser } from '../../src/lib/tokens.js';
import { createAuthService, type AuthService } from '../../src/services/auth.service.js';
import { createUserService, type UserService } from '../../src/services/user.service.js';
import { ApiError } from '../../src/utils/apiError.js';
import { MemoryUserRepository } from '../support/memory-user-repository.js';

// Test keys are built at run time: a literal would look like a leaked
// secret to secret scanners.
const tokens = createTokenService({ secret: 'k'.repeat(40), expiresIn: '1h', issuer: 'test' });

let repo: MemoryUserRepository;
let auth: AuthService;
let users: UserService;

const register = (username: string) =>
  auth.register({ username, email: `${username}@example.com`, password: 'correct-horse' });

const status = (promise: Promise<unknown>) =>
  promise.then(
    () => 'resolved',
    (err: unknown) => (err instanceof ApiError ? err.statusCode : err),
  );

beforeEach(() => {
  repo = new MemoryUserRepository();
  auth = createAuthService({ users: repo, tokens, bcryptRounds: 4 });
  users = createUserService({ users: repo });
});

describe('auth service', () => {
  it('registers with a bcrypt hash and a normalised email', async () => {
    const user = await auth.register({ username: 'alice', email: '  Alice@Example.COM ', password: 'correct-horse' });
    expect(user).toMatchObject({ email: 'alice@example.com', role: 'USER', isActive: true });
    expect(user).not.toHaveProperty('password');

    const stored = await repo.findById(user.id);
    expect(stored?.password).not.toBe('correct-horse');
    expect(await bcrypt.compare('correct-horse', stored!.password)).toBe(true);
  });

  it('refuses duplicate email or username with 409', async () => {
    await register('alice');
    expect(await status(auth.register({ username: 'bob', email: 'ALICE@example.com', password: 'password1' }))).toBe(409);
    expect(await status(auth.register({ username: 'alice', email: 'x@example.com', password: 'password1' }))).toBe(409);
  });

  it('refuses passwords bcrypt would truncate (> 72 bytes)', async () => {
    // 25 Thai characters: 25 characters, 75 bytes.
    const err = await status(auth.register({ username: 'alice', email: 'a@example.com', password: 'ก'.repeat(25) }));
    expect(err).toBe(422);
  });

  it('logs in and issues a token for the user', async () => {
    const alice = await register('alice');
    const result = await auth.login({ email: 'ALICE@example.com', password: 'correct-horse' });
    expect(tokens.verify(result.accessToken)).toEqual({ id: alice.id, role: 'USER' });
    expect(result.user).not.toHaveProperty('password');
  });

  it('gives the same 401 for a wrong password and an unknown email', async () => {
    await register('alice');
    expect(await status(auth.login({ email: 'alice@example.com', password: 'wrong' }))).toBe(401);
    expect(await status(auth.login({ email: 'nobody@example.com', password: 'correct-horse' }))).toBe(401);
  });

  it('refuses a disabled account with 403', async () => {
    const alice = await register('alice');
    repo.set(alice.id, { isActive: false });
    expect(await status(auth.login({ email: 'alice@example.com', password: 'correct-horse' }))).toBe(403);
  });

  it('does not hide repository failures', async () => {
    repo.failWith = new Error('database is down');
    await expect(register('alice')).rejects.toThrow('database is down');
  });
});

describe('user service access rules', () => {
  let alice: AuthUser;
  let bob: AuthUser;
  let admin: AuthUser;

  beforeEach(async () => {
    alice = { id: (await register('alice')).id, role: 'USER' };
    bob = { id: (await register('bob')).id, role: 'USER' };
    const root = await register('root');
    repo.set(root.id, { role: 'ADMIN' });
    admin = { id: root.id, role: 'ADMIN' };
  });

  it('lets users read themselves, admins anyone', async () => {
    expect((await users.getById(alice, alice.id)).username).toBe('alice');
    expect(await status(users.getById(alice, bob.id))).toBe(403);
    expect((await users.getById(admin, bob.id)).username).toBe('bob');
    expect(await status(users.getById(admin, 999))).toBe(404);
  });

  it('lists users for admins only, newest first', async () => {
    expect(await status(users.list(alice, 1, 10))).toBe(403);
    const page = await users.list(admin, 1, 2);
    expect(page.total).toBe(3);
    expect(page.users.map((u) => u.username)).toEqual(['root', 'bob']);
    expect(page.users[0]).not.toHaveProperty('password');
  });

  it('lets users edit their profile but not their role or status', async () => {
    const updated = await users.update(alice, alice.id, { fullName: 'Alice', email: 'Alice2@Example.com' });
    expect(updated).toMatchObject({ fullName: 'Alice', email: 'alice2@example.com' });

    expect(await status(users.update(alice, bob.id, { fullName: 'x' }))).toBe(403);
    expect(await status(users.update(alice, alice.id, { role: 'ADMIN' }))).toBe(403);
    expect(await status(users.update(alice, alice.id, { isActive: true }))).toBe(403);
    expect(await status(users.update(alice, alice.id, { email: 'bob@example.com' }))).toBe(409);
    expect(await status(users.update(alice, alice.id, { username: 'bob' }))).toBe(409);
  });

  it('lets admins change roles', async () => {
    expect((await users.update(admin, bob.id, { role: 'ADMIN' })).role).toBe('ADMIN');
    expect(await status(users.update(admin, 999, { fullName: 'x' }))).toBe(404);
  });

  it('lets users delete themselves, admins anyone', async () => {
    expect(await status(users.remove(alice, bob.id))).toBe(403);
    await users.remove(alice, alice.id);
    expect(await status(users.getById(admin, alice.id))).toBe(404);
    expect(await status(users.remove(admin, alice.id))).toBe(404);
  });
});
