export const config = {
  serviceName: 'inventory-service',
  environment: process.env.SHOPFLOW_ENVIRONMENT || 'development',
  appVersion: process.env.APP_VERSION || '1.0.0',
  gitCommitSha: process.env.GIT_COMMIT_SHA || 'dev-local',

  port: parseInt(process.env.INVENTORY_SERVICE_PORT || '3004', 10),

  db: {
    connectionString:
      process.env.INVENTORY_DB_URL ||
      'postgresql://inventory_user:inventory_pass@localhost:5432/inventory_db',
  },

  jwt: {
    secret: process.env.JWT_SECRET || 'shopflow-dev-jwt-secret-change-me',
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
  },

  internalServiceToken:
    process.env.INTERNAL_SERVICE_TOKEN ||
    'shopflow-internal-service-token-change-me',

  rabbitmq: {
    url: process.env.RABBITMQ_URL || 'amqp://guest:guest@rabbitmq:5672',
    exchange: process.env.RABBITMQ_EXCHANGE || 'shopflow.events',
  },
} as const;
