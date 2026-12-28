import rateLimit from 'express-rate-limit';
import { config } from '../config';

/**
 * Standard rate limiter: 100 requests per minute per IP (configurable via env).
 */
export const rateLimiter = rateLimit({
  windowMs: config.rateLimitWindowMs,
  max: config.rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // Trust X-Forwarded-For when behind a reverse proxy
    return (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip || '0.0.0.0';
  },
  handler: (_req, res) => {
    const correlationId = (_req.headers['x-correlation-id'] as string) || '';
    res.status(429).json({
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: `Too many requests. Limit: ${config.rateLimitMax} per ${config.rateLimitWindowMs / 1000}s`,
        correlationId,
        details: null,
      },
    });
  },
});
