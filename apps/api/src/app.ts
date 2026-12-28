import compression from 'compression';
import config from 'config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { initRoutes } from './routes';

const app = express();

const limiter = rateLimit({
  windowMs: config.get('rateLimit.windowMs'),
  max: config.get('rateLimit.max'),
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);
app.use(helmet());
app.use(compression());
app.use(cors({ origin: config.get('cors.origin'), credentials: config.get('cors.credentials') }));
app.use(cookieParser());

// route
initRoutes(app);

// app.use('/api/', indexRouter.get('/', (req: Request, res: Response) => {
//   res.send('app is working');
// }))
// port
const port: number = config.get('port') || 9000;

// Start server when executed directly; tests import the app without listening.
if (require.main === module) {
  app.listen(port, () => {
    // eslint-disable-next-line no-console -- one-time server startup message
    console.log(`Server is running on http://localhost:${port} in %s mode `, app.get('env'));
  });
}

export default app;
