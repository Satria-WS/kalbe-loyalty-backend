import { compare, hash } from 'bcrypt';
import config from 'config';
import { NextFunction, Request, Response, Router } from 'express';
import { sign, Secret } from 'jsonwebtoken';
import { pick } from 'ramda';
import { ChangePasswordData, RequestModified, TokenData } from '../interfaces/auth.interface';
import { changePasswordValidation, loginValidation } from '../validation/auth.validation';
import prisma from '../utils/prisma';
import { User } from '@prisma/client';
import { userValidatorsPost } from '../validation/user.validation';
import { isAuthenticated } from '../middlewares/isAuthenticated.middleware';
import { isAdmin } from '../middlewares/authorize.middleware';

export const authRouter = Router();

// login
authRouter.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  const { error } = loginValidation(req.body);

  if (error) {
    return res.status(400).send({ error: error });
  }
  try {
    const findUser = await prisma.user.findFirst({
      where: { email: req.body.email, deleted_at: null },
      include: { roles: true, company: true },
    });

    if (!findUser) {
      return res.status(400).send({ error: 'Email not found' });
    }

    const isPasswordMatching = await compare(req.body.password, findUser.password);

    if (!isPasswordMatching) {
      return res.status(400).send({ error: 'Password not matching' });
    }

    const tokenData = createToken(findUser);
    const cookie = createCookie(tokenData);

    res.setHeader('Set-Cookie', [cookie]);
    const safeUser = pick(['id', 'first_name', 'last_name', 'address', 'email', 'roles', 'company'], findUser);
    res.status(200).json({ message: 'login', data: safeUser });
  } catch (error) {
    return next(error);
  }
});

// register
authRouter.post('/register', isAdmin, async (req: Request, res: Response, next: NextFunction) => {
  const { error } = userValidatorsPost(req.body);

  if (error) {
    return res.status(400).send({ error: error });
  }
  try {
    const user = await prisma.user.findFirst({ where: { email: req.body.email } });

    if (user) {
      return res.status(400).send({ error: 'User already exist' });
    }

    const hashedPassword = await hash(req.body.password, 10);

    const createdUserData = await prisma.user.create({
      data: {
        first_name: req.body.first_name,
        last_name: req.body.last_name,
        address: req.body.address,
        email: req.body.email,
        company: req.body.company ? { connect: { id: req.body.company } } : undefined,
        roles: {
          connect: req.body.roles.map((roleId: number) => {
            return { id: roleId };
          })
        },
        password: hashedPassword
      },
      include: {
        roles: {
          select: {
            id: true,
            name: true
          }
        },
        company: true
      }
    });

    res.status(201).json({
      data: pick(['id', 'first_name', 'last_name', 'email', 'address', 'roles'], createdUserData),
      message: 'created'
    });
  } catch (error) {
    return next(error);
  }
});


// change-password
authRouter.post('/change-password', isAuthenticated, async (req: Request, res: Response, next: NextFunction) => {
  const modifiedRequest = req as RequestModified;
  const body = req.body as ChangePasswordData;

  const { error } = changePasswordValidation(body);

  if (error) {
    return res.status(400).send({ error: error });
  }
  try {
    if (!modifiedRequest.user) {
      return res.status(401).send('Not Authorized');
    }
    const isPasswordMatching = await compare(body.old_password, modifiedRequest.user.password);

    if (!isPasswordMatching) {
      return res.status(400).send({ error: 'Old password not matching' });
    }

    const hashedPassword = await hash(body.new_password, 10);

    await prisma.user.update({
      where: { id: modifiedRequest.user.id },
      data: { password: hashedPassword, tokenVersion: { increment: 1 } }
    });

    res.clearCookie('Authorization', cookieOptions());
    res.status(200).json({ message: 'password changed' });
  } catch (error) {
    return next(error);
  }
});

// me
authRouter.get('/me', isAuthenticated, async (req: Request, res: Response) => {
  const modifiedRequest = req as RequestModified;
  if (!modifiedRequest.user) {
    return res.status(401).send('Not Authorized');
  }
  const userNoPassword = pick(
    ['id', 'first_name', 'last_name', 'address', 'email', 'roles', 'company'],
    modifiedRequest.user,
  );

  res.status(200).json({ ...userNoPassword });
});

// logout
authRouter.post('/logout', isAuthenticated, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const modifiedRequest = req as RequestModified;
    if (!modifiedRequest.user) {
      return res.status(401).json({ error: 'Not Authorized' });
    }
    await prisma.user.update({
      where: { id: modifiedRequest.user.id },
      data: { tokenVersion: { increment: 1 } },
    });
    res.clearCookie('Authorization', cookieOptions());
    res.status(200).json({ message: 'logged out' });
  } catch (error) {
    return next(error);
  }
});

function createToken(user: User): TokenData {
  const expiresIn = Number(config.get('jwt.expired'));
  const findUser = user as User & { roles?: Array<{ name: string }> };
  const secret = config.get('secretKey') as Secret;
  return {
    expiresIn,
    token: sign(
      {
        sub: user.id,
        roles: findUser.roles?.map((role) => role.name) || [],
        tokenVersion: user.tokenVersion,
      },
      secret,
      { expiresIn },
    ),
  };
}

function createCookie(tokenData: TokenData) {
  const isProduction = config.get('env') === 'production';
  const parts = [
    `Authorization=${tokenData.token}`,
    `Max-Age=${tokenData.expiresIn}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (isProduction) parts.push('Secure');
  return parts.join('; ');
}

function cookieOptions() {
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: config.get('env') === 'production',
  };
}
