-- Backfill current stock balances from the latest ledger snapshot for each product/location.
INSERT INTO StockBalance (id, productId, locationId, quantity, updatedAt)
SELECT UUID(), latest.productId, latest.locationId, latest.finalStock, CURRENT_TIMESTAMP(3)
FROM (
    SELECT productId, locationId, finalStock, postedAt,
           ROW_NUMBER() OVER (
               PARTITION BY productId, locationId
               ORDER BY postedAt DESC, createdAt DESC, id DESC
           ) AS rn
    FROM ProductTransaction
) latest
LEFT JOIN StockBalance balance
  ON balance.productId = latest.productId
 AND balance.locationId = latest.locationId
WHERE latest.rn = 1
  AND balance.id IS NULL;
