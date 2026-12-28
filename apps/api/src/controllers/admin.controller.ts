import { Router } from 'express';
import prisma from '../utils/prisma';
import { isAuthenticated } from '../middlewares/isAuthenticated.middleware';
import { isAdmin } from '../middlewares/authorize.middleware';
import { asyncHandler } from '../utils/async-handler';
import { AppError } from '../utils/app-error';
import { validate } from '../utils/validate';
import { adminUserUpdateValidation } from '../validation/user.validation';
import { removeSensitiveFields } from '../utils/sanitize-user';
import { RequestModified } from '../interfaces/auth.interface';

export const adminRouter = Router();
adminRouter.use(isAuthenticated, isAdmin);

// GET /api/admin/users -> list all users (without password / tokenVersion).
adminRouter.get(
  '/users',
  asyncHandler(async (_req, res) => {
    const users = await prisma.user.findMany({
      where: { deleted_at: null },
      include: { roles: true, company: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ data: users.map(removeSensitiveFields) });
  }),
);

// PATCH /api/admin/users/:id -> change a user's company and/or roles.
adminRouter.patch(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const body = validate<{ companyId?: string; roleIds?: number[] }>(
      adminUserUpdateValidation,
      req.body,
    );

    // 1. Make sure the user exists and is not deleted.
    const existingUser = await prisma.user.findFirst({
      where: { id: req.params.id, deleted_at: null },
      select: { id: true },
    });
    if (!existingUser) throw new AppError(404, 'Record not found');

    // 2. Make sure the new company is active.
    if (body.companyId) {
      const company = await prisma.company.findFirst({
        where: { id: body.companyId, isActive: true },
        select: { id: true },
      });
      if (!company) throw new AppError(404, 'Active company not found');
    }

    // 3. Make sure every requested role exists.
    if (body.roleIds) {
      const roleCount = await prisma.role.count({
        where: { id: { in: body.roleIds } },
      });
      if (roleCount !== body.roleIds.length) {
        throw new AppError(404, 'One or more roles not found');
      }
    }

    // 4. Update only the fields that were sent.
    //    Changing roles also increments tokenVersion so old tokens stop working.
    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: {
        ...(body.companyId ? { company: { connect: { id: body.companyId } } } : {}),
        ...(body.roleIds
          ? {
              roles: { set: body.roleIds.map((id) => ({ id })) },
              tokenVersion: { increment: 1 },
            }
          : {}),
      },
      include: { roles: true, company: true },
    });
    res.json({ data: removeSensitiveFields(user) });
  }),
);

// DELETE /api/admin/users/:id -> soft delete a user and invalidate their sessions.
adminRouter.delete(
  '/users/:id',
  asyncHandler(async (req, res) => {
    const existingUser = await prisma.user.findFirst({
      where: { id: req.params.id, deleted_at: null },
      select: { id: true },
    });
    if (!existingUser) throw new AppError(404, 'Record not found');

    const requestUser = (req as RequestModified).user;
    await prisma.user.update({
      where: { id: req.params.id },
      data: {
        deleted_at: new Date(),
        deleted_by_id: requestUser?.id,
        tokenVersion: { increment: 1 },
      },
    });
    res.status(204).send();
  }),
);

// GET /api/admin/roles -> list all roles for dropdowns.
adminRouter.get(
  '/roles',
  asyncHandler(async (_req, res) => {
    const roles = await prisma.role.findMany({ orderBy: { name: 'asc' } });
    res.json({ data: roles });
  }),
);

// GET /api/admin/companies -> list all companies for dropdowns.
adminRouter.get(
  '/companies',
  asyncHandler(async (_req, res) => {
    const companies = await prisma.company.findMany({
      orderBy: { name: 'asc' },
    });
    res.json({ data: companies });
  }),
);
