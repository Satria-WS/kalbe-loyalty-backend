import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../utils/prisma';
import { isAuthenticated } from '../middlewares/isAuthenticated.middleware';
import { isAdmin } from '../middlewares/authorize.middleware';
import { productCreateValidation, productPatchValidation, productStatusValidation } from '../validation/product.validation';

export const productsRouter = Router();
productsRouter.use(isAuthenticated);

productsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20));
    const skip = (page - 1) * pageSize;
    const name = typeof req.query.name === 'string' ? req.query.name : undefined;
    const sku = typeof req.query.sku === 'string' ? req.query.sku : undefined;
    const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId : undefined;
    const tierId = typeof req.query.tierId === 'string' ? req.query.tierId : undefined;
    const active = req.query.active === 'true' ? true : req.query.active === 'false' ? false : undefined;
    const where = {
      deleted_at: null,
      ...(name ? { name: { contains: name } } : {}),
      ...(sku ? { sku: { contains: sku } } : {}),
      ...(categoryId ? { categoryId } : {}),
      ...(tierId ? { tierId } : {}),
      ...(active !== undefined ? { active } : {}),
    };
    const [items, total] = await Promise.all([
      prisma.product.findMany({
        where,
        skip,
        take: pageSize,
        include: {
          tier: true,
          category: true,
          packingCategory: true,
          StockBalance: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.product.count({ where }),
    ]);
    res.json({
      data: items,
      pagination: { page, pageSize, total, pageCount: Math.ceil(total / pageSize) },
    });
  } catch (error) {
    next(error);
  }
});

productsRouter.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const product = await prisma.product.findFirst({
      where: { id: req.params.id, deleted_at: null },
      include: {
        tier: true,
        category: true,
        packingCategory: true,
        suppliers: true,
        StockBalance: { include: { location: true } },
      },
    });
    if (!product) return res.status(404).json({ error: 'Record not found' });
    res.json({ data: product });
  } catch (error) {
    next(error);
  }
});

productsRouter.post('/', isAdmin, async (req: Request, res: Response, next: NextFunction) => {
  const { error, value } = productCreateValidation.validate(req.body);
  if (error) return res.status(400).json({ error: error.message });
  try {
    const body = value;
    const product = await prisma.product.create({
      data: {
        name: body.name,
        sku: body.sku,
        originSku: body.originSku,
        image: body.image || null,
        description: body.description || null,
        active: body.active ?? true,
        unitPrice: Number(body.unitPrice),
        sellingPrice: Number(body.sellingPrice),
        weight: Number(body.weight),
        tier: { connect: { id: body.tierId } },
        category: { connect: { id: body.categoryId } },
        packingCategory: { connect: { id: body.packingId } },
        suppliers: body.supplierIds?.length
          ? { connect: body.supplierIds.map((id: string) => ({ id })) }
          : undefined,
      },
    });
    res.status(201).json({ data: product });
  } catch (error) {
    next(error);
  }
});

productsRouter.patch('/:id', isAdmin, async (req: Request, res: Response, next: NextFunction) => {
  const { error, value } = productPatchValidation.validate(req.body);
  if (error) return res.status(400).json({ error: error.message });
  try {
    const existing = await prisma.product.findFirst({
      where: { id: req.params.id, deleted_at: null },
      select: { id: true },
    });
    if (!existing) return res.status(404).json({ error: 'Record not found' });
    const body = value;
    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.sku !== undefined ? { sku: body.sku } : {}),
        ...(body.originSku !== undefined ? { originSku: body.originSku } : {}),
        ...(body.image !== undefined ? { image: body.image || null } : {}),
        ...(body.description !== undefined ? { description: body.description || null } : {}),
        ...(body.active !== undefined ? { active: Boolean(body.active) } : {}),
        ...(body.unitPrice !== undefined ? { unitPrice: Number(body.unitPrice) } : {}),
        ...(body.sellingPrice !== undefined ? { sellingPrice: Number(body.sellingPrice) } : {}),
        ...(body.weight !== undefined ? { weight: Number(body.weight) } : {}),
        ...(body.tierId ? { tier: { connect: { id: body.tierId } } } : {}),
        ...(body.categoryId ? { category: { connect: { id: body.categoryId } } } : {}),
        ...(body.packingId ? { packingCategory: { connect: { id: body.packingId } } } : {}),
        ...(body.supplierIds ? { suppliers: { set: body.supplierIds.map((id: string) => ({ id })) } } : {}),
      },
    });
    res.json({ data: product });
  } catch (error) {
    next(error);
  }
});

productsRouter.patch('/:id/status', isAdmin, async (req: Request, res: Response, next: NextFunction) => {
  const { error, value } = productStatusValidation.validate(req.body);
  if (error) return res.status(400).json({ error: error.message });
  try {
    const existing = await prisma.product.findFirst({
      where: { id: req.params.id, deleted_at: null },
      select: { id: true },
    });
    if (!existing) return res.status(404).json({ error: 'Record not found' });
    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: { active: value.active },
    });
    res.json({ data: product });
  } catch (error) {
    next(error);
  }
});

productsRouter.delete('/:id', isAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const requestUser = (req as { user?: { id: string } }).user;
    await prisma.product.update({
      where: { id: req.params.id },
      data: { deleted_at: new Date(), deleted_by_id: requestUser?.id || null },
    });
    res.status(204).send();
  } catch (error) {
    next(error);
  }
});
