// Inventory business logic is split into small files by topic:
//   stock.ts    - stock helpers (ensure, lock, calculate final stock)
//   movement.ts - post one stock movement
//   transfer.ts - move stock between locations
//   reversal.ts - reverse a transaction/transfer
export { postMovement } from './movement';
export type { PostMovementData } from './movement';
export { transferStock } from './transfer';
export type { TransferStockData } from './transfer';
export { reverseTransaction } from './reversal';
