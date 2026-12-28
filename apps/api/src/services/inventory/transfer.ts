import { randomUUID } from 'crypto';
import prisma from '../../utils/prisma';
import { AppError } from '../../utils/app-error';
import type { TransferInput } from '../../validation/inventory.validation';
import {
  calculateFinalStock,
  ensureStockBalance,
  findLockedBalance,
  lockStockBalances,
} from './stock';

export type TransferStockData = TransferInput & { productId: string };

// Moves stock from one storage location to another.
// One transfer creates TWO history rows with the same transferGroupId:
//   - TRANSFER_OUT at the source location (stock decreases)
//   - TRANSFER_IN  at the destination location (stock increases)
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

  // Step 1: product and both locations must exist and be active.
  const [product, activeLocations] = await Promise.all([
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
  if (activeLocations.length !== 2) throw new AppError(404, 'Active storage locations not found');

  // Step 2: apply the transfer inside one database transaction.
  return prisma.$transaction(async (tx) => {
    // Prepare and lock both stock rows.
    await ensureStockBalance(tx, productId, fromLocationId);
    await ensureStockBalance(tx, productId, toLocationId);
    const lockedBalances = await lockStockBalances(tx, productId, [fromLocationId, toLocationId]);

    // Calculate the new stock for source (minus) and destination (plus).
    const source = findLockedBalance(lockedBalances, fromLocationId);
    const destination = findLockedBalance(lockedBalances, toLocationId);
    const sourceFinalStock = calculateFinalStock(source.quantity, 'TRANSFER_OUT', quantity);
    const destinationFinalStock = calculateFinalStock(
      destination.quantity,
      'TRANSFER_IN',
      quantity,
    );

    // Save both stock balances.
    await tx.stockBalance.update({
      where: { id: source.id },
      data: { quantity: sourceFinalStock },
    });
    await tx.stockBalance.update({
      where: { id: destination.id },
      data: { quantity: destinationFinalStock },
    });

    // Save the two linked history rows.
    const transferGroupId = randomUUID();
    const postedAt = new Date();
    const movementDate = data.date ?? postedAt;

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
