import { Router, Request, Response } from 'express';
import { getClient } from '../db';
import { verifyInternalToken } from '../middleware/auth';
import { createErrorResponse, logger } from '../middleware/logger';

const router = Router();

interface ReserveItem {
  productId: string;
  quantity: number;
}

// POST /internal/inventory/reserve
router.post('/inventory/reserve', verifyInternalToken, async (req: Request, res: Response) => {
  const idempotencyKey = (req.headers['idempotency-key'] as string) || '';
  const { orderId, items } = req.body as { orderId?: string; items?: ReserveItem[] };

  if (!orderId || !Array.isArray(items) || items.length === 0) {
    res.status(400).json(
      createErrorResponse('VALIDATION_ERROR', 'orderId and non-empty items array are required', req.correlationId)
    );
    return;
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');

    // Idempotency check
    if (idempotencyKey) {
      const existing = await client.query(
        `SELECT id, status FROM stock_reservations WHERE idempotency_key = $1 AND order_id = $2 LIMIT 1`,
        [idempotencyKey, orderId]
      );
      if (existing.rowCount && existing.rowCount > 0) {
        await client.query('COMMIT');
        res.status(200).json({ orderId, status: existing.rows[0].status, idempotent: true });
        return;
      }
    }

    // Sort items by productId to avoid deadlocks on concurrent multi-item orders
    const sortedItems = [...items].sort((a, b) => a.productId.localeCompare(b.productId));

    for (const item of sortedItems) {
      if (!item.productId || !Number.isInteger(item.quantity) || item.quantity <= 0) {
        await client.query('ROLLBACK');
        res.status(400).json(
          createErrorResponse('VALIDATION_ERROR', 'Each item must have productId and positive integer quantity', req.correlationId)
        );
        return;
      }

      const stockRes = await client.query(
        `SELECT product_id, available_qty, reserved_qty FROM stock_items WHERE product_id = $1 FOR UPDATE`,
        [item.productId]
      );

      if (!stockRes.rowCount || stockRes.rowCount === 0) {
        await client.query('ROLLBACK');
        res.status(409).json(
          createErrorResponse(
            'INSUFFICIENT_STOCK',
            `No stock record found for product ${item.productId}`,
            req.correlationId
          )
        );
        return;
      }

      const stock = stockRes.rows[0];
      if (stock.available_qty < item.quantity) {
        await client.query('ROLLBACK');
        res.status(409).json(
          createErrorResponse(
            'INSUFFICIENT_STOCK',
            `Insufficient stock for product ${item.productId}: requested ${item.quantity}, available ${stock.available_qty}`,
            req.correlationId
          )
        );
        return;
      }

      await client.query(
        `UPDATE stock_items
         SET available_qty = available_qty - $1,
             reserved_qty = reserved_qty + $1,
             updated_at = NOW()
         WHERE product_id = $2`,
        [item.quantity, item.productId]
      );

      await client.query(
        `INSERT INTO stock_reservations (order_id, product_id, quantity, status, idempotency_key)
         VALUES ($1, $2, $3, 'RESERVED', $4)
         ON CONFLICT (order_id, product_id) DO NOTHING`,
        [orderId, item.productId, item.quantity, idempotencyKey || `reserve-${orderId}`]
      );
    }

    await client.query('COMMIT');
    logger.info('Stock reserved', { correlationId: req.correlationId, orderId, itemsCount: items.length });
    res.status(200).json({ orderId, status: 'RESERVED' });
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error('Failed to reserve inventory', {
      correlationId: req.correlationId,
      orderId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to reserve stock', req.correlationId));
  } finally {
    client.release();
  }
});

// POST /internal/inventory/commit
router.post('/inventory/commit', verifyInternalToken, async (req: Request, res: Response) => {
  const { orderId } = req.body as { orderId?: string };
  if (!orderId) {
    res.status(400).json(createErrorResponse('VALIDATION_ERROR', 'orderId is required', req.correlationId));
    return;
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const resRows = await client.query(
      `SELECT id, product_id, quantity, status
       FROM stock_reservations
       WHERE order_id = $1
       FOR UPDATE`,
      [orderId]
    );

    if (!resRows.rowCount || resRows.rowCount === 0) {
      await client.query('ROLLBACK');
      res.status(404).json(createErrorResponse('NOT_FOUND', 'No reservations found for order', req.correlationId));
      return;
    }

    for (const row of resRows.rows) {
      if (row.status === 'RESERVED') {
        await client.query(
          `UPDATE stock_items
           SET reserved_qty = GREATEST(0, reserved_qty - $1), updated_at = NOW()
           WHERE product_id = $2`,
          [row.quantity, row.product_id]
        );
        await client.query(`UPDATE stock_reservations SET status = 'COMMITTED' WHERE id = $1`, [row.id]);
      }
    }

    await client.query('COMMIT');
    logger.info('Stock committed', { correlationId: req.correlationId, orderId });
    res.status(200).json({ orderId, status: 'COMMITTED' });
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error('Failed to commit inventory', {
      correlationId: req.correlationId,
      orderId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to commit stock', req.correlationId));
  } finally {
    client.release();
  }
});

// POST /internal/inventory/release
router.post('/inventory/release', verifyInternalToken, async (req: Request, res: Response) => {
  const { orderId } = req.body as { orderId?: string };
  if (!orderId) {
    res.status(400).json(createErrorResponse('VALIDATION_ERROR', 'orderId is required', req.correlationId));
    return;
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');

    const resRows = await client.query(
      `SELECT id, product_id, quantity, status
       FROM stock_reservations
       WHERE order_id = $1
       FOR UPDATE`,
      [orderId]
    );

    if (!resRows.rowCount || resRows.rowCount === 0) {
      await client.query('COMMIT');
      res.status(200).json({ orderId, status: 'RELEASED' });
      return;
    }

    for (const row of resRows.rows) {
      if (row.status === 'RESERVED') {
        await client.query(
          `UPDATE stock_items
           SET available_qty = available_qty + $1,
               reserved_qty = GREATEST(0, reserved_qty - $1),
               updated_at = NOW()
           WHERE product_id = $2`,
          [row.quantity, row.product_id]
        );
        await client.query(`UPDATE stock_reservations SET status = 'RELEASED' WHERE id = $1`, [row.id]);
      } else if (row.status === 'COMMITTED') {
        await client.query(
          `UPDATE stock_items
           SET available_qty = available_qty + $1,
               updated_at = NOW()
           WHERE product_id = $2`,
          [row.quantity, row.product_id]
        );
        await client.query(`UPDATE stock_reservations SET status = 'RELEASED' WHERE id = $1`, [row.id]);
      }
    }

    await client.query('COMMIT');
    logger.info('Stock released', { correlationId: req.correlationId, orderId });
    res.status(200).json({ orderId, status: 'RELEASED' });
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error('Failed to release inventory', {
      correlationId: req.correlationId,
      orderId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to release stock', req.correlationId));
  } finally {
    client.release();
  }
});

export default router;
