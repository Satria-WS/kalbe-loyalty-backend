import Joi from 'joi';

const relationId = Joi.string().uuid();

export const productCreateValidation = Joi.object({
  name: Joi.string().min(1).max(255).required(),
  sku: Joi.string().min(1).max(191).required(),
  originSku: Joi.string().min(1).max(191).required(),
  image: Joi.string().uri().allow('', null),
  description: Joi.string().allow('', null),
  active: Joi.boolean(),
  unitPrice: Joi.number().integer().min(0).required(),
  sellingPrice: Joi.number().integer().min(0).required(),
  weight: Joi.number().integer().min(0).required(),
  tierId: relationId.required(),
  categoryId: relationId.required(),
  packingId: relationId.required(),
  supplierIds: Joi.array().items(relationId).default([]),
}).unknown(false);

export const productPatchValidation = Joi.object({
  name: Joi.string().min(1).max(255),
  sku: Joi.string().min(1).max(191),
  originSku: Joi.string().min(1).max(191),
  image: Joi.string().uri().allow('', null),
  description: Joi.string().allow('', null),
  active: Joi.boolean(),
  unitPrice: Joi.number().integer().min(0),
  sellingPrice: Joi.number().integer().min(0),
  weight: Joi.number().integer().min(0),
  tierId: relationId,
  categoryId: relationId,
  packingId: relationId,
  supplierIds: Joi.array().items(relationId),
})
  .min(1)
  .unknown(false);

export const productStatusValidation = Joi.object({
  active: Joi.boolean().required(),
}).unknown(false);
