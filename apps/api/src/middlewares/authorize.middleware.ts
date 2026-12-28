import { NextFunction, Request, Response } from 'express';
import { isNil } from 'ramda';
import { RequestModified } from '../interfaces/auth.interface';

export function isAdmin(req: Request, res: Response, next: NextFunction) {
  const modifiedRequest = req as RequestModified;
  if (isNil(modifiedRequest.user)) {
    return res.status(401).send('Not Authorized');
  }
  const hasAdminRole = modifiedRequest.user.roles?.some(
    (role) => role.name.toLowerCase() === 'admin',
  );
  if (!hasAdminRole) {
    return res.status(403).json({ error: 'Forbidden' });
  }
  next();
}
