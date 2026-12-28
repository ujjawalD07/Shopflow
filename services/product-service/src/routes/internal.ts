import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { Product } from '../models/Product';
import { verifyInternalToken } from '../middleware/auth';
import { createErrorResponse, logger } from '../middleware/logger';

const router = Router();

// POST /internal/products/batch
router.post('/products/batch', verifyInternalToken, async (req: Request, res: Response) => {
  try {
    const { productIds } = req.body as { productIds?: string[] };
    if (!Array.isArray(productIds) || productIds.length === 0) {
      res.status(400).json(
        createErrorResponse('VALIDATION_ERROR', 'productIds array is required', req.correlationId)
      );
      return;
    }

    const validIds = productIds
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));

    const docs = await Product.find({ _id: { $in: validIds } }).lean();

    const products = docs.map((doc) => ({
      id: doc._id.toString(),
      sku: doc.sku,
      name: doc.name,
      price: doc.price,
      currency: 'USD',
      active: doc.active,
    }));

    res.status(200).json({ products });
  } catch (err) {
    logger.error('Batch product lookup failed', {
      correlationId: req.correlationId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(
      createErrorResponse('INTERNAL_ERROR', 'Failed to fetch products batch', req.correlationId)
    );
  }
});

export default router;
