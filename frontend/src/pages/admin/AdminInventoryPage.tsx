import React, { useEffect, useState, useCallback } from 'react';
import { apiClient, getErrorMessage } from '../../api/client';
import { InventoryInfo } from '../../types';
import { LoadingSpinner } from '../../components/LoadingSpinner';

export const AdminInventoryPage: React.FC = () => {
  const [items, setItems] = useState<InventoryInfo[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const fetchInventory = useCallback(() => {
    setLoading(true);
    apiClient
      .get('/admin/inventory')
      .then((res) => {
        const list: InventoryInfo[] = res.data.items || [];
        setItems(list);
        const map: Record<string, string> = {};
        list.forEach((item) => {
          map[item.productId] = String(item.availableQty);
        });
        setDrafts(map);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchInventory();
  }, [fetchInventory]);

  const handleUpdate = async (item: InventoryInfo) => {
    const qty = parseInt(drafts[item.productId] || '0', 10);
    if (isNaN(qty) || qty < 0) return;

    setSavingId(item.productId);
    setMessage('');
    try {
      await apiClient.put(`/admin/inventory/${item.productId}`, {
        availableQty: qty,
        sku: item.sku,
      });
      setMessage(`Updated stock for ${item.sku} to ${qty}`);
      fetchInventory();
    } catch (err) {
      setMessage(getErrorMessage(err, 'Failed to update stock'));
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Inventory Management</h1>
        <p className="text-sm text-gray-500">Monitor reserved counts and adjust available stock.</p>
      </div>

      {message && (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-sm text-indigo-800">
          {message}
        </div>
      )}

      {loading ? (
        <LoadingSpinner label="Loading inventory..." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-gray-50 text-left text-xs font-semibold uppercase text-gray-500">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Product ID</th>
                <th className="px-4 py-3">Reserved</th>
                <th className="px-4 py-3">Available Qty</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((item) => (
                <tr key={item.productId}>
                  <td className="px-4 py-3 font-mono font-medium text-gray-900">{item.sku}</td>
                  <td className="px-4 py-3 font-mono text-xs text-gray-500">{item.productId}</td>
                  <td className="px-4 py-3 text-gray-700">{item.reservedQty}</td>
                  <td className="px-4 py-3">
                    <input
                      type="number"
                      min="0"
                      value={drafts[item.productId] ?? '0'}
                      onChange={(e) =>
                        setDrafts((prev) => ({ ...prev, [item.productId]: e.target.value }))
                      }
                      className="w-24 rounded-lg border-gray-300 text-sm"
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => handleUpdate(item)}
                      disabled={savingId === item.productId}
                      className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      {savingId === item.productId ? 'Saving...' : 'Update'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
