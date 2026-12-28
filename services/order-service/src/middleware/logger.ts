import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';

export interface LogEntry {
  timestamp: string;
  level: string;
  service: string;
  version: string;
  correlationId?: string;
  requestId?: string;
  message: string;
  durationMs?: number;
  [key: string]: any;
}

function writeLog(entry: LogEntry): void {
  process.stdout.write(JSON.stringify(entry) + '\n');
}

export const logger = {
  info(message: string, meta: Record<string, any> = {}): void {
    writeLog({
      timestamp: new Date().toISOString(),
      level: 'info',
      service: config.service.name,
      version: config.service.version,
      message,
      ...meta,
    });
  },
  warn(message: string, meta: Record<string, any> = {}): void {
    writeLog({
      timestamp: new Date().toISOString(),
      level: 'warn',
      service: config.service.name,
      version: config.service.version,
      message,
      ...meta,
    });
  },
  error(message: string, meta: Record<string, any> = {}): void {
    writeLog({
      timestamp: new Date().toISOString(),
      level: 'error',
      service: config.service.name,
      version: config.service.version,
      message,
      ...meta,
    });
  },
  debug(message: string, meta: Record<string, any> = {}): void {
    writeLog({
      timestamp: new Date().toISOString(),
      level: 'debug',
      service: config.service.name,
      version: config.service.version,
      message,
      ...meta,
    });
  },
};

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  const requestId = uuidv4();
  const correlationId = (req.headers['x-correlation-id'] as string) || uuidv4();

  // Attach to request for downstream use
  (req as any).requestId = requestId;
  (req as any).correlationId = correlationId;

  // Set correlation ID on response
  res.setHeader('X-Correlation-Id', correlationId);
  res.setHeader('X-Request-Id', requestId);

  res.on('finish', () => {
    const durationMs = Date.now() - start;
    const level = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';

    writeLog({
      timestamp: new Date().toISOString(),
      level,
      service: config.service.name,
      version: config.service.version,
      correlationId,
      requestId,
      message: `${req.method} ${req.originalUrl} ${res.statusCode}`,
      durationMs,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      userAgent: req.headers['user-agent'],
    });
  });

  next();
}

export function errorResponse(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
  correlationId: string,
  details?: any
): void {
  res.status(statusCode).json({
    error: {
      code,
      message,
      correlationId,
      ...(details !== undefined ? { details } : {}),
    },
  });
}
