import { ErrorRequestHandler } from 'express';
import { Prisma } from '@prisma/client';

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  void next;
  if (typeof error?.statusCode === 'number') {
    return res.status(error.statusCode).json({ error: error.message });
  }
  if (error instanceof SyntaxError) {
    return res.status(400).json({ error: 'Invalid JSON request body' });
  }

  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Unique constraint violation' });
    }
    if (error.code === 'P2003') {
      return res.status(409).json({ error: 'Referenced record is not compatible' });
    }
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Record not found' });
    }
  }

  if (error instanceof Prisma.PrismaClientValidationError) {
    return res.status(400).json({ error: 'Invalid request data' });
  }

  console.error(error);
  return res.status(500).json({ error: 'Internal server error' });
};
