import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import type { AuthedRequest } from '../middleware/auth.js';

const router = Router();

// POST /orders/checkout
router.post('/checkout', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.user!.id;

  const cart = await prisma.cart.findFirst({
    where: { userId },
    include: { items: true },
  });

  if (!cart || cart.items.length === 0) {
    return res.status(400).json({ message: 'Cart is empty' });
  }

  // it için açık tip ver
  const total = cart.items.reduce(
    (sum: number, it: { unitPrice: unknown; quantity: number }) =>
      sum + Number(it.unitPrice) * it.quantity,
    0
  );

  const order = await prisma.order.create({
    data: {
      userId,
      total,
      status: 'PAID',
      paymentStatus: 'SUCCEEDED',
      items: {
        create: cart.items.map((it: { productId: string; quantity: number; unitPrice: unknown }) => ({
          productId: it.productId,
          quantity: it.quantity,
          // Prisma Decimal olabilir; aynen geçiriyoruz
          unitPrice: it.unitPrice as any,
        })),
      },
    },
    include: { items: { include: { product: true } } },
  });

  await prisma.cartItem.deleteMany({ where: { cartId: cart.id } });

  return res.status(201).json(order);
});

// GET /orders/my
router.get('/my', requireAuth, async (req: AuthedRequest, res) => {
  const userId = req.user!.id;

  const orders = await prisma.order.findMany({
    where: { userId },
    include: { items: { include: { product: true } } },
    orderBy: { createdAt: 'desc' },
  });

  res.json(orders);
});

export default router;
