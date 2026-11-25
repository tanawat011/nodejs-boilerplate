import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest';
import { createPrismaClient } from '../../src/lib/prisma.js';
import { createPrismaUserRepository } from '../../src/repositories/prisma-user.repository.js';
import { DuplicateError } from '../../src/repositories/user.repository.js';

const prisma = createPrismaClient(inject('databaseUrl'));
const repo = createPrismaUserRepository(prisma);

const newUser = (name: string) => ({ email: `${name}@example.com`, username: name, password: 'hash' });

beforeEach(async () => {
  await prisma.user.deleteMany();
});
afterAll(async () => {
  await prisma.$disconnect();
});

describe('Prisma user repository (MySQL)', () => {
  it('creates and finds users', async () => {
    const alice = await repo.create(newUser('alice'));
    expect(alice).toMatchObject({ role: 'USER', isActive: true, fullName: null });
    expect((await repo.findById(alice.id))?.email).toBe('alice@example.com');
    expect((await repo.findByEmail('alice@example.com'))?.id).toBe(alice.id);
    expect((await repo.findByUsername('alice'))?.id).toBe(alice.id);
    expect(await repo.findByEmail('nobody@example.com')).toBeNull();
  });

  it('maps unique violations to DuplicateError', async () => {
    const alice = await repo.create(newUser('alice'));
    const bob = await repo.create(newUser('bob'));
    await expect(repo.create({ ...newUser('alice2'), email: 'alice@example.com' })).rejects.toBeInstanceOf(DuplicateError);
    await expect(repo.update(bob.id, { username: alice.username })).rejects.toBeInstanceOf(DuplicateError);
  });

  it('updates and deletes, reporting missing rows', async () => {
    const alice = await repo.create(newUser('alice'));
    expect((await repo.update(alice.id, { fullName: 'Alice', role: 'ADMIN' }))?.role).toBe('ADMIN');
    expect(await repo.update(999_999, { fullName: 'x' })).toBeNull();
    expect(await repo.delete(alice.id)).toBe(true);
    expect(await repo.delete(alice.id)).toBe(false);
  });

  it('lists newest first with a total', async () => {
    for (const name of ['a1', 'a2', 'a3']) await repo.create(newUser(name));
    const { users, total } = await repo.list(0, 2);
    expect(total).toBe(3);
    expect(users).toHaveLength(2);
    expect(users[0].username).toBe('a3');
  });

  it('pings the database', async () => {
    await expect(repo.ping()).resolves.toBeUndefined();
  });
});
