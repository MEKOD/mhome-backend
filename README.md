# mekod-e-commerce-backend

TypeScript + Express + Prisma (PostgreSQL) tabanlı minimal e-ticaret backend’i.  
Modeller: User, Account (OAuth), Category, Product, ProductImage, Cart, CartItem, Order, OrderItem.

## Özellikler
- 👤 Kullanıcı + OAuth Account (Google vb.)
- 🗂️ Kategori ↔️ Ürün, çoklu ürün görseli
- 🛒 Sepet (Cart/CartItem) – kullanıcı başına tek sepet
- 📦 Sipariş (Order/OrderItem) + ödeme durum alanları
- 💳 Webhook entegrasyon noktası (PayTR/diğerleri için uygun)
- 🧱 Prisma ORM, PostgreSQL, TypeScript

## Hızlı Başlangıç
```bash
git clone https://github.com/MEKOD/mekod-e-commerce-backend
cd mekod-e-commerce-backend
npm install
cp .env.example .env
