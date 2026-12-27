import { NextFunction, Request, Response } from 'express';
import { isNil } from 'ramda';
import { RequestModified } from '../interfaces/auth.interface';

export const isAuthenticated = (req: Request, res: Response, next: NextFunction) => {
  const modifiedRequest = req as RequestModified;
  if (isNil(modifiedRequest.user)) {
    return res.status(401).send('Not Authorized');
  }
  next();
};
