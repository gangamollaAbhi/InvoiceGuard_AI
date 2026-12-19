import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Filter, ChevronLeft, ChevronRight, Upload, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/common/StatusBadge';
import { formatCurrency, formatDate } from '../utils/formatters';

export default function InvoicesPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [invoices, setInvoices] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [validationStatus, setValidationStatus] = useState(
    searchParams.get('validationStatus') || ''
  );
  const [reviewStatus, setReviewStatus] = useState(searchParams.get('reviewStatus') || '');
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);

  useEffect(() => {
    setValidationStatus(searchParams.get('validationStatus') || '');
    setReviewStatus(searchParams.get('reviewStatus') || '');
  }, [searchParams]);

  useEffect(() => {
    setLoading(true);
    const params = { page, limit: 10 };
    if (search) params.search = search;
    if (validationStatus) params.validationStatus = validationStatus;
    if (reviewStatus) params.reviewStatus = reviewStatus;

    api
      .get('/invoices', { params })
      .then((res) => {
        setInvoices(res.data.data.invoices || []);
        setPagination(res.data.data.pagination || { page: 1, totalPages: 1, total: 0 });
      })
      .finally(() => setLoading(false));
  }, [page, search, validationStatus, reviewStatus, refreshKey]);

  const handleDeleteInvoice = async (invoiceId) => {
    if (!window.confirm('Are you sure you want to delete this invoice?')) return;
    try {
      await api.delete(`/invoices/${invoiceId}`);
      toast.success('Invoice deleted');
      setRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete invoice');
    }
  };

  const handleDeleteAll = async () => {
    if (!window.confirm('Delete ALL invoices and audit logs? This cannot be undone.')) return;
    try {
      await api.delete('/invoices/all');
      toast.success('All invoices deleted');
      setRefreshKey((k) => k + 1);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete all invoices');
    }
  };

  const handleFilterSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    const next = {};
    if (search) next.search = search;
    if (validationStatus) next.validationStatus = validationStatus;
    if (reviewStatus) next.reviewStatus = reviewStatus;
    setSearchParams(next);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Invoices</h1>
          <p className="text-sm text-slate-500">
            {pagination.total} total invoice{pagination.total === 1 ? '' : 's'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {user?.role === 'ADMIN' && pagination.total > 0 && (
            <button
              onClick={handleDeleteAll}
              className="inline-flex items-center gap-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg"
            >
              <Trash2 className="w-4 h-4" />
              Delete All
            </button>
          )}
          <Link
            to="/upload"
            className="inline-flex items-center gap-2 px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg"
          >
            <Upload className="w-4 h-4" />
            Upload Invoice
          </Link>
        </div>
      </div>

      <form
        onSubmit={handleFilterSubmit}
        className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-wrap gap-3 items-center"
      >
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search vendor, invoice #, or filename..."
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-slate-900"
          />
        </div>

        <select
          value={validationStatus}
          onChange={(e) => {
            setValidationStatus(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
        >
          <option value="">All Validation Statuses</option>
          <option value="READY_FOR_REVIEW">Ready for Review</option>
          <option value="NEEDS_ATTENTION">Needs Attention</option>
          <option value="BLOCKED">Blocked</option>
        </select>

        <select
          value={reviewStatus}
          onChange={(e) => {
            setReviewStatus(e.target.value);
            setPage(1);
          }}
          className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
        >
          <option value="">All Approval Statuses</option>
          <option value="PENDING_REVIEW">Pending Review</option>
          <option value="PENDING_APPROVAL">Pending Approval</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </select>

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-medium rounded-lg"
        >
          <Filter className="w-4 h-4" />
          Apply
        </button>
      </form>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase whitespace-nowrap">
              <tr>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3">Invoice #</th>
                <th className="px-4 py-3">Invoice Date</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Upload Date</th>
                <th className="px-4 py-3">Validation</th>
                <th className="px-4 py-3">Approval</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-slate-400">
                    Loading invoices...
                  </td>
                </tr>
              ) : invoices.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-8 text-center text-slate-400">
                    No matching invoices found.
                  </td>
                </tr>
              ) : (
                invoices.map((inv) => (
                  <tr key={inv._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-900 max-w-[200px] truncate" title={inv.vendor?.name || inv.originalFileName}>
                      {inv.vendor?.name || inv.originalFileName}
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{inv.invoiceNumber || '—'}</td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{formatDate(inv.invoiceDate)}</td>
                    <td className="px-4 py-3 font-medium text-slate-900 whitespace-nowrap">
                      {formatCurrency(inv.grandTotal, inv.currency)}
                    </td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{formatDate(inv.createdAt)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge status={inv.validationResults?.status} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusBadge status={inv.reviewStatus} />
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        <Link
                          to={`/invoices/${inv._id}`}
                          className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-md"
                        >
                          Review
                        </Link>
                        {inv.reviewStatus !== 'APPROVED' && (
                          <button
                            onClick={() => handleDeleteInvoice(inv._id)}
                            className="p-1.5 text-red-600 hover:bg-red-50 rounded-md inline-flex items-center"
                            title="Delete Invoice"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {pagination.totalPages > 1 && (
          <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-sm text-slate-600">
            <span>
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="p-1.5 border border-slate-300 rounded-lg disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="p-1.5 border border-slate-300 rounded-lg disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

