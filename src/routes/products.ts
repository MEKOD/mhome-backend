import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { productSchema } from '../validation/schemas.js';

const router = Router();

/**
 * GET /products
 * q: arama (title/slug contains, case-insensitive)
 * categoryId: filtre (opsiyonel)
 * categorySlug: filtre (opsiyonel)
 */
router.get('/', async (req: Request, res: Response) => {
  const { q, categoryId, categorySlug } = req.query as {
    q?: string;
    categoryId?: string;
    categorySlug?: string;
  };

  const products = await prisma.product.findMany({
    where: {
      AND: [
        q
          ? {
              OR: [
                { title: { contains: q, mode: 'insensitive' } },
                { slug:  { contains: q, mode: 'insensitive' } },
              ],
            }
          : {},
        categoryId ? { categoryId } : {},
        categorySlug ? { category: { slug: categorySlug } } : {},
      ],
    },
    include: { images: true, category: true },
    orderBy: { createdAt: 'desc' },
  });

  res.json(products);
});

/**
 * GET /products/:slug
 */
router.get('/:slug', async (req: Request, res: Response) => {
  const p = await prisma.product.findUnique({
    where: { slug: req.params.slug },
    include: { images: true, category: true },
  });
  if (!p) return res.status(404).json({ message: 'Not found' });
  res.json(p);
});

/**
 * POST /products (ADMIN)
 * Body productSchema'a uyar; categoryId veya categorySlug (en az biri) kabul eder.
 */
router.post('/', requireAuth, requireAdmin, async (req: Request, res: Response) => {
  // Body’yi doğrula
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json(parsed.error);

  const { images = [], ...data } = parsed.data as any;

  // Kategori bağlama anahtarı: id varsa id, yoksa slug
  const catId = (data.categoryId ?? '').toString().trim();
  const catSlug = (data.categorySlug ?? '').toString().trim();
  if (!catId && !catSlug) {
    return res.status(400).json({ message: 'Invalid category (id/slug)' });
  }

  try {
    const created = await prisma.product.create({
      data: {
        title: data.title,
        slug: data.slug,
        description: data.description,
        price: data.price,
        stock: data.stock,
        category: {
          // Prisma tipi otomatik çıkarır; type import yok, sorun yok
          connect: catId ? { id: catId } : { slug: catSlug },
        },
        images: { create: images },
      },
      include: { images: true, category: true },
    });

    return res.status(201).json(created);
  } catch (e: any) {
    // Prisma hata kodları
    if (e?.code === 'P2002') {
      return res.status(409).json({ message: 'Duplicate slug' });
    }
    if (e?.code === 'P2003' || e?.code === 'P2025') {
      return res.status(400).json({ message: 'Invalid category' });
    }
    console.error('Create product error:', e);
    return res.status(500).json({ message: 'Internal error' });
  }
});

export default router;
