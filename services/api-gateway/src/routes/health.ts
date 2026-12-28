import { Router, Request, Response } from 'express';
import { config } from '../config';

const router = Router();

async function probeService(name: string, baseUrl: string): Promise<{ name: string; ok: boolean; latencyMs: number }> {
  const start = Date.now();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(`${baseUrl}/ready`, { signal: controller.signal });
    clearTimeout(timer);
    return { name, ok: res.ok, latencyMs: Date.now() - start };
  } catch {
    return { name, ok: false, latencyMs: Date.now() - start };
  }
}

router.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok', service: 'api-gateway' });
});

router.get('/ready', async (_req: Request, res: Response) => {
  const results = await Promise.all(
    Object.values(config.services).map((svc) => probeService(svc.name, svc.url))
  );
  const allReady = results.every((r) => r.ok);
  res.status(allReady ? 200 : 503).json({
    status: allReady ? 'ready' : 'degraded',
    service: 'api-gateway',
    downstream: Object.fromEntries(results.map((r) => [r.name, r.ok ? 'ready' : 'unavailable'])),
  });
});

router.get('/api/v1/health/details', async (_req: Request, res: Response) => {
  const start = Date.now();
  const results = await Promise.all(
    Object.values(config.services).map((svc) => probeService(svc.name, svc.url))
  );
  const allHealthy = results.every((r) => r.ok);

  res.status(allHealthy ? 200 : 503).json({
    status: allHealthy ? 'healthy' : 'degraded',
    service: 'api-gateway',
    version: config.appVersion,
    environment: config.environment,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    durationMs: Date.now() - start,
    dependencies: Object.fromEntries(
      results.map((r) => [r.name, { status: r.ok ? 'healthy' : 'unhealthy', latencyMs: r.latencyMs }])
    ),
  });
});

router.get('/api/v1/version', (_req: Request, res: Response) => {
  res.status(200).json({
    service: 'api-gateway',
    version: config.appVersion,
    gitCommitSha: config.gitCommitSha,
    environment: config.environment,
    nodeVersion: process.version,
  });
});

export default router;
