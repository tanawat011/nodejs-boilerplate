import type { RequestHandler } from 'express';
import type { ObjectSchema } from 'joi';
import { ApiError } from '../utils/apiError.js';

/**
 * Validates req.body against a Joi schema. Unknown fields are stripped and
 * values converted; the cleaned body replaces req.body.
 */
export const validateBody =
  (schema: ObjectSchema<unknown>): RequestHandler =>
  (req, _res, next) => {
    const result = schema.validate((req.body ?? {}) as unknown, { abortEarly: false, stripUnknown: true });
    if (result.error) {
      throw ApiError.validation(
        result.error.details.map((d) => ({ field: d.path.join('.'), message: d.message.replace(/["]/g, '') })),
      );
    }
    req.body = result.value;
    next();
  };

/** Validates route parameters. An invalid ID is answered as not found. */
export const validateParams =
  (schema: ObjectSchema<unknown>): RequestHandler =>
  (req, _res, next) => {
    const { error } = schema.validate(req.params);
    if (error) throw ApiError.notFound('Resource not found');
    next();
  };
