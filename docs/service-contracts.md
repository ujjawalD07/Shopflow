# ShopFlow Inter-Service & Event Contracts

## 1. Internal HTTP Contracts

All internal service-to-service calls MUST include:
- `X-Correlation-Id`
- `X-Internal-Token` (shared service secret from `INTERNAL_SERVICE_TOKEN`)
- `Idempotency-Key` (on state-mutating calls)
- Timeout: `5000ms` (with max 2 retries on transient network/5xx errors for idempotent operations)

### Product Service (`:3002`)
- `POST /internal/products/batch`
  - **Request**: `{ "productIds": ["..."] }`
  - **Response**: `{ "products": [{ "id", "sku", "name", "price", "active" }] }`

### Inventory Service (`:3004`)
- `POST /internal/inventory/reserve`
  - **Request**: `{ "orderId": "uuid", "items": [{ "productId": "str", "quantity": 2 }] }`
  - **Response (`200`)**: `{ "orderId": "uuid", "status": "RESERVED" }`
  - **Response (`409`)**: `INSUFFICIENT_STOCK`
- `POST /internal/inventory/commit`
  - **Request**: `{ "orderId": "uuid" }`
  - **Response (`200`)**: `{ "orderId": "uuid", "status": "COMMITTED" }`
- `POST /internal/inventory/release`
  - **Request**: `{ "orderId": "uuid" }`
  - **Response (`200`)**: `{ "orderId": "uuid", "status": "RELEASED" }`

### Payment Service (`:3005`)
- `POST /internal/payments/process`
  - **Request**: `{ "orderId": "uuid", "userId": "uuid", "amount": 99.99, "currency": "USD", "simulateFailure": false }`
  - **Response (`200`)**: `{ "transactionId": "uuid", "status": "SUCCEEDED" }`
  - **Response (`402`)**: `{ "transactionId": "uuid", "status": "FAILED", "reason": "Simulated card decline" }`

---

## 2. Asynchronous RabbitMQ Event Contracts

- **Exchange**: `shopflow.events` (`topic`, `durable: true`)
- **Queue**: `notification.order_events` (bound to `order.*`, `payment.*`)

### Common Event Envelope
```json
{
  "eventId": "uuid-v4",
  "eventType": "order.confirmed",
  "version": "1.0",
  "timestamp": "2026-11-26T00:00:00Z",
  "correlationId": "uuid-v4",
  "data": {}
}
```

### Event Types
- **`order.confirmed`**: `{ "orderId", "userId", "totalAmount", "currency", "itemsCount" }`
- **`order.payment_failed`**: `{ "orderId", "userId", "amount", "reason" }`
- **`order.cancelled`**: `{ "orderId", "userId", "reason" }`
- **`order.shipped`**: `{ "orderId", "userId", "status" }`

---

## 3. OpsBoard Integration Contract (Configurable / Non-Blocking)

Enabled only when `OPSBOARD_ENABLED=true` and `OPSBOARD_WEBHOOK_URL` is configured.

### Operational Event Payload (`contractVersion: "1.0"`)
```json
{
  "contractVersion": "1.0",
  "eventType": "payment.failed",
  "severity": "warning",
  "service": "payment-service",
  "environment": "development",
  "correlationId": "uuid-v4",
  "timestamp": "2026-11-26T00:00:00Z",
  "metadata": {
    "orderId": "uuid",
    "reason": "Simulated card decline"
  }
}
```

### Deployment Event Payload (CI/CD)
```json
{
  "application": "shopflow",
  "service": "order-service",
  "environment": "staging",
  "version": "1.0.0",
  "commitSha": "abc1234",
  "branch": "main",
  "status": "succeeded",
  "timestamp": "2026-11-26T00:00:00Z",
  "pipelineUrl": "https://github.com/...",
  "initiator": "github-actions"
}
```
