import React, { useEffect, useState } from 'react';
import { apiClient } from '../../api/client';
import { Transaction } from '../../types';
import { OrderStatusBadge } from '../../components/OrderStatusBadge';
import { LoadingSpinner } from '../../components/LoadingSpinner';

export const AdminPaymentsPage: React.FC = () => {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiClient
      .get('/admin/payments', { params: { page, limit: 20 } })
      .then((res) => {
        setTransactions(res.data.transactions || []);
        setTotal(res.data.total || 0);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [page]);

  const totalPages = Math.max(1, Math.ceil(total / 20));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Payment Transactions</h1>
        <p className="text-sm text-gray-500">Audit simulated payment outcomes and failure reasons.</p>
      </div>

      {loading ? (
        <LoadingSpinner label="Loading payment transactions..." />
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50 text-left text-xs font-semibold uppercase text-gray-500">
                <tr>
                  <th className="px-4 py-3">Transaction ID</th>
                  <th className="px-4 py-3">Order ID</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Failure Reason</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {transactions.map((txn) => (
                  <tr key={txn.transactionId}>
                    <td className="px-4 py-3 font-mono text-xs text-gray-600">{txn.transactionId}</td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-500">{txn.orderId}</td>
                    <td className="px-4 py-3 font-semibold text-gray-900">
                      ${txn.amount.toFixed(2)} {txn.currency}
                    </td>
                    <td className="px-4 py-3">
                      <OrderStatusBadge status={txn.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-red-600">{txn.reason || '—'}</td>
                    <td className="px-4 py-3 text-gray-500">
                      {new Date(txn.createdAt).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm disabled:opacity-50"
              >
                Prev
              </button>
              <span className="text-sm text-gray-600">
                Page {page} of {totalPages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm disabled:opacity-50"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
