# ShopFlow Database Design

## 1. Ownership Principle

Each microservice owns its own logical database and dedicated database credentials. Services **never** read or write another service's database directly; all cross-service data access occurs via HTTP APIs or RabbitMQ events.

In local Docker Compose, a single PostgreSQL 16 container hosts the five isolated PostgreSQL databases (`auth_db`, `order_db`, `inventory_db`, `payment_db`, `notification_db`), each with its own role/user. In production, each can be pointed to an independent database instance via its `*_DB_URL` environment variable.

---

## 2. PostgreSQL Schemas

### `auth_db` (Auth Service)

- **`users`**
  - `id` `UUID PRIMARY KEY`
  - `email` `VARCHAR(255) UNIQUE NOT NULL`
  - `password_hash` `VARCHAR(255) NOT NULL`
  - `full_name` `VARCHAR(150) NOT NULL`
  - `role` `VARCHAR(20) NOT NULL DEFAULT 'customer'` (`customer` | `admin`)
  - `created_at` `TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT NOW()`

### `order_db` (Order Service)

- **`carts`**
  - `id` `UUID PRIMARY KEY`
  - `user_id` `UUID UNIQUE NOT NULL`
  - `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- **`cart_items`**
  - `id` `UUID PRIMARY KEY`
  - `cart_id` `UUID NOT NULL REFERENCES carts(id) ON DELETE CASCADE`
  - `product_id` `VARCHAR(64) NOT NULL`
  - `quantity` `INTEGER NOT NULL CHECK (quantity > 0)`
  - `UNIQUE (cart_id, product_id)`
- **`orders`**
  - `id` `UUID PRIMARY KEY`
  - `user_id` `UUID NOT NULL`
  - `status` `VARCHAR(32) NOT NULL` (`PENDING` | `CONFIRMED` | `PAYMENT_FAILED` | `PROCESSING` | `SHIPPED` | `DELIVERED` | `CANCELLED`)
  - `total_amount` `NUMERIC(12, 2) NOT NULL`
  - `currency` `VARCHAR(3) NOT NULL DEFAULT 'USD'`
  - `shipping_address` `JSONB NOT NULL`
  - `idempotency_key` `VARCHAR(128) UNIQUE NOT NULL`
  - `created_at` `TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- **`order_items`**
  - `id` `UUID PRIMARY KEY`
  - `order_id` `UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE`
  - `product_id` `VARCHAR(64) NOT NULL`
  - `sku` `VARCHAR(64) NOT NULL`
  - `product_name` `VARCHAR(255) NOT NULL`
  - `quantity` `INTEGER NOT NULL CHECK (quantity > 0)`
  - `unit_price` `NUMERIC(12, 2) NOT NULL`

### `inventory_db` (Inventory Service)

- **`stock_items`**
  - `product_id` `VARCHAR(64) PRIMARY KEY`
  - `sku` `VARCHAR(64) UNIQUE NOT NULL`
  - `available_qty` `INTEGER NOT NULL CHECK (available_qty >= 0)`
  - `reserved_qty` `INTEGER NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0)`
  - `updated_at` `TIMESTAMPTZ NOT NULL DEFAULT NOW()`
- **`stock_reservations`**
  - `id` `UUID PRIMARY KEY`
  - `order_id` `UUID NOT NULL`
  - `product_id` `VARCHAR(64) NOT NULL REFERENCES stock_items(product_id)`
  - `quantity` `INTEGER NOT NULL CHECK (quantity > 0)`
  - `status` `VARCHAR(20) NOT NULL` (`RESERVED` | `COMMITTED` | `RELEASED`)
  - `idempotency_key` `VARCHAR(128) NOT NULL`
  - `created_at` `TIMESTAMPTZ NOT NULL DEFAULT NOW()`
  - `UNIQUE (order_id, product_id)`

### `payment_db` (Payment Service)

- **`transactions`**
  - `id` `UUID PRIMARY KEY`
  - `order_id` `UUID NOT NULL`
  - `user_id` `UUID NOT NULL`
  - `amount` `NUMERIC(12, 2) NOT NULL`
  - `currency` `VARCHAR(3) NOT NULL DEFAULT 'USD'`
  - `status` `VARCHAR(20) NOT NULL` (`PENDING` | `SUCCEEDED` | `FAILED`)
  - `failure_reason` `VARCHAR(255)`
  - `idempotency_key` `VARCHAR(128) UNIQUE NOT NULL`
  - `created_at` `TIMESTAMPTZ NOT NULL DEFAULT NOW()`

### `notification_db` (Notification Service)

- **`notifications`**
  - `id` `UUID PRIMARY KEY`
  - `event_id` `VARCHAR(128) UNIQUE NOT NULL`
  - `order_id` `UUID NOT NULL`
  - `user_id` `UUID NOT NULL`
  - `event_type` `VARCHAR(64) NOT NULL`
  - `channel` `VARCHAR(20) NOT NULL DEFAULT 'email'`
  - `status` `VARCHAR(20) NOT NULL DEFAULT 'SENT'` (`SENT` | `FAILED`)
  - `message` `TEXT NOT NULL`
  - `created_at` `TIMESTAMPTZ NOT NULL DEFAULT NOW()`

---

## 3. MongoDB Collections (`product_db` — Product Service)

- **`categories`**
  - `_id`: `ObjectId`
  - `name`: `String` (unique)
  - `slug`: `String` (unique)
  - `description`: `String`
- **`products`**
  - `_id`: `ObjectId`
  - `sku`: `String` (unique index)
  - `name`: `String` (text index for search)
  - `description`: `String` (text index)
  - `price`: `Number` (>= 0)
  - `categorySlug`: `String` (indexed)
  - `imageUrl`: `String`
  - `active`: `Boolean` (default `true`)
  - `createdAt`: `Date`
  - `updatedAt`: `Date`
