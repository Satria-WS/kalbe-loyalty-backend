import { Prisma } from '@prisma/client';
import prisma from '../utils/prisma';
import { ReferenceKind } from '../validation/reference.validation';

// The reference tables (suppliers, tiers, categories, packings, storage locations)
// all support the same actions. A `switch` keeps each case easy to read.

export function listReferenceItems(kind: ReferenceKind) {
  const orderBy = { name: 'asc' as const };
  switch (kind) {
    case 'supplier':
      return prisma.supplier.findMany({ orderBy });
    case 'tier':
      return prisma.tier.findMany({ orderBy });
    case 'category':
      return prisma.category.findMany({ orderBy });
    case 'packing':
      return prisma.packing.findMany({ orderBy });
    case 'storageLocation':
      return prisma.storageLocation.findMany({ orderBy });
  }
}

export function createReferenceItem(kind: ReferenceKind, data: Record<string, unknown>) {
  switch (kind) {
    case 'supplier':
      return prisma.supplier.create({ data: data as Prisma.SupplierCreateInput });
    case 'tier':
      return prisma.tier.create({ data: data as Prisma.TierCreateInput });
    case 'category':
      return prisma.category.create({ data: data as Prisma.CategoryCreateInput });
    case 'packing':
      return prisma.packing.create({ data: data as Prisma.PackingCreateInput });
    case 'storageLocation':
      return prisma.storageLocation.create({ data: data as Prisma.StorageLocationCreateInput });
  }
}

export function updateReferenceItem(
  kind: ReferenceKind,
  id: string,
  data: Record<string, unknown>,
) {
  switch (kind) {
    case 'supplier':
      return prisma.supplier.update({ where: { id }, data: data as Prisma.SupplierUpdateInput });
    case 'tier':
      return prisma.tier.update({ where: { id }, data: data as Prisma.TierUpdateInput });
    case 'category':
      return prisma.category.update({ where: { id }, data: data as Prisma.CategoryUpdateInput });
    case 'packing':
      return prisma.packing.update({ where: { id }, data: data as Prisma.PackingUpdateInput });
    case 'storageLocation':
      return prisma.storageLocation.update({
        where: { id },
        data: data as Prisma.StorageLocationUpdateInput,
      });
  }
}

export function setReferenceActive(kind: ReferenceKind, id: string, isActive: boolean) {
  return updateReferenceItem(kind, id, { isActive });
}
