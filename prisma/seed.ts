import { prisma } from '../src/lib/prisma.js';
import bcrypt from 'bcryptjs';

async function main() {
  const adminEmail = 'admin@example.com';
  const adminPass = await bcrypt.hash('admin123', 10);

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: { email: adminEmail, password: adminPass, role: 'ADMIN', name: 'Admin' }
  });

  const living = await prisma.category.upsert({
    where: { slug: 'oturma-odasi' },
    update: {},
    create: { name: 'Oturma Odası', slug: 'oturma-odasi' }
  });

  const product = await prisma.product.upsert({
    where: { slug: 'chic-berjer' },
    update: {},
    create: {
      title: 'Chic Berjer',
      slug: 'chic-berjer',
      description: 'Modern çizgiler, yüksek konfor.',
      price: 5499.90,
      stock: 12,
      categoryId: living.id,
      images: { create: [{ url: 'https://picsum.photos/600/600', alt: 'Chic berjer' }] }
    }
  });

  console.log({ admin, living, product });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
}).finally(async () => {
  await prisma.$disconnect();
});
