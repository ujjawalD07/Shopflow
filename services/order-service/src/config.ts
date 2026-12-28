export const config = {
  service: {
    name: 'order-service',
    version: process.env.APP_VERSION || '1.0.0',
    environment: process.env.SHOPFLOW_ENVIRONMENT || 'development',
    gitCommitSha: process.env.GIT_COMMIT_SHA || 'dev-local',
    port: parseInt(process.env.ORDER_SERVICE_PORT || '3003', 10),
  },
  db: {
    url: process.env.ORDER_DB_URL || 'postgresql://order_user:order_pass@localhost:5432/order_db',
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'shopflow-dev-jwt-secret-change-me',
    expiresIn: process.env.JWT_EXPIRES_IN || '24h',
  },
  internalServiceToken: process.env.INTERNAL_SERVICE_TOKEN || 'shopflow-internal-service-token-change-me',
  rabbitmq: {
    url: process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672',
    exchange: process.env.RABBITMQ_EXCHANGE || 'shopflow.events',
  },
  services: {
    productServiceUrl: process.env.PRODUCT_SERVICE_URL || 'http://product-service:3002',
    inventoryServiceUrl: process.env.INVENTORY_SERVICE_URL || 'http://inventory-service:3004',
    paymentServiceUrl: process.env.PAYMENT_SERVICE_URL || 'http://payment-service:3005',
  },
  httpTimeout: parseInt(process.env.INTERNAL_HTTP_TIMEOUT || '5000', 10),
} as const;
