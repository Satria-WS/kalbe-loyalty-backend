-- Guard uniqueness-sensitive migrations before adding constraints.
SET @duplicate_sku := (SELECT COUNT(*) FROM (SELECT sku FROM Product GROUP BY sku HAVING COUNT(*) > 1) AS duplicate_skus);
SET @duplicate_role_name := (SELECT COUNT(*) FROM (SELECT name FROM Role GROUP BY name HAVING COUNT(*) > 1) AS duplicate_role_names);
SET @sku_sql := IF(@duplicate_sku > 0, 'SIGNAL SQLSTATE ''45000'' SET MESSAGE_TEXT = ''Duplicate Product.sku values prevent migration''', 'SELECT 1');
SET @role_sql := IF(@duplicate_role_name > 0, 'SIGNAL SQLSTATE ''45000'' SET MESSAGE_TEXT = ''Duplicate Role.name values prevent migration''', 'SELECT 1');
PREPARE sku_guard FROM @sku_sql;
EXECUTE sku_guard;
DEALLOCATE PREPARE sku_guard;
PREPARE role_guard FROM @role_sql;
EXECUTE role_guard;
DEALLOCATE PREPARE role_guard;

ALTER TABLE User ADD COLUMN tokenVersion INTEGER NOT NULL DEFAULT 0;

ALTER TABLE Role MODIFY name VARCHAR(191) NOT NULL;
CREATE UNIQUE INDEX Role_name_key ON Role(name);

ALTER TABLE Company ADD COLUMN isActive BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE Tier ADD COLUMN isActive BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE Category ADD COLUMN isActive BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE Packing ADD COLUMN isActive BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE Supplier ADD COLUMN isActive BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE Product MODIFY sku VARCHAR(191) NOT NULL;
CREATE UNIQUE INDEX Product_sku_key ON Product(sku);
ALTER TABLE Product MODIFY active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE Product MODIFY categoryId VARCHAR(191) NOT NULL;

CREATE TABLE StorageLocation (
    id VARCHAR(191) NOT NULL,
    code VARCHAR(191) NOT NULL,
    name VARCHAR(191) NOT NULL,
    description VARCHAR(191) NULL,
    isActive BOOLEAN NOT NULL DEFAULT true,
    createdAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    updatedAt DATETIME(3) NOT NULL,
    createdBy VARCHAR(191) NULL,
    updatedBy VARCHAR(191) NULL,
    UNIQUE INDEX StorageLocation_code_key(code),
    PRIMARY KEY (id)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE StockBalance (
    id VARCHAR(191) NOT NULL,
    productId VARCHAR(191) NOT NULL,
    locationId VARCHAR(191) NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0,
    updatedAt DATETIME(3) NOT NULL,
    UNIQUE INDEX StockBalance_productId_locationId_key(productId, locationId),
    PRIMARY KEY (id),
    CONSTRAINT StockBalance_productId_fkey FOREIGN KEY (productId) REFERENCES Product(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT StockBalance_locationId_fkey FOREIGN KEY (locationId) REFERENCES StorageLocation(id) ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT INTO StorageLocation (id, code, name, isActive, createdAt, updatedAt)
SELECT UUID(), 'MAIN-WH', 'Main Warehouse', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3)
WHERE NOT EXISTS (SELECT 1 FROM StorageLocation WHERE code = 'MAIN-WH');

SET @main_location_id := (SELECT id FROM StorageLocation WHERE code = 'MAIN-WH' LIMIT 1);

ALTER TABLE ProductTransaction
    ADD COLUMN locationId VARCHAR(191) NULL,
    ADD COLUMN supplierId VARCHAR(191) NULL,
    ADD COLUMN type ENUM('RECEIPT_IN','ISSUE_OUT','ADJUSTMENT_IN','ADJUSTMENT_OUT','RETURN_IN','RETURN_OUT','TRANSFER_OUT','TRANSFER_IN') NULL,
    ADD COLUMN postedAt DATETIME(3) NULL,
    ADD COLUMN referenceNo VARCHAR(191) NULL,
    ADD COLUMN transferGroupId VARCHAR(191) NULL,
    ADD COLUMN reversalOfId VARCHAR(191) NULL;

UPDATE ProductTransaction
SET locationId = @main_location_id,
    type = IF(quantity >= 0, 'ADJUSTMENT_IN', 'ADJUSTMENT_OUT'),
    postedAt = createdAt,
    quantity = ABS(quantity),
    reversalOfId = reversalOfId;

ALTER TABLE ProductTransaction
    MODIFY locationId VARCHAR(191) NOT NULL,
    MODIFY supplierId VARCHAR(191) NULL,
    MODIFY type ENUM('RECEIPT_IN','ISSUE_OUT','ADJUSTMENT_IN','ADJUSTMENT_OUT','RETURN_IN','RETURN_OUT','TRANSFER_OUT','TRANSFER_IN') NOT NULL,
    MODIFY postedAt DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    MODIFY quantity INTEGER NOT NULL,
    MODIFY reversalOfId VARCHAR(191) NULL;

CREATE UNIQUE INDEX ProductTransaction_reversalOfId_key ON ProductTransaction(reversalOfId);
CREATE INDEX ProductTransaction_productId_locationId_postedAt_idx ON ProductTransaction(productId, locationId, postedAt);
CREATE INDEX ProductTransaction_transferGroupId_idx ON ProductTransaction(transferGroupId);

ALTER TABLE ProductTransaction
    ADD CONSTRAINT ProductTransaction_locationId_fkey FOREIGN KEY (locationId) REFERENCES StorageLocation(id) ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT ProductTransaction_supplierId_fkey FOREIGN KEY (supplierId) REFERENCES Supplier(id) ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT ProductTransaction_reversalOfId_fkey FOREIGN KEY (reversalOfId) REFERENCES ProductTransaction(id) ON DELETE RESTRICT ON UPDATE CASCADE;
