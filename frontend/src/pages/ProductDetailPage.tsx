import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ShoppingCart, Check } from 'lucide-react';
import { apiClient, getErrorMessage } from '../api/client';
import { InventoryInfo, Product } from '../types';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { LoadingSpinner } from '../components/LoadingSpinner';

export const ProductDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { addToCart } = useCart();
  const navigate = useNavigate();

  const [product, setProduct] = useState<Product | null>(null);
  const [inventory, setInventory] = useState<InventoryInfo | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [added, setAdded] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      apiClient.get(`/products/${id}`),
      apiClient.get(`/inventory/${id}`).catch(() => ({ data: null })),
    ])
      .then(([prodRes, invRes]) => {
        setProduct(prodRes.data.product);
        setInventory(invRes.data);
      })
      .catch((err) => setError(getErrorMessage(err, 'Failed to load product')))
      .finally(() => setLoading(false));
  }, [id]);

  const handleAddToCart = async () => {
    if (!product) return;
    if (!user) {
      navigate('/login');
      return;
    }
    await addToCart(product.id, quantity);
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  };

  if (loading) return <LoadingSpinner label="Loading product details..." />;
  if (error || !product) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-center">
        <p className="text-red-600">{error || 'Product not found'}</p>
        <Link to="/products" className="mt-4 inline-block text-sm font-medium text-indigo-600">
          ← Back to products
        </Link>
      </div>
    );
  }

  const available = inventory?.availableQty ?? 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/products" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-indigo-600">
        <ArrowLeft className="h-4 w-4" /> Back to products
      </Link>

      <div className="grid grid-cols-1 gap-8 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm md:grid-cols-2 lg:p-8">
        <div className="overflow-hidden rounded-xl bg-gray-100">
          <img
            src={product.imageUrl || `https://picsum.photos/seed/${product.sku}/600/450`}
            alt={product.name}
            className="h-full w-full object-cover"
          />
        </div>

        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold capitalize text-indigo-700">
              {product.categorySlug.replace('-', ' ')}
            </span>
            <span className="text-xs text-gray-400">SKU: {product.sku}</span>
          </div>

          <h1 className="mt-3 text-3xl font-bold text-gray-900">{product.name}</h1>
          <p className="mt-4 text-2xl font-bold text-indigo-600">${product.price.toFixed(2)}</p>
          <p className="mt-4 leading-relaxed text-gray-600">{product.description}</p>

          <div className="mt-6 rounded-lg bg-gray-50 p-4 text-sm">
            {inventory ? (
              available > 0 ? (
                <span className="font-medium text-emerald-700">In Stock ({available} available)</span>
              ) : (
                <span className="font-medium text-red-600">Out of Stock</span>
              )
            ) : (
              <span className="text-gray-500">Inventory status unavailable</span>
            )}
          </div>

          <div className="mt-8 flex items-center gap-4">
            <div className="flex items-center rounded-lg border border-gray-300">
              <button
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="px-3 py-2 text-gray-600 hover:bg-gray-100"
              >
                -
              </button>
              <span className="w-10 text-center text-sm font-medium">{quantity}</span>
              <button
                onClick={() => setQuantity((q) => Math.min(Math.max(available, 1), q + 1))}
                className="px-3 py-2 text-gray-600 hover:bg-gray-100"
              >
                +
              </button>
            </div>

            <button
              onClick={handleAddToCart}
              disabled={inventory !== null && available === 0}
              className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-6 py-2.5 text-sm font-semibold text-white transition ${
                added ? 'bg-emerald-600' : 'bg-indigo-600 hover:bg-indigo-700 disabled:bg-gray-300'
              }`}
            >
              {added ? (
                <>
                  <Check className="h-4 w-4" /> Added to Cart
                </>
              ) : (
                <>
                  <ShoppingCart className="h-4 w-4" /> Add to Cart
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
