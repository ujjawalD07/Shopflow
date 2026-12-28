import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { apiClient, getErrorMessage } from '../api/client';
import { useCart } from '../context/CartContext';
import { EmptyState } from '../components/EmptyState';

export const CheckoutPage: React.FC = () => {
  const { cart, refreshCart } = useCart();
  const navigate = useNavigate();

  const [street, setStreet] = useState('742 Evergreen Terrace');
  const [city, setCity] = useState('San Francisco');
  const [state, setState] = useState('CA');
  const [zip, setZip] = useState('94107');
  const [country, setCountry] = useState('USA');
  const [simulatePaymentFailure, setSimulatePaymentFailure] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <EmptyState
          title="Nothing to checkout"
          description="Your shopping cart is currently empty."
          actionLabel="Browse Products"
          actionTo="/products"
        />
      </div>
    );
  }

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    const idempotencyKey = crypto.randomUUID();

    try {
      const res = await apiClient.post(
        '/orders',
        {
          shippingAddress: { street, city, state, zip, country },
          simulatePaymentFailure,
        },
        { headers: { 'Idempotency-Key': idempotencyKey } }
      );
      await refreshCart();
      navigate(`/orders/${res.data.order.id}`);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 402 && err.response.data?.order?.id) {
        await refreshCart();
        navigate(`/orders/${err.response.data.order.id}`);
        return;
      }
      setError(getErrorMessage(err, 'Failed to place order'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-6 text-2xl font-bold text-gray-900">Checkout</h1>

      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <form
          onSubmit={handlePlaceOrder}
          className="space-y-5 rounded-xl border border-gray-200 bg-white p-6 lg:col-span-2"
        >
          <h2 className="text-lg font-semibold text-gray-900">Shipping Address</h2>

          <div>
            <label className="block text-sm font-medium text-gray-700">Street Address</label>
            <input
              required
              value={street}
              onChange={(e) => setStreet(e.target.value)}
              className="mt-1 w-full rounded-lg border-gray-300 text-sm focus:border-indigo-500 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-gray-700">City</label>
              <input
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 w-full rounded-lg border-gray-300 text-sm focus:border-indigo-500 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">State / Province</label>
              <input
                required
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="mt-1 w-full rounded-lg border-gray-300 text-sm focus:border-indigo-500 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-gray-700">ZIP / Postal Code</label>
              <input
                required
                value={zip}
                onChange={(e) => setZip(e.target.value)}
                className="mt-1 w-full rounded-lg border-gray-300 text-sm focus:border-indigo-500 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Country</label>
              <input
                required
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="mt-1 w-full rounded-lg border-gray-300 text-sm focus:border-indigo-500 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
            <label className="flex items-center gap-2.5 text-sm font-medium text-amber-900">
              <input
                type="checkbox"
                checked={simulatePaymentFailure}
                onChange={(e) => setSimulatePaymentFailure(e.target.checked)}
                className="rounded border-amber-400 text-indigo-600 focus:ring-indigo-500"
              />
              Simulate Payment Failure (tests Saga inventory rollback & failure notification)
            </label>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-lg bg-indigo-600 px-4 py-3 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {submitting ? 'Processing Order...' : `Place Order — $${cart.totalAmount.toFixed(2)}`}
          </button>
        </form>

        <div className="h-fit rounded-xl border border-gray-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-gray-900">Order Summary</h2>
          <div className="mt-4 divide-y divide-gray-100">
            {cart.items.map((item) => (
              <div key={item.productId} className="flex justify-between py-2.5 text-sm">
                <div>
                  <p className="font-medium text-gray-900">{item.productName}</p>
                  <p className="text-xs text-gray-500">Qty: {item.quantity}</p>
                </div>
                <span className="font-medium text-gray-900">${item.lineTotal.toFixed(2)}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 flex justify-between border-t border-gray-200 pt-4 text-base font-bold text-gray-900">
            <span>Total</span>
            <span>${cart.totalAmount.toFixed(2)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
