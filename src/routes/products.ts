import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { productSchema } from '../validation/schemas.js';

const router = Router();

/** Müşteriye göstereceğimiz alanlar (stock yok) */
const publicProductSelect = {
  id: true,
  title: true,
  slug: true,
  description: true,
  price: true,
  images: { select: { id: true, url: true, alt: true } },
  category: { select: { id: true, name: true, slug: true } },
  createdAt: true,
  updatedAt: true,
} as const;

/**
 * GET /products
 * q: arama (title/slug contains, case-insensitive)
 * categoryId: filtre (opsiyonel)
 * categorySlug: filtre (opsiyonel)
 */
router.get('/', async (req, res) => {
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
                { slug: { contains: q, mode: 'insensitive' } },
              ],
            }
          : {},
        categoryId ? { categoryId } : {},
        categorySlug ? { category: { slug: categorySlug } } : {},
      ],
    },
    select: publicProductSelect, // stock gizli
    orderBy: { createdAt: 'desc' },
  });

  res.json(products);
});

/**
 * GET /products/:slug
 */
router.get('/:slug', async (req, res) => {
  const p = await prisma.product.findUnique({
    where: { slug: req.params.slug },
    select: publicProductSelect, // stock gizli
  });
  if (!p) return res.status(404).json({ message: 'Not found' });
  res.json(p);
});

/**
 * POST /products (ADMIN)
 * Body productSchema'a uyar; ayrıca opsiyonel `categorySlug` desteklenir.
 * categoryId varsa önce onunla bağlanır; yoksa categorySlug ile bağlanır.
 * Dönüşte de stock’u gizleriz.
 */
router.post('/', requireAuth, requireAdmin, async (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json(parsed.error);
  }

  const { images = [], ...data } = parsed.data as any;

  // Hem id hem slug kabul edelim
  const catId = (data.categoryId ?? '').toString().trim();
  const catSlug = (req.body.categorySlug ?? '').toString().trim();

  let connectWhere: { id?: string; slug?: string } | null = null;

  if (catId) {
    const c = await prisma.category.findUnique({ where: { id: catId } });
    if (c) connectWhere = { id: catId };
  }
  if (!connectWhere && catSlug) {
    const c = await prisma.category.findUnique({ where: { slug: catSlug } });
    if (c) connectWhere = { slug: catSlug };
  }
  if (!connectWhere) {
    return res.status(400).json({ message: 'Invalid category (id/slug)' });
  }

  try {
    const created = await prisma.product.create({
      data: {
        title: data.title,
        slug: data.slug,
        description: data.description,
        price: data.price,
        stock: data.stock, // DB'de tutulur ama response’da seçmiyoruz
        category: { connect: connectWhere },
        images: { create: images },
      },
      select: publicProductSelect, // stock gizli
    });

    return res.status(201).json(created);
  } catch (e: any) {
    if (e?.code === 'P2002') return res.status(409).json({ message: 'Duplicate slug' });
    if (e?.code === 'P2003' || e?.code === 'P2025')
      return res.status(400).json({ message: 'Invalid category' });
    console.error('Create product error:', e);
    return res.status(500).json({ message: 'Internal error' });
  }
});

export default router;
