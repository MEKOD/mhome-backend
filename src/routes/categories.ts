import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { productSchema } from '../validation/schemas.js';

const router = Router();

// GET /products
router.get('/', async (req, res) => {
  const { q, categoryId } = req.query as { q?: string; categoryId?: string };
  const products = await prisma.product.findMany({
    where: {
      AND: [
        q ? { OR: [{ title: { contains: q, mode: 'insensitive' } }, { slug: { contains: q, mode: 'insensitive' } }] } : {},
        categoryId ? { categoryId } : {}
      ]
    },
    include: { images: true, category: true },
    orderBy: { createdAt: 'desc' }
  });
  res.json(products);
});

// GET /products/:slug
router.get('/:slug', async (req, res) => {
  const p = await prisma.product.findUnique({
    where: { slug: req.params.slug },
    include: { images: true, category: true }
  });
  if (!p) return res.status(404).json({ message: 'Not found' });
  res.json(p);
});

// POST /products  (ADMIN)
router.post('/', requireAuth, requireAdmin, async (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);

  const { images = [], ...data } = parsed.data;

  const created = await prisma.product.create({
    data: {
      ...data,
      images: { create: images }
    },
    include: { images: true, category: true }
  });
  res.status(201).json(created);
});

// PUT /products/:id  (ADMIN)
router.put('/:id', requireAuth, requireAdmin, async (req, res) => {
  const { images, ...rest } = req.body;
  try {
    const updated = await prisma.product.update({
      where: { id: req.params.id },
      data: rest
    });
    res.json(updated);
  } catch {
    res.status(404).json({ message: 'Not found' });
  }
});

// DELETE /products/:id  (ADMIN)
router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
  try {
    await prisma.product.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch {
    res.status(404).json({ message: 'Not found' });
  }
});

export default router;
