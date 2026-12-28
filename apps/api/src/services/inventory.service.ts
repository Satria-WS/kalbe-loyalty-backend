import { MovementType, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import prisma from '../utils/prisma';
import { AppError } from '../utils/app-error';

// Movement types that increase stock. Every other movement type decreases stock.
const STOCK_IN_TYPES = new Set<MovementType>([
  'RECEIPT_IN',
  'ADJUSTMENT_IN',
  'RETURN_IN',
  'TRANSFER_IN',
]);

// Which movement type is used when a transaction is reversed.
const REVERSE_TYPE: Record<MovementType, MovementType> = {
  RECEIPT_IN: 'ISSUE_OUT',
  ISSUE_OUT: 'RECEIPT_IN',
  ADJUSTMENT_IN: 'ADJUSTMENT_OUT',
  ADJUSTMENT_OUT: 'ADJUSTMENT_IN',
  RETURN_IN: 'RETURN_OUT',
  RETURN_OUT: 'RETURN_IN',
  TRANSFER_OUT: 'TRANSFER_IN',
  TRANSFER_IN: 'TRANSFER_OUT',
};

type TransactionClient = Prisma.TransactionClient;

interface StockBalanceRow {
  id: string;
  quantity: number;
  locationId: string;
}

type OriginalTransaction = Prisma.ProductTransactionGetPayload<{ include: { reversedBy: true } }>;

export interface PostMovementData {
  productId: string;
  type: MovementType;
  quantity: number;
  locationId: string;
  supplierId?: string | null;
  date?: string | Date | null;
  referenceNo?: string | null;
  remark?: string | null;
}

export interface TransferStockData {
  productId: string;
  fromLocationId: string;
  toLocationId: string;
  quantity: number;
  date?: string | Date | null;
  referenceNo?: string | null;
  remark?: string | null;
}

// ---------------------------------------------------------------------------
// Shared stock helpers
// ---------------------------------------------------------------------------

// Creates an empty stock balance row if it does not exist yet.
async function ensureStockBalance(tx: TransactionClient, productId: string, locationId: string) {
  await tx.stockBalance.upsert({
    where: { productId_locationId: { productId, locationId } },
    create: { productId, locationId, quantity: 0 },
    update: {},
  });
}

// Reads stock rows and locks them until the transaction finishes (SELECT ... FOR UPDATE).
// Rows are always locked in sorted location order so two requests cannot deadlock each other.
async function lockStockBalances(
  tx: TransactionClient,
  productId: string,
  locationIds: string[],
): Promise<StockBalanceRow[]> {
  const sortedLocationIds = [...locationIds].sort();
  return tx.$queryRaw<StockBalanceRow[]>(Prisma.sql`
    SELECT id, quantity, locationId FROM StockBalance
    WHERE productId = ${productId}
      AND locationId IN (${Prisma.join(sortedLocationIds)})
    ORDER BY locationId ASC
    FOR UPDATE
  `);
}

// Calculates the stock after a movement and rejects results below zero.
function calculateFinalStock(currentStock: number, type: MovementType, quantity: number): number {
  const finalStock = STOCK_IN_TYPES.has(type) ? currentStock + quantity : currentStock - quantity;
  if (finalStock < 0) {
    throw new AppError(409, 'Negative stock is not allowed');
  }
  return finalStock;
}

// ---------------------------------------------------------------------------
// Post a single stock movement (receipt, issue, adjustment, return)
// ---------------------------------------------------------------------------

export async function postMovement(data: PostMovementData) {
  const { productId, type, quantity, locationId, supplierId } = data;

  // 1. Check that this endpoint is allowed for the given movement type.
  if (
    !Object.values(MovementType).includes(type) ||
    type === 'TRANSFER_IN' ||
    type === 'TRANSFER_OUT'
  ) {
    throw new AppError(400, 'Invalid movement type');
  }
  if (['RECEIPT_IN', 'RETURN_OUT'].includes(type) && !supplierId) {
    throw new AppError(400, 'supplierId is required');
  }

  // 2. Check referenced records exist and are active.
  if (supplierId) {
    const supplier = await prisma.supplier.findFirst({
      where: { id: supplierId, isActive: true },
      select: { id: true },
    });
    if (!supplier) throw new AppError(404, 'Active supplier not found');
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
  if (!product) throw new AppError(404, 'Active product not found');
  if (!location) throw new AppError(404, 'Active storage location not found');

  // 3. Update the stock balance and write the transaction in one database transaction.
  return prisma.$transaction(async (tx) => {
    await ensureStockBalance(tx, productId, locationId);
    const [lockedBalance] = await lockStockBalances(tx, productId, [locationId]);
    if (!lockedBalance) throw new Error('Stock balance not found');

    const finalStock = calculateFinalStock(lockedBalance.quantity, type, quantity);
    await tx.stockBalance.update({
      where: { id: lockedBalance.id },
      data: { quantity: finalStock },
    });

    return tx.productTransaction.create({
      data: {
        productId,
        locationId,
        supplierId: supplierId || null,
        type,
        date: data.date ? new Date(data.date) : new Date(),
        quantity,
        finalStock,
        referenceNo: data.referenceNo || null,
        remark: data.remark || null,
        postedAt: new Date(),
      },
    });
  });
}

// ---------------------------------------------------------------------------
// Transfer stock between two locations
// ---------------------------------------------------------------------------

export async function transferStock(data: TransferStockData) {
  const { productId, fromLocationId, toLocationId, quantity } = data;

  if (
    !fromLocationId ||
    !toLocationId ||
    fromLocationId === toLocationId ||
    !Number.isInteger(quantity) ||
    quantity <= 0
  ) {
    throw new AppError(400, 'Valid source, destination, and quantity are required');
  }

  // 1. Check product and both locations are active.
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
  if (!product) throw new AppError(404, 'Active product not found');
  if (locations.length !== 2) throw new AppError(404, 'Active storage locations not found');

  // 2. Take stock from the source location and add it to the destination location.
  return prisma.$transaction(async (tx) => {
    for (const locationId of [fromLocationId, toLocationId]) {
      await ensureStockBalance(tx, productId, locationId);
    }

    const lockedBalances = await lockStockBalances(tx, productId, [fromLocationId, toLocationId]);
    const source = lockedBalances.find((row) => row.locationId === fromLocationId);
    const destination = lockedBalances.find((row) => row.locationId === toLocationId);
    if (!source || !destination) throw new Error('Stock balances not found');

    const sourceFinalStock = calculateFinalStock(source.quantity, 'TRANSFER_OUT', quantity);
    const destinationFinalStock = calculateFinalStock(
      destination.quantity,
      'TRANSFER_IN',
      quantity,
    );

    await tx.stockBalance.update({
      where: { id: source.id },
      data: { quantity: sourceFinalStock },
    });
    await tx.stockBalance.update({
      where: { id: destination.id },
      data: { quantity: destinationFinalStock },
    });

    // A transfer creates two linked transactions sharing the same transferGroupId.
    const transferGroupId = randomUUID();
    const postedAt = new Date();
    const movementDate = data.date ? new Date(data.date) : postedAt;

    const [outMovement, inMovement] = await Promise.all([
      tx.productTransaction.create({
        data: {
          productId,
          locationId: fromLocationId,
          type: 'TRANSFER_OUT',
          date: movementDate,
          postedAt,
          quantity,
          finalStock: sourceFinalStock,
          transferGroupId,
          referenceNo: data.referenceNo || null,
          remark: data.remark || null,
        },
      }),
      tx.productTransaction.create({
        data: {
          productId,
          locationId: toLocationId,
          type: 'TRANSFER_IN',
          date: movementDate,
          postedAt,
          quantity,
          finalStock: destinationFinalStock,
          transferGroupId,
          referenceNo: data.referenceNo || null,
          remark: data.remark || null,
        },
      }),
    ]);

    return { transferGroupId, outMovement, inMovement };
  });
}

// ---------------------------------------------------------------------------
// Reverse a transaction (or both legs of a transfer)
// ---------------------------------------------------------------------------

export async function reverseTransaction(transactionId: string, remark?: string) {
  // 1. Find the original transaction.
  const original = await prisma.productTransaction.findUnique({
    where: { id: transactionId },
    include: { reversedBy: true },
  });
  if (!original) throw new AppError(404, 'Record not found');
  if (original.reversalOfId || original.reversedBy) {
    throw new AppError(409, 'This transaction has already been reversed or is a reversal entry');
  }

  // 2. Reverse either both legs of a transfer, or a single transaction.
  const isTransfer =
    original.transferGroupId &&
    (original.type === 'TRANSFER_OUT' || original.type === 'TRANSFER_IN');

  if (isTransfer && original.transferGroupId) {
    return reverseTransfer(original.transferGroupId, original.productId, remark);
  }
  return reverseSingleTransaction(original, remark);
}

// Reverses both the TRANSFER_OUT and TRANSFER_IN legs together.
async function reverseTransfer(transferGroupId: string, productId: string, remark?: string) {
  const legs = await prisma.productTransaction.findMany({
    where: { transferGroupId },
    include: { reversedBy: true },
  });
  if (!legs.length || legs.some((leg) => leg.reversalOfId || leg.reversedBy)) {
    throw new AppError(409, 'This transfer has already been reversed');
  }

  return prisma.$transaction(async (tx) => {
    const locationIds = Array.from(new Set(legs.map((leg) => leg.locationId))).sort();
    for (const locationId of locationIds) {
      await ensureStockBalance(tx, productId, locationId);
    }

    const lockedBalances = await lockStockBalances(tx, productId, locationIds);
    if (lockedBalances.length !== locationIds.length) throw new Error('Stock balances not found');

    const postedAt = new Date();
    const reversalGroupId = randomUUID();
    const reversals = [];

    for (const leg of legs) {
      const balance = lockedBalances.find((row) => row.locationId === leg.locationId);
      if (!balance) throw new Error('Stock balance not found');

      const type = REVERSE_TYPE[leg.type];
      const finalStock = calculateFinalStock(balance.quantity, type, leg.quantity);

      await tx.stockBalance.update({
        where: { id: balance.id },
        data: { quantity: finalStock },
      });

      const reversal = await tx.productTransaction.create({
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
          remark: remark || 'Transfer reversal',
        },
      });
      reversals.push(reversal);
    }

    return reversals;
  });
}

// Reverses one normal transaction by posting the opposite movement type.
async function reverseSingleTransaction(original: OriginalTransaction, remark?: string) {
  return prisma.$transaction(async (tx) => {
    await ensureStockBalance(tx, original.productId, original.locationId);
    const [lockedBalance] = await lockStockBalances(tx, original.productId, [original.locationId]);
    if (!lockedBalance) throw new Error('Stock balance not found');

    const type = REVERSE_TYPE[original.type];
    const finalStock = calculateFinalStock(lockedBalance.quantity, type, original.quantity);

    await tx.stockBalance.update({
      where: { id: lockedBalance.id },
      data: { quantity: finalStock },
    });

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
        remark: remark || 'Reversal',
      },
    });
  });
}
