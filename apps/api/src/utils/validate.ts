import { Schema } from 'joi';
import { AppError } from './app-error';

// Validates incoming data against a Joi schema.
// Returns the cleaned value, or throws a 400 error with a readable message.
export function validate<T>(schema: Schema, data: unknown): T {
  const { error, value } = schema.validate(data);
  if (error) {
    throw new AppError(400, error.message);
  }
  return value as T;
}
