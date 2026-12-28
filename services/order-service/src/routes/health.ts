import { Router, Request, Response } from 'express';
import { config } from '../config';
import { query } from '../db';
import { isRabbitMQConnected } from '../rabbitmq';

const router = Router();

async function checkDb(): Promise<{ ok: boolean; latencyMs: number }> {
  const start = Date.now();
  try {
    await query('SELECT 1');
    return { ok: true, latencyMs: Date.now() - start };
  } catch {
    return { ok: false, latencyMs: Date.now() - start };
  }
}

router.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok', service: config.service.name });
});

router.get('/ready', async (_req: Request, res: Response) => {
  const db = await checkDb();
  const rmqOk = isRabbitMQConnected();
  if (db.ok) {
    res.status(200).json({
      status: 'ready',
      service: config.service.name,
      rabbitmq: rmqOk ? 'connected' : 'disconnected',
    });
  } else {
    res.status(503).json({
      status: 'not_ready',
      service: config.service.name,
      reason: 'database_unavailable',
    });
  }
});

router.get('/api/v1/health/details', async (_req: Request, res: Response) => {
  const start = Date.now();
  const db = await checkDb();
  const rmqOk = isRabbitMQConnected();
  const healthy = db.ok;

  res.status(healthy ? 200 : 503).json({
    status: healthy ? 'healthy' : 'degraded',
    service: config.service.name,
    version: config.service.version,
    environment: config.service.environment,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - start,
    dependencies: {
      database: { status: db.ok ? 'healthy' : 'unhealthy', latencyMs: db.latencyMs },
      rabbitmq: { status: rmqOk ? 'healthy' : 'degraded' },
    },
  });
});

router.get('/api/v1/version', (_req: Request, res: Response) => {
  res.status(200).json({
    service: config.service.name,
    version: config.service.version,
    gitCommitSha: config.service.gitCommitSha,
    environment: config.service.environment,
    nodeVersion: process.version,
  });
});

export default router;
