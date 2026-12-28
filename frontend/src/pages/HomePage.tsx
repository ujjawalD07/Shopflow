import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Search, ShieldCheck, Truck, Zap } from 'lucide-react';
import { apiClient } from '../api/client';
import { Product } from '../types';
import { ProductCard } from '../components/ProductCard';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { useAuth } from '../context/AuthContext';

export const HomePage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/products?search=${encodeURIComponent(q)}` : '/products');
  };

  useEffect(() => {
    apiClient
      .get('/products', { params: { limit: 8, page: 1 } })
      .then((res) => setProducts(res.data.products || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-12 pb-12">
      <section className="bg-gradient-to-br from-indigo-600 via-indigo-700 to-purple-700 text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="max-w-2xl">
            <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
              Microservices E-Commerce
            </span>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">
              Shop the latest tech, gear & essentials
            </h1>
            <p className="mt-4 text-lg text-indigo-100">
              Powered by independent Auth, Product, Inventory, Order, Payment, and Notification services with real-time stock reservation.
            </p>
            <form onSubmit={handleHeroSearch} className="mt-8 flex max-w-lg gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-gray-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search headphones, keyboards, jackets..."
                  className="w-full rounded-lg border-0 bg-white py-2.5 pl-10 pr-4 text-sm text-gray-900 placeholder-gray-400 shadow focus:ring-2 focus:ring-indigo-300"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-indigo-950/80 px-5 py-2.5 text-sm font-semibold text-white shadow hover:bg-indigo-950"
              >
                Search
              </button>
            </form>

            <div className="mt-5 flex flex-wrap gap-4">
              <Link
                to="/products"
                className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-3 text-sm font-semibold text-indigo-600 shadow hover:bg-indigo-50"
              >
                Browse Catalog <ArrowRight className="h-4 w-4" />
              </Link>
              {!user ? (
                <Link
                  to="/register"
                  className="inline-flex items-center rounded-lg border border-white/30 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10"
                >
                  Create Account
                </Link>
              ) : (
                <Link
                  to="/orders"
                  className="inline-flex items-center rounded-lg border border-white/30 px-5 py-3 text-sm font-semibold text-white hover:bg-white/10"
                >
                  My Orders
                </Link>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
          <div className="flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-5">
            <Zap className="h-6 w-6 shrink-0 text-indigo-600" />
            <div>
              <h3 className="font-semibold text-gray-900">Real-Time Stock Locks</h3>
              <p className="mt-1 text-sm text-gray-500">Inventory reservations prevent overselling during concurrent checkouts.</p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-5">
            <ShieldCheck className="h-6 w-6 shrink-0 text-indigo-600" />
            <div>
              <h3 className="font-semibold text-gray-900">Saga Checkout Flow</h3>
              <p className="mt-1 text-sm text-gray-500">Automatic compensating stock release whenever simulated payments fail.</p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-5">
            <Truck className="h-6 w-6 shrink-0 text-indigo-600" />
            <div>
              <h3 className="font-semibold text-gray-900">Async Notifications</h3>
              <p className="mt-1 text-sm text-gray-500">RabbitMQ delivers order confirmations and shipping updates reliably.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <h2 className="text-2xl font-bold text-gray-900">Featured Products</h2>
          <Link to="/products" className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 hover:text-indigo-700">
            View all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <LoadingSpinner label="Loading featured products..." />
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
