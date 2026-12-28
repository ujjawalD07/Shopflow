# ShopFlow System Architecture

## 1. Overview

**ShopFlow** is a containerized, microservices-based e-commerce platform designed with strict service boundaries, independent data ownership, and production-grade observability.

## 2. Service Dependency Diagram

```mermaid
flowchart LR
    User["Customer / Admin Browser"] --> FE["Frontend (React + Vite :3000)"]
    FE --> GW["API Gateway (Node/Express :8080)"]

    GW --> AUTH["Auth Service (:3001)"]
    GW --> PROD["Product Service (:3002)"]
    GW --> ORD["Order Service (:3003)"]
    GW --> INV["Inventory Service (:3004)"]
    GW --> PAY["Payment Service (:3005)"]
    GW --> NOTIF["Notification Service (:3006)"]

    ORD -->|"Validate products & prices"| PROD
    ORD -->|"Reserve / Commit / Release stock"| INV
    ORD -->|"Process simulated payment"| PAY

    ORD -->|"Publish order.* events"| RMQ[("RabbitMQ (:5672)")]
    PAY -->|"Publish payment.* events"| RMQ
    RMQ -->|"Consume async events"| NOTIF

    AUTH --> PG_AUTH[("PostgreSQL: auth_db")]
    ORD --> PG_ORD[("PostgreSQL: order_db")]
    INV --> PG_INV[("PostgreSQL: inventory_db")]
    PAY --> PG_PAY[("PostgreSQL: payment_db")]
    NOTIF --> PG_NOTIF[("PostgreSQL: notification_db")]
    PROD --> MONGO[("MongoDB: product_db")]
```

## 3. Service Boundaries

| Service | Tech Stack | Port | Owns | Does NOT Own |
| :--- | :--- | :--- | :--- | :--- |
| **API Gateway** | Node.js + Express + TS | 8080 | Routing, JWT verification, rate limiting, CORS, correlation IDs, unified error formatting | Business logic, direct DB access |
| **Auth Service** | Node.js + Express + TS | 3001 | Users, password hashes, JWT issuance, RBAC (`customer`, `admin`), profile | Orders, products, payments |
| **Product Service** | Node.js + Express + TS | 3002 | Product catalogue, categories, search, active flag, pricing | Stock reservation, orders |
| **Order Service** | Node.js + Express + TS | 3003 | Shopping cart, order lifecycle, Saga orchestration, order history | Payment details, stock counts |
| **Inventory Service** | Node.js + Express + TS | 3004 | Available/reserved stock, reservations, oversell prevention | Product descriptions, prices |
| **Payment Service** | Python + FastAPI | 3005 | Simulated transactions, success/failure scenarios, payment history | Order state, stock |
| **Notification Service** | Python (Worker + FastAPI) | 3006 | Async RabbitMQ event consumption, customer notification log | Synchronous checkout path |

## 4. Order Checkout Saga Workflow

```mermaid
sequenceDiagram
    autonumber
    actor C as Customer
    participant GW as API Gateway
    participant ORD as Order Service
    participant PROD as Product Service
    participant INV as Inventory Service
    participant PAY as Payment Service
    participant RMQ as RabbitMQ
    participant NOTIF as Notification Service

    C->>GW: POST /api/v1/orders (Idempotency-Key)
    GW->>ORD: Forward request + X-User-Id + X-Correlation-Id
    ORD->>PROD: GET /internal/products/batch (verify prices & active status)
    ORD->>INV: POST /internal/inventory/reserve
    alt Insufficient Stock
        INV-->>ORD: 409 INSUFFICIENT_STOCK
        ORD-->>C: 409 Conflict
    else Stock Reserved
        INV-->>ORD: 200 Reserved
        ORD->>PAY: POST /internal/payments/process
        alt Payment Succeeded
            PAY-->>ORD: 200 Succeeded
            ORD->>INV: POST /internal/inventory/commit
            ORD->>RMQ: Publish order.confirmed
            RMQ->>NOTIF: Deliver order.confirmed
            ORD-->>C: 201 Created (CONFIRMED)
        else Payment Failed
            PAY-->>ORD: 402 Payment Failed
            ORD->>INV: POST /internal/inventory/release (Compensating Action)
            ORD->>RMQ: Publish order.payment_failed
            RMQ->>NOTIF: Deliver order.payment_failed
            ORD-->>C: 402 Payment Required (PAYMENT_FAILED)
        end
    end
```

## 5. Cross-Cutting Standards

- **Correlation & Request IDs**: Gateway generates `X-Correlation-Id` (if absent) and `X-Request-Id` per request and forwards them to all downstream HTTP calls and RabbitMQ message headers.
- **Structured JSON Logging**: All services log single-line JSON to `stdout` (`timestamp`, `level`, `service`, `version`, `correlationId`, `requestId`, `message`, `durationMs`). No passwords, tokens, or PII in logs.
- **Health & Version Endpoints**: Every service implements `/health`, `/ready`, `/api/v1/health/details`, and `/api/v1/version`.
