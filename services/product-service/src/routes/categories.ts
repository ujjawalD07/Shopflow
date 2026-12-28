import { Router, Request, Response } from 'express';
import { Category } from '../models/Category';
import { createErrorResponse, logger } from '../middleware/logger';

const router = Router();

router.get('/', async (req: Request, res: Response) => {
  try {
    const categories = await Category.find().sort({ name: 1 }).lean();
    res.status(200).json({
      categories: categories.map((c) => ({
        id: c._id.toString(),
        name: c.name,
        slug: c.slug,
        description: c.description,
      })),
    });
  } catch (err) {
    logger.error('Failed to list categories', {
      correlationId: req.correlationId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(createErrorResponse('INTERNAL_ERROR', 'Failed to list categories', req.correlationId));
  }
});

export default router;
