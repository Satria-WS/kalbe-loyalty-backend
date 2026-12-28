import { z } from 'zod';
import { hasAtLeastOneField, optionalNullableString } from './common';

export const userCreateValidation = z.strictObject({
  first_name: z.string().min(1).max(255),
  last_name: optionalNullableString(1, 255),
  address: optionalNullableString(5, 255),
  email: z.email().min(5).max(255),
  password: z.string().min(5).max(255),
  roles: z.array(z.number()),
  company: optionalNullableString(1, 255),
});

export const adminUserUpdateValidation = z
  .strictObject({
    companyId: z.uuid().optional(),
    roleIds: z.array(z.number().int().positive()).min(1).optional(),
  })
  .refine(hasAtLeastOneField, { message: 'At least one field is required' });
