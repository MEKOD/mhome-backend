// src/utils/selects.ts
export const publicProductSelect = {
  id: true,
  title: true,
  slug: true,
  description: true,
  price: true,
  // isAvailable alanın varsa eklemek istersen açabilirsin:
  // isAvailable: true,

  images: { select: { id: true, url: true, alt: true } },
  category: { select: { id: true, name: true, slug: true } },
  createdAt: true,
  updatedAt: true,
} as const;
