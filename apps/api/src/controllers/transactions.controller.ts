import { MovementType, Prisma } from '@prisma/client';
import { Request, Response, Router } from 'express';
import prisma from '../utils/prisma';
import { isAuthenticated } from '../middlewares/isAuthenticated.middleware';
import { movementValidation, transferValidation } from '../validation/inventory.validation';
import { asyncHandler } from '../utils/async-handler';
import { parsePagination } from '../utils/pagination';
import { validate } from '../utils/validate';
import { postMovement, transferStock, reverseTransaction } from '../services/inventory.service';

export const transactionsRouter = Router();
transactionsRouter.use(isAuthenticated);

interface MovementBody {
  type: MovementType;
  quantity: number;
  locationId: string;
  supplierId?: string | null;
  date?: string | Date;
  referenceNo?: string | null;
  remark?: string | null;
}

interface TransferBody {
  quantity: number;
  fromLocationId: string;
  toLocationId: string;
  date?: string | Date;
  referenceNo?: string | null;
  remark?: string | null;
}

// Turns query string filters into a Prisma filter object.
function buildTransactionFilters(
  query: Record<string, unknown>,
): Prisma.ProductTransactionWhereInput {
  return {
    ...(typeof query.productId === 'string' ? { productId: query.productId } : {}),
    ...(typeof query.locationId === 'string' ? { locationId: query.locationId } : {}),
    ...(typeof query.type === 'string' ? { type: query.type as MovementType } : {}),
    ...(typeof query.supplierId === 'string' ? { supplierId: query.supplierId } : {}),
    ...(typeof query.referenceNo === 'string'
      ? { referenceNo: { contains: query.referenceNo } }
      : {}),
  };
}

// GET /api/transactions -> paginated transaction list with optional filters.
transactionsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { page, pageSize, skip } = parsePagination(req.query);
    const where = buildTransactionFilters(req.query);

    const [data, total] = await Promise.all([
      prisma.productTransaction.findMany({
        where,
        include: { product: true, location: true, supplier: true },
        orderBy: { postedAt: 'desc' },
        skip,
        take: pageSize,
      }),
      prisma.productTransaction.count({ where }),
    ]);

    res.json({ data, pagination: { page, pageSize, total } });
  }),
);

// GET /api/transactions/products/:productId -> full movement history of one product.
transactionsRouter.get(
  '/products/:productId',
  asyncHandler(async (req, res) => {
    const data = await prisma.productTransaction.findMany({
      where: { productId: req.params.productId },
      include: { location: true, supplier: true },
      orderBy: { postedAt: 'desc' },
    });
    res.json({ data });
  }),
);

// POST /api/transactions/products/:productId/movements
// POST /api/transactions/products/:productId/transactions  (same handler, older alias)
async function handlePostMovement(req: Request, res: Response) {
  const body = validate<MovementBody>(movementValidation, req.body);
  const result = await postMovement({ ...body, productId: req.params.productId });
  res.status(201).json({ data: result });
}

transactionsRouter.post('/products/:productId/movements', asyncHandler(handlePostMovement));
transactionsRouter.post('/products/:productId/transactions', asyncHandler(handlePostMovement));

// POST /api/transactions/products/:productId/transfers
transactionsRouter.post(
  '/products/:productId/transfers',
  asyncHandler(async (req, res) => {
    const body = validate<TransferBody>(transferValidation, req.body);
    const result = await transferStock({ ...body, productId: req.params.productId });
    res.status(201).json({ data: result });
  }),
);

// POST /api/transactions/:id/reverse
transactionsRouter.post(
  '/:id/reverse',
  asyncHandler(async (req, res) => {
    const remark = typeof req.body?.remark === 'string' ? req.body.remark : undefined;
    const result = await reverseTransaction(req.params.id, remark);
    res.status(201).json({ data: result });
  }),
);
