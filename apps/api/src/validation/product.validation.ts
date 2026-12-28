import { z } from 'zod';
import { hasAtLeastOneField, optionalNullableText } from './common';

const relationId = z.uuid();
const imageUrl = z
  .union([z.url(), z.literal('')])
  .nullable()
  .optional();

// Shared fields for create and patch. Required in create (unless marked
// optional), and made optional for patch with .partial() below.
const productFields = {
  name: z.string().min(1).max(255),
  sku: z.string().min(1).max(191),
  originSku: z.string().min(1).max(191),
  image: imageUrl,
  description: optionalNullableText,
  active: z.boolean().optional(),
  unitPrice: z.coerce.number().int().min(0),
  sellingPrice: z.coerce.number().int().min(0),
  weight: z.coerce.number().int().min(0),
  tierId: relationId,
  categoryId: relationId,
  packingId: relationId,
  supplierIds: z.array(relationId),
};

export const productCreateValidation = z.strictObject({
  ...productFields,
  supplierIds: z.array(relationId).default([]),
});

export const productPatchValidation = z
  .strictObject(productFields)
  .partial()
  .refine(hasAtLeastOneField, { message: 'At least one field is required' });

export const productStatusValidation = z.strictObject({
  active: z.boolean(),
});
