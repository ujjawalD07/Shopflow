import { Request, Response, NextFunction } from 'express';
import { errorResponse } from './logger';

/**
 * Extracts X-User-Id header and attaches to request.
 * Returns 401 if missing.
 */
export function requireUserId(req: Request, res: Response, next: NextFunction): void {
  const userId = req.headers['x-user-id'] as string;
  const correlationId = (req as any).correlationId || 'unknown';

  if (!userId) {
    errorResponse(res, 401, 'UNAUTHORIZED', 'X-User-Id header is required', correlationId);
    return;
  }

  (req as any).userId = userId;
  next();
}

/**
 * Requires X-User-Role=admin header.
 * Returns 403 if not admin.
 */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const userRole = req.headers['x-user-role'] as string;
  const correlationId = (req as any).correlationId || 'unknown';

  if (!userRole || userRole.toLowerCase() !== 'admin') {
    errorResponse(res, 403, 'FORBIDDEN', 'Admin access required', correlationId);
    return;
  }

  next();
}
