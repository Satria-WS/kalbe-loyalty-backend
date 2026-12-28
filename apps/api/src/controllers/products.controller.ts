import { Prisma } from '@prisma/client';
import { Router } from 'express';
import prisma from '../utils/prisma';
import { isAuthenticated } from '../middlewares/isAuthenticated.middleware';
import { isAdmin } from '../middlewares/authorize.middleware';
import {
  productCreateValidation,
  productPatchValidation,
  productStatusValidation,
} from '../validation/product.validation';
import { asyncHandler } from '../utils/async-handler';
import { AppError } from '../utils/app-error';
import { parsePagination } from '../utils/pagination';
import { validate } from '../utils/validate';
import { RequestModified } from '../interfaces/auth.interface';

export const productsRouter = Router();
productsRouter.use(isAuthenticated);

// Turns query string filters (?name=..., ?active=...) into a Prisma filter object.
function buildProductFilters(query: Record<string, unknown>): Prisma.ProductWhereInput {
  const name = typeof query.name === 'string' ? query.name : undefined;
  const sku = typeof query.sku === 'string' ? query.sku : undefined;
  const categoryId = typeof query.categoryId === 'string' ? query.categoryId : undefined;
  const tierId = typeof query.tierId === 'string' ? query.tierId : undefined;
  const active = query.active === 'true' ? true : query.active === 'false' ? false : undefined;

  return {
    deleted_at: null,
    ...(name ? { name: { contains: name } } : {}),
    ...(sku ? { sku: { contains: sku } } : {}),
    ...(categoryId ? { categoryId } : {}),
    ...(tierId ? { tierId } : {}),
    ...(active !== undefined ? { active } : {}),
  };
}

// GET /api/products -> paginated product list.
productsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { page, pageSize, skip } = parsePagination(req.query);
    const where = buildProductFilters(req.query);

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
  }),
);

// GET /api/products/:id -> one product with its details.
productsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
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
    if (!product) throw new AppError(404, 'Record not found');
    res.json({ data: product });
  }),
);

// POST /api/products (admin only)
productsRouter.post(
  '/',
  isAdmin,
  asyncHandler(async (req, res) => {
    const body = validate<{
      name: string;
      sku: string;
      originSku: string;
      image?: string | null;
      description?: string | null;
      active?: boolean;
      unitPrice: number;
      sellingPrice: number;
      weight: number;
      tierId: string;
      categoryId: string;
      packingId: string;
      supplierIds?: string[];
    }>(productCreateValidation, req.body);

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
          ? { connect: body.supplierIds.map((id) => ({ id })) }
          : undefined,
      },
    });
    res.status(201).json({ data: product });
  }),
);

// PATCH /api/products/:id (admin only) -> update only the fields that were sent.
productsRouter.patch(
  '/:id',
  isAdmin,
  asyncHandler(async (req, res) => {
    const body = validate<{
      name?: string;
      sku?: string;
      originSku?: string;
      image?: string | null;
      description?: string | null;
      active?: boolean;
      unitPrice?: number;
      sellingPrice?: number;
      weight?: number;
      tierId?: string;
      categoryId?: string;
      packingId?: string;
      supplierIds?: string[];
    }>(productPatchValidation, req.body);

    const existing = await prisma.product.findFirst({
      where: { id: req.params.id, deleted_at: null },
      select: { id: true },
    });
    if (!existing) throw new AppError(404, 'Record not found');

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
        ...(body.supplierIds ? { suppliers: { set: body.supplierIds.map((id) => ({ id })) } } : {}),
      },
    });
    res.json({ data: product });
  }),
);

// PATCH /api/products/:id/status (admin only) -> activate or deactivate a product.
productsRouter.patch(
  '/:id/status',
  isAdmin,
  asyncHandler(async (req, res) => {
    const body = validate<{ active: boolean }>(productStatusValidation, req.body);

    const existing = await prisma.product.findFirst({
      where: { id: req.params.id, deleted_at: null },
      select: { id: true },
    });
    if (!existing) throw new AppError(404, 'Record not found');

    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: { active: body.active },
    });
    res.json({ data: product });
  }),
);

// DELETE /api/products/:id (admin only) -> soft delete.
productsRouter.delete(
  '/:id',
  isAdmin,
  asyncHandler(async (req, res) => {
    const existing = await prisma.product.findFirst({
      where: { id: req.params.id, deleted_at: null },
      select: { id: true },
    });
    if (!existing) throw new AppError(404, 'Record not found');

    const requestUser = (req as RequestModified).user;
    await prisma.product.update({
      where: { id: req.params.id },
      data: { deleted_at: new Date(), deleted_by_id: requestUser?.id || null },
    });
    res.status(204).send();
  }),
);
