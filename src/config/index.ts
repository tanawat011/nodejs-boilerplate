import Joi from 'joi';

export type NodeEnv = 'development' | 'production' | 'test';

export interface Config {
  env: NodeEnv;
  port: number;
  version: string;
  databaseUrl: string;
  jwt: {
    secret: string;
    expiresIn: string;
    issuer: string;
  };
  bcryptRounds: number;
  corsOrigins: string[];
  /** Express "trust proxy" setting: false, a hop count, or a list of proxy IPs / subnets. */
  trustProxy: boolean | number | string;
  rateLimit: {
    apiPerMinute: number;
    authPerMinute: number;
  };
  logLevel: string;
}

/**
 * Example values from .env.example and docker-compose.yml. Fine for local
 * development, refused when NODE_ENV=production.
 */
const PLACEHOLDER_SECRETS = new Set([
  'change-me-to-a-random-string-of-at-least-32-characters',
  'dev-only-insecure-jwt-secret-do-not-use-in-production',
]);

interface EnvVars {
  NODE_ENV: NodeEnv;
  PORT: number;
  APP_VERSION: string;
  DATABASE_URL: string;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
  JWT_ISSUER: string;
  BCRYPT_ROUNDS: number;
  CORS_ORIGINS: string;
  TRUST_PROXY: string;
  API_RATE_LIMIT_PER_MINUTE: number;
  AUTH_RATE_LIMIT_PER_MINUTE: number;
  LOG_LEVEL: string;
}

const schema = Joi.object<EnvVars>({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: Joi.number().port().default(3000),
  APP_VERSION: Joi.string().default('dev'),
  DATABASE_URL: Joi.string()
    .uri({ scheme: ['mysql', 'mariadb'] })
    .required(),
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string()
    .pattern(/^\d+[smhd]$/)
    .default('1h')
    .messages({ 'string.pattern.base': 'JWT_EXPIRES_IN must look like 15m, 1h or 7d' }),
  JWT_ISSUER: Joi.string().default('nodejs-boilerplate'),
  BCRYPT_ROUNDS: Joi.number().integer().min(10).max(15).default(12),
  CORS_ORIGINS: Joi.string().allow('').default(''),
  TRUST_PROXY: Joi.string().allow('').default('false'),
  API_RATE_LIMIT_PER_MINUTE: Joi.number().integer().positive().default(100),
  AUTH_RATE_LIMIT_PER_MINUTE: Joi.number().integer().positive().default(10),
  LOG_LEVEL: Joi.string().valid('error', 'warn', 'info', 'http', 'verbose', 'debug').default('info'),
}).unknown(true);

const parseList = (value: string): string[] =>
  value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

const parseTrustProxy = (value: string): boolean | number | string => {
  const v = value.trim();
  if (v === '' || v === 'false') return false;
  if (v === 'true') return true;
  if (/^\d+$/.test(v)) return Number(v);
  return v;
};

/**
 * Reads and validates configuration. Throws with every problem listed, so the
 * app never starts half-configured.
 */
export const loadConfig = (env: NodeJS.ProcessEnv = process.env): Config => {
  // Empty variables count as unset, so defaults apply.
  const defined = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v !== ''));
  const result = schema.validate(defined, { abortEarly: false, convert: true });
  if (result.error) {
    throw new Error(`Invalid configuration: ${result.error.details.map((d) => d.message).join('; ')}`);
  }
  const value = result.value;

  if (value.NODE_ENV === 'production' && PLACEHOLDER_SECRETS.has(value.JWT_SECRET)) {
    throw new Error('Invalid configuration: JWT_SECRET is still the example value; set a random secret for production');
  }

  return {
    env: value.NODE_ENV,
    port: value.PORT,
    version: value.APP_VERSION,
    databaseUrl: value.DATABASE_URL,
    jwt: {
      secret: value.JWT_SECRET,
      expiresIn: value.JWT_EXPIRES_IN,
      issuer: value.JWT_ISSUER,
    },
    bcryptRounds: value.BCRYPT_ROUNDS,
    corsOrigins: parseList(value.CORS_ORIGINS),
    trustProxy: parseTrustProxy(value.TRUST_PROXY),
    rateLimit: {
      apiPerMinute: value.API_RATE_LIMIT_PER_MINUTE,
      authPerMinute: value.AUTH_RATE_LIMIT_PER_MINUTE,
    },
    logLevel: value.LOG_LEVEL,
  };
};
