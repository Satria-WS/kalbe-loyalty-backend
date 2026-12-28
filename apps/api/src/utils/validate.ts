import { z } from 'zod';
import { AppError } from './app-error';

// Validates incoming data against a Zod schema.
// Returns the cleaned + typed value, or throws a 400 error with a readable message.
export function validate<TSchema extends z.ZodType>(
  schema: TSchema,
  data: unknown,
): z.infer<TSchema> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new AppError(400, z.prettifyError(result.error));
  }
  return result.data;
}
