import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import type { Config } from '../../src/config/index.js';
import { testConfig } from '../support/config.js';
import { MemoryUserRepository } from '../support/memory-user-repository.js';

const setup = (overrides: Partial<Config> = {}) => {
  const repo = new MemoryUserRepository();
  const app = createApp({ config: testConfig(overrides), users: repo });
  return { app, repo };
};

type App = ReturnType<typeof setup>['app'];

/** Registers and logs in; returns the user's id and token. */
const signUp = async (app: App, username: string) => {
  const email = `${username}@example.com`;
  const reg = await request(app)
    .post('/api/v1/auth/register')
    .send({ username, email, password: 'correct-horse' })
    .expect(201);
  const login = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password: 'correct-horse' })
    .expect(200);
  return { id: reg.body.data.id as number, token: login.body.data.accessToken as string };
};

describe('health', () => {
  it('reports the database state', async () => {
    const { app, repo } = setup();
    await request(app).get('/health').expect(200, { success: true, status: 'ok', database: 'up', version: 'test' });

    repo.failWith = new Error('connection refused');
    const res = await request(app).get('/health').expect(503);
    expect(res.body.database).toBe('down');
  });
});

describe('auth routes', () => {
  it('validates the register body with one error per field', async () => {
    const { app } = setup();
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ username: 'x', email: 'nope', password: 'short' })
      .expect(422);
    expect(res.body.errors.map((e: { field: string }) => e.field).sort()).toEqual(['email', 'password', 'username']);
  });

  it('answers malformed JSON with 400 and big bodies with 413', async () => {
    const { app } = setup();
    await request(app).post('/api/v1/auth/login').set('Content-Type', 'application/json').send('{oops').expect(400);
    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'a@example.com', password: 'x'.repeat(200_000) })
      .expect(413);
  });

  it('never returns the password hash', async () => {
    const { app } = setup();
    const res = await request(app)
      .post('/api/v1/auth/register')
      .send({ username: 'alice', email: 'alice@example.com', password: 'correct-horse' })
      .expect(201);
    expect(JSON.stringify(res.body)).not.toMatch(/password/i);
  });

  it('logs in and serves /auth/me', async () => {
    const { app } = setup();
    const { id, token } = await signUp(app, 'alice');

    await request(app)
      .post('/api/v1/auth/login')
      .send({ email: 'alice@example.com', password: 'wrong-password' })
      .expect(401);
    await request(app).get('/api/v1/auth/me').expect(401);
    await request(app).get('/api/v1/auth/me').set('Authorization', 'Bearer nope').expect(401);

    const me = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`).expect(200);
    expect(me.body.data.id).toBe(id);
  });

  it('rate limits login per client', async () => {
    const { app } = setup({ rateLimit: { apiPerMinute: 1000, authPerMinute: 3 } });
    const attempt = () => request(app).post('/api/v1/auth/login').send({ email: 'x@example.com', password: 'nope' });

    for (let i = 0; i < 3; i++) expect((await attempt()).status).toBe(401);
    const limited = await attempt();
    expect(limited.status).toBe(429);
    expect(limited.headers['ratelimit-policy']).toBeDefined();
    // Other routes are not affected.
    await request(app).get('/health').expect(200);
  });
});

describe('user routes', () => {
  it('enforces ownership and admin rules', async () => {
    const { app, repo } = setup();
    const alice = await signUp(app, 'alice');
    const bob = await signUp(app, 'bob');
    const root = await signUp(app, 'root');
    repo.set(root.id, { role: 'ADMIN' });
    // The role is part of the token: log in again after the promotion.
    const admin = (
      await request(app).post('/api/v1/auth/login').send({ email: 'root@example.com', password: 'correct-horse' })
    ).body.data.accessToken as string;

    const as = (token: string) => (req: request.Test) => req.set('Authorization', `Bearer ${token}`);
    const cases: [string, () => request.Test, number][] = [
      ['list without a token', () => request(app).get('/api/v1/users'), 401],
      ['list as a user', () => as(alice.token)(request(app).get('/api/v1/users')), 403],
      ['list as admin', () => as(admin)(request(app).get('/api/v1/users?page=1&limit=2')), 200],
      ['read self', () => as(alice.token)(request(app).get(`/api/v1/users/${alice.id}`)), 200],
      ['read someone else', () => as(alice.token)(request(app).get(`/api/v1/users/${bob.id}`)), 403],
      ['admin reads anyone', () => as(admin)(request(app).get(`/api/v1/users/${bob.id}`)), 200],
      ['invalid id', () => as(admin)(request(app).get('/api/v1/users/abc')), 404],
      ['self-promotion', () => as(alice.token)(request(app).patch(`/api/v1/users/${alice.id}`).send({ role: 'ADMIN' })), 403],
      ['bad role value', () => as(admin)(request(app).patch(`/api/v1/users/${bob.id}`).send({ role: 'ROOT' })), 422],
      ['empty update', () => as(alice.token)(request(app).patch(`/api/v1/users/${alice.id}`).send({})), 422],
      ['edit self', () => as(alice.token)(request(app).patch(`/api/v1/users/${alice.id}`).send({ fullName: 'Alice' })), 200],
      ['admin promotes', () => as(admin)(request(app).patch(`/api/v1/users/${bob.id}`).send({ role: 'ADMIN' })), 200],
      ['delete someone else', () => as(alice.token)(request(app).delete(`/api/v1/users/${bob.id}`)), 403],
      ['delete self', () => as(alice.token)(request(app).delete(`/api/v1/users/${alice.id}`)), 200],
      ['deleted is gone', () => as(admin)(request(app).get(`/api/v1/users/${alice.id}`)), 404],
    ];
    for (const [name, call, expected] of cases) {
      const res = await call();
      expect(res.status, `${name}: ${JSON.stringify(res.body)}`).toBe(expected);
    }

    const list = await as(admin)(request(app).get('/api/v1/users?page=1&limit=2'));
    expect(list.body.meta).toEqual({ page: 1, limit: 2, total: 2, totalPages: 1 });
  });
});

describe('HTTP hardening', () => {
  it('sends helmet headers and hides x-powered-by', async () => {
    const { app } = setup();
    const res = await request(app).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('sends no CORS headers unless origins are configured', async () => {
    const closed = setup().app;
    const res = await request(closed).get('/health').set('Origin', 'https://evil.example');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();

    const open = setup({ corsOrigins: ['https://app.example'] }).app;
    const ok = await request(open).get('/health').set('Origin', 'https://app.example');
    expect(ok.headers['access-control-allow-origin']).toBe('https://app.example');
    expect(ok.headers['access-control-allow-credentials']).toBeUndefined();
    const other = await request(open).get('/health').set('Origin', 'https://evil.example');
    expect(other.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('answers unknown routes with a JSON 404', async () => {
    const res = await request(setup().app).get('/nope').expect(404);
    expect(res.body.success).toBe(false);
  });
});
