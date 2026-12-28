import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { config } from './config';
import { requestLogger, logger, createErrorResponse } from './middleware/logger';
import healthRouter from './routes/health';
import productsRouter from './routes/products';
import categoriesRouter from './routes/categories';
import internalRouter from './routes/internal';
import { seedCatalog } from './seed';

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(requestLogger);
app.disable('x-powered-by');

app.use('/', healthRouter);
app.use('/api/v1/products', productsRouter);
app.use('/api/v1/categories', categoriesRouter);
app.use('/internal', internalRouter);

app.use((req, res) => {
  res.status(404).json(
    createErrorResponse('NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found`, req.correlationId)
  );
});

app.use((err: Error, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error('Unhandled error', {
    correlationId: req.correlationId,
    error: err.message,
  });
  res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'An unexpected error occurred', req.correlationId));
});

async function startServer(): Promise<void> {
  const maxRetries = 10;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      await mongoose.connect(config.mongoUri);
      logger.info('Connected to MongoDB');
      break;
    } catch (err) {
      logger.warn(`MongoDB connection attempt ${attempt}/${maxRetries} failed`, {
        error: err instanceof Error ? err.message : String(err),
      });
      if (attempt === maxRetries) {
        process.exit(1);
      }
      await new Promise((r) => setTimeout(r, 3000));
    }
  }

  await seedCatalog();

  app.listen(config.port, '0.0.0.0', () => {
    logger.info(`${config.serviceName} listening on port ${config.port}`, {
      version: config.appVersion,
      environment: config.environment,
    });
  });
}

async function shutdown(signal: string): Promise<void> {
  logger.info(`Received ${signal}, shutting down`);
  await mongoose.disconnect();
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

startServer().catch((err) => {
  logger.error('Failed to start product-service', {
    error: err instanceof Error ? err.message : String(err),
  });
  process.exit(1);
});

export default app;
