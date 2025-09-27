// src/validation/schemas.ts
import { z } from 'zod';

/** helpers */
const numberish = z
  .union([z.number(), z.string()])
  .transform((v) => Number(v))
  .refine((v) => Number.isFinite(v), { message: 'Invalid number' });

const intish = z
  .union([z.number().int(), z.string()])
  .transform((v) => Number(v))
  .refine((v) => Number.isInteger(v), { message: 'Invalid integer' });

/** AUTH */
export const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6).max(72),
  name: z.string().trim().min(1).optional(),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6).max(72),
});

/** CATEGORY */
export const categorySchema = z.object({
  name: z.string().trim().min(1),
  slug: z.string().trim().min(1),
});

/** CART */
export const cartItemSchema = z.object({
  productId: z.string().trim().min(1),
  quantity: intish.refine((v) => v > 0, { message: 'Quantity must be > 0' }),
});

/** PRODUCT */
export const productSchema = z
  .object({
    title: z.string().trim().min(1),
    slug: z.string().trim().min(1),
    description: z.string().trim().optional(),
    price: numberish, // 1299.90 ya da "1299.90" kabul
    stock: intish.refine((v) => v >= 0, { message: 'Stock must be >= 0' }),
    images: z
      .array(
        z.object({
          url: z.string().url(),
          alt: z.string().optional(),
        }),
      )
      .default([]),

    // Bağlamak için iki seçenek: id veya slug (ikisi de opsiyonel)
    categoryId: z.string().trim().optional(),
    categorySlug: z.string().trim().optional(),
  })
  // En az birinin gelmesini şart koş
  .refine((d) => Boolean(d.categoryId || d.categorySlug), {
    path: ['category'],
    message: 'Either categoryId or categorySlug is required',
  });
