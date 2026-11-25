import winston from 'winston';

const { combine, timestamp, printf, colorize, errors, json } = winston.format;

const isProduction = process.env.NODE_ENV === 'production';

const pretty = printf(
  ({ level, message, timestamp: ts, stack }) => `${String(ts)} [${level}]: ${String(stack ?? message)}`,
);

/**
 * Logs to stdout only (12-factor): JSON in production, readable text
 * elsewhere, silent under tests.
 */
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL ?? 'info',
  silent: process.env.NODE_ENV === 'test',
  format: isProduction
    ? combine(timestamp(), errors({ stack: true }), json())
    : combine(colorize(), timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }), errors({ stack: true }), pretty),
  transports: [new winston.transports.Console()],
});

export default logger;
