import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { categorySchema } from '../validation/schemas.js';

const router = Router();

// GET /categories
router.get('/', async (req: Request, res: Response) => {
  const { q } = req.query as { q?: string };
  const categories = await prisma.category.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q, mode: 'insensitive' } },
            { slug: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {},
    orderBy: { createdAt: 'desc' },
  });
  res.json(categories);
});

// GET /categories/:slug
router.get('/:slug', async (req: Request, res: Response) => {
  const cat = await prisma.category.findUnique({
    where: { slug: req.params.slug },
  });
  if (!cat) return res.status(404).json({ message: 'Not found' });
  res.json(cat);
});

// POST /categories (ADMIN)
router.post('/', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);

  try {
    const created = await prisma.category.create({
      data: { name: parsed.data.name, slug: parsed.data.slug },
    });
    return res.status(201).json(created);
  } catch (e: any) {
    if (e?.code === 'P2002') return res.status(409).json({ message: 'Duplicate slug' });
    console.error('Create category error:', e);
    return res.status(500).json({ message: 'Internal error' });
  }
});

export default router;
