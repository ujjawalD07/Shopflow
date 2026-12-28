# ShopFlow — Microservices E-Commerce Platform

> A production-style, containerized microservices e-commerce application featuring polyglot persistence (PostgreSQL + MongoDB), orchestrated Saga checkout with compensating inventory rollback, asynchronous RabbitMQ notifications, structured JSON logging, and readiness observability.

---

## Architecture Overview

```mermaid
flowchart LR
    Browser["Customer / Admin Browser (:4000)"] --> FE["Frontend (React + Vite + Nginx)"]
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
    RMQ -->|"Consume async events"| NOTIF

    AUTH --> PG[("PostgreSQL (:5433)")]
    ORD --> PG
    INV --> PG
    PAY --> PG
    NOTIF --> PG
    PROD --> MONGO[("MongoDB (:27017)")]
```

---

## Services & Technology Stack

Each microservice owns its own database/schema and exposes `/health`, `/ready`, `/api/v1/health/details`, and `/api/v1/version`.

| Component | Stack | Port | Database | Responsibilities |
| :--- | :--- | :--- | :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS | `4000` | — | Customer storefront, search, cart/checkout, order tracking, admin panel |
| **API Gateway** | Node.js, Express, TypeScript | `8080` | — | Single entry point, JWT auth, rate limiting, CORS, correlation IDs, proxy |
| **Auth Service** | Node.js, Express, TypeScript | `3001` | PostgreSQL (`auth_db`) | Registration, login/logout, bcrypt hashing, JWT issuance, RBAC |
| **Product Service** | Node.js, Express, TypeScript | `3002` | MongoDB (`product_db`) | Product catalog, categories, search, admin CRUD, 18 seeded products |
| **Order Service** | Node.js, Express, TypeScript | `3003` | PostgreSQL (`order_db`) | Cart, order lifecycle, Saga checkout orchestration, RabbitMQ publisher |
| **Inventory Service** | Node.js, Express, TypeScript | `3004` | PostgreSQL (`inventory_db`) | Row-locked stock reservation (`SELECT ... FOR UPDATE`), commit & release |
| **Payment Service** | Python 3.11, FastAPI | `3005` | PostgreSQL (`payment_db`) | Simulated payments (success/failure toggle), idempotency, transaction log |
| **Notification Service** | Python 3.11, FastAPI, `pika` | `3006` | PostgreSQL (`notification_db`) | Async RabbitMQ consumer (`shopflow.events`) & customer notification log |

---

## Key Features

- **Orchestrated Checkout Saga**: Validates product prices → locks & reserves inventory → processes simulated payment → commits stock & clears cart on success, or **automatically releases reserved stock** on payment failure (`402`) or cancellation.
- **Idempotency & Concurrency Safety**: `Idempotency-Key` support on order placement and payment processing, plus PostgreSQL `SELECT ... FOR UPDATE` row locking to prevent overselling.
- **Asynchronous Event-Driven Notifications**: `order-service` publishes `order.confirmed`, `order.payment_failed`, `order.cancelled`, and `order.shipped` to RabbitMQ (`shopflow.events`), consumed idempotently by `notification-service`.
- **Observability Ready**: Structured single-line JSON logs with `X-Correlation-Id` and `X-Request-Id` propagation, plus `/health` (liveness) and `/ready` (dependency readiness) probes on every service.
- **Full Admin Dashboard**: Manage products, adjust stock levels, update order fulfillment statuses, inspect payment transactions, and view revenue/order statistics.

---

## Repository Structure

```text
Shopflow/
├── frontend/                         # React + Vite + Tailwind SPA + Nginx Dockerfile
├── services/
│   ├── api-gateway/                  # Reverse proxy, JWT middleware, rate limiter (:8080)
│   ├── auth-service/                 # Auth, RBAC, PostgreSQL auth_db (:3001)
│   ├── product-service/              # Catalog, search, MongoDB product_db (:3002)
│   ├── order-service/                # Cart, Saga orchestrator, RabbitMQ producer (:3003)
│   ├── inventory-service/            # Stock locks & reservations (:3004)
│   ├── payment-service/              # Python/FastAPI simulated payments (:3005)
│   └── notification-service/         # Python/FastAPI + RabbitMQ consumer (:3006)
├── infrastructure/
│   └── docker/postgres/
│       └── init-databases.sql        # Initializes 5 isolated PostgreSQL DBs & users
├── scripts/
│   └── smoke-test.sh                 # End-to-end API smoke test script
├── docs/
│   ├── architecture.md               # System architecture & Saga sequence diagram
│   ├── database-design.md            # PostgreSQL & MongoDB schemas
│   ├── api-documentation.md          # Gateway REST API reference
│   └── service-contracts.md          # Internal HTTP & RabbitMQ event contracts
├── docker-compose.yml                # Complete 11-container local stack
├── .env.example                      # Environment variable template
├── LICENSE                           # Proprietary & Portfolio License
└── README.md
```

---

## Quick Start (Docker Compose)

### Prerequisites
- Docker & Docker Compose v2

### 1. Configure Environment & Start the Stack

```bash
cp .env.example .env
docker compose up -d --build
```

### 2. Access the Application

| Interface | URL | Notes |
| :--- | :--- | :--- |
| **Storefront & Admin UI** | http://localhost:4000 | React SPA |
| **API Gateway** | http://localhost:8080 | REST API (`/api/v1/...`) & `/ready` |
| **RabbitMQ Management UI** | http://localhost:15672 | Login: `guest` / `guest` |

### 3. Seeded Demo Accounts & Data

On first boot, ShopFlow automatically seeds **6 categories**, **18 products** with matching inventory, and two demo accounts:
- **Customer**: `customer@shopflow.local` / `Customer123!`
- **Admin**: `admin@shopflow.local` / `Admin123!`

---

## End-to-End Smoke Testing

Once all containers are healthy (`docker compose ps`), run the automated end-to-end smoke test (tests `/ready` across all 7 services, registration, cart, successful order, simulated payment failure + stock rollback, and async RabbitMQ notifications):

```bash
./scripts/smoke-test.sh
```

---

## Stopping & Resetting Data

```bash
# Stop containers (preserves database volumes)
docker compose down

# Stop containers and wipe all persistent database volumes
docker compose down -v
```

---

## Documentation

- [System Architecture](docs/architecture.md)
- [Database Design](docs/database-design.md)
- [API Documentation](docs/api-documentation.md)
- [Service & Event Contracts](docs/service-contracts.md)

---

## License

This project is licensed under the **Proprietary & Portfolio License** — see the [LICENSE](LICENSE) file for details.
