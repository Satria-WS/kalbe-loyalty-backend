import { z } from 'zod';

export const loginValidation = z.strictObject({
  email: z.email().min(5).max(255),
  password: z.string().min(1),
});

export const changePasswordValidation = z.strictObject({
  old_password: z.string().min(1),
  new_password: z.string().min(1),
});
