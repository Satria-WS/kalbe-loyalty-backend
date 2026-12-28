import { Router } from 'express';
import { isAuthenticated } from '../middlewares/isAuthenticated.middleware';
import { isAdmin } from '../middlewares/authorize.middleware';
import { referenceValidation, ReferenceKind } from '../validation/reference.validation';
import { asyncHandler } from '../utils/async-handler';
import { AppError } from '../utils/app-error';
import { validate } from '../utils/validate';
import {
  listReferenceItems,
  createReferenceItem,
  updateReferenceItem,
  setReferenceActive,
} from '../services/reference.service';

export const referencesRouter = Router();
referencesRouter.use(isAuthenticated);

// Registers the 5 CRUD routes for one reference table:
//   GET    /:path
//   POST   /:path             (admin)
//   PATCH  /:path/:id         (admin)
//   DELETE /:path/:id         (admin, sets isActive = false)
//   PATCH  /:path/:id/status  (admin)
function mountReference(path: string, kind: ReferenceKind) {
  referencesRouter.get(
    `/${path}`,
    asyncHandler(async (_req, res) => {
      const items = await listReferenceItems(kind);
      res.json({ data: items });
    }),
  );

  referencesRouter.post(
    `/${path}`,
    isAdmin,
    asyncHandler(async (req, res) => {
      const data = validate<Record<string, unknown>>(referenceValidation(kind), req.body);
      const item = await createReferenceItem(kind, data);
      res.status(201).json({ data: item });
    }),
  );

  referencesRouter.patch(
    `/${path}/:id`,
    isAdmin,
    asyncHandler(async (req, res) => {
      const data = validate<Record<string, unknown>>(referenceValidation(kind, true), req.body);
      const item = await updateReferenceItem(kind, req.params.id, data);
      res.json({ data: item });
    }),
  );

  referencesRouter.delete(
    `/${path}/:id`,
    isAdmin,
    asyncHandler(async (req, res) => {
      await setReferenceActive(kind, req.params.id, false);
      res.status(204).send();
    }),
  );

  referencesRouter.patch(
    `/${path}/:id/status`,
    isAdmin,
    asyncHandler(async (req, res) => {
      if (typeof req.body.isActive !== 'boolean') {
        throw new AppError(400, 'isActive must be a boolean');
      }
      const item = await setReferenceActive(kind, req.params.id, req.body.isActive);
      res.json({ data: item });
    }),
  );
}

// (URL segment, reference kind)
const referenceRoutes: Array<[string, ReferenceKind]> = [
  ['suppliers', 'supplier'],
  ['tiers', 'tier'],
  ['categories', 'category'],
  ['packings', 'packing'],
  ['storage-locations', 'storageLocation'],
];

for (const [path, kind] of referenceRoutes) {
  mountReference(path, kind);
}
