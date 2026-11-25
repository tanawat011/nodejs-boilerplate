# Changelog

All notable changes to this template. Earlier changes are in the git history.

## 3.0.0 (2026-11-25): refresh

### Breaking

- `PUT /api/v1/users/:id` is now `PATCH /api/v1/users/:id` (it always was a partial update).
- Every `/api/v1/users` route needs a bearer token. `GET /users` is admin only;
  `GET`, `PATCH` and `DELETE /users/:id` are allowed for that user or an admin.
  Only admins can change `role` or `isActive`.
- `POST /api/v1/users` is gone: sign up with `POST /api/v1/auth/register`, then
  `POST /api/v1/auth/login` for a token.
- Configuration is validated at start: `DATABASE_URL` and `JWT_SECRET` (32+
  characters) are required; `CORS_ORIGIN` became `CORS_ORIGINS` and now
  defaults to no cross-origin access (was `*`); `JWT_EXPIRES_IN` defaults to
  `1h` (was `24h`); the unused `JWT_REFRESH_*` variables are gone.
- Prisma 7: the client is generated into `src/generated/prisma` (on
  `npm install`), the CLI reads `prisma.config.ts`, and migrations are
  committed. A database made by the old version (`prisma migrate dev` or
  `db push`) already has the `users` table: mark the first migration as applied
  with `npx prisma migrate resolve --applied 20261125154229_init`.
- Logs go to stdout only (no more `logs/*.log` files); error responses no
  longer include stack traces.
- docker-compose publishes MySQL on `127.0.0.1:13306` (was `3306`) and the app
  connects as an `app` user, not root.
- Requires Node.js 22.12 or newer.

### Added

- `POST /auth/register`, `POST /auth/login`, `GET /auth/me`.
- Tighter rate limit on register / login, 100 kB body limit, `TRUST_PROXY`,
  `BCRYPT_ROUNDS`; `/health` checks the database (503 when it is down).
- `package-lock.json` (the Docker build needed it), an initial migration, a
  compose `migrate` step.
- Vitest unit and MySQL integration tests, ESLint 10, GitHub Actions CI.

### Changed

- Express 5, Prisma 7, TypeScript 6 and every other dependency updated
  (`npm audit`: 0).
- The LICENSE now holds the full MIT text.
