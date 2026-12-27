import Joi from 'joi';

export const movementValidation = Joi.object({
  type: Joi.string().required(),
  quantity: Joi.number().integer().positive().required(),
  locationId: Joi.string().required(),
  supplierId: Joi.string().uuid().allow(null),
  date: Joi.date().iso(),
  referenceNo: Joi.string().allow('', null),
  remark: Joi.string().allow('', null),
}).unknown(false);

export const transferValidation = Joi.object({
  quantity: Joi.number().integer().positive().required(),
  fromLocationId: Joi.string().required(),
  toLocationId: Joi.string().required(),
  date: Joi.date().iso(),
  referenceNo: Joi.string().allow('', null),
  remark: Joi.string().allow('', null),
}).unknown(false);
