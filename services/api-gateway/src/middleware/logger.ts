import { Request, Response, NextFunction } from 'express';
import { config } from '../config';

interface LogEntry {
  timestamp: string;
  level: string;
  service: string;
  version: string;
  correlationId: string;
  requestId: string;
  message: string;
  method?: string;
  url?: string;
  statusCode?: number;
  durationMs?: number;
  ip?: string;
  userAgent?: string;
  userId?: string;
}

function writeLog(entry: LogEntry): void {
  process.stdout.write(JSON.stringify(entry) + '\n');
}

/**
 * Structured JSON request/response logger with timing.
 */
export function loggerMiddleware(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  const correlationId = (req.headers['x-correlation-id'] as string) || '';
  const requestId = (req.headers['x-request-id'] as string) || '';

  // Log incoming request
  writeLog({
    timestamp: new Date().toISOString(),
    level: 'info',
    service: 'api-gateway',
    version: config.appVersion,
    correlationId,
    requestId,
    message: 'Incoming request',
    method: req.method,
    url: req.originalUrl,
    ip: (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip,
    userAgent: req.headers['user-agent'],
  });

  // Capture response finish to log outgoing
  const originalEnd = res.end;

  res.end = function (this: Response, ...args: Parameters<Response['end']>): Response {
    const durationMs = Date.now() - start;
    const userId = (req.headers['x-user-id'] as string) || undefined;

    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';

    writeLog({
      timestamp: new Date().toISOString(),
      level,
      service: 'api-gateway',
      version: config.appVersion,
      correlationId,
      requestId,
      message: 'Request completed',
      method: req.method,
      url: req.originalUrl,
      statusCode: res.statusCode,
      durationMs,
      userId,
    });

    return originalEnd.apply(this, args);
  } as typeof res.end;

  next();
}
