import { Express, Request, Response } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import { ClientRequest, IncomingMessage } from 'http';
import { config } from '../config';

function makeProxy(pathFilter: string | string[], target: string, serviceName: string) {
  return createProxyMiddleware({
    target,
    changeOrigin: true,
    pathFilter,
    proxyTimeout: 10_000,
    timeout: 10_000,
    on: {
      proxyReq: (proxyReq: ClientRequest, req: IncomingMessage) => {
        const headers = req.headers;
        if (headers['x-correlation-id']) {
          proxyReq.setHeader('X-Correlation-Id', headers['x-correlation-id'] as string);
        }
        if (headers['x-request-id']) {
          proxyReq.setHeader('X-Request-Id', headers['x-request-id'] as string);
        }
        if (headers['x-user-id']) {
          proxyReq.setHeader('X-User-Id', headers['x-user-id'] as string);
        }
        if (headers['x-user-role']) {
          proxyReq.setHeader('X-User-Role', headers['x-user-role'] as string);
        }
      },
      error: (err: Error, req: IncomingMessage, res: any) => {
        const correlationId = (req.headers['x-correlation-id'] as string) || '';
        process.stdout.write(
          JSON.stringify({
            timestamp: new Date().toISOString(),
            level: 'error',
            service: 'api-gateway',
            version: config.appVersion,
            correlationId,
            message: `Proxy error forwarding to ${serviceName}: ${err.message}`,
          }) + '\n'
        );

        if (res && !res.headersSent && typeof res.status === 'function') {
          (res as Response).status(502).json({
            error: {
              code: 'BAD_GATEWAY',
              message: `${serviceName} is temporarily unavailable`,
              correlationId,
              details: null,
            },
          });
        }
      },
    },
  });
}

export function registerProxyRoutes(app: Express): void {
  // Auth
  app.use(makeProxy('/api/v1/auth', config.services.auth.url, config.services.auth.name));
  app.use(makeProxy('/api/v1/admin/users', config.services.auth.url, config.services.auth.name));

  // Products & Categories
  app.use(
    makeProxy(
      ['/api/v1/products', '/api/v1/categories'],
      config.services.product.url,
      config.services.product.name
    )
  );

  // Cart & Orders
  app.use(
    makeProxy(
      ['/api/v1/cart', '/api/v1/orders', '/api/v1/admin/orders', '/api/v1/admin/stats'],
      config.services.order.url,
      config.services.order.name
    )
  );

  // Inventory
  app.use(
    makeProxy(
      ['/api/v1/inventory', '/api/v1/admin/inventory'],
      config.services.inventory.url,
      config.services.inventory.name
    )
  );

  // Payments
  app.use(
    makeProxy(
      ['/api/v1/payments', '/api/v1/admin/payments'],
      config.services.payment.url,
      config.services.payment.name
    )
  );

  // Notifications
  app.use(
    makeProxy('/api/v1/notifications', config.services.notification.url, config.services.notification.name)
  );

  // Fallback 404 for unmatched routes
  app.use((req: Request, res: Response) => {
    const correlationId = (req.headers['x-correlation-id'] as string) || '';
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: `Route ${req.method} ${req.originalUrl} not found`,
        correlationId,
        details: null,
      },
    });
  });
}
