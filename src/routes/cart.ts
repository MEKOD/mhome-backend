import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import type { AuthedRequest } from '../middleware/auth.js';

const router = Router();

// GET /cart
router.get('/', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.user!.id;

  // Varsa getir, yoksa boş bir sepete fallback et
  const cart = await prisma.cart.findFirst({
    where: { userId },
    include: { items: { include: { product: true } } },
  });

  res.json(
    cart ?? {
      id: null,
      userId,
      items: [],
      createdAt: null,
      updatedAt: null,
    }
  );
});

// POST /cart/items  { productId, quantity? }
router.post('/items', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const productId = String(req.body?.productId ?? '').trim();
  const qty = Number(req.body?.quantity ?? 1);

  if (!productId || !Number.isFinite(qty) || qty <= 0) {
    return res.status(400).json({ message: 'Invalid productId/quantity' });
  }

  // Ürün var mı?
  const product = await prisma.product.findUnique({ where: { id: productId } });
  if (!product) return res.status(404).json({ message: 'Product not found' });

  // Kullanıcının sepeti yoksa oluştur
  let cart = await prisma.cart.findFirst({ where: { userId } });
  if (!cart) {
    cart = await prisma.cart.create({ data: { userId } });
  }

  // Aynı üründen varsa miktarı arttır, yoksa ekle
  const existing = await prisma.cartItem.findFirst({
    where: { cartId: cart.id, productId },
  });

  if (existing) {
    await prisma.cartItem.update({
      where: { id: existing.id },
      data: { quantity: existing.quantity + qty },
    });
  } else {
    await prisma.cartItem.create({
      data: {
        cartId: cart.id,
        productId,
        quantity: qty,
        unitPrice: product.price, // Decimal → Prisma Decimal, toplarken Number(...) kullanacağız
      },
    });
  }

  const updated = await prisma.cart.findUnique({
    where: { id: cart.id },
    include: { items: { include: { product: true } } },
  });

  return res.status(201).json(updated);
});

// DELETE /cart/items/:productId
router.delete('/items/:productId', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.user!.id;
  const productId = String(req.params.productId ?? '').trim();
  if (!productId) return res.status(400).json({ message: 'Invalid productId' });

  const cart = await prisma.cart.findFirst({ where: { userId } });
  if (!cart) return res.status(204).end();

  await prisma.cartItem.deleteMany({ where: { cartId: cart.id, productId } });
  const updated = await prisma.cart.findUnique({
    where: { id: cart.id },
    include: { items: { include: { product: true } } },
  });

  res.json(updated);
});

export default router;
