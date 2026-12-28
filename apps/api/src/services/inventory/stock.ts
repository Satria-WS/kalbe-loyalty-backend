import { MovementType, Prisma } from '@prisma/client';
import { AppError } from '../../utils/app-error';

// Stock is stored per (product, storage location) pair in the StockBalance table.
// Every helper in this file receives `tx`, so it must be called inside prisma.$transaction().

export type TransactionClient = Prisma.TransactionClient;

export interface LockedStockBalance {
  id: string;
  locationId: string;
  quantity: number;
}

// Movement types that ADD stock. Every other movement type SUBTRACTS stock.
const STOCK_IN_TYPES: ReadonlySet<MovementType> = new Set([
  'RECEIPT_IN',
  'ADJUSTMENT_IN',
  'RETURN_IN',
  'TRANSFER_IN',
]);

// Makes sure a StockBalance row exists (quantity 0) before we lock and update it.
export async function ensureStockBalance(
  tx: TransactionClient,
  productId: string,
  locationId: string,
) {
  await tx.stockBalance.upsert({
    where: { productId_locationId: { productId, locationId } },
    create: { productId, locationId, quantity: 0 },
    update: {},
  });
}

// Reads the stock rows and locks them until the transaction ends (SELECT ... FOR UPDATE).
// Why lock? Without it, two requests at the same time could both read "10", both subtract 3,
// and both write "7" (wrong: should be 4).
// Why sort? So two concurrent requests always lock rows in the same order and cannot deadlock.
export async function lockStockBalances(
  tx: TransactionClient,
  productId: string,
  locationIds: string[],
): Promise<LockedStockBalance[]> {
  const sortedLocationIds = [...locationIds].sort();
  return tx.$queryRaw<LockedStockBalance[]>(Prisma.sql`
    SELECT id, quantity, locationId FROM StockBalance
    WHERE productId = ${productId}
      AND locationId IN (${Prisma.join(sortedLocationIds)})
    ORDER BY locationId ASC
    FOR UPDATE
  `);
}

// Picks one location's balance from the already-locked rows.
export function findLockedBalance(
  lockedBalances: LockedStockBalance[],
  locationId: string,
): LockedStockBalance {
  const balance = lockedBalances.find((row) => row.locationId === locationId);
  if (!balance) throw new Error('Stock balance not found');
  return balance;
}

// Examples:
//   calculateFinalStock(10, 'RECEIPT_IN', 3)  -> 13  (stock added)
//   calculateFinalStock(10, 'ISSUE_OUT', 4)   -> 6   (stock removed)
//   calculateFinalStock(2,  'ISSUE_OUT', 5)   -> throws 409 (stock cannot be negative)
export function calculateFinalStock(
  currentStock: number,
  type: MovementType,
  quantity: number,
): number {
  const finalStock = STOCK_IN_TYPES.has(type) ? currentStock + quantity : currentStock - quantity;
  if (finalStock < 0) {
    throw new AppError(409, 'Negative stock is not allowed');
  }
  return finalStock;
}
