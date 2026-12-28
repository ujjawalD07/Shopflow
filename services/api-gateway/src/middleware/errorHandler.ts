import { Request, Response, NextFunction } from 'express';
import { config } from '../config';

interface ErrorEnvelope {
  error: {
    code: string;
    message: string;
    correlationId: string;
    details: unknown;
  };
}

/**
 * Centralised error handler – catches anything thrown or passed to next(err).
 */
export function errorHandler(err: unknown, req: Request, res: Response, _next: NextFunction): void {
  const correlationId = (req.headers['x-correlation-id'] as string) || '';
  const requestId = (req.headers['x-request-id'] as string) || '';

  // Determine status & message
  let statusCode = 500;
  let code = 'INTERNAL_SERVER_ERROR';
  let message = 'An unexpected error occurred';
  let details: unknown = null;

  if (err instanceof SyntaxError && 'body' in err) {
    statusCode = 400;
    code = 'BAD_REQUEST';
    message = 'Malformed JSON in request body';
  } else if (typeof err === 'object' && err !== null) {
    const e = err as Record<string, unknown>;
    if (typeof e.statusCode === 'number') statusCode = e.statusCode;
    if (typeof e.status === 'number') statusCode = e.status;
    if (typeof e.code === 'string') code = e.code;
    if (typeof e.message === 'string') message = e.message;
    if (e.details !== undefined) details = e.details;
  }

  // Log the error
  const logEntry = {
    timestamp: new Date().toISOString(),
    level: 'error',
    service: 'api-gateway',
    version: config.appVersion,
    correlationId,
    requestId,
    message: `Error: ${message}`,
    statusCode,
    method: req.method,
    url: req.originalUrl,
    stack: err instanceof Error ? err.stack : undefined,
  };
  process.stdout.write(JSON.stringify(logEntry) + '\n');

  const body: ErrorEnvelope = {
    error: {
      code,
      message,
      correlationId,
      details,
    },
  };

  res.status(statusCode).json(body);
}
