import { Router } from 'express';
import prisma from '../utils/prisma';
import { isAuthenticated } from '../middlewares/isAuthenticated.middleware';
import { asyncHandler } from '../utils/async-handler';

export const dashboardRouter = Router();
dashboardRouter.use(isAuthenticated);

// Collects all numbers shown on the dashboard home page.
async function getDashboardSummary() {
  const [activeProducts, recentMovements, stockTotals] = await Promise.all([
    // 1. Total number of products that are active and not deleted.
    prisma.product.count({ where: { active: true, deleted_at: null } }),

    // 2. The 10 most recent stock movements.
    prisma.productTransaction.findMany({
      include: { product: true, location: true, supplier: true },
      orderBy: { postedAt: 'desc' },
      take: 10,
    }),

    // 3. Total stock quantity grouped by storage location.
    prisma.stockBalance.groupBy({
      by: ['locationId'],
      _sum: { quantity: true },
    }),
  ]);

  const locationIds = stockTotals.map((total) => total.locationId);
  const locations = await prisma.storageLocation.findMany({
    where: { id: { in: locationIds } },
  });

  return {
    activeProducts,
    zeroStockLocations: stockTotals.filter((total) => (total._sum.quantity || 0) === 0).length,
    stockByLocation: stockTotals.map((total) => ({
      locationId: total.locationId,
      location: locations.find((location) => location.id === total.locationId),
      quantity: total._sum.quantity || 0,
    })),
    recentMovements,
  };
}

dashboardRouter.get(
  '/summary',
  asyncHandler(async (_req, res) => {
    const data = await getDashboardSummary();
    res.json({ data });
  }),
);
