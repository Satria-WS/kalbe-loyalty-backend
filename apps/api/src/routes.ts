import express, { Application, json } from 'express';
import { indexRouter } from './controllers/index.controller';
import { authRouter } from './controllers/auth.controller';
import { referencesRouter } from './controllers/references.controller';
import { productsRouter } from './controllers/products.controller';
import { transactionsRouter } from './controllers/transactions.controller';
import { dashboardRouter } from './controllers/dashboard.controller';
import { adminRouter } from './controllers/admin.controller';
import { authMiddleware } from './middlewares/auth.middleware';
import swaggerUi from 'swagger-ui-express';
import path from 'path';
import { errorHandler } from './middlewares/error-handler';

export function initRoutes(app: Application) {
  app.use(json());
  app.use(authMiddleware);
  app.use('/api/auth', authRouter);
  app.use('/api/references', referencesRouter);
  app.use('/api/products', productsRouter);
  app.use('/api/transactions', transactionsRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/', indexRouter);
  app.use('/swagger.yml', express.static(path.resolve(__dirname, '../swagger.yml')));
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(undefined, { swaggerUrl: '/swagger.yml' }));
  app.use(errorHandler);
}
