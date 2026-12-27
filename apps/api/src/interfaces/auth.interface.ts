import { Company, Role, User } from '@prisma/client';
import { Request } from 'express';

export interface LoginData {
  email: string;
  password: string;
}

export interface ChangePasswordData {
  old_password: string;
  new_password: string;
}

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
