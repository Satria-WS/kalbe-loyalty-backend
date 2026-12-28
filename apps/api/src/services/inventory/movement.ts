import { MovementType } from '@prisma/client';
import prisma from '../../utils/prisma';
import { AppError } from '../../utils/app-error';
import type { MovementInput } from '../../validation/inventory.validation';
import {
  calculateFinalStock,
  ensureStockBalance,
  findLockedBalance,
  lockStockBalances,
} from './stock';

export type PostMovementData = MovementInput & { productId: string };

// Rejects movement types that this endpoint does not handle.
function checkMovementType(type: MovementType) {
  const isKnownType = Object.values(MovementType).includes(type);
  const isTransferType = type === 'TRANSFER_IN' || type === 'TRANSFER_OUT';

  if (!isKnownType || isTransferType) {
    throw new AppError(400, 'Invalid movement type');
  }
}

// Posts one stock movement (receipt, issue, adjustment, or return):
//   step 1: check the request rules
//   step 2: check the product, location, and supplier are active
//   step 3: update the stock balance AND save the history row in one transaction
export async function postMovement(data: PostMovementData) {
  const { productId, quantity, locationId, supplierId } = data;
  // The schema only checks that `type` is a non-empty string; checkMovementType validates the value.
  const type = data.type as MovementType;

  // Step 1: request rules.
  checkMovementType(type);
  const requiresSupplier = type === 'RECEIPT_IN' || type === 'RETURN_OUT';
  if (requiresSupplier && !supplierId) {
    throw new AppError(400, 'supplierId is required');
  }

  // Step 2: referenced records must exist and be active.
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

  // Step 3: a database transaction = all writes succeed together or none happen at all.
  return prisma.$transaction(async (tx) => {
    // Lock the current stock row for this product + location.
    await ensureStockBalance(tx, productId, locationId);
    const lockedBalances = await lockStockBalances(tx, productId, [locationId]);
    const balance = findLockedBalance(lockedBalances, locationId);

    // Calculate and save the new stock quantity.
    const finalStock = calculateFinalStock(balance.quantity, type, quantity);
    await tx.stockBalance.update({
      where: { id: balance.id },
      data: { quantity: finalStock },
    });

    // Save the history row (ProductTransaction) with the resulting stock.
    return tx.productTransaction.create({
      data: {
        productId,
        locationId,
        supplierId: supplierId || null,
        type,
        date: data.date ?? new Date(),
        quantity,
        finalStock,
        referenceNo: data.referenceNo || null,
        remark: data.remark || null,
        postedAt: new Date(),
      },
    });
  });
}
