export const config = {
  serviceName: 'auth-service',
  environment: process.env.SHOPFLOW_ENVIRONMENT || 'development',
  appVersion: process.env.APP_VERSION || '1.0.0',
  gitCommitSha: process.env.GIT_COMMIT_SHA || 'dev-local',

  port: parseInt(process.env.AUTH_SERVICE_PORT || '3001', 10),
  dbUrl: process.env.AUTH_DB_URL || 'postgresql://auth_user:auth_pass@localhost:5432/auth_db',

  jwtSecret: process.env.JWT_SECRET || 'shopflow-dev-jwt-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',

  internalServiceToken: process.env.INTERNAL_SERVICE_TOKEN || 'shopflow-internal-service-token-change-me',

  rabbitmqUrl: process.env.RABBITMQ_URL || 'amqp://guest:guest@rabbitmq:5672',
  rabbitmqExchange: process.env.RABBITMQ_EXCHANGE || 'shopflow.events',

  bcryptSaltRounds: 12,
} as const;
