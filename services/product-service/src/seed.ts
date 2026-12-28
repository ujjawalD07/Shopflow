import mongoose from 'mongoose';
import { Category } from './models/Category';
import { Product } from './models/Product';
import { logger } from './middleware/logger';

export const SEED_CATEGORIES = [
  { name: 'Electronics', slug: 'electronics', description: 'Audio, smart devices, and daily tech essentials' },
  { name: 'Apparel', slug: 'apparel', description: 'Modern everyday clothing and outerwear' },
  { name: 'Home & Office', slug: 'home-office', description: 'Workspace upgrades and home essentials' },
  { name: 'Accessories', slug: 'accessories', description: 'Bags, wallets, and everyday carry gear' },
  { name: 'Fitness', slug: 'fitness', description: 'Training gear, hydration, and recovery tools' },
  { name: 'Books', slug: 'books', description: 'Engineering, architecture, and design literature' },
];

export const SEED_PRODUCTS = [
  { _id: '650000000000000000000001', sku: 'SF-ELEC-001', name: 'Studio ANC Wireless Headphones', description: 'Active noise-cancelling over-ear headphones with 40-hour battery life and USB-C fast charging.', price: 249.99, categorySlug: 'electronics', imageUrl: '/products/headphones.svg' },
  { _id: '650000000000000000000002', sku: 'SF-ELEC-002', name: 'Mechanical Tactile Keyboard 75%', description: 'Compact hot-swappable aluminum mechanical keyboard with PBT keycaps and wireless multi-host pairing.', price: 149.00, categorySlug: 'electronics', imageUrl: '/products/keyboard.svg' },
  { _id: '650000000000000000000003', sku: 'SF-ELEC-003', name: '4K USB-C Hub & Dock', description: '8-in-1 anodized aluminum USB-C hub with 100W PD pass-through, Gigabit Ethernet, and dual 4K HDMI.', price: 69.50, categorySlug: 'electronics', imageUrl: '/products/usbhub.svg' },
  { _id: '650000000000000000000004', sku: 'SF-ELEC-004', name: 'GaN 100W Travel Charger', description: 'Compact 3-port GaN wall charger capable of powering a laptop, tablet, and phone simultaneously.', price: 54.99, categorySlug: 'electronics', imageUrl: '/products/charger.svg' },
  { _id: '650000000000000000000005', sku: 'SF-APPR-001', name: 'Merino Crewneck Sweater', description: 'Breathable, temperature-regulating extra-fine merino wool sweater tailored for everyday wear.', price: 118.00, categorySlug: 'apparel', imageUrl: '/products/sweater.svg' },
  { _id: '650000000000000000000006', sku: 'SF-APPR-002', name: 'All-Weather Commuter Jacket', description: 'Water-resistant breathable shell jacket with taped seams and hidden zippered utility pockets.', price: 185.00, categorySlug: 'apparel', imageUrl: '/products/jacket.svg' },
  { _id: '650000000000000000000007', sku: 'SF-APPR-003', name: 'Heavyweight Organic Cotton Tee', description: '280gsm combed organic cotton t-shirt with a relaxed boxy silhouette and pre-shrunk finish.', price: 38.00, categorySlug: 'apparel', imageUrl: '/products/tshirt.svg' },
  { _id: '650000000000000000000008', sku: 'SF-HOME-001', name: 'LED Architect Desk Lamp', description: 'Dimmable asymmetrical monitor-friendly desk lamp with adjustable color temperature and touch controls.', price: 79.99, categorySlug: 'home-office', imageUrl: '/products/desklamp.svg' },
  { _id: '650000000000000000000009', sku: 'SF-HOME-002', name: 'Wool Felt Desk Mat', description: 'Large merino wool felt desk pad that protects surfaces and anchors your keyboard and mouse.', price: 42.00, categorySlug: 'home-office', imageUrl: '/products/deskmat.svg' },
  { _id: '650000000000000000000010', sku: 'SF-HOME-003', name: 'Ergonomic Aluminum Laptop Stand', description: 'Precision-milled laptop riser that elevates your screen to eye level and improves airflow.', price: 59.00, categorySlug: 'home-office', imageUrl: '/products/laptopstand.svg' },
  { _id: '650000000000000000000011', sku: 'SF-ACCS-001', name: 'Weatherproof Tech Backpack 24L', description: 'Structured daily commuter backpack with suspended 16-inch laptop sleeve and luggage pass-through.', price: 159.00, categorySlug: 'accessories', imageUrl: '/products/backpack.svg' },
  { _id: '650000000000000000000012', sku: 'SF-ACCS-002', name: 'Minimalist RFID Leather Wallet', description: 'Full-grain vegetable-tanned leather bifold wallet with quick-access pull tab and RFID shielding.', price: 49.00, categorySlug: 'accessories', imageUrl: '/products/wallet.svg' },
  { _id: '650000000000000000000013', sku: 'SF-ACCS-003', name: 'Cable Organizer Tech Pouch', description: 'Compact ballistic-nylon organizer pouch with elastic loops for chargers, SSDs, and adapters.', price: 34.00, categorySlug: 'accessories', imageUrl: '/products/techpouch.svg' },
  { _id: '650000000000000000000014', sku: 'SF-FITN-001', name: 'Insulated Stainless Bottle 32oz', description: 'Double-wall vacuum-insulated bottle keeping drinks ice cold for 24 hours with leakproof chug cap.', price: 32.00, categorySlug: 'fitness', imageUrl: '/products/bottle.svg' },
  { _id: '650000000000000000000015', sku: 'SF-FITN-002', name: 'High-Grip Natural Rubber Yoga Mat', description: '5mm cushioned natural tree rubber mat with alignment markers and non-slip surface.', price: 84.00, categorySlug: 'fitness', imageUrl: '/products/yogamat.svg' },
  { _id: '650000000000000000000016', sku: 'SF-FITN-003', name: 'Deep Tissue Massage Gun', description: 'Quiet brushless-motor percussion massager with 5 speed levels and 4 interchangeable heads.', price: 129.00, categorySlug: 'fitness', imageUrl: '/products/massagegun.svg' },
  { _id: '650000000000000000000017', sku: 'SF-BOOK-001', name: 'Designing Distributed Systems', description: 'Practical patterns and blueprints for building reliable microservices, queues, and resilient APIs.', price: 44.99, categorySlug: 'books', imageUrl: '/products/distbook.svg' },
  { _id: '650000000000000000000018', sku: 'SF-BOOK-002', name: 'Observability Engineering Handbook', description: 'Comprehensive guide to structured logging, distributed tracing, SLOs, and incident readiness.', price: 48.00, categorySlug: 'books', imageUrl: '/products/obsbook.svg' },
];

export async function seedCatalog(): Promise<void> {
  const catCount = await Category.countDocuments();
  if (catCount === 0) {
    await Category.insertMany(SEED_CATEGORIES);
    logger.info('Seeded product categories', { count: SEED_CATEGORIES.length });
  }

  const prodCount = await Product.countDocuments();
  if (prodCount === 0) {
    const docs = SEED_PRODUCTS.map((p) => ({
      _id: new mongoose.Types.ObjectId(p._id),
      sku: p.sku,
      name: p.name,
      description: p.description,
      price: p.price,
      categorySlug: p.categorySlug,
      imageUrl: p.imageUrl,
      active: true,
    }));
    await Product.insertMany(docs);
    logger.info('Seeded product catalog', { count: docs.length });
  } else {
    // Migrate existing seeded products away from random picsum.photos URLs
    await Promise.all(
      SEED_PRODUCTS.map((p) =>
        Product.updateOne(
          { _id: new mongoose.Types.ObjectId(p._id), imageUrl: { $regex: /^https:\/\/picsum\.photos/ } },
          { $set: { imageUrl: p.imageUrl } }
        )
      )
    );
  }
}
