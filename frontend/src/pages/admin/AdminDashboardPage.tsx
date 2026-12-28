import React, { useEffect, useState } from 'react';
import { apiClient } from '../../api/client';
import { AdminStats, Order } from '../../types';
import { OrderStatusBadge } from '../../components/OrderStatusBadge';
import { LoadingSpinner } from '../../components/LoadingSpinner';

export const AdminDashboardPage: React.FC = () => {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [customerCount, setCustomerCount] = useState<number>(0);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiClient.get('/admin/stats'),
      apiClient.get('/admin/users', { params: { page: 1, limit: 1 } }),
      apiClient.get('/admin/orders', { params: { page: 1, limit: 5 } }),
    ])
      .then(([statsRes, usersRes, ordersRes]) => {
        setStats(statsRes.data);
        setCustomerCount(usersRes.data?.pagination?.total || 0);
        setRecentOrders(ordersRes.data?.orders || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSpinner label="Loading admin dashboard..." />;

  const statusEntries = Object.entries(stats?.ordersByStatus || {});

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Admin Dashboard</h1>
        <p className="text-sm text-gray-500">Platform overview across orders, revenue, and customers.</p>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-medium text-gray-500">Total Orders</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">{stats?.totalOrders ?? 0}</p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-medium text-gray-500">Total Revenue</p>
          <p className="mt-2 text-3xl font-bold text-indigo-600">
            ${(stats?.totalRevenue ?? 0).toFixed(2)}
          </p>
        </div>
        <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-medium text-gray-500">Registered Users</p>
          <p className="mt-2 text-3xl font-bold text-gray-900">{customerCount}</p>
        </div>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-semibold text-gray-900">Orders by Status</h2>
        {statusEntries.length === 0 ? (
          <p className="mt-3 text-sm text-gray-500">No order data recorded yet.</p>
        ) : (
          <div className="mt-4 space-y-3">
            {statusEntries.map(([status, count]) => {
              const pct = stats?.totalOrders ? Math.round((count / stats.totalOrders) * 100) : 0;
              return (
                <div key={status}>
                  <div className="mb-1 flex justify-between text-xs font-medium text-gray-600">
                    <span>{status}</span>
                    <span>
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
                    <div className="h-full rounded-full bg-indigo-600" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-base font-semibold text-gray-900">Recent Orders</h2>
        {recentOrders.length === 0 ? (
          <p className="text-sm text-gray-500">No orders placed yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead>
                <tr className="text-left text-xs font-semibold uppercase text-gray-500">
                  <th className="py-2 pr-4">Order ID</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Total</th>
                  <th className="py-2">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {recentOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-3 pr-4 font-mono text-xs text-gray-600">{o.id}</td>
                    <td className="py-3 pr-4">
                      <OrderStatusBadge status={o.status} />
                    </td>
                    <td className="py-3 pr-4 font-medium text-gray-900">${o.totalAmount.toFixed(2)}</td>
                    <td className="py-3 text-gray-500">{new Date(o.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
