import { Router, Request, Response, NextFunction } from 'express';
import prisma from '../utils/prisma';
import { isAuthenticated } from '../middlewares/isAuthenticated.middleware';

export const dashboardRouter = Router();
dashboardRouter.use(isAuthenticated);

dashboardRouter.get('/summary', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const [activeProducts, recentMovements, balances] = await Promise.all([
      prisma.product.count({ where: { active: true, deleted_at: null } }),
      prisma.productTransaction.findMany({
        include: { product: true, location: true, supplier: true },
        orderBy: { postedAt: 'desc' },
        take: 10,
      }),
      prisma.stockBalance.groupBy({
        by: ['locationId'],
        _sum: { quantity: true },
      }),
    ]);
    const locations = await prisma.storageLocation.findMany({
      where: { id: { in: balances.map((balance) => balance.locationId) } },
    });
    res.json({
      data: {
        activeProducts,
        zeroStockLocations: balances.filter((balance) => (balance._sum.quantity || 0) === 0).length,
        stockByLocation: balances.map((balance) => ({
          locationId: balance.locationId,
          location: locations.find((location) => location.id === balance.locationId),
          quantity: balance._sum.quantity || 0,
        })),
        recentMovements,
      },
    });
  } catch (error) {
    next(error);
  }
});
