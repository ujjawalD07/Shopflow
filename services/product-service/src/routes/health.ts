import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { config } from '../config';

const router = Router();

function isMongoReady(): boolean {
  return mongoose.connection.readyState === 1;
}

router.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok', service: config.serviceName });
});

router.get('/ready', (_req: Request, res: Response) => {
  if (isMongoReady()) {
    res.status(200).json({ status: 'ready', service: config.serviceName });
  } else {
    res.status(503).json({
      status: 'not_ready',
      service: config.serviceName,
      reason: 'database_unavailable',
    });
  }
});

router.get('/api/v1/health/details', async (_req: Request, res: Response) => {
  const start = Date.now();
  let dbStatus = 'unhealthy';
  let dbLatencyMs = 0;

  if (isMongoReady() && mongoose.connection.db) {
    try {
      const dbStart = Date.now();
      await mongoose.connection.db.admin().ping();
      dbLatencyMs = Date.now() - dbStart;
      dbStatus = 'healthy';
    } catch {
      dbStatus = 'unhealthy';
    }
  }

  const healthy = dbStatus === 'healthy';
  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'healthy' : 'degraded',
    service: config.serviceName,
    version: config.appVersion,
    environment: config.environment,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - start,
    dependencies: {
      database: { status: dbStatus, latencyMs: dbLatencyMs },
    },
  });
});

router.get('/api/v1/version', (_req: Request, res: Response) => {
  res.status(200).json({
    service: config.serviceName,
    version: config.appVersion,
    gitCommitSha: config.gitCommitSha,
    environment: config.environment,
    nodeVersion: process.version,
  });
});

export default router;
