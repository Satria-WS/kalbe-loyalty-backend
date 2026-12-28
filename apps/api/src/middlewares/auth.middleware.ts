import config from 'config';
import { NextFunction, Request, Response } from 'express';
import { verify } from 'jsonwebtoken';
import { Secret } from 'jsonwebtoken';
import { DataStoredInToken, RequestModified } from '../interfaces/auth.interface';
import prisma from '../utils/prisma';

// Express 4 does not catch rejected promises in middleware, so this wrapper
// starts the async work and forwards any unexpected failure to the error handler.
export const authMiddleware = (req: Request, res: Response, next: NextFunction) => {
  authenticateRequest(req, res, next).catch(next);
};

async function authenticateRequest(req: Request, res: Response, next: NextFunction) {
  const modifiedRequest = req as RequestModified;
  const bearer = req.header('Authorization')?.startsWith('Bearer ')
    ? req.header('Authorization')?.slice('Bearer '.length)
    : null;
  const authorization = bearer || req.cookies['Authorization'];

  if (!authorization || authorization === 'undefined') {
    return next();
  }

  try {
    const verification = verify(
      authorization,
      config.get('secretKey') as Secret,
    ) as DataStoredInToken;
    const userId = verification.sub || verification._id;
    if (!userId) {
      return next();
    }
    const findUser = await prisma.user.findFirst({
      where: { id: userId, deleted_at: null },
      include: { roles: true, company: true },
    });
    if (findUser && verification.tokenVersion === findUser.tokenVersion) {
      modifiedRequest.user = findUser;
    }
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}
