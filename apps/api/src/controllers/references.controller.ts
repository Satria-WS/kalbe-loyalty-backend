import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../utils/prisma';
import { isAuthenticated } from '../middlewares/isAuthenticated.middleware';
import { isAdmin } from '../middlewares/authorize.middleware';
import { referenceValidation } from '../validation/reference.validation';

export const referencesRouter = Router();

referencesRouter.use(isAuthenticated);

type ReferenceKind = 'supplier' | 'tier' | 'category' | 'packing' | 'storageLocation';

async function listReference(kind: ReferenceKind, req: Request, res: Response, next: NextFunction) {
  try {
    const items = kind === 'supplier'
      ? await prisma.supplier.findMany({ orderBy: { name: 'asc' } })
      : kind === 'tier'
        ? await prisma.tier.findMany({ orderBy: { name: 'asc' } })
        : kind === 'category'
          ? await prisma.category.findMany({ orderBy: { name: 'asc' } })
          : kind === 'packing'
            ? await prisma.packing.findMany({ orderBy: { name: 'asc' } })
            : await prisma.storageLocation.findMany({ orderBy: { name: 'asc' } });
    res.json({ data: items });
  } catch (error) {
    next(error);
  }
}

function mountReference(path: string, kind: ReferenceKind) {
  referencesRouter.get(`/${path}`, (req, res, next) => listReference(kind, req, res, next));
  referencesRouter.post(`/${path}`, isAdmin, async (req, res, next) => {
    const validation = referenceValidation(kind).validate(req.body);
    if (validation.error) return res.status(400).json({ error: validation.error.message });
    try {
      const data = validation.value;
      const item = kind === 'supplier'
        ? await prisma.supplier.create({ data })
        : kind === 'tier'
          ? await prisma.tier.create({ data })
          : kind === 'category'
            ? await prisma.category.create({ data })
            : kind === 'packing'
              ? await prisma.packing.create({ data })
              : await prisma.storageLocation.create({ data });
      res.status(201).json({ data: item });
    } catch (error) {
      next(error);
    }
  });
  referencesRouter.patch(`/${path}/:id`, isAdmin, async (req, res, next) => {
    const validation = referenceValidation(kind, true).validate(req.body);
    if (validation.error) return res.status(400).json({ error: validation.error.message });
    try {
      const data = validation.value;
      const item = kind === 'supplier'
        ? await prisma.supplier.update({ where: { id: req.params.id }, data })
        : kind === 'tier'
          ? await prisma.tier.update({ where: { id: req.params.id }, data })
          : kind === 'category'
            ? await prisma.category.update({ where: { id: req.params.id }, data })
            : kind === 'packing'
              ? await prisma.packing.update({ where: { id: req.params.id }, data })
              : await prisma.storageLocation.update({ where: { id: req.params.id }, data });
      res.json({ data: item });
    } catch (error) {
      next(error);
    }
  });
  referencesRouter.delete(`/${path}/:id`, isAdmin, async (req, res, next) => {
    try {
      const data = { isActive: false };
      if (kind === 'supplier') await prisma.supplier.update({ where: { id: req.params.id }, data });
      if (kind === 'tier') await prisma.tier.update({ where: { id: req.params.id }, data });
      if (kind === 'category') await prisma.category.update({ where: { id: req.params.id }, data });
      if (kind === 'packing') await prisma.packing.update({ where: { id: req.params.id }, data });
      if (kind === 'storageLocation') await prisma.storageLocation.update({ where: { id: req.params.id }, data });
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  });
  referencesRouter.patch(`/${path}/:id/status`, isAdmin, async (req, res, next) => {
    try {
      if (typeof req.body.isActive !== 'boolean') {
        return res.status(400).json({ error: 'isActive must be a boolean' });
      }
      const data = { isActive: req.body.isActive };
      const item = kind === 'supplier'
        ? await prisma.supplier.update({ where: { id: req.params.id }, data })
        : kind === 'tier'
          ? await prisma.tier.update({ where: { id: req.params.id }, data })
          : kind === 'category'
            ? await prisma.category.update({ where: { id: req.params.id }, data })
            : kind === 'packing'
              ? await prisma.packing.update({ where: { id: req.params.id }, data })
              : await prisma.storageLocation.update({ where: { id: req.params.id }, data });
      res.json({ data: item });
    } catch (error) {
      next(error);
    }
  });
}

mountReference('suppliers', 'supplier');
mountReference('tiers', 'tier');
mountReference('categories', 'category');
mountReference('packings', 'packing');
mountReference('storage-locations', 'storageLocation');
