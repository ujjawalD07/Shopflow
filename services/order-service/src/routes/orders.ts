import { Router, Request, Response } from 'express';
import { query, withTransaction } from '../db';
import { requireUserId } from '../middleware/auth';
import { errorResponse, logger } from '../middleware/logger';
import { fetchProductsBatch } from '../services/productClient';
import { reserveInventory, commitInventory, releaseInventory } from '../services/inventoryClient';
import { processPayment } from '../services/paymentClient';
import { publishEvent } from '../rabbitmq';

const router = Router();

async function hydrateOrder(orderRow: any) {
  const itemsRes = await query(
    `SELECT id, product_id, sku, product_name, quantity, unit_price FROM order_items WHERE order_id = $1`,
    [orderRow.id]
  );
  return {
    id: orderRow.id,
    userId: orderRow.user_id,
    status: orderRow.status,
    totalAmount: Number(orderRow.total_amount),
    currency: orderRow.currency,
    shippingAddress: orderRow.shipping_address,
    createdAt: orderRow.created_at,
    updatedAt: orderRow.updated_at,
    items: itemsRes.rows.map((i) => ({
      id: i.id,
      productId: i.product_id,
      sku: i.sku,
      productName: i.product_name,
      quantity: i.quantity,
      unitPrice: Number(i.unit_price),
    })),
  };
}

// POST /api/v1/orders - Checkout Saga
router.post('/', requireUserId, async (req: Request, res: Response) => {
  const userId = (req as any).userId as string;
  const correlationId = (req as any).correlationId as string;
  const idempotencyKey = (req.headers['idempotency-key'] as string)?.trim();

  if (!idempotencyKey) {
    errorResponse(res, 400, 'VALIDATION_ERROR', 'Idempotency-Key header is required', correlationId);
    return;
  }

  const { shippingAddress, simulatePaymentFailure } = req.body as {
    shippingAddress?: Record<string, string>;
    simulatePaymentFailure?: boolean;
  };

  if (
    !shippingAddress ||
    !shippingAddress.street ||
    !shippingAddress.city ||
    !shippingAddress.state ||
    !shippingAddress.zip ||
    !shippingAddress.country
  ) {
    errorResponse(
      res,
      400,
      'VALIDATION_ERROR',
      'Complete shippingAddress (street, city, state, zip, country) is required',
      correlationId
    );
    return;
  }

  try {
    // 1. Check idempotency
    const existingOrderRes = await query(`SELECT * FROM orders WHERE idempotency_key = $1`, [idempotencyKey]);
    if (existingOrderRes.rowCount && existingOrderRes.rowCount > 0) {
      const existing = existingOrderRes.rows[0];
      if (existing.user_id !== userId) {
        errorResponse(res, 409, 'CONFLICT', 'Idempotency key belongs to another user', correlationId);
        return;
      }
      const order = await hydrateOrder(existing);
      res.status(200).json({ order, idempotent: true });
      return;
    }

    // 2. Load user's cart items
    const cartRes = await query(
      `SELECT ci.product_id, ci.quantity, c.id AS cart_id
       FROM carts c
       JOIN cart_items ci ON ci.cart_id = c.id
       WHERE c.user_id = $1`,
      [userId]
    );

    if (!cartRes.rowCount || cartRes.rowCount === 0) {
      errorResponse(res, 400, 'EMPTY_CART', 'Your cart is empty', correlationId);
      return;
    }

    const cartId = cartRes.rows[0].cart_id as string;
    const cartItems = cartRes.rows.map((r) => ({
      productId: r.product_id as string,
      quantity: r.quantity as number,
    }));

    // 3. Validate products & prices with Product Service
    const products = await fetchProductsBatch(
      cartItems.map((i) => i.productId),
      correlationId,
      `prod-${idempotencyKey}`
    );
    const productMap = new Map(products.map((p) => [p.id, p]));

    let totalAmount = 0;
    const verifiedItems: Array<{
      productId: string;
      sku: string;
      productName: string;
      quantity: number;
      unitPrice: number;
    }> = [];
    for (const item of cartItems) {
      const p = productMap.get(item.productId);
      if (!p || !p.active) {
        errorResponse(
          res,
          400,
          'PRODUCT_UNAVAILABLE',
          `Product ${item.productId} is unavailable`,
          correlationId
        );
        return;
      }
      totalAmount += Number(p.price) * item.quantity;
      verifiedItems.push({
        productId: p.id,
        sku: p.sku,
        productName: p.name,
        quantity: item.quantity,
        unitPrice: Number(p.price),
      });
    }
    totalAmount = Number(totalAmount.toFixed(2));

    // 4. Create PENDING order in DB
    const orderRow = await withTransaction(async (client) => {
      const inserted = await client.query(
        `INSERT INTO orders (user_id, status, total_amount, currency, shipping_address, idempotency_key)
         VALUES ($1, 'PENDING', $2, 'USD', $3, $4)
         RETURNING *`,
        [userId, totalAmount, JSON.stringify(shippingAddress), idempotencyKey]
      );
      const ord = inserted.rows[0];

      for (const item of verifiedItems) {
        await client.query(
          `INSERT INTO order_items (order_id, product_id, sku, product_name, quantity, unit_price)
           VALUES ($1, $2, $3, $4, $5, $6)`,
          [ord.id, item.productId, item.sku, item.productName, item.quantity, item.unitPrice]
        );
      }
      return ord;
    });

    const orderId = orderRow.id as string;

    // 5. Reserve inventory
    try {
      await reserveInventory(
        {
          orderId,
          items: verifiedItems.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        },
        correlationId,
        `reserve-${idempotencyKey}`
      );
    } catch (err: any) {
      await query(`UPDATE orders SET status = 'CANCELLED', updated_at = NOW() WHERE id = $1`, [orderId]);
      const msg = err?.response?.data?.error?.message || 'Insufficient stock for one or more items';
      errorResponse(res, err?.response?.status === 409 ? 409 : 502, 'INSUFFICIENT_STOCK', msg, correlationId);
      return;
    }

    // 6. Process simulated payment
    let paymentResult;
    try {
      paymentResult = await processPayment(
        {
          orderId,
          userId,
          amount: totalAmount,
          currency: 'USD',
          simulateFailure: Boolean(simulatePaymentFailure),
        },
        correlationId,
        `pay-${idempotencyKey}`
      );
    } catch (err) {
      await releaseInventory(orderId, correlationId, `release-${idempotencyKey}`).catch(() => {});
      await query(`UPDATE orders SET status = 'PAYMENT_FAILED', updated_at = NOW() WHERE id = $1`, [orderId]);
      await publishEvent(
        'order.payment_failed',
        { orderId, userId, amount: totalAmount, reason: 'Payment service unavailable' },
        correlationId
      );
      errorResponse(res, 502, 'PAYMENT_SERVICE_ERROR', 'Payment service unavailable', correlationId);
      return;
    }

    // 7. Handle payment outcome
    if (paymentResult.status === 'SUCCEEDED') {
      await commitInventory(orderId, correlationId, `commit-${idempotencyKey}`);
      const updatedRes = await query(
        `UPDATE orders SET status = 'CONFIRMED', updated_at = NOW() WHERE id = $1 RETURNING *`,
        [orderId]
      );
      await query(`DELETE FROM cart_items WHERE cart_id = $1`, [cartId]);

      await publishEvent(
        'order.confirmed',
        {
          orderId,
          userId,
          totalAmount,
          currency: 'USD',
          itemsCount: verifiedItems.length,
        },
        correlationId
      );

      const order = await hydrateOrder(updatedRes.rows[0]);
      res.status(201).json({ order, payment: paymentResult });
    } else {
      await releaseInventory(orderId, correlationId, `release-${idempotencyKey}`);
      const updatedRes = await query(
        `UPDATE orders SET status = 'PAYMENT_FAILED', updated_at = NOW() WHERE id = $1 RETURNING *`,
        [orderId]
      );

      await publishEvent(
        'order.payment_failed',
        {
          orderId,
          userId,
          amount: totalAmount,
          reason: paymentResult.reason || 'Payment declined',
        },
        correlationId
      );

      const order = await hydrateOrder(updatedRes.rows[0]);
      res.status(402).json({
        order,
        payment: paymentResult,
        error: {
          code: 'PAYMENT_FAILED',
          message: paymentResult.reason || 'Simulated payment failed',
          correlationId,
        },
      });
    }
  } catch (err) {
    logger.error('Order checkout failed', {
      correlationId,
      userId,
      error: err instanceof Error ? err.message : String(err),
    });
    errorResponse(res, 500, 'INTERNAL_ERROR', 'Failed to place order', correlationId);
  }
});

// GET /api/v1/orders
router.get('/', requireUserId, async (req: Request, res: Response) => {
  const userId = (req as any).userId as string;
  const correlationId = (req as any).correlationId as string;

  try {
    const result = await query(
      `SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC`,
      [userId]
    );
    const orders = await Promise.all(result.rows.map(hydrateOrder));
    res.status(200).json({ orders });
  } catch (err) {
    logger.error('Failed to list orders', {
      correlationId,
      userId,
      error: err instanceof Error ? err.message : String(err),
    });
    errorResponse(res, 500, 'INTERNAL_ERROR', 'Failed to list orders', correlationId);
  }
});

// GET /api/v1/orders/:id
router.get('/:id', requireUserId, async (req: Request, res: Response) => {
  const userId = (req as any).userId as string;
  const userRole = (req.headers['x-user-role'] as string) || 'customer';
  const correlationId = (req as any).correlationId as string;
  const { id } = req.params;

  try {
    const result = await query(`SELECT * FROM orders WHERE id = $1`, [id]);
    if (!result.rowCount || result.rowCount === 0) {
      errorResponse(res, 404, 'NOT_FOUND', 'Order not found', correlationId);
      return;
    }

    const row = result.rows[0];
    if (row.user_id !== userId && userRole.toLowerCase() !== 'admin') {
      errorResponse(res, 403, 'FORBIDDEN', 'You do not have access to this order', correlationId);
      return;
    }

    const order = await hydrateOrder(row);
    res.status(200).json({ order });
  } catch (err) {
    logger.error('Failed to fetch order', {
      correlationId,
      orderId: id,
      error: err instanceof Error ? err.message : String(err),
    });
    errorResponse(res, 500, 'INTERNAL_ERROR', 'Failed to fetch order', correlationId);
  }
});

// POST /api/v1/orders/:id/cancel
router.post('/:id/cancel', requireUserId, async (req: Request, res: Response) => {
  const userId = (req as any).userId as string;
  const correlationId = (req as any).correlationId as string;
  const { id } = req.params;

  try {
    const result = await query(`SELECT * FROM orders WHERE id = $1`, [id]);
    if (!result.rowCount || result.rowCount === 0) {
      errorResponse(res, 404, 'NOT_FOUND', 'Order not found', correlationId);
      return;
    }

    const existing = result.rows[0];
    if (existing.user_id !== userId) {
      errorResponse(res, 403, 'FORBIDDEN', 'You cannot cancel this order', correlationId);
      return;
    }

    if (!['PENDING', 'CONFIRMED'].includes(existing.status)) {
      errorResponse(
        res,
        409,
        'CANNOT_CANCEL',
        `Order in status ${existing.status} cannot be cancelled`,
        correlationId
      );
      return;
    }

    await releaseInventory(id, correlationId, `cancel-${id}`);
    const updatedRes = await query(
      `UPDATE orders SET status = 'CANCELLED', updated_at = NOW() WHERE id = $1 RETURNING *`,
      [id]
    );

    await publishEvent(
      'order.cancelled',
      { orderId: id, userId, reason: 'Cancelled by customer' },
      correlationId
    );

    const order = await hydrateOrder(updatedRes.rows[0]);
    res.status(200).json({ order });
  } catch (err) {
    logger.error('Failed to cancel order', {
      correlationId,
      orderId: id,
      error: err instanceof Error ? err.message : String(err),
    });
    errorResponse(res, 500, 'INTERNAL_ERROR', 'Failed to cancel order', correlationId);
  }
});

export default router;
