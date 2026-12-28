import { Router, Request, Response } from 'express';
import { config } from '../config';
import { checkDatabaseHealth } from '../db';

const router = Router();

router.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok', service: config.serviceName });
});

router.get('/ready', async (_req: Request, res: Response) => {
  const db = await checkDatabaseHealth();
  if (db.ok) {
    res.status(200).json({ status: 'ready', service: config.serviceName });
  } else {
    res.status(503).json({ status: 'not_ready', service: config.serviceName, reason: 'database_unavailable' });
  }
});

router.get('/api/v1/health/details', async (_req: Request, res: Response) => {
  const start = Date.now();
  const db = await checkDatabaseHealth();
  res.status(db.ok ? 200 : 503).json({
    status: db.ok ? 'healthy' : 'degraded',
    service: config.serviceName,
    version: config.appVersion,
    environment: config.environment,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - start,
    dependencies: {
      database: { status: db.ok ? 'healthy' : 'unhealthy', latencyMs: db.latencyMs },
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
