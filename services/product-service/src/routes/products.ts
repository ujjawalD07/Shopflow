import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { Product } from '../models/Product';
import { requireAdmin } from '../middleware/auth';
import { createErrorResponse, logger } from '../middleware/logger';

const router = Router();

// GET /api/v1/products
router.get('/', async (req: Request, res: Response) => {
  try {
    const search = (req.query.search as string | undefined)?.trim();
    const category = (req.query.category as string | undefined)?.trim();
    const includeInactive = req.query.includeInactive === 'true' && req.headers['x-user-role'] === 'admin';
    const page = Math.max(1, parseInt((req.query.page as string) || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt((req.query.limit as string) || '20', 10)));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};
    if (!includeInactive) {
      filter.active = true;
    }
    if (category) {
      filter.categorySlug = category.toLowerCase();
    }
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { description: { $regex: escaped, $options: 'i' } },
        { sku: { $regex: escaped, $options: 'i' } },
      ];
    }

    const [products, total] = await Promise.all([
      Product.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      Product.countDocuments(filter),
    ]);

    res.status(200).json({
      products: products.map((p) => p.toJSON()),
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    logger.error('Failed to list products', {
      correlationId: req.correlationId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to list products', req.correlationId));
  }
});

// GET /api/v1/products/:id
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json(createErrorResponse('VALIDATION_ERROR', 'Invalid product ID', req.correlationId));
      return;
    }

    const product = await Product.findById(id);
    if (!product) {
      res.status(404).json(createErrorResponse('NOT_FOUND', 'Product not found', req.correlationId));
      return;
    }

    res.status(200).json({ product: product.toJSON() });
  } catch (err) {
    logger.error('Failed to get product', {
      correlationId: req.correlationId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to fetch product', req.correlationId));
  }
});

// POST /api/v1/products (Admin)
router.post('/', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { sku, name, description, price, categorySlug, imageUrl, active } = req.body;

    if (!name || !description || price === undefined || !categorySlug) {
      res.status(400).json(
        createErrorResponse(
          'VALIDATION_ERROR',
          'name, description, price, and categorySlug are required',
          req.correlationId
        )
      );
      return;
    }

    const parsedPrice = Number(price);
    if (isNaN(parsedPrice) || parsedPrice < 0) {
      res.status(400).json(createErrorResponse('VALIDATION_ERROR', 'price must be >= 0', req.correlationId));
      return;
    }

    const finalSku =
      typeof sku === 'string' && sku.trim()
        ? sku.trim().toUpperCase()
        : `SF-${uuidv4().slice(0, 8).toUpperCase()}`;

    const product = await Product.create({
      sku: finalSku,
      name: String(name).trim(),
      description: String(description).trim(),
      price: parsedPrice,
      categorySlug: String(categorySlug).trim().toLowerCase(),
      imageUrl: imageUrl || `https://picsum.photos/seed/${finalSku}/400/300`,
      active: active !== undefined ? Boolean(active) : true,
    });

    logger.info('Product created', {
      correlationId: req.correlationId,
      productId: product._id.toString(),
      sku: product.sku,
    });

    res.status(201).json({ product: product.toJSON() });
  } catch (err: any) {
    if (err?.code === 11000) {
      res.status(409).json(createErrorResponse('CONFLICT', 'Product with this SKU already exists', req.correlationId));
      return;
    }
    logger.error('Failed to create product', {
      correlationId: req.correlationId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to create product', req.correlationId));
  }
});

// PUT /api/v1/products/:id (Admin)
router.put('/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json(createErrorResponse('VALIDATION_ERROR', 'Invalid product ID', req.correlationId));
      return;
    }

    const updates: Record<string, unknown> = {};
    const { name, description, price, categorySlug, imageUrl, active, sku } = req.body;
    if (name !== undefined) updates.name = String(name).trim();
    if (description !== undefined) updates.description = String(description).trim();
    if (price !== undefined) {
      const parsed = Number(price);
      if (isNaN(parsed) || parsed < 0) {
        res.status(400).json(createErrorResponse('VALIDATION_ERROR', 'price must be >= 0', req.correlationId));
        return;
      }
      updates.price = parsed;
    }
    if (categorySlug !== undefined) updates.categorySlug = String(categorySlug).trim().toLowerCase();
    if (imageUrl !== undefined) updates.imageUrl = String(imageUrl);
    if (active !== undefined) updates.active = Boolean(active);
    if (sku !== undefined) updates.sku = String(sku).trim().toUpperCase();

    const product = await Product.findByIdAndUpdate(id, updates, { new: true, runValidators: true });
    if (!product) {
      res.status(404).json(createErrorResponse('NOT_FOUND', 'Product not found', req.correlationId));
      return;
    }

    logger.info('Product updated', { correlationId: req.correlationId, productId: id });
    res.status(200).json({ product: product.toJSON() });
  } catch (err: any) {
    if (err?.code === 11000) {
      res.status(409).json(createErrorResponse('CONFLICT', 'SKU already exists', req.correlationId));
      return;
    }
    logger.error('Failed to update product', {
      correlationId: req.correlationId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to update product', req.correlationId));
  }
});

// DELETE /api/v1/products/:id (Admin soft delete)
router.delete('/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      res.status(400).json(createErrorResponse('VALIDATION_ERROR', 'Invalid product ID', req.correlationId));
      return;
    }

    const product = await Product.findByIdAndUpdate(id, { active: false }, { new: true });
    if (!product) {
      res.status(404).json(createErrorResponse('NOT_FOUND', 'Product not found', req.correlationId));
      return;
    }

    logger.info('Product deactivated', { correlationId: req.correlationId, productId: id });
    res.status(200).json({ message: 'Product deactivated', product: product.toJSON() });
  } catch (err) {
    logger.error('Failed to delete product', {
      correlationId: req.correlationId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to delete product', req.correlationId));
  }
});

export default router;
