import { Prisma, MovementType } from '@prisma/client';
import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../utils/prisma';
import { isAuthenticated } from '../middlewares/isAuthenticated.middleware';
import { movementValidation, transferValidation } from '../validation/inventory.validation';

export const transactionsRouter = Router();
transactionsRouter.use(isAuthenticated);

const stockIn = new Set<MovementType>([
  'RECEIPT_IN',
  'ADJUSTMENT_IN',
  'RETURN_IN',
  'TRANSFER_IN',
]);

transactionsRouter.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 20));
    const where: Prisma.ProductTransactionWhereInput = {
      ...(typeof req.query.productId === 'string' ? { productId: req.query.productId } : {}),
      ...(typeof req.query.locationId === 'string' ? { locationId: req.query.locationId } : {}),
      ...(typeof req.query.type === 'string' ? { type: req.query.type as MovementType } : {}),
      ...(typeof req.query.supplierId === 'string' ? { supplierId: req.query.supplierId } : {}),
      ...(typeof req.query.referenceNo === 'string' ? { referenceNo: { contains: req.query.referenceNo } } : {}),
    };
    const [data, total] = await Promise.all([
      prisma.productTransaction.findMany({
        where,
        include: { product: true, location: true, supplier: true },
        orderBy: { postedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.productTransaction.count({ where }),
    ]);
    res.json({ data, pagination: { page, pageSize, total } });
  } catch (error) {
    next(error);
  }
});

transactionsRouter.get('/products/:productId', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await prisma.productTransaction.findMany({
      where: { productId: req.params.productId },
      include: { location: true, supplier: true },
      orderBy: { postedAt: 'desc' },
    });
    res.json({ data });
  } catch (error) {
    next(error);
  }
});

async function postMovement(req: Request, res: Response, next: NextFunction) {
  const validation = movementValidation.validate(req.body);
  if (validation.error) return res.status(400).json({ error: validation.error.message });
  try {
    const productId = req.params.productId;
    const type = req.body.type as MovementType;
    const quantity = Number(req.body.quantity);
    const locationId = req.body.locationId as string;
    if (!locationId || !Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({ error: 'locationId and positive integer quantity are required' });
    }
    if (!Object.values(MovementType).includes(type) || type === 'TRANSFER_IN' || type === 'TRANSFER_OUT') {
      return res.status(400).json({ error: 'Invalid movement type' });
    }
    if (['RECEIPT_IN', 'RETURN_OUT'].includes(type) && !req.body.supplierId) {
      return res.status(400).json({ error: 'supplierId is required' });
    }
    if (req.body.supplierId) {
      const supplier = await prisma.supplier.findFirst({
        where: { id: req.body.supplierId, isActive: true },
        select: { id: true },
      });
      if (!supplier) return res.status(404).json({ error: 'Active supplier not found' });
    }
    const [product, location] = await Promise.all([
      prisma.product.findFirst({
        where: { id: productId, deleted_at: null, active: true },
        select: { id: true },
      }),
      prisma.storageLocation.findFirst({
        where: { id: locationId, isActive: true },
        select: { id: true },
      }),
    ]);
    if (!product) return res.status(404).json({ error: 'Active product not found' });
    if (!location) return res.status(404).json({ error: 'Active storage location not found' });

    const result = await prisma.$transaction(async (tx) => {
      await tx.stockBalance.upsert({
        where: { productId_locationId: { productId, locationId } },
        create: { productId, locationId, quantity: 0 },
        update: {},
      });
      const locked = await tx.$queryRaw<Array<{ id: string; quantity: number }>>(Prisma.sql`
        SELECT id, quantity FROM StockBalance
        WHERE productId = ${productId} AND locationId = ${locationId}
        FOR UPDATE
      `);
      if (!locked.length) throw new Error('Stock balance not found');
      const current = locked[0].quantity;
      const finalStock = stockIn.has(type) ? current + quantity : current - quantity;
      if (finalStock < 0) {
        const error = new Error('Negative stock is not allowed') as Error & { statusCode?: number };
        error.statusCode = 409;
        throw error;
      }
      await tx.stockBalance.update({
        where: { id: locked[0].id },
        data: { quantity: finalStock },
      });
      return tx.productTransaction.create({
        data: {
          productId,
          locationId,
          supplierId: req.body.supplierId || null,
          type,
          date: req.body.date ? new Date(req.body.date) : new Date(),
          quantity,
          finalStock,
          referenceNo: req.body.referenceNo || null,
          remark: req.body.remark || null,
          postedAt: new Date(),
        },
      });
    });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
}

transactionsRouter.post('/products/:productId/movements', postMovement);
transactionsRouter.post('/products/:productId/transactions', postMovement);

transactionsRouter.post('/products/:productId/transfers', async (req: Request, res: Response, next: NextFunction) => {
  const validation = transferValidation.validate(req.body);
  if (validation.error) return res.status(400).json({ error: validation.error.message });
  try {
    const productId = req.params.productId;
    const quantity = Number(req.body.quantity);
    const fromLocationId = req.body.fromLocationId as string;
    const toLocationId = req.body.toLocationId as string;
    if (!fromLocationId || !toLocationId || fromLocationId === toLocationId ||
        !Number.isInteger(quantity) || quantity <= 0) {
      return res.status(400).json({ error: 'Valid source, destination, and quantity are required' });
    }
    const [product, locations] = await Promise.all([
      prisma.product.findFirst({
        where: { id: productId, deleted_at: null, active: true },
        select: { id: true },
      }),
      prisma.storageLocation.findMany({
        where: { id: { in: [fromLocationId, toLocationId] }, isActive: true },
        select: { id: true },
      }),
    ]);
    if (!product) return res.status(404).json({ error: 'Active product not found' });
    if (locations.length !== 2) return res.status(404).json({ error: 'Active storage locations not found' });
    const result = await prisma.$transaction(async (tx) => {
      for (const locationId of [fromLocationId, toLocationId].sort()) {
        await tx.stockBalance.upsert({
          where: { productId_locationId: { productId, locationId } },
          create: { productId, locationId, quantity: 0 },
          update: {},
        });
      }
      const locked = await tx.$queryRaw<Array<{ id: string; quantity: number; locationId: string }>>(Prisma.sql`
        SELECT id, quantity, locationId FROM StockBalance
        WHERE productId = ${productId}
          AND locationId IN (${fromLocationId}, ${toLocationId})
        ORDER BY locationId ASC
        FOR UPDATE
      `);
      const source = locked.find((row) => row.locationId === fromLocationId);
      const destination = locked.find((row) => row.locationId === toLocationId);
      if (!source || !destination) throw new Error('Stock balances not found');
      if (source.quantity - quantity < 0) {
        const error = new Error('Negative stock is not allowed') as Error & { statusCode?: number };
        error.statusCode = 409;
        throw error;
      }
      await tx.stockBalance.update({ where: { id: source.id }, data: { quantity: source.quantity - quantity } });
      await tx.stockBalance.update({ where: { id: destination.id }, data: { quantity: destination.quantity + quantity } });
      const transferGroupId = crypto.randomUUID();
      const postedAt = new Date();
      const [outMovement, inMovement] = await Promise.all([
        tx.productTransaction.create({
          data: {
            productId,
            locationId: fromLocationId,
            type: 'TRANSFER_OUT',
            date: req.body.date ? new Date(req.body.date) : postedAt,
            postedAt,
            quantity,
            finalStock: source.quantity - quantity,
            transferGroupId,
            referenceNo: req.body.referenceNo || null,
            remark: req.body.remark || null,
          },
        }),
        tx.productTransaction.create({
          data: {
            productId,
            locationId: toLocationId,
            type: 'TRANSFER_IN',
            date: req.body.date ? new Date(req.body.date) : postedAt,
            postedAt,
            quantity,
            finalStock: destination.quantity + quantity,
            transferGroupId,
            referenceNo: req.body.referenceNo || null,
            remark: req.body.remark || null,
          },
        }),
      ]);
      return { transferGroupId, outMovement, inMovement };
    });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
});

transactionsRouter.post('/:id/reverse', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const original = await prisma.productTransaction.findUnique({
      where: { id: req.params.id },
      include: { reversedBy: true },
    });
    if (!original) return res.status(404).json({ error: 'Record not found' });
    if (original.reversalOfId || original.reversedBy) {
      return res.status(409).json({ error: 'This transaction has already been reversed or is a reversal entry' });
    }
    const reverseType: Record<MovementType, MovementType> = {
      RECEIPT_IN: 'ISSUE_OUT',
      ISSUE_OUT: 'RECEIPT_IN',
      ADJUSTMENT_IN: 'ADJUSTMENT_OUT',
      ADJUSTMENT_OUT: 'ADJUSTMENT_IN',
      RETURN_IN: 'RETURN_OUT',
      RETURN_OUT: 'RETURN_IN',
      TRANSFER_OUT: 'TRANSFER_IN',
      TRANSFER_IN: 'TRANSFER_OUT',
    };

    if (original.transferGroupId &&
        (original.type === 'TRANSFER_OUT' || original.type === 'TRANSFER_IN')) {
      const legs = await prisma.productTransaction.findMany({
        where: { transferGroupId: original.transferGroupId },
        include: { reversedBy: true },
      });
      if (!legs.length || legs.some((leg) => leg.reversalOfId || leg.reversedBy)) {
        return res.status(409).json({ error: 'This transfer has already been reversed' });
      }

      const result = await prisma.$transaction(async (tx) => {
        const locationIds = Array.from(new Set(legs.map((leg) => leg.locationId))).sort();
        for (const locationId of locationIds) {
          await tx.stockBalance.upsert({
            where: { productId_locationId: { productId: original.productId, locationId } },
            create: { productId: original.productId, locationId, quantity: 0 },
            update: {},
          });
        }
        const locked = await tx.$queryRaw<Array<{ id: string; quantity: number; locationId: string }>>(Prisma.sql`
          SELECT id, quantity, locationId FROM StockBalance
          WHERE productId = ${original.productId}
            AND locationId IN (${Prisma.join(locationIds)})
          ORDER BY locationId ASC
          FOR UPDATE
        `);
        if (locked.length !== locationIds.length) throw new Error('Stock balances not found');
        const postedAt = new Date();
        const reversalGroupId = crypto.randomUUID();
        const reversals = [];
        for (const leg of legs) {
          const balance = locked.find((row) => row.locationId === leg.locationId);
          if (!balance) throw new Error('Stock balance not found');
          const type = reverseType[leg.type];
          const finalStock = stockIn.has(type)
            ? balance.quantity + leg.quantity
            : balance.quantity - leg.quantity;
          if (finalStock < 0) {
            const error = new Error('Negative stock is not allowed') as Error & { statusCode?: number };
            error.statusCode = 409;
            throw error;
          }
          await tx.stockBalance.update({ where: { id: balance.id }, data: { quantity: finalStock } });
          reversals.push(await tx.productTransaction.create({
            data: {
              productId: leg.productId,
              locationId: leg.locationId,
              type,
              date: postedAt,
              postedAt,
              quantity: leg.quantity,
              finalStock,
              referenceNo: leg.referenceNo,
              transferGroupId: reversalGroupId,
              reversalOfId: leg.id,
              remark: req.body.remark || 'Transfer reversal',
            },
          }));
        }
        return reversals;
      });
      return res.status(201).json({ data: result });
    }

    const result = await prisma.$transaction(async (tx) => {
      await tx.stockBalance.upsert({
        where: { productId_locationId: { productId: original.productId, locationId: original.locationId } },
        create: { productId: original.productId, locationId: original.locationId, quantity: 0 },
        update: {},
      });
      const locked = await tx.$queryRaw<Array<{ id: string; quantity: number }>>(Prisma.sql`
        SELECT id, quantity FROM StockBalance
        WHERE productId = ${original.productId} AND locationId = ${original.locationId}
        FOR UPDATE
      `);
      const type = reverseType[original.type];
      const finalStock = stockIn.has(type)
        ? locked[0].quantity + original.quantity
        : locked[0].quantity - original.quantity;
      if (finalStock < 0) {
        const error = new Error('Negative stock is not allowed') as Error & { statusCode?: number };
        error.statusCode = 409;
        throw error;
      }
      await tx.stockBalance.update({ where: { id: locked[0].id }, data: { quantity: finalStock } });
      return tx.productTransaction.create({
        data: {
          productId: original.productId,
          locationId: original.locationId,
          supplierId: original.supplierId,
          type,
          date: new Date(),
          postedAt: new Date(),
          quantity: original.quantity,
          finalStock,
          referenceNo: original.referenceNo,
          reversalOfId: original.id,
          remark: req.body.remark || 'Reversal',
        },
      });
    });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
});
