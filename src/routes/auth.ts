import { Router, type Request, type Response } from 'express';
import { prisma } from '../lib/prisma.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';

const router = Router();

type AuthedRequest = Request & { userId?: string; user?: { id: string; role: string } };

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

function signToken(payload: { id: string; role: string }) {
  const secret = process.env.JWT_SECRET || 'dev-secret';
  return jwt.sign(payload, secret, { expiresIn: '7d' });
}

/** POST /auth/register */
router.post('/register', async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);

  const { email, password, name } = parsed.data;

  const exists = await prisma.user.findUnique({ where: { email } });
  if (exists) return res.status(409).json({ message: 'Email already in use' });

  const hash = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: { email, password: hash, name },
  });

  const token = signToken({ id: user.id, role: user.role });
  res.status(201).json({ token, user });
});

/** POST /auth/login */
router.post('/login', async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);

  const { email, password } = parsed.data;

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) return res.status(401).json({ message: 'Invalid credentials' });

  // Şema gereği OAuth kullanıcılarının password'u null olabilir
  if (!user.password) {
    return res
      .status(400)
      .json({ message: 'This account is linked with Google. Use Google Sign-In.' });
  }

  const ok = await bcrypt.compare(password, user.password);
  if (!ok) return res.status(401).json({ message: 'Invalid credentials' });

  const token = signToken({ id: user.id, role: user.role });
  res.json({ token, user });
});

/** GET /auth/me */
router.get('/me', async (req: AuthedRequest, res: Response) => {
  const userId = req.userId || req.user?.id;
  if (!userId) return res.status(401).json({ message: 'Unauthorized' });

  const me = await prisma.user.findUnique({ where: { id: userId } });
  if (!me) return res.status(404).json({ message: 'Not found' });
  res.json(me);
});

export default router;
