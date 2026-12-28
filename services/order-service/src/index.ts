import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config';
import { initializeDatabase, shutdownDatabase, query } from './db';
import { connectRabbitMQ, shutdownRabbitMQ } from './rabbitmq';
import { requestLogger, logger, errorResponse } from './middleware/logger';
import healthRouter from './routes/health';
import cartRouter from './routes/cart';
import ordersRouter from './routes/orders';
import adminRouter from './routes/admin';

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(requestLogger);
app.disable('x-powered-by');

app.use('/', healthRouter);
app.use('/api/v1/cart', cartRouter);
app.use('/api/v1/orders', ordersRouter);
app.use('/api/v1/admin', adminRouter);

app.use((req, res) => {
  errorResponse(res, 404, 'NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`, (req as any).correlationId);
});

app.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', { correlationId: (req as any).correlationId, error: err.message });
  errorResponse(res, 500, 'INTERNAL_ERROR', 'An unexpected error occurred', (req as any).correlationId);
});

async function startServer(): Promise<void> {
  const maxRetries = 10;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await query('SELECT 1');
      await initializeDatabase();
      break;
    } catch (err) {
      logger.warn(`Database connection attempt ${attempt}/${maxRetries} failed`, {
        error: err instanceof Error ? err.message : String(err),
      });
      if (attempt === maxRetries) process.exit(1);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }

  connectRabbitMQ().catch(() => {});

  app.listen(config.service.port, '0.0.0.0', () => {
    logger.info(`${config.service.name} listening on port ${config.service.port}`, {
      version: config.service.version,
      environment: config.service.environment,
    });
  });
}

async function shutdown(signal: string): Promise<void> {
  logger.info(`Received ${signal}, shutting down`);
  await shutdownRabbitMQ();
  await shutdownDatabase();
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

startServer().catch((err) => {
  logger.error('Failed to start order-service', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});

export default app;
