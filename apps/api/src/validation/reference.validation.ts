import Joi from 'joi';

export type ReferenceKind = 'supplier' | 'tier' | 'category' | 'packing' | 'storageLocation';

export function referenceValidation(kind: ReferenceKind, partial = false) {
  let schema: Joi.ObjectSchema;
  if (kind === 'supplier') {
    schema = Joi.object({
      name: Joi.string().min(1).max(255),
      address: Joi.string().min(1).max(255),
      telephone: Joi.string().min(1).max(255),
      email: Joi.string().email(),
      contactPerson: Joi.string().min(1).max(255),
      isActive: Joi.boolean(),
    });
  } else if (kind === 'packing') {
    schema = Joi.object({
      name: Joi.string().min(1).max(255),
      dimension: Joi.string().min(1).max(255),
      price: Joi.number().integer().min(0),
      isActive: Joi.boolean(),
    });
  } else if (kind === 'storageLocation') {
    schema = Joi.object({
      code: Joi.string().min(1).max(191),
      name: Joi.string().min(1).max(255),
      description: Joi.string().allow('', null),
      isActive: Joi.boolean(),
    });
  } else {
    schema = Joi.object({
      name: Joi.string().min(1).max(255),
      description: Joi.string().allow('', null),
      isActive: Joi.boolean(),
    });
  }

  if (!partial) {
    const requiredFields: Record<ReferenceKind, string[]> = {
      supplier: ['name', 'address', 'telephone', 'email', 'contactPerson'],
      packing: ['name', 'dimension', 'price'],
      storageLocation: ['code', 'name'],
      tier: ['name'],
      category: ['name'],
    };
    schema = schema.fork(requiredFields[kind], (field) => field.required());
  }
  return partial ? schema.min(1).unknown(false) : schema.unknown(false);
}
