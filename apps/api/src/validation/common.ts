import { z } from 'zod';

// Optional string that can also be null (e.g. description, remark).
export const optionalNullableText = z.string().nullable().optional();

// Optional string with length limits that can also be omitted, null, or empty.
// Matches Joi's `Joi.string().min(minLength).max(maxLength).allow(null, '')`.
export function optionalNullableString(minLength: number, maxLength: number) {
  return z
    .union([z.string().min(minLength).max(maxLength), z.literal('')])
    .nullable()
    .optional();
}

// Used by PATCH schemas: the request body must contain at least one field.
export function hasAtLeastOneField(value: Record<string, unknown>) {
  return Object.keys(value).length > 0;
}
