import request from 'supertest';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { createPrismaClient } from '../../src/lib/prisma.js';
import { createPrismaUserRepository } from '../../src/repositories/prisma-user.repository.js';
import { testConfig } from '../support/config.js';

const prisma = createPrismaClient(inject('databaseUrl'));
const app = createApp({ config: testConfig(), users: createPrismaUserRepository(prisma) });

afterAll(async () => {
  await prisma.$disconnect();
});

describe('API against MySQL', () => {
  it('runs the register → login → admin flow', async () => {
    await prisma.user.deleteMany();
    await request(app).get('/health').expect(200);

    for (const name of ['alice', 'root']) {
      await request(app)
        .post('/api/v1/auth/register')
        .send({ username: name, email: `${name}@example.com`, password: 'correct-horse' })
        .expect(201);
    }
    await request(app)
      .post('/api/v1/auth/register')
      .send({ username: 'alice', email: 'other@example.com', password: 'correct-horse' })
      .expect(409);

    await prisma.user.update({ where: { username: 'root' }, data: { role: 'ADMIN' } });
    const login = async (email: string) =>
      (await request(app).post('/api/v1/auth/login').send({ email, password: 'correct-horse' }).expect(200)).body.data
        .accessToken as string;
    const alice = await login('alice@example.com');
    const admin = await login('root@example.com');

    const me = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${alice}`).expect(200);
    const aliceId = me.body.data.id as number;

    await request(app).get('/api/v1/users').set('Authorization', `Bearer ${alice}`).expect(403);
    const list = await request(app).get('/api/v1/users').set('Authorization', `Bearer ${admin}`).expect(200);
    expect(list.body.meta.total).toBe(2);

    await request(app)
      .patch(`/api/v1/users/${aliceId}`)
      .set('Authorization', `Bearer ${admin}`)
      .send({ isActive: false })
      .expect(200);
    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'alice@example.com', password: 'correct-horse' })
      .expect(403);

    await request(app).delete(`/api/v1/users/${aliceId}`).set('Authorization', `Bearer ${admin}`).expect(200);
    await request(app).get(`/api/v1/users/${aliceId}`).set('Authorization', `Bearer ${admin}`).expect(404);
  });
});
