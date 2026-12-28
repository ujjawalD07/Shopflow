import { Pool } from 'pg';
import bcrypt from 'bcryptjs';
import { config } from './config';
import { logger } from './middleware/logger';

let pool: Pool;

export function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: config.dbUrl,
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });

    pool.on('error', (err) => {
      logger.error('Unexpected database pool error', { error: err.message });
    });
  }
  return pool;
}

export async function initializeDatabase(): Promise<void> {
  const db = getPool();
  const createTableQuery = `
    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email VARCHAR(255) UNIQUE NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      full_name VARCHAR(150) NOT NULL,
      role VARCHAR(20) NOT NULL DEFAULT 'customer',
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      CONSTRAINT users_role_check CHECK (role IN ('customer', 'admin'))
    );

    CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
  `;

  await db.query(createTableQuery);

  // Seed default demo accounts if they don't exist
  const adminHash = await bcrypt.hash('Admin123!', config.bcryptSaltRounds);
  const customerHash = await bcrypt.hash('Customer123!', config.bcryptSaltRounds);

  await db.query(
    `INSERT INTO users (email, password_hash, full_name, role)
     VALUES ($1, $2, $3, 'admin'), ($4, $5, $6, 'customer')
     ON CONFLICT (email) DO NOTHING`,
    ['admin@shopflow.local', adminHash, 'ShopFlow Admin', 'customer@shopflow.local', customerHash, 'Demo Customer']
  );

  logger.info('Database tables initialized and demo accounts verified');
}

export async function checkDatabaseConnection(): Promise<boolean> {
  try {
    const db = getPool();
    const result = await db.query('SELECT 1');
    return result.rowCount === 1;
  } catch {
    return false;
  }
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    logger.info('Database pool closed');
  }
}
