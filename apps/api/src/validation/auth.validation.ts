import Joi from 'joi';

export const loginValidation = Joi.object({
  email: Joi.string().min(5).max(255).required().email(),
  password: Joi.string().required(),
});

export const changePasswordValidation = Joi.object({
  old_password: Joi.string().required(),
  new_password: Joi.string().required(),
});
