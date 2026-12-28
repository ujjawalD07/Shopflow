import { Pool, PoolClient } from 'pg';
import { config } from './config';
import { logger } from './middleware/logger';

let pool: Pool;

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: config.db.connectionString,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    pool.on('error', (err) => {
      logger.error('Unexpected idle client error', { error: err.message });
    });
  }
  return pool;
}

export async function query(text: string, params?: unknown[]) {
  const client = getPool();
  return client.query(text, params);
}

export async function getClient(): Promise<PoolClient> {
  return getPool().connect();
}

export async function initializeDatabase(): Promise<void> {
  const log = logger.child({ operation: 'db-init' });
  log.info('Initializing database schema...');

  const createStockItemsTable = `
    CREATE TABLE IF NOT EXISTS stock_items (
      product_id   VARCHAR(64) PRIMARY KEY,
      sku          VARCHAR(64) UNIQUE NOT NULL,
      available_qty INTEGER NOT NULL CHECK (available_qty >= 0),
      reserved_qty  INTEGER NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
      updated_at   TIMESTAMPTZ DEFAULT NOW()
    );
  `;

  const createStockReservationsTable = `
    CREATE TABLE IF NOT EXISTS stock_reservations (
      id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      order_id        UUID NOT NULL,
      product_id      VARCHAR(64) NOT NULL REFERENCES stock_items(product_id),
      quantity         INTEGER NOT NULL CHECK (quantity > 0),
      status          VARCHAR(20) NOT NULL CHECK (status IN ('RESERVED', 'COMMITTED', 'RELEASED')),
      idempotency_key VARCHAR(128) NOT NULL,
      created_at      TIMESTAMPTZ DEFAULT NOW(),
      UNIQUE(order_id, product_id)
    );
  `;

  const createIndexes = `
    CREATE INDEX IF NOT EXISTS idx_stock_reservations_order_id ON stock_reservations(order_id);
    CREATE INDEX IF NOT EXISTS idx_stock_reservations_idempotency_key ON stock_reservations(idempotency_key);
    CREATE INDEX IF NOT EXISTS idx_stock_reservations_status ON stock_reservations(status);
  `;

  try {
    await query(createStockItemsTable);
    await query(createStockReservationsTable);
    await query(createIndexes);

    // Seed initial inventory matching seeded catalog products
    const seedItems: Array<[string, string, number]> = [
      ['650000000000000000000001', 'SF-ELEC-001', 45],
      ['650000000000000000000002', 'SF-ELEC-002', 30],
      ['650000000000000000000003', 'SF-ELEC-003', 80],
      ['650000000000000000000004', 'SF-ELEC-004', 65],
      ['650000000000000000000005', 'SF-APPR-001', 40],
      ['650000000000000000000006', 'SF-APPR-002', 25],
      ['650000000000000000000007', 'SF-APPR-003', 120],
      ['650000000000000000000008', 'SF-HOME-001', 35],
      ['650000000000000000000009', 'SF-HOME-002', 75],
      ['650000000000000000000010', 'SF-HOME-003', 50],
      ['650000000000000000000011', 'SF-ACCS-001', 28],
      ['650000000000000000000012', 'SF-ACCS-002', 60],
      ['650000000000000000000013', 'SF-ACCS-003', 90],
      ['650000000000000000000014', 'SF-FITN-001', 110],
      ['650000000000000000000015', 'SF-FITN-002', 42],
      ['650000000000000000000016', 'SF-FITN-003', 22],
      ['650000000000000000000017', 'SF-BOOK-001', 55],
      ['650000000000000000000018', 'SF-BOOK-002', 48],
    ];

    for (const [productId, sku, qty] of seedItems) {
      await query(
        `INSERT INTO stock_items (product_id, sku, available_qty, reserved_qty)
         VALUES ($1, $2, $3, 0)
         ON CONFLICT (product_id) DO NOTHING`,
        [productId, sku, qty]
      );
    }

    log.info('Database schema and seed stock initialized successfully');
  } catch (err) {
    const error = err as Error;
    log.error('Failed to initialize database schema', { error: error.message });
    throw error;
  }
}

export async function checkDatabaseHealth(): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    await query('SELECT 1');
    return { ok: true, latencyMs: Date.now() - start };
  } catch (err) {
    const error = err as Error;
    return { ok: false, latencyMs: Date.now() - start, error: error.message };
  }
}

export async function shutdownPool(): Promise<void> {
  if (pool) {
    await pool.end();
    logger.info('Database pool closed');
  }
}
