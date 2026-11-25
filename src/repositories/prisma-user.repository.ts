import { Prisma, type PrismaClient } from '../generated/prisma/client.js';
import { DuplicateError, type UserRepository } from './user.repository.js';

const isKnownError = (err: unknown, code: string): boolean =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === code;

export const createPrismaUserRepository = (prisma: PrismaClient): UserRepository => ({
  findById: (id) => prisma.user.findUnique({ where: { id } }),
  findByEmail: (email) => prisma.user.findUnique({ where: { email } }),
  findByUsername: (username) => prisma.user.findUnique({ where: { username } }),

  async list(skip, take) {
    const [users, total] = await prisma.$transaction([
      prisma.user.findMany({ skip, take, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }),
      prisma.user.count(),
    ]);
    return { users, total };
  },

  async create(data) {
    try {
      return await prisma.user.create({ data });
    } catch (err) {
      if (isKnownError(err, 'P2002')) throw new DuplicateError();
      throw err;
    }
  },

  async update(id, data) {
    try {
      return await prisma.user.update({ where: { id }, data });
    } catch (err) {
      if (isKnownError(err, 'P2025')) return null;
      if (isKnownError(err, 'P2002')) throw new DuplicateError();
      throw err;
    }
  },

  async delete(id) {
    const { count } = await prisma.user.deleteMany({ where: { id } });
    return count > 0;
  },

  async ping() {
    await prisma.$queryRaw`SELECT 1`;
  },
});
