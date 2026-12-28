export const config = {
  serviceName: 'product-service',
  environment: process.env.SHOPFLOW_ENVIRONMENT || 'development',
  appVersion: process.env.APP_VERSION || '1.0.0',
  gitCommitSha: process.env.GIT_COMMIT_SHA || 'dev-local',
  port: parseInt(process.env.PRODUCT_SERVICE_PORT || '3002', 10),
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017/product_db',
  internalServiceToken:
    process.env.INTERNAL_SERVICE_TOKEN || 'shopflow-internal-service-token-change-me',
} as const;
