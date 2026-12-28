import { Request, Response, NextFunction } from 'express';
import { v4 as uuidv4 } from 'uuid';

/**
 * Ensures every request carries X-Correlation-Id and X-Request-Id headers.
 * - X-Correlation-Id: forwarded from client if present, otherwise generated.
 * - X-Request-Id: always generated fresh per request.
 * Both are also set on the response for traceability.
 */
export function correlationIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const correlationId = (req.headers['x-correlation-id'] as string) || uuidv4();
  const requestId = uuidv4();

  req.headers['x-correlation-id'] = correlationId;
  req.headers['x-request-id'] = requestId;

  res.setHeader('X-Correlation-Id', correlationId);
  res.setHeader('X-Request-Id', requestId);

  next();
}
