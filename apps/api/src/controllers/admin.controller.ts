import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../utils/prisma';
import { isAuthenticated } from '../middlewares/isAuthenticated.middleware';
import { isAdmin } from '../middlewares/authorize.middleware';
import Joi from 'joi';

export const adminRouter = Router();
adminRouter.use(isAuthenticated, isAdmin);

adminRouter.get('/users', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const users = await prisma.user.findMany({
      where: { deleted_at: null },
      include: { roles: true, company: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({
      data: users.map((user) => {
        const safe = { ...user } as Partial<typeof user>;
        delete safe.password;
        delete safe.tokenVersion;
        return safe;
      }),
    });
  } catch (error) {
    next(error);
  }
});

adminRouter.patch('/users/:id', async (req: Request, res: Response, next: NextFunction) => {
  const validation = Joi.object({
    companyId: Joi.string().uuid(),
    roleIds: Joi.array().items(Joi.number().integer().positive()).min(1),
  }).min(1).unknown(false).validate(req.body);
  if (validation.error) return res.status(400).json({ error: validation.error.message });
  try {
    const body = validation.value;
    const existing = await prisma.user.findFirst({
      where: { id: req.params.id, deleted_at: null },
      select: { id: true },
    });
    if (!existing) return res.status(404).json({ error: 'Record not found' });
    if (body.companyId) {
      const company = await prisma.company.findFirst({
        where: { id: body.companyId, isActive: true },
        select: { id: true },
      });
      if (!company) return res.status(404).json({ error: 'Active company not found' });
    }
    if (body.roleIds) {
      const roleCount = await prisma.role.count({ where: { id: { in: body.roleIds } } });
      if (roleCount !== body.roleIds.length) return res.status(404).json({ error: 'One or more roles not found' });
    }
    const user = await prisma.user.update({
      where: { id: req.params.id },
      data: {
        ...(body.companyId ? { company: { connect: { id: body.companyId } } } : {}),
        ...(body.roleIds
          ? { roles: { set: body.roleIds.map((id: number) => ({ id })) }, tokenVersion: { increment: 1 } }
          : {}),
      },
      include: { roles: true, company: true },
    });
    const safe = { ...user } as Partial<typeof user>;
    delete safe.password;
    delete safe.tokenVersion;
    res.json({ data: safe });
  } catch (error) {
    next(error);
  }
});

adminRouter.delete('/users/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const existing = await prisma.user.findFirst({
      where: { id: req.params.id, deleted_at: null },
      select: { id: true },
    });
    if (!existing) return res.status(404).json({ error: 'Record not found' });
    await prisma.user.update({
      where: { id: req.params.id },
      data: { deleted_at: new Date(), deleted_by_id: (req as Request & { user?: { id: string } }).user?.id, tokenVersion: { increment: 1 } },
    });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});

adminRouter.get('/roles', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ data: await prisma.role.findMany({ orderBy: { name: 'asc' } }) });
  } catch (error) {
    next(error);
  }
});

adminRouter.get('/companies', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    res.json({ data: await prisma.company.findMany({ orderBy: { name: 'asc' } }) });
  } catch (error) {
    next(error);
  }
});
