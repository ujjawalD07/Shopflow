import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { getPool } from '../db';
import { authenticate } from '../middleware/auth';
import { logger, createErrorResponse } from '../middleware/logger';

const router = Router();

interface RegisterBody {
  email: string;
  password: string;
  fullName: string;
}

interface LoginBody {
  email: string;
  password: string;
}

function generateToken(userId: string, email: string, role: string): string {
  return jwt.sign({ userId, email, role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

function sanitizeUser(row: Record<string, unknown>) {
  const { password_hash, ...user } = row;
  return {
    id: user.id,
    email: user.email,
    fullName: user.full_name,
    role: user.role,
    createdAt: user.created_at,
    updatedAt: user.updated_at,
  };
}

// POST /api/v1/auth/register
router.post('/register', async (req: Request, res: Response) => {
  try {
    const { email, password, fullName } = req.body as RegisterBody;

    if (!email || !password || !fullName) {
      res.status(400).json(
        createErrorResponse('VALIDATION_ERROR', 'email, password, and fullName are required', req.correlationId)
      );
      return;
    }

    if (typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json(
        createErrorResponse('VALIDATION_ERROR', 'Invalid email format', req.correlationId)
      );
      return;
    }

    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json(
        createErrorResponse('VALIDATION_ERROR', 'Password must be at least 8 characters', req.correlationId)
      );
      return;
    }

    if (typeof fullName !== 'string' || fullName.trim().length === 0) {
      res.status(400).json(
        createErrorResponse('VALIDATION_ERROR', 'fullName cannot be empty', req.correlationId)
      );
      return;
    }

    const pool = getPool();

    // Check if user already exists
    const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
    if (existing.rowCount && existing.rowCount > 0) {
      res.status(409).json(
        createErrorResponse('CONFLICT', 'A user with this email already exists', req.correlationId)
      );
      return;
    }

    const passwordHash = await bcrypt.hash(password, config.bcryptSaltRounds);

    const result = await pool.query(
      `INSERT INTO users (email, password_hash, full_name, role)
       VALUES ($1, $2, $3, 'customer')
       RETURNING *`,
      [email.toLowerCase(), passwordHash, fullName.trim()]
    );

    const user = sanitizeUser(result.rows[0]);
    const token = generateToken(user.id as string, user.email as string, user.role as string);

    logger.info('User registered', {
      correlationId: req.correlationId,
      userId: user.id,
      email: user.email,
    });

    res.status(201).json({ token, user });
  } catch (err) {
    logger.error('Registration failed', {
      correlationId: req.correlationId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(
      createErrorResponse('INTERNAL_ERROR', 'Registration failed', req.correlationId)
    );
  }
});

// POST /api/v1/auth/login
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body as LoginBody;

    if (!email || !password) {
      res.status(400).json(
        createErrorResponse('VALIDATION_ERROR', 'email and password are required', req.correlationId)
      );
      return;
    }

    const pool = getPool();
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);

    if (!result.rowCount || result.rowCount === 0) {
      res.status(401).json(
        createErrorResponse('UNAUTHORIZED', 'Invalid email or password', req.correlationId)
      );
      return;
    }

    const row = result.rows[0];
    const passwordValid = await bcrypt.compare(password, row.password_hash);

    if (!passwordValid) {
      res.status(401).json(
        createErrorResponse('UNAUTHORIZED', 'Invalid email or password', req.correlationId)
      );
      return;
    }

    const user = sanitizeUser(row);
    const token = generateToken(user.id as string, user.email as string, user.role as string);

    logger.info('User logged in', {
      correlationId: req.correlationId,
      userId: user.id,
      email: user.email,
    });

    res.status(200).json({ token, user });
  } catch (err) {
    logger.error('Login failed', {
      correlationId: req.correlationId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(
      createErrorResponse('INTERNAL_ERROR', 'Login failed', req.correlationId)
    );
  }
});

// POST /api/v1/auth/logout
router.post('/logout', authenticate, (req: Request, res: Response) => {
  logger.info('User logged out', {
    correlationId: req.correlationId,
    userId: req.user?.userId,
  });

  res.status(200).json({ message: 'Logged out successfully' });
});

// GET /api/v1/auth/me
router.get('/me', authenticate, async (req: Request, res: Response) => {
  try {
    const pool = getPool();
    const result = await pool.query('SELECT * FROM users WHERE id = $1', [req.user!.userId]);

    if (!result.rowCount || result.rowCount === 0) {
      res.status(404).json(
        createErrorResponse('NOT_FOUND', 'User not found', req.correlationId)
      );
      return;
    }

    const user = sanitizeUser(result.rows[0]);
    res.status(200).json({ user });
  } catch (err) {
    logger.error('Failed to fetch user profile', {
      correlationId: req.correlationId,
      error: err instanceof Error ? err.message : String(err),
    });
    res.status(500).json(
      createErrorResponse('INTERNAL_ERROR', 'Failed to fetch profile', req.correlationId)
    );
  }
});

// GET /api/v1/auth/validate
router.get('/validate', authenticate, (req: Request, res: Response) => {
  res.status(200).json({
    valid: true,
    userId: req.user!.userId,
    role: req.user!.role,
  });
});

export default router;
