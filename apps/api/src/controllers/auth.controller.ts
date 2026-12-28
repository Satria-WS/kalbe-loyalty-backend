import { compare, hash } from 'bcrypt';
import { Router } from 'express';
import { isAuthenticated } from '../middlewares/isAuthenticated.middleware';
import { isAdmin } from '../middlewares/authorize.middleware';
import { RequestModified } from '../interfaces/auth.interface';
import { loginValidation, changePasswordValidation } from '../validation/auth.validation';
import { userCreateValidation } from '../validation/user.validation';
import prisma from '../utils/prisma';
import { asyncHandler } from '../utils/async-handler';
import { AppError } from '../utils/app-error';
import { validate } from '../utils/validate';
import { toUserProfile } from '../utils/sanitize-user';
import { authCookieOptions, createToken } from '../utils/auth-token';

export const authRouter = Router();

// POST /api/auth/login
authRouter.post(
  '/login',
  asyncHandler(async (req, res) => {
    const body = validate<{ email: string; password: string }>(loginValidation, req.body);

    // 1. Find the user by email (deleted users cannot log in).
    const user = await prisma.user.findFirst({
      where: { email: body.email, deleted_at: null },
      include: { roles: true, company: true },
    });
    if (!user) throw new AppError(400, 'Email not found');

    // 2. Check the password.
    const isPasswordMatching = await compare(body.password, user.password);
    if (!isPasswordMatching) throw new AppError(400, 'Password not matching');

    // 3. Create the token and store it in a cookie.
    const tokenData = createToken(user);
    res.cookie('Authorization', tokenData.token, {
      ...authCookieOptions(),
      maxAge: tokenData.expiresIn * 1000,
    });

    res.status(200).json({ message: 'login', data: toUserProfile(user) });
  }),
);

// POST /api/auth/register (admin only)
authRouter.post(
  '/register',
  isAdmin,
  asyncHandler(async (req, res) => {
    const body = validate<{
      first_name: string;
      last_name?: string | null;
      address?: string | null;
      email: string;
      password: string;
      roles: number[];
      company?: string | null;
    }>(userCreateValidation, req.body);

    // 1. Email must be unique.
    const existingUser = await prisma.user.findFirst({ where: { email: body.email } });
    if (existingUser) throw new AppError(400, 'User already exist');

    // 2. Hash the password before saving it.
    const hashedPassword = await hash(body.password, 10);

    // 3. Save the user and connect roles/company.
    const createdUser = await prisma.user.create({
      data: {
        first_name: body.first_name,
        last_name: body.last_name,
        address: body.address,
        email: body.email,
        company: body.company ? { connect: { id: body.company } } : undefined,
        roles: {
          connect: body.roles.map((roleId) => ({ id: roleId })),
        },
        password: hashedPassword,
      },
      include: {
        roles: { select: { id: true, name: true } },
        company: true,
      },
    });

    const { id, first_name, last_name, email, address, roles } = createdUser;
    res.status(201).json({
      data: { id, first_name, last_name, email, address, roles },
      message: 'created',
    });
  }),
);

// POST /api/auth/change-password
authRouter.post(
  '/change-password',
  isAuthenticated,
  asyncHandler(async (req, res) => {
    const requestUser = (req as RequestModified).user;
    if (!requestUser) throw new AppError(401, 'Not Authorized');

    const body = validate<{ old_password: string; new_password: string }>(
      changePasswordValidation,
      req.body,
    );

    // 1. The old password must be correct.
    const isPasswordMatching = await compare(body.old_password, requestUser.password);
    if (!isPasswordMatching) throw new AppError(400, 'Old password not matching');

    // 2. Save the new hash and invalidate old tokens.
    const hashedPassword = await hash(body.new_password, 10);
    await prisma.user.update({
      where: { id: requestUser.id },
      data: { password: hashedPassword, tokenVersion: { increment: 1 } },
    });

    // 3. The user has to log in again with the new password.
    res.clearCookie('Authorization', authCookieOptions());
    res.status(200).json({ message: 'password changed' });
  }),
);

// GET /api/auth/me -> currently logged-in user's profile.
authRouter.get(
  '/me',
  isAuthenticated,
  asyncHandler(async (req, res) => {
    const requestUser = (req as RequestModified).user;
    if (!requestUser) throw new AppError(401, 'Not Authorized');

    res.status(200).json(toUserProfile(requestUser));
  }),
);

// POST /api/auth/logout
authRouter.post(
  '/logout',
  isAuthenticated,
  asyncHandler(async (req, res) => {
    const requestUser = (req as RequestModified).user;
    if (!requestUser) throw new AppError(401, 'Not Authorized');

    // Increment tokenVersion so the old token can no longer be used.
    await prisma.user.update({
      where: { id: requestUser.id },
      data: { tokenVersion: { increment: 1 } },
    });

    res.clearCookie('Authorization', authCookieOptions());
    res.status(200).json({ message: 'logged out' });
  }),
);
