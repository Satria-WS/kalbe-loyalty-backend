import { z } from 'zod';
import { optionalNullableText } from './common';

export const movementValidation = z.strictObject({
  type: z.string().min(1),
  quantity: z.coerce.number().int().positive(),
  locationId: z.string().min(1),
  supplierId: z.uuid().nullable().optional(),
  date: z.coerce.date().optional(),
  referenceNo: optionalNullableText,
  remark: optionalNullableText,
});

export const transferValidation = z.strictObject({
  quantity: z.coerce.number().int().positive(),
  fromLocationId: z.string().min(1),
  toLocationId: z.string().min(1),
  date: z.coerce.date().optional(),
  referenceNo: optionalNullableText,
  remark: optionalNullableText,
});

export type MovementInput = z.infer<typeof movementValidation>;
export type TransferInput = z.infer<typeof transferValidation>;
