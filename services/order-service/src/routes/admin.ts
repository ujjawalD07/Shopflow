import { Router, Request, Response } from 'express';
import { query } from '../db';
import { requireAdmin } from '../middleware/auth';
import { errorResponse, logger } from '../middleware/logger';
import { releaseInventory } from '../services/inventoryClient';
import { publishEvent } from '../rabbitmq';

const router = Router();
const ALLOWED_STATUSES = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'PAYMENT_FAILED'];

// GET /api/v1/admin/orders
router.get('/orders', requireAdmin, async (req: Request, res: Response) => {
  const correlationId = (req as any).correlationId as string;
  const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
  const limit = Math.min(100, Math.max(1, parseInt((req.query.limit as string) || '20', 10)));
  const offset = (page - 1) * limit;

  try {
    const countRes = await query(`SELECT COUNT(*) FROM orders`);
    const total = parseInt(countRes.rows[0].count, 10);

    const result = await query(
      `SELECT * FROM orders ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    const orders = await Promise.all(
      result.rows.map(async (row) => {
        const itemsRes = await query(
          `SELECT id, product_id, sku, product_name, quantity, unit_price FROM order_items WHERE order_id = $1`,
          [row.id]
        );
        return {
          id: row.id,
          userId: row.user_id,
          status: row.status,
          totalAmount: Number(row.total_amount),
          currency: row.currency,
          shippingAddress: row.shipping_address,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          items: itemsRes.rows.map((i) => ({
            id: i.id,
            productId: i.product_id,
            sku: i.sku,
            productName: i.product_name,
            quantity: i.quantity,
            unitPrice: Number(i.unit_price),
          })),
        };
      })
    );

    res.status(200).json({
      orders,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (err) {
    logger.error('Admin failed to list orders', {
      correlationId,
      error: err instanceof Error ? err.message : String(err),
    });
    errorResponse(res, 500, 'INTERNAL_ERROR', 'Failed to list orders', correlationId);
  }
});

// PATCH /api/v1/admin/orders/:id/status
router.patch('/orders/:id/status', requireAdmin, async (req: Request, res: Response) => {
  const correlationId = (req as any).correlationId as string;
  const { id } = req.params;
  const { status } = req.body as { status?: string };

  if (!status || !ALLOWED_STATUSES.includes(status)) {
    errorResponse(
      res,
      400,
      'VALIDATION_ERROR',
      `status must be one of: ${ALLOWED_STATUSES.join(', ')}`,
      correlationId
    );
    return;
  }

  try {
    const existingRes = await query(`SELECT * FROM orders WHERE id = $1`, [id]);
    if (!existingRes.rowCount || existingRes.rowCount === 0) {
      errorResponse(res, 404, 'NOT_FOUND', 'Order not found', correlationId);
      return;
    }

    const existing = existingRes.rows[0];
    if (status === 'CANCELLED' && existing.status !== 'CANCELLED') {
      await releaseInventory(id, correlationId, `admin-cancel-${id}`).catch(() => {});
      await publishEvent(
        'order.cancelled',
        { orderId: id, userId: existing.user_id, reason: 'Cancelled by administrator' },
        correlationId
      );
    }

    const updatedRes = await query(
      `UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [status, id]
    );

    if (status === 'SHIPPED') {
      await publishEvent(
        'order.shipped',
        { orderId: id, userId: existing.user_id, status },
        correlationId
      );
    }

    const row = updatedRes.rows[0];
    res.status(200).json({
      order: {
        id: row.id,
        userId: row.user_id,
        status: row.status,
        totalAmount: Number(row.total_amount),
        currency: row.currency,
        shippingAddress: row.shipping_address,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      },
    });
  } catch (err) {
    logger.error('Admin failed to update order status', {
      correlationId,
      orderId: id,
      error: err instanceof Error ? err.message : String(err),
    });
    errorResponse(res, 500, 'INTERNAL_ERROR', 'Failed to update order status', correlationId);
  }
});

// GET /api/v1/admin/stats
router.get('/stats', requireAdmin, async (req: Request, res: Response) => {
  const correlationId = (req as any).correlationId as string;

  try {
    const [totalsRes, byStatusRes] = await Promise.all([
      query(
        `SELECT COUNT(*) AS total_orders,
                COALESCE(SUM(CASE WHEN status NOT IN ('PAYMENT_FAILED', 'CANCELLED') THEN total_amount ELSE 0 END), 0) AS total_revenue
         FROM orders`
      ),
      query(`SELECT status, COUNT(*)::int AS count FROM orders GROUP BY status`),
    ]);

    const ordersByStatus: Record<string, number> = {};
    for (const row of byStatusRes.rows) {
      ordersByStatus[row.status] = row.count;
    }

    res.status(200).json({
      totalOrders: parseInt(totalsRes.rows[0].total_orders, 10),
      totalRevenue: Number(totalsRes.rows[0].total_revenue),
      ordersByStatus,
    });
  } catch (err) {
    logger.error('Admin failed to get stats', {
      correlationId,
      error: err instanceof Error ? err.message : String(err),
    });
    errorResponse(res, 500, 'INTERNAL_ERROR', 'Failed to fetch statistics', correlationId);
  }
});

export default router;
