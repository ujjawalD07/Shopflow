import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { config } from './config';
import { correlationIdMiddleware } from './middleware/correlationId';
import { loggerMiddleware } from './middleware/logger';
import { rateLimiter } from './middleware/rateLimiter';
import { authMiddleware } from './middleware/auth';
import { errorHandler } from './middleware/errorHandler';
import healthRouter from './routes/health';
import { registerProxyRoutes } from './routes/proxy';

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');

app.use(helmet());
app.use(
  cors({
    origin: config.corsOrigin.split(',').map((o) => o.trim()),
    credentials: true,
    exposedHeaders: ['X-Correlation-Id', 'X-Request-Id'],
  })
);
app.use(correlationIdMiddleware);
app.use(loggerMiddleware);
app.use(rateLimiter);

// Health & version endpoints
app.use('/', healthRouter);

// Auth middleware (verifies JWT for protected/admin routes and injects X-User-Id / X-User-Role)
app.use(authMiddleware);

// Proxy routes (raw stream, no express.json() before proxy!)
registerProxyRoutes(app);

// Global error handler
app.use(errorHandler);

const server = app.listen(config.port, '0.0.0.0', () => {
  process.stdout.write(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'info',
      service: 'api-gateway',
      version: config.appVersion,
      message: `API Gateway listening on port ${config.port}`,
      environment: config.environment,
    }) + '\n'
  );
});

function shutdown(signal: string): void {
  process.stdout.write(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'info',
      service: 'api-gateway',
      message: `Received ${signal}, shutting down`,
    }) + '\n'
  );
  server.close(() => process.exit(0));
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

export default app;
