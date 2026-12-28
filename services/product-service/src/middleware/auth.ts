import { Request, Response, NextFunction } from 'express';
import { config } from '../config';
import { createErrorResponse } from './logger';

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const role = req.headers['x-user-role'] as string;
  if (!role || role.toLowerCase() !== 'admin') {
    res.status(403).json(
      createErrorResponse('FORBIDDEN', 'Admin access required', req.correlationId)
    );
    return;
  }
  next();
}

export function verifyInternalToken(req: Request, res: Response, next: NextFunction): void {
  const token = req.headers['x-internal-token'] as string;
  if (!token || token !== config.internalServiceToken) {
    res.status(403).json(
      createErrorResponse('FORBIDDEN', 'Invalid or missing X-Internal-Token', req.correlationId)
    );
    return;
  }
  next();
}
