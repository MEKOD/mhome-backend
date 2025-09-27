// backend/src/routes/payments.ts
import express, { Router } from 'express';
import axios from 'axios';
import crypto from 'crypto';
import { prisma } from '../lib/prisma.js';
import { requireAuth, AuthedRequest } from '../middleware/auth.js';

const router = Router();

/* ---------------- PAYTR CONFIG ---------------- */
const PAYTR = {
  merchantId: process.env.PAYTR_MERCHANT_ID ?? '',
  merchantKey: process.env.PAYTR_MERCHANT_KEY ?? '',
  merchantSalt: process.env.PAYTR_MERCHANT_SALT ?? '',
  successUrl: process.env.PAYTR_SUCCESS_URL ?? 'http://localhost:3000/pay/success',
  failUrl: process.env.PAYTR_FAIL_URL ?? 'http://localhost:3000/pay/fail',
  sandbox: (process.env.PAYTR_SANDBOX ?? '1') === '1',
};
if (!PAYTR.merchantId || !PAYTR.merchantKey || !PAYTR.merchantSalt) {
  // Uygulama ayağa kalksın ama log bırakalım
  console.warn('[PAYTR] Merchant bilgileriniz .env içinde eksik görünüyor.');
}

/* ---------------- HELPERS ---------------- */
function buildPaytrToken(input: {
  merchantId: string;
  userIp: string;
  merchantOid: string;
  email: string;
  paymentAmountKurus: number;
  merchantSalt: string;
  merchantKey: string;
}) {
  const { merchantId, userIp, merchantOid, email, paymentAmountKurus, merchantSalt, merchantKey } =
    input;

  // Dokümana göre token stringi:
  // merchant_id + user_ip + merchant_oid + email + payment_amount + merchant_salt
  const hashStr =
    merchantId + userIp + merchantOid + email + String(paymentAmountKurus) + merchantSalt;

  return crypto.createHmac('sha256', merchantKey).update(hashStr).digest('base64');
}

function clientIp(req: express.Request): string {
  const xfwd = (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0]?.trim();
  return xfwd || req.socket.remoteAddress || '127.0.0.1';
}

/* ===================== ROUTES ===================== */

/**
 * POST /checkout
 * Sepetten tutar hesaplanır, PENDING sipariş oluşturulur,
 * PayTR token alınır ve frontend’e iFrame URL döner.
 */
router.post('/checkout', requireAuth, async (req: AuthedRequest, res) => {
  const user = req.user!;
  const email: string = user.email ?? 'customer@example.com';

  // Sepeti çek
  const cart = await prisma.cart.findFirst({
    where: { userId: user.id },
    include: { items: { include: { product: true } } },
  });
  if (!cart || cart.items.length === 0) {
    return res.status(400).json({ message: 'Cart is empty' });
  }

  // Toplam ve basket (PayTR base64 JSON bekler)
  const items = cart.items as Array<{
    unitPrice: any;
    quantity: number;
    productId: string;
    product: { title: string };
  }>;

  const total = items.reduce((sum: number, it) => sum + Number(it.unitPrice) * it.quantity, 0);
  const paymentAmountKurus = Math.round(total * 100);

  const basket: [string, string, string][] = items.map((it) => [
    it.product.title,
    String(Number(it.unitPrice)), // birim fiyat TL
    String(it.quantity),
  ]);
  const basketBase64 = Buffer.from(JSON.stringify(basket)).toString('base64');

  // Siparişi PENDING aç
  const order = await prisma.order.create({
    data: {
      userId: user.id,
      total,
      status: 'PENDING',
      paymentStatus: 'INITIATED',
      items: {
        create: items.map((it) => ({
          productId: it.productId,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
        })),
      },
    },
  });

  const merchantOid = order.id;
  const userIp = clientIp(req);

  // PAYTR token & payload
  const paytr_token = buildPaytrToken({
    merchantId: PAYTR.merchantId,
    userIp,
    merchantOid,
    email,
    paymentAmountKurus,
    merchantSalt: PAYTR.merchantSalt,
    merchantKey: PAYTR.merchantKey,
  });

  const payload = new URLSearchParams({
    merchant_id: PAYTR.merchantId,
    user_ip: userIp,
    merchant_oid: merchantOid,
    email,
    payment_amount: String(paymentAmountKurus),
    paytr_token,
    merchant_ok_url: PAYTR.successUrl,
    merchant_fail_url: PAYTR.failUrl,
    timeout_limit: '15',
    currency: 'TL',
    test_mode: PAYTR.sandbox ? '1' : '0',
    // optional ama güzel olur:
    user_name: 'Musteri',
    user_address: 'Adres',
    user_phone: '0000000000',
    basket: basketBase64,
  });

  // PayTR’dan token al
  const paytrRes = await axios.post('https://www.paytr.com/odeme/api/get-token', payload, {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    timeout: 15000,
  });

  if (paytrRes.data?.status !== 'success') {
    console.error('[PAYTR] token error:', paytrRes.data);
    return res.status(502).json({ message: 'Payment init failed', detail: paytrRes.data });
  }

  const token: string = paytrRes.data.token;
  const iframeUrl = `https://www.paytr.com/odeme/guvenli/${token}`;

  return res.status(201).json({
    orderId: order.id,
    token,
    iframeUrl,
  });
});

/**
 * POST /paytr/webhook
 * PayTR sonucunu bildirir. İmzayı doğrula, siparişi güncelle.
 * PayTR bu endpoint’e application/x-www-form-urlencoded ile çağrı yapar.
 */
router.post(
  '/paytr/webhook',
  express.urlencoded({ extended: false }),
  async (req: express.Request, res: express.Response) => {
    try {
      const {
        merchant_oid,
        status,
        total_amount,
        hash,
      }: { merchant_oid: string; status: 'success' | 'failed'; total_amount: string; hash: string } =
        req.body;

      // İmza doğrulama
      const verifyStr = merchant_oid + PAYTR.merchantSalt + status + total_amount;
      const verifyHash = crypto.createHmac('sha256', PAYTR.merchantKey).update(verifyStr).digest('base64');

      if (verifyHash !== hash) {
        console.error('[PAYTR] webhook invalid signature');
        return res.status(400).send('invalid-signature');
      }

      // Sipariş güncelle
      if (status === 'success') {
        await prisma.order.update({
          where: { id: merchant_oid },
          data: { status: 'PAID', paymentStatus: 'SUCCEEDED', paymentRef: 'paytr' },
        });
      } else {
        await prisma.order.update({
          where: { id: merchant_oid },
          data: { status: 'CANCELLED', paymentStatus: 'FAILED', paymentRef: 'paytr' },
        });
      }

      return res.send('OK');
    } catch (e) {
      console.error('[PAYTR] webhook error:', e);
      return res.status(500).send('error');
    }
  }
);

export default router;
