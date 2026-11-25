import cors from 'cors';
import express, { type Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import morgan from 'morgan';
import type { Config } from './config/index.js';
import logger from './config/logger.js';
import { createTokenService } from './lib/tokens.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import type { UserRepository } from './repositories/user.repository.js';
import { createRoutes } from './routes/index.js';
import { createAuthService } from './services/auth.service.js';
import { createUserService } from './services/user.service.js';

export interface AppDeps {
  config: Config;
  users: UserRepository;
}

const limiter = (perMinute: number) =>
  rateLimit({
    windowMs: 60_000,
    limit: perMinute,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests, please try again later.' },
  });

/** Builds the Express app. No network or database work happens here. */
export const createApp = ({ config, users }: AppDeps): Express => {
  const app = express();

  // Only trust X-Forwarded-For from the proxies configured in TRUST_PROXY;
  // the rate limiters key on req.ip.
  app.set('trust proxy', config.trustProxy);
  app.disable('x-powered-by');

  app.use(helmet());
  if (config.corsOrigins.length > 0) {
    // Bearer tokens, not cookies: credentials are never allowed.
    app.use(cors({ origin: config.corsOrigins.includes('*') ? '*' : config.corsOrigins }));
  }
  app.use(express.json({ limit: '100kb' }));
  if (config.env !== 'test') {
    app.use(
      morgan(config.env === 'production' ? 'combined' : 'dev', {
        stream: { write: (msg: string) => logger.info(msg.trim()) },
      }),
    );
  }

  app.get('/health', async (_req, res) => {
    try {
      await users.ping();
      res.json({ success: true, status: 'ok', database: 'up', version: config.version });
    } catch (err) {
      logger.warn('Health check: database unreachable', err instanceof Error ? err : { err });
      res.status(503).json({ success: false, status: 'unavailable', database: 'down', version: config.version });
    }
  });

  const tokens = createTokenService(config.jwt);
  const userService = createUserService({ users });
  const authService = createAuthService({ users, tokens, bcryptRounds: config.bcryptRounds });

  app.use('/api', limiter(config.rateLimit.apiPerMinute));
  app.use(
    '/api/v1',
    createRoutes({
      tokens,
      auth: authService,
      users: userService,
      authLimiter: limiter(config.rateLimit.authPerMinute),
    }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
};
