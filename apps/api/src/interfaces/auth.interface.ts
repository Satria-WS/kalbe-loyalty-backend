import { Company, Role, User } from '@prisma/client';
import { Request } from 'express';

export interface TokenData {
  token: string;
  expiresIn: number;
}

export interface DataStoredInToken {
  sub?: string;
  _id?: string;
  roles?: string[];
  tokenVersion?: number;
}

export type AuthUser = User & {
  roles: Role[];
  company: Company | null;
};

export interface RequestModified extends Request {
  user?: AuthUser;
}
