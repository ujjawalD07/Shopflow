export interface ServiceEndpoint {
  name: string;
  url: string;
}

export interface Config {
  environment: string;
  appVersion: string;
  gitCommitSha: string;
  port: number;
  jwtSecret: string;
  jwtExpiresIn: string;
  internalServiceToken: string;
  corsOrigin: string;
  rateLimitWindowMs: number;
  rateLimitMax: number;
  services: {
    auth: ServiceEndpoint;
    product: ServiceEndpoint;
    order: ServiceEndpoint;
    inventory: ServiceEndpoint;
    payment: ServiceEndpoint;
    notification: ServiceEndpoint;
  };
}

function env(key: string, fallback: string): string {
  return process.env[key] ?? fallback;
}

function envInt(key: string, fallback: number): number {
  const v = process.env[key];
  if (v === undefined) return fallback;
  const n = parseInt(v, 10);
  return isNaN(n) ? fallback : n;
}

export const config: Config = {
  environment: env('SHOPFLOW_ENVIRONMENT', 'development'),
  appVersion: env('APP_VERSION', '1.0.0'),
  gitCommitSha: env('GIT_COMMIT_SHA', 'dev-local'),
  port: envInt('API_GATEWAY_PORT', 8080),
  jwtSecret: env('JWT_SECRET', 'shopflow-dev-jwt-secret-change-me'),
  jwtExpiresIn: env('JWT_EXPIRES_IN', '24h'),
  internalServiceToken: env('INTERNAL_SERVICE_TOKEN', 'shopflow-internal-service-token-change-me'),
  corsOrigin: env('CORS_ORIGIN', 'http://localhost:4000,http://127.0.0.1:4000'),
  rateLimitWindowMs: envInt('RATE_LIMIT_WINDOW_MS', 60_000),
  rateLimitMax: envInt('RATE_LIMIT_MAX', 100),
  services: {
    auth: {
      name: 'auth-service',
      url: env('AUTH_SERVICE_URL', 'http://auth-service:3001'),
    },
    product: {
      name: 'product-service',
      url: env('PRODUCT_SERVICE_URL', 'http://product-service:3002'),
    },
    order: {
      name: 'order-service',
      url: env('ORDER_SERVICE_URL', 'http://order-service:3003'),
    },
    inventory: {
      name: 'inventory-service',
      url: env('INVENTORY_SERVICE_URL', 'http://inventory-service:3004'),
    },
    payment: {
      name: 'payment-service',
      url: env('PAYMENT_SERVICE_URL', 'http://payment-service:3005'),
    },
    notification: {
      name: 'notification-service',
      url: env('NOTIFICATION_SERVICE_URL', 'http://notification-service:3006'),
    },
  },
};
