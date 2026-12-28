import { MovementType, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import prisma from '../../utils/prisma';
import { AppError } from '../../utils/app-error';
import {
  calculateFinalStock,
  ensureStockBalance,
  findLockedBalance,
  lockStockBalances,
} from './stock';

// The opposite movement type used when a transaction is reversed.
// Example: a RECEIPT_IN added stock, so reversing it must remove stock -> ISSUE_OUT.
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

type OriginalTransaction = Prisma.ProductTransactionGetPayload<{ include: { reversedBy: true } }>;

// Reverses a transaction by creating a NEW opposite transaction and adjusting stock.
// - A normal transaction is reversed on its own.
// - A transfer is reversed as a pair (both TRANSFER_OUT and TRANSFER_IN), so stock stays balanced.
// - A transaction can only be reversed once.
export async function reverseTransaction(transactionId: string, remark?: string) {
  // Step 1: find the original transaction.
  const original = await prisma.productTransaction.findUnique({
    where: { id: transactionId },
    include: { reversedBy: true },
  });
  if (!original) throw new AppError(404, 'Record not found');

  // `reversalOfId` means this row is already a reversal entry.
  // `reversedBy` means another row already points to this row as its original.
  if (original.reversalOfId || original.reversedBy) {
    throw new AppError(409, 'This transaction has already been reversed or is a reversal entry');
  }

  // Step 2: transfers are reversed together, everything else is reversed alone.
  const isTransferType = original.type === 'TRANSFER_OUT' || original.type === 'TRANSFER_IN';
  if (original.transferGroupId && isTransferType) {
    return reverseTransferPair(original.transferGroupId, original.productId, remark);
  }
  return reverseSingleTransaction(original, remark);
}

// Reverses both legs of one transfer (find them by their shared transferGroupId).
async function reverseTransferPair(transferGroupId: string, productId: string, remark?: string) {
  // Step 1: load both legs and make sure neither has been reversed yet.
  const legs = await prisma.productTransaction.findMany({
    where: { transferGroupId },
    include: { reversedBy: true },
  });
  const alreadyReversed = legs.some((leg) => leg.reversalOfId || leg.reversedBy);
  if (!legs.length || alreadyReversed) {
    throw new AppError(409, 'This transfer has already been reversed');
  }

  // Step 2: reverse each leg inside one database transaction.
  return prisma.$transaction(async (tx) => {
    // Prepare and lock the stock rows for every location used by the transfer.
    const locationIds = Array.from(new Set(legs.map((leg) => leg.locationId))).sort();
    for (const locationId of locationIds) {
      await ensureStockBalance(tx, productId, locationId);
    }
    const lockedBalances = await lockStockBalances(tx, productId, locationIds);
    if (lockedBalances.length !== locationIds.length) throw new Error('Stock balances not found');

    const postedAt = new Date();
    const reversalGroupId = randomUUID(); // links the two reversal rows together
    const reversals = [];

    for (const leg of legs) {
      // Update the stock balance for this leg's location.
      const balance = findLockedBalance(lockedBalances, leg.locationId);
      const type = REVERSE_TYPE[leg.type];
      const finalStock = calculateFinalStock(balance.quantity, type, leg.quantity);

      await tx.stockBalance.update({
        where: { id: balance.id },
        data: { quantity: finalStock },
      });

      // Save the reversal history row.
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
    // Lock the stock row for the original product + location.
    await ensureStockBalance(tx, original.productId, original.locationId);
    const lockedBalances = await lockStockBalances(tx, original.productId, [original.locationId]);
    const balance = findLockedBalance(lockedBalances, original.locationId);

    // Calculate and save the new stock quantity.
    const type = REVERSE_TYPE[original.type];
    const finalStock = calculateFinalStock(balance.quantity, type, original.quantity);

    await tx.stockBalance.update({
      where: { id: balance.id },
      data: { quantity: finalStock },
    });

    // Save the reversal history row.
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
