import Joi from 'joi';

const username = Joi.string().alphanum().min(3).max(50);
const email = Joi.string().email().max(100);
const fullName = Joi.string().trim().max(100);

export const registerSchema = Joi.object({
  email: email.required(),
  username: username.required(),
  password: Joi.string().min(8).max(72).required(),
  fullName: fullName.optional(),
});

export const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().max(200).required(),
});

export const updateUserSchema = Joi.object({
  email: email.optional(),
  username: username.optional(),
  fullName: fullName.allow(null).optional(),
  role: Joi.string().valid('ADMIN', 'USER').optional(),
  isActive: Joi.boolean().optional(),
})
  .min(1)
  .messages({ 'object.min': 'At least one field must be provided' });

export const idParamSchema = Joi.object({
  id: Joi.number().integer().positive().max(2147483647).required(),
});
