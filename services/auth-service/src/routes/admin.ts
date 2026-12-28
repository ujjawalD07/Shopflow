import { Router, Request, Response } from 'express';
import { getPool } from '../db';
import { authenticate, requireAdmin } from '../middleware/auth';
import { logger, createErrorResponse } from '../middleware/logger';

const router = Router();

// GET /api/v1/admin/users - list all users (admin only)
router.get('/users', authenticate, requireAdmin, async (req: Request, res: Response) => {
  try {
    const pool = getPool();

    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
    const offset = (page - 1) * limit;

    const countResult = await pool.query('SELECT COUNT(*) FROM users');
    const total = parseInt(countResult.rows[0].count, 10);

    const result = await pool.query(
      `SELECT id, email, full_name, role, created_at, updated_at
       FROM users
       ORDER BY created_at DESC
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    const users = result.rows.map((row) => ({
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));

    logger.info('Admin listed users', {
      correlationId: req.correlationId,
      adminUserId: req.user!.userId,
      page,
      limit,
      total,
    });

    res.status(200).json({
      users,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    logger.error('Failed to list users', {
      correlationId: req.correlationId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(
      createErrorResponse('INTERNAL_ERROR', 'Failed to list users', req.correlationId)
    );
  }
});

export default router;
