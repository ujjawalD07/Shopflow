import { Router, Request, Response } from 'express';
import { config } from '../config';
import { checkDatabaseConnection } from '../db';

const router = Router();

// GET /health - basic liveness
router.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok', service: config.serviceName });
});

// GET /ready - readiness (checks DB connectivity)
router.get('/ready', async (_req: Request, res: Response) => {
  try {
    const dbHealthy = await checkDatabaseConnection();
    if (dbHealthy) {
      res.status(200).json({ status: 'ready', service: config.serviceName });
    } else {
      res.status(503).json({ status: 'not_ready', service: config.serviceName, reason: 'database_unavailable' });
    }
  } catch {
    res.status(503).json({ status: 'not_ready', service: config.serviceName, reason: 'health_check_failed' });
  }
});

// GET /api/v1/health/details - detailed health with all dependencies
router.get('/api/v1/health/details', async (_req: Request, res: Response) => {
  const startTime = Date.now();
  let dbStatus = 'unhealthy';
  let dbLatencyMs = 0;

  try {
    const dbStart = Date.now();
    const dbHealthy = await checkDatabaseConnection();
    dbLatencyMs = Date.now() - dbStart;
    dbStatus = dbHealthy ? 'healthy' : 'unhealthy';
  } catch {
    dbStatus = 'unhealthy';
  }

  const overallStatus = dbStatus === 'healthy' ? 'healthy' : 'degraded';
  const totalDurationMs = Date.now() - startTime;

  res.status(overallStatus === 'healthy' ? 200 : 503).json({
    status: overallStatus,
    service: config.serviceName,
    version: config.appVersion,
    environment: config.environment,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    durationMs: totalDurationMs,
    dependencies: {
      database: {
        status: dbStatus,
        latencyMs: dbLatencyMs,
      },
    },
  });
});

// GET /api/v1/version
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
