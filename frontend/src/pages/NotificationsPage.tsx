import React, { useEffect, useState } from 'react';
import { Bell, CheckCircle2, AlertTriangle, Truck } from 'lucide-react';
import { apiClient } from '../api/client';
import { NotificationItem } from '../types';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { EmptyState } from '../components/EmptyState';

function eventIcon(type: string) {
  if (type === 'order.confirmed') return <CheckCircle2 className="h-5 w-5 text-emerald-600" />;
  if (type === 'order.payment_failed' || type === 'order.cancelled') {
    return <AlertTriangle className="h-5 w-5 text-red-600" />;
  }
  if (type === 'order.shipped') return <Truck className="h-5 w-5 text-indigo-600" />;
  return <Bell className="h-5 w-5 text-gray-500" />;
}

export const NotificationsPage: React.FC = () => {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get('/notifications')
      .then((res) => setNotifications(res.data.notifications || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="mb-6 text-2xl font-bold text-gray-900">Notifications</h1>

      {loading ? (
        <LoadingSpinner label="Loading notifications..." />
      ) : notifications.length === 0 ? (
        <EmptyState
          title="No notifications yet"
          description="Order confirmations, payment alerts, and shipping updates will appear here asynchronously via RabbitMQ."
        />
      ) : (
        <div className="space-y-3">
          {notifications.map((n) => (
            <div
              key={n.id}
              className="flex items-start gap-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm"
            >
              <div className="mt-0.5">{eventIcon(n.eventType)}</div>
              <div className="flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-indigo-600">
                    {n.eventType}
                  </span>
                  <span className="text-xs text-gray-400">
                    {new Date(n.createdAt).toLocaleString()}
                  </span>
                </div>
                <p className="mt-1 text-sm text-gray-800">{n.message}</p>
                <p className="mt-1 font-mono text-xs text-gray-400">Order: {n.orderId}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
