import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';

type LogLevel = 'info' | 'warn' | 'error' | 'debug';

function writeLog(level: LogLevel, message: string, meta: Record<string, unknown> = {}): void {
  process.stdout.write(
    JSON.stringify({
      timestamp: new Date().toISOString(),
      level,
      service: config.serviceName,
      version: config.appVersion,
      message,
      ...meta,
    }) + '\n'
  );
}

export const logger = {
  info: (message: string, meta: Record<string, unknown> = {}) => writeLog('info', message, meta),
  warn: (message: string, meta: Record<string, unknown> = {}) => writeLog('warn', message, meta),
  error: (message: string, meta: Record<string, unknown> = {}) => writeLog('error', message, meta),
  debug: (message: string, meta: Record<string, unknown> = {}) => writeLog('debug', message, meta),
  child: (baseMeta: Record<string, unknown>) => ({
    info: (msg: string, meta: Record<string, unknown> = {}) => writeLog('info', msg, { ...baseMeta, ...meta }),
    warn: (msg: string, meta: Record<string, unknown> = {}) => writeLog('warn', msg, { ...baseMeta, ...meta }),
    error: (msg: string, meta: Record<string, unknown> = {}) => writeLog('error', msg, { ...baseMeta, ...meta }),
  }),
};

declare global {
  namespace Express {
    interface Request {
      correlationId: string;
      requestId: string;
    }
  }
}

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = Date.now();
  req.correlationId = (req.headers['x-correlation-id'] as string) || uuidv4();
  req.requestId = uuidv4();

  res.setHeader('X-Correlation-Id', req.correlationId);
  res.setHeader('X-Request-Id', req.requestId);

  res.on('finish', () => {
    logger.info('HTTP Request', {
      correlationId: req.correlationId,
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Date.now() - start,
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
