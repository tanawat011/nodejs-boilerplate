# Node.js REST API Boilerplate

[![CI](https://github.com/tanawat011/nodejs-boilerplate/actions/workflows/ci.yml/badge.svg)](https://github.com/tanawat011/nodejs-boilerplate/actions/workflows/ci.yml)

A small, tested starting point for a JSON REST API: TypeScript (ESM), Express 5,
Prisma 7 on MySQL, and JWT authentication with owner / admin rules. Layered as
routes → controllers → services → repositories, so business rules can be tested
without HTTP or a database.

It is meant to be cloned and changed, not installed as a package.

## Features

- **Auth**: register, login (JWT access token, HS256), `GET /auth/me`.
  Passwords hashed with bcrypt (12 rounds by default); a failed login takes the
  same time whether or not the email exists.
- **Access rules**: users can read, edit and delete only themselves; admins can
  do anything; only admins can change `role` or `isActive`.
- **Secure defaults**: configuration validated at startup (JWT secret of at
  least 32 characters, the example secret refused in production); Helmet;
  CORS closed unless you list origins; rate limits on the API and, tighter, on
  register / login; 100 kB body limit; `trust proxy` explicit; error responses
  never echo internal messages.
- **Prisma 7 + MySQL 8.4** through the MariaDB driver adapter, with committed
  migrations applied by `prisma migrate deploy`.
- **Ops**: `/health` checks the database (503 when it is down), graceful
  shutdown, JSON logs in production, multi-stage Docker image running as the
  non-root `node` user.
- **Tests**: Vitest + Supertest. Unit tests cover config, tokens, services and
  every route (in-memory repository); integration tests run against a real
  MySQL. CI runs lint, type check, `npm audit`, tests on Node 22 and 26, and a
  `docker compose` smoke test.

## Quick start

Requires Docker.

```bash
git clone https://github.com/tanawat011/nodejs-boilerplate.git
cd nodejs-boilerplate
docker compose up --build
```

Compose starts MySQL, applies the migrations, then starts the API on
<http://localhost:3000>. Try it:

```bash
curl localhost:3000/health

curl -X POST localhost:3000/api/v1/auth/register \
  -H 'Content-Type: application/json' \
  -d '{"username":"alice","email":"alice@example.com","password":"correct-horse"}'

curl -X POST localhost:3000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"alice@example.com","password":"correct-horse"}'
# -> {"data":{"accessToken":"...","tokenType":"Bearer","expiresAt":"...","user":{...}}}

curl localhost:3000/api/v1/auth/me -H "Authorization: Bearer <accessToken>"
```

### Run on the host instead

Requires Node.js 22.12 or newer (`.nvmrc` pins 26, the current LTS).

```bash
cp .env.example .env              # then set JWT_SECRET (openssl rand -base64 48)
docker compose up -d --wait mysql # MySQL only, on 127.0.0.1:13306
npm install                       # also generates the Prisma client
npm run prisma:deploy             # apply migrations
npm run dev                       # tsx watch
```

## API

| Method   | Path                    | Who                    | Notes |
|----------|-------------------------|------------------------|-------|
| `GET`    | `/health`               | anyone                 | 200, or 503 if the database is down |
| `POST`   | `/api/v1/auth/register` | anyone (rate limited)  | `email`, `username`, `password` (8–72 bytes), `fullName` |
| `POST`   | `/api/v1/auth/login`    | anyone (rate limited)  | `email`, `password` → access token |
| `GET`    | `/api/v1/auth/me`       | signed in              | the current user |
| `GET`    | `/api/v1/users`         | admin                  | `?page=1&limit=10` (max 100), newest first |
| `GET`    | `/api/v1/users/:id`     | that user or admin     | |
| `PATCH`  | `/api/v1/users/:id`     | that user or admin     | `email`, `username`, `fullName`; admin only: `role`, `isActive` |
| `DELETE` | `/api/v1/users/:id`     | that user or admin     | |

Responses use one envelope: `{ "success": bool, "message": "...", "data": ..., "meta": ..., "errors": [...] }`.
Status codes: 400 malformed JSON, 401 missing / bad token or wrong password,
403 not allowed or account disabled, 404 not found, 409 email / username taken,
413 body too large, 422 validation errors (one per field), 429 rate limited.

**Making the first admin**: register normally, promote the account in the
database, then log in again (the role is part of the token):

```bash
docker compose exec mysql mysql -uroot -proot-password nodejs_boilerplate \
  -e "UPDATE users SET role = 'ADMIN' WHERE email = 'alice@example.com';"
```

## Project structure

```
prisma/
  schema.prisma          models
  migrations/            SQL migrations (committed)
prisma.config.ts         Prisma CLI config (schema, migrations, DATABASE_URL)
src/
  index.ts               entry: config, Prisma client, server, graceful shutdown
  app.ts                 createApp(): middleware, rate limits, routes (no I/O)
  config/                env validation (Joi), logger (winston)
  lib/                   Prisma client factory, JWT token service
  repositories/          UserRepository interface + Prisma implementation
  services/              business logic and access rules
  controllers/           HTTP handlers
  routes/                route table
  middlewares/           auth, validation, error handling
  validations/           Joi request schemas
  utils/                 ApiError, response helpers
  generated/             Prisma client (generated, not committed)
test/
  unit/                  config, tokens, services, every route
  integration/           Prisma repository and the API against MySQL
  support/               in-memory repository, test config
```

## Configuration

See `.env.example`. The app refuses to start when a value is missing or unsafe.

| Variable | Default | Description |
|----------|---------|-------------|
| `NODE_ENV` | `development` | `production` = JSON logs, example secret refused |
| `PORT` | `3000` | HTTP port |
| `DATABASE_URL` | *(required)* | `mysql://user:pass@host:port/db?options`; query options go to the MariaDB driver |
| `JWT_SECRET` | *(required)* | At least 32 characters |
| `JWT_EXPIRES_IN` | `1h` | Access token lifetime (`15m`, `1h`, `7d`) |
| `JWT_ISSUER` | `nodejs-boilerplate` | `iss` claim, checked on every request |
| `BCRYPT_ROUNDS` | `12` | 10–15 |
| `CORS_ORIGINS` | *(empty)* | Comma-separated origins; empty = same-origin only; `*` = any |
| `TRUST_PROXY` | `false` | Express `trust proxy`: `false`, hop count, or proxy IPs |
| `API_RATE_LIMIT_PER_MINUTE` | `100` | Per client IP, all `/api` routes |
| `AUTH_RATE_LIMIT_PER_MINUTE` | `10` | Per client IP, register + login together |
| `LOG_LEVEL` | `info` | winston level |
| `APP_VERSION` | `dev` | Shown by `/health` |

## Testing

```bash
npm test                    # unit tests, no database needed
npm run test:integration    # needs MySQL: docker compose up -d --wait mysql
npm run test:all            # both
npm run coverage            # unit coverage report
npm run lint && npm run typecheck
```

Integration tests read `TEST_DATABASE_URL` (an account that can create
databases; `.env.example` has the compose one). Each run creates its own
database, applies the migrations and drops it afterwards, so your development
data is never touched.

## Database changes

Edit `prisma/schema.prisma`, then create a migration:

```bash
DATABASE_URL="mysql://root:root-password@127.0.0.1:13306/nodejs_boilerplate?allowPublicKeyRetrieval=true" \
  npm run prisma:migrate -- --name describe_the_change
```

`prisma migrate dev` needs an account that can create a shadow database (root
in the compose stack). Commit the new folder under `prisma/migrations`.

## Deployment notes

- Build with `docker build -t nodejs-boilerplate .` and run with
  `NODE_ENV=production`, a random `JWT_SECRET` and a `DATABASE_URL` for an
  account limited to the app's database.
- Run `npx prisma migrate deploy` as a release step before starting new
  instances (the compose `migrate` service shows how, using the image's
  `build` stage).
- Connect to the database over TLS in production and drop
  `allowPublicKeyRetrieval`, which only exists for local MySQL without TLS.
- Behind a load balancer set `TRUST_PROXY` (e.g. `1`), or every client shares
  the proxy's IP in the rate limiter. The limiter keeps counts in memory per
  instance; with several replicas use a shared store or limit at the edge.
- Access tokens are stateless: a role change, deactivation or deletion takes
  effect when the user's current token expires (`JWT_EXPIRES_IN`). Add refresh
  tokens or a deny-list if you need instant revocation.

## Upgrading from the old version

The November 2026 refresh (3.0.0) changes the API. In short:

- `PUT /api/v1/users/:id` is now `PATCH`.
- Every `/users` route needs sign-in (`Authorization: Bearer <token>`);
  `GET /users` is admin only.
- `POST /users` is replaced by `POST /auth/register` + `POST /auth/login`.
- `CORS_ORIGIN` became `CORS_ORIGINS` (default: no cross-origin access), and an
  existing database needs its first migration marked as applied.

See [CHANGELOG.md](CHANGELOG.md) for the full list.

## History

Started in November 2019 (the first commits are on the `master` branch). The
current codebase on `main` starts in March 2023 and moved to TypeScript in
February 2026. Refreshed in November 2026: Express 5, Prisma 7, auth endpoints and access
rules, secure defaults, tests and CI.

## License

MIT, see [LICENSE](LICENSE).
