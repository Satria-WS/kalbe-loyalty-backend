import { z } from 'zod';
import { hasAtLeastOneField, optionalNullableText } from './common';

export type ReferenceKind = 'supplier' | 'tier' | 'category' | 'packing' | 'storageLocation';

// Builds the create schema and the patch schema (all fields optional, at least one required).
function buildReferenceSchemas<T extends z.ZodRawShape>(fields: T) {
  const create = z.strictObject(fields);
  const update = create.partial().refine(hasAtLeastOneField, {
    message: 'At least one field is required',
  });
  return { create, update };
}

const referenceSchemas = {
  supplier: buildReferenceSchemas({
    name: z.string().min(1).max(255),
    address: z.string().min(1).max(255),
    telephone: z.string().min(1).max(255),
    email: z.email(),
    contactPerson: z.string().min(1).max(255),
    isActive: z.boolean().optional(),
  }),
  packing: buildReferenceSchemas({
    name: z.string().min(1).max(255),
    dimension: z.string().min(1).max(255),
    price: z.coerce.number().int().min(0),
    isActive: z.boolean().optional(),
  }),
  storageLocation: buildReferenceSchemas({
    code: z.string().min(1).max(191),
    name: z.string().min(1).max(255),
    description: optionalNullableText,
    isActive: z.boolean().optional(),
  }),
  tier: buildReferenceSchemas({
    name: z.string().min(1).max(255),
    description: optionalNullableText,
    isActive: z.boolean().optional(),
  }),
  category: buildReferenceSchemas({
    name: z.string().min(1).max(255),
    description: optionalNullableText,
    isActive: z.boolean().optional(),
  }),
} satisfies Record<ReferenceKind, unknown>;

export function referenceValidation<K extends ReferenceKind>(kind: K, partial = false) {
  const schemas = referenceSchemas[kind];
  return partial ? schemas.update : schemas.create;
}
