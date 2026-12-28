import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';

interface JwtPayload {
  userId: string;
  role: string;
  email?: string;
  iat?: number;
  exp?: number;
}

// ─── Public route definitions ────────────────────────────────────────────────
// Routes that never require a JWT.
interface PublicRouteRule {
  path: RegExp;
  methods: Set<string> | 'ALL';
}

const publicRoutes: PublicRouteRule[] = [
  // Auth – register & login are fully public
  { path: /^\/api\/v1\/auth\/register\/?$/, methods: new Set(['POST']) },
  { path: /^\/api\/v1\/auth\/login\/?$/, methods: new Set(['POST']) },
  // Products & categories – GET is public
  { path: /^\/api\/v1\/products(\/.*)?$/, methods: new Set(['GET']) },
  { path: /^\/api\/v1\/categories(\/.*)?$/, methods: new Set(['GET']) },
  // Inventory – GET is public
  { path: /^\/api\/v1\/inventory(\/.*)?$/, methods: new Set(['GET']) },
  // Gateway health endpoints – always public
  { path: /^\/health\/?$/, methods: 'ALL' },
  { path: /^\/ready\/?$/, methods: 'ALL' },
  { path: /^\/api\/v1\/health\/details\/?$/, methods: 'ALL' },
  { path: /^\/api\/v1\/version\/?$/, methods: 'ALL' },
];

function isPublicRoute(method: string, path: string): boolean {
  const upper = method.toUpperCase();
  return publicRoutes.some((rule) => {
    if (!rule.path.test(path)) return false;
    return rule.methods === 'ALL' || rule.methods.has(upper);
  });
}

// ─── Admin route detection ───────────────────────────────────────────────────
function isAdminRoute(path: string): boolean {
  return /^\/api\/v1\/admin(\/.*)?$/.test(path);
}

// ─── Product write route detection (POST/PUT/DELETE require admin) ───────────
function isProductWriteRoute(method: string, path: string): boolean {
  if (!/^\/api\/v1\/products(\/.*)?$/.test(path)) return false;
  return ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method.toUpperCase());
}

// ─── Middleware ──────────────────────────────────────────────────────────────
export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  const correlationId = (req.headers['x-correlation-id'] as string) || '';

  // Public routes bypass auth entirely
  if (isPublicRoute(req.method, req.path)) {
    return next();
  }

  // Extract Bearer token
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Missing or malformed Authorization header. Expected: Bearer <token>',
        correlationId,
        details: null,
      },
    });
    return;
  }

  const token = authHeader.slice(7);

  try {
    const decoded = jwt.verify(token, config.jwtSecret) as JwtPayload;

    // Attach user context headers for downstream services
    req.headers['x-user-id'] = decoded.userId;
    req.headers['x-user-role'] = decoded.role;

    // Admin-only routes
    if (isAdminRoute(req.path) || isProductWriteRoute(req.method, req.path)) {
      if (decoded.role !== 'admin') {
        res.status(403).json({
          error: {
            code: 'FORBIDDEN',
            message: 'Admin access required',
            correlationId,
            details: null,
          },
        });
        return;
      }
    }

    next();
  } catch (err: unknown) {
    const message =
      err instanceof jwt.TokenExpiredError
        ? 'Token has expired'
        : err instanceof jwt.JsonWebTokenError
          ? 'Invalid token'
          : 'Token verification failed';

    res.status(401).json({
      error: {
        code: 'UNAUTHORIZED',
        message,
        correlationId,
        details: null,
      },
    });
  }
}
