import React, { useEffect, useState, useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { apiClient, getErrorMessage } from '../api/client';
import { Order, Transaction } from '../types';
import { OrderStatusBadge } from '../components/OrderStatusBadge';
import { LoadingSpinner } from '../components/LoadingSpinner';

const TIMELINE_STEPS = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED'];

export const OrderDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');

  const fetchOrder = useCallback(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      apiClient.get(`/orders/${id}`),
      apiClient.get(`/payments/order/${id}`).catch(() => ({ data: [] })),
    ])
      .then(([ordRes, payRes]) => {
        setOrder(ordRes.data.order);
        setTransactions(Array.isArray(payRes.data) ? payRes.data : []);
      })
      .catch((err) => setError(getErrorMessage(err, 'Failed to load order')))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  const handleCancel = async () => {
    if (!order) return;
    setCancelling(true);
    setError('');
    try {
      const res = await apiClient.post(`/orders/${order.id}/cancel`);
      setOrder(res.data.order);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to cancel order'));
    } finally {
      setCancelling(false);
    }
  };

  if (loading) return <LoadingSpinner label="Loading order details..." />;
  if (!order) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 text-center">
        <p className="text-red-600">{error || 'Order not found'}</p>
        <Link to="/orders" className="mt-4 inline-block text-sm font-medium text-indigo-600">
          ← Back to orders
        </Link>
      </div>
    );
  }

  const currentStepIdx = TIMELINE_STEPS.indexOf(order.status);
  const canCancel = order.status === 'PENDING' || order.status === 'CONFIRMED';

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
      <Link to="/orders" className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-indigo-600">
        <ArrowLeft className="h-4 w-4" /> Back to orders
      </Link>

      {error && (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>
      )}

      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-200 pb-4">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Order Details</h1>
            <p className="mt-1 font-mono text-xs text-gray-500">ID: {order.id}</p>
            <p className="text-xs text-gray-500">Placed {new Date(order.createdAt).toLocaleString()}</p>
          </div>
          <div className="flex items-center gap-3">
            <OrderStatusBadge status={order.status} />
            {canCancel && (
              <button
                onClick={handleCancel}
                disabled={cancelling}
                className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
              >
                {cancelling ? 'Cancelling...' : 'Cancel Order'}
              </button>
            )}
          </div>
        </div>

        {currentStepIdx >= 0 && (
          <div className="my-6">
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-500">
              Tracking Timeline
            </h2>
            <div className="grid grid-cols-5 gap-2">
              {TIMELINE_STEPS.map((step, idx) => {
                const active = idx <= currentStepIdx;
                return (
                  <div key={step} className="text-center">
                    <div
                      className={`h-2 rounded-full ${active ? 'bg-indigo-600' : 'bg-gray-200'}`}
                    />
                    <span
                      className={`mt-1.5 block text-xs font-medium ${
                        active ? 'text-indigo-700' : 'text-gray-400'
                      }`}
                    >
                      {step}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">Items</h2>
            <div className="mt-3 divide-y divide-gray-100 rounded-lg border border-gray-100">
              {order.items.map((item) => (
                <div key={item.id} className="flex justify-between p-3 text-sm">
                  <div>
                    <p className="font-medium text-gray-900">{item.productName}</p>
                    <p className="text-xs text-gray-500">
                      SKU: {item.sku} · Qty: {item.quantity} × ${item.unitPrice.toFixed(2)}
                    </p>
                  </div>
                  <span className="font-semibold text-gray-900">
                    ${(item.quantity * item.unitPrice).toFixed(2)}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-3 flex justify-between text-base font-bold text-gray-900">
              <span>Total</span>
              <span>${order.totalAmount.toFixed(2)}</span>
            </div>
          </div>

          <div className="space-y-6">
            <div>
              <h2 className="text-sm font-semibold text-gray-900">Shipping Address</h2>
              <div className="mt-2 rounded-lg bg-gray-50 p-3 text-sm text-gray-600">
                <p>{order.shippingAddress.street}</p>
                <p>
                  {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.zip}
                </p>
                <p>{order.shippingAddress.country}</p>
              </div>
            </div>

            <div>
              <h2 className="text-sm font-semibold text-gray-900">Payment Transactions</h2>
              {transactions.length === 0 ? (
                <p className="mt-2 text-sm text-gray-500">No payment records available.</p>
              ) : (
                <div className="mt-2 space-y-2">
                  {transactions.map((txn) => (
                    <div key={txn.transactionId} className="rounded-lg border border-gray-200 p-3 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs text-gray-500">{txn.transactionId}</span>
                        <OrderStatusBadge status={txn.status} />
                      </div>
                      <p className="mt-1 font-medium text-gray-900">
                        ${txn.amount.toFixed(2)} {txn.currency}
                      </p>
                      {txn.reason && <p className="mt-1 text-xs text-red-600">Reason: {txn.reason}</p>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
