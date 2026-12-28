import { Router, Request, Response } from 'express';
import { query, withTransaction } from '../db';
import { requireUserId } from '../middleware/auth';
import { errorResponse, logger } from '../middleware/logger';
import { fetchProductsBatch } from '../services/productClient';

const router = Router();

async function getOrCreateCartId(userId: string): Promise<string> {
  const existing = await query(`SELECT id FROM carts WHERE user_id = $1`, [userId]);
  if (existing.rowCount && existing.rowCount > 0) {
    return existing.rows[0].id;
  }
  const inserted = await query(
    `INSERT INTO carts (user_id) VALUES ($1) ON CONFLICT (user_id) DO UPDATE SET updated_at = NOW() RETURNING id`,
    [userId]
  );
  return inserted.rows[0].id;
}

// GET /api/v1/cart
router.get('/', requireUserId, async (req: Request, res: Response) => {
  const userId = (req as any).userId as string;
  const correlationId = (req as any).correlationId as string;

  try {
    const cartId = await getOrCreateCartId(userId);
    const itemsResult = await query(
      `SELECT id, product_id, quantity FROM cart_items WHERE cart_id = $1 ORDER BY id ASC`,
      [cartId]
    );

    const rows = itemsResult.rows;
    if (rows.length === 0) {
      res.status(200).json({ cartId, userId, items: [], totalAmount: 0 });
      return;
    }

    let productMap = new Map<string, { name: string; sku: string; price: number; active: boolean }>();
    try {
      const products = await fetchProductsBatch(
        rows.map((r) => r.product_id),
        correlationId,
        `cart-${cartId}`
      );
      productMap = new Map(products.map((p) => [p.id, p]));
    } catch (err) {
      logger.warn('Failed to enrich cart items from product-service', {
        correlationId,
        error: err instanceof Error ? err.message : String(err),
      });
    }

    let totalAmount = 0;
    const items = rows.map((r) => {
      const p = productMap.get(r.product_id);
      const unitPrice = p ? Number(p.price) : 0;
      const lineTotal = Number((unitPrice * r.quantity).toFixed(2));
      totalAmount += lineTotal;
      return {
        id: r.id,
        productId: r.product_id,
        quantity: r.quantity,
        productName: p?.name || 'Product',
        sku: p?.sku || '',
        unitPrice,
        lineTotal,
        active: p?.active ?? true,
      };
    });

    res.status(200).json({
      cartId,
      userId,
      items,
      totalAmount: Number(totalAmount.toFixed(2)),
    });
  } catch (err) {
    logger.error('Failed to fetch cart', {
      correlationId,
      userId,
      error: err instanceof Error ? err.message : String(err),
    });
    errorResponse(res, 500, 'INTERNAL_ERROR', 'Failed to fetch cart', correlationId);
  }
});

// POST /api/v1/cart/items
router.post('/items', requireUserId, async (req: Request, res: Response) => {
  const userId = (req as any).userId as string;
  const correlationId = (req as any).correlationId as string;
  const { productId, quantity } = req.body as { productId?: string; quantity?: number };

  if (!productId || typeof quantity !== 'number' || !Number.isInteger(quantity) || quantity < 0) {
    errorResponse(res, 400, 'VALIDATION_ERROR', 'productId and integer quantity >= 0 are required', correlationId);
    return;
  }

  try {
    const cartId = await withTransaction(async (client) => {
      const cRes = await client.query(
        `INSERT INTO carts (user_id) VALUES ($1) ON CONFLICT (user_id) DO UPDATE SET updated_at = NOW() RETURNING id`,
        [userId]
      );
      const cId = cRes.rows[0].id;

      if (quantity === 0) {
        await client.query(`DELETE FROM cart_items WHERE cart_id = $1 AND product_id = $2`, [cId, productId]);
      } else {
        await client.query(
          `INSERT INTO cart_items (cart_id, product_id, quantity)
           VALUES ($1, $2, $3)
           ON CONFLICT (cart_id, product_id)
           DO UPDATE SET quantity = $3`,
          [cId, productId, quantity]
        );
      }

      return cId;
    });

    const updated = await query(`SELECT id, product_id, quantity FROM cart_items WHERE cart_id = $1`, [cartId]);
    res.status(200).json({
      cartId,
      items: updated.rows.map((r) => ({
        id: r.id,
        productId: r.product_id,
        quantity: r.quantity,
      })),
    });
  } catch (err) {
    logger.error('Failed to update cart item', {
      correlationId,
      userId,
      error: err instanceof Error ? err.message : String(err),
    });
    errorResponse(res, 500, 'INTERNAL_ERROR', 'Failed to update cart', correlationId);
  }
});

// DELETE /api/v1/cart/items/:productId
router.delete('/items/:productId', requireUserId, async (req: Request, res: Response) => {
  const userId = (req as any).userId as string;
  const correlationId = (req as any).correlationId as string;
  const { productId } = req.params;

  try {
    const cartId = await getOrCreateCartId(userId);
    await query(`DELETE FROM cart_items WHERE cart_id = $1 AND product_id = $2`, [cartId, productId]);
    res.status(200).json({ message: 'Item removed from cart', productId });
  } catch (err) {
    logger.error('Failed to remove cart item', {
      correlationId,
      userId,
      error: err instanceof Error ? err.message : String(err),
    });
    errorResponse(res, 500, 'INTERNAL_ERROR', 'Failed to remove item from cart', correlationId);
  }
});

export default router;
