import config from 'config';
import { Secret, sign } from 'jsonwebtoken';
import { User } from '@prisma/client';
import { TokenData } from '../interfaces/auth.interface';

// Creates the signed JWT that is stored in the Authorization cookie.
export function createToken(user: User & { roles?: Array<{ name: string }> }): TokenData {
  const expiresIn = Number(config.get('jwt.expired'));
  const secret = config.get('secretKey') as Secret;

  return {
    expiresIn,
    token: sign(
      {
        sub: user.id,
        roles: user.roles?.map((role) => role.name) || [],
        tokenVersion: user.tokenVersion,
      },
      secret,
      { expiresIn },
    ),
  };
}

// Shared cookie settings for the Authorization cookie.
export function authCookieOptions() {
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: config.get('env') === 'production',
  };
}
