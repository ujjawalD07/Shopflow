import { Request, Response, NextFunction } from 'express';
import { config } from '../config';
import { v4 as uuidv4 } from 'uuid';

type LogLevel = 'info' | 'warn' | 'error' | 'debug';

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  service: string;
  version: string;
  correlationId?: string;
  requestId?: string;
  message: string;
  durationMs?: number;
  [key: string]: unknown;
}

function formatLog(level: LogLevel, message: string, meta: Record<string, unknown> = {}): void {
  const entry: LogEntry = {
    timestamp: new Date().toISOString(),
    level,
    service: config.serviceName,
    version: config.appVersion,
    message,
    ...meta,
  };
  process.stdout.write(JSON.stringify(entry) + '\n');
}

export const logger = {
  info: (message: string, meta: Record<string, unknown> = {}) => formatLog('info', message, meta),
  warn: (message: string, meta: Record<string, unknown> = {}) => formatLog('warn', message, meta),
  error: (message: string, meta: Record<string, unknown> = {}) => formatLog('error', message, meta),
  debug: (message: string, meta: Record<string, unknown> = {}) => formatLog('debug', message, meta),
};

declare global {
  namespace Express {
    interface Request {
      correlationId: string;
      requestId: string;
      startTime: number;
    }
  }
}

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  req.correlationId = (req.headers['x-correlation-id'] as string) || uuidv4();
  req.requestId = uuidv4();
  req.startTime = Date.now();

  res.setHeader('X-Correlation-Id', req.correlationId);
  res.setHeader('X-Request-Id', req.requestId);

  res.on('finish', () => {
    const durationMs = Date.now() - req.startTime;
    logger.info('HTTP Request', {
      correlationId: req.correlationId,
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs,
      userAgent: req.headers['user-agent'],
      ip: req.ip,
    });
  });

  next();
}

export function createErrorResponse(
  code: string,
  message: string,
  correlationId: string,
  details?: unknown
) {
  return {
    error: {
      code,
      message,
      correlationId,
      ...(details !== undefined ? { details } : {}),
    },
  };
}
