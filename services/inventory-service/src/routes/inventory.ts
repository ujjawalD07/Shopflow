import { Router, Request, Response } from 'express';
import { query } from '../db';
import { requireAdmin } from '../middleware/auth';
import { createErrorResponse, logger } from '../middleware/logger';

const router = Router();

// GET /api/v1/inventory/:productId
router.get('/inventory/:productId', async (req: Request, res: Response) => {
  try {
    const { productId } = req.params;
    const result = await query(
      `SELECT product_id, sku, available_qty, reserved_qty, updated_at
       FROM stock_items WHERE product_id = $1`,
      [productId]
    );

    if (!result.rowCount || result.rowCount === 0) {
      res.status(404).json(createErrorResponse('NOT_FOUND', 'Inventory record not found', req.correlationId));
      return;
    }

    const row = result.rows[0];
    res.status(200).json({
      productId: row.product_id,
      sku: row.sku,
      availableQty: row.available_qty,
      reservedQty: row.reserved_qty,
      inStock: row.available_qty > 0,
      updatedAt: row.updated_at,
    });
  } catch (err) {
    logger.error('Failed to get inventory item', {
      correlationId: req.correlationId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to fetch inventory', req.correlationId));
  }
});

// GET /api/v1/admin/inventory
router.get('/admin/inventory', requireAdmin, async (req: Request, res: Response) => {
  try {
    const result = await query(
      `SELECT product_id, sku, available_qty, reserved_qty, updated_at
       FROM stock_items ORDER BY sku ASC`
    );

    res.status(200).json({
      items: result.rows.map((row) => ({
        productId: row.product_id,
        sku: row.sku,
        availableQty: row.available_qty,
        reservedQty: row.reserved_qty,
        updatedAt: row.updated_at,
      })),
    });
  } catch (err) {
    logger.error('Failed to list inventory', {
      correlationId: req.correlationId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to list inventory', req.correlationId));
  }
});

// PUT /api/v1/admin/inventory/:productId
router.put('/admin/inventory/:productId', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { productId } = req.params;
    const { availableQty, sku } = req.body as { availableQty?: number; sku?: string };

    if (availableQty === undefined || typeof availableQty !== 'number' || availableQty < 0 || !Number.isInteger(availableQty)) {
      res.status(400).json(
        createErrorResponse('VALIDATION_ERROR', 'availableQty must be a non-negative integer', req.correlationId)
      );
      return;
    }

    const finalSku = (sku && sku.trim()) || `SF-${productId.slice(-6).toUpperCase()}`;

    const result = await query(
      `INSERT INTO stock_items (product_id, sku, available_qty, reserved_qty, updated_at)
       VALUES ($1, $2, $3, 0, NOW())
       ON CONFLICT (product_id)
       DO UPDATE SET available_qty = $3, sku = COALESCE($4, stock_items.sku), updated_at = NOW()
       RETURNING product_id, sku, available_qty, reserved_qty, updated_at`,
      [productId, finalSku, availableQty, sku ? finalSku : null]
    );

    const row = result.rows[0];
    logger.info('Inventory updated by admin', {
      correlationId: req.correlationId,
      productId,
      availableQty,
    });

    res.status(200).json({
      item: {
        productId: row.product_id,
        sku: row.sku,
        availableQty: row.available_qty,
        reservedQty: row.reserved_qty,
        updatedAt: row.updated_at,
      },
    });
  } catch (err) {
    logger.error('Failed to update inventory', {
      correlationId: req.correlationId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to update inventory', req.correlationId));
  }
});

export default router;
