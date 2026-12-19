import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FileText,
  CheckCircle2,
  AlertTriangle,
  Ban,
  ThumbsUp,
  ThumbsDown,
  Upload,
} from 'lucide-react';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import api from '../services/api';
import StatusBadge from '../components/common/StatusBadge';
import { formatCurrency, formatDate } from '../utils/formatters';

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [statusDistribution, setStatusDistribution] = useState([]);
  const [monthlyVolume, setMonthlyVolume] = useState([]);
  const [recentInvoices, setRecentInvoices] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.get('/dashboard/stats'), api.get('/dashboard/recent-invoices')])
      .then(([statsRes, recentRes]) => {
        setStats(statsRes.data.data.stats);
        setStatusDistribution(statsRes.data.data.statusDistribution || []);
        setMonthlyVolume(statsRes.data.data.monthlyVolume || []);
        setRecentInvoices(recentRes.data.data.invoices || []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-900" />
      </div>
    );
  }

  const statCards = [
    { label: 'Total Invoices', value: stats?.totalInvoices ?? 0, icon: FileText, color: 'text-slate-700 bg-slate-100' },
    { label: 'Ready for Review', value: stats?.readyForReview ?? 0, icon: CheckCircle2, color: 'text-emerald-700 bg-emerald-50' },
    { label: 'Needs Attention', value: stats?.needsAttention ?? 0, icon: AlertTriangle, color: 'text-amber-700 bg-amber-50' },
    { label: 'Blocked', value: stats?.blocked ?? 0, icon: Ban, color: 'text-red-700 bg-red-50' },
    { label: 'Approved', value: stats?.approved ?? 0, icon: ThumbsUp, color: 'text-emerald-700 bg-emerald-50' },
    { label: 'Rejected', value: stats?.rejected ?? 0, icon: ThumbsDown, color: 'text-red-700 bg-red-50' },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-slate-900 via-indigo-900 to-emerald-900 rounded-2xl p-6 text-white shadow-md flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Accounts Dashboard</h1>
          <p className="text-sm text-indigo-100 mt-0.5">
            Overview of supplier invoice processing and verification
          </p>
        </div>
        <Link
          to="/upload"
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold rounded-xl shadow transition-colors"
        >
          <Upload className="w-4 h-4" />
          Upload Invoice
        </Link>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <div className={`p-1.5 rounded-lg ${card.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="text-2xl font-bold text-slate-900">{card.value}</p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Validation Status Distribution</h2>
          <div className="h-64">
            {statusDistribution.some((d) => d.value > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusDistribution}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={80}
                    label
                  >
                    {statusDistribution.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                No invoice data available yet
              </div>
            )}
          </div>
        </div>

        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Monthly Invoice Volume</h2>
          <div className="h-64">
            {monthlyVolume.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyVolume}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                No monthly volume data yet
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Recent Invoices</h2>
          <Link to="/invoices" className="text-sm font-medium text-slate-600 hover:text-slate-900">
            View all →
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 text-slate-500 text-xs uppercase">
              <tr>
                <th className="px-5 py-3">Vendor</th>
                <th className="px-5 py-3">Invoice #</th>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Total</th>
                <th className="px-5 py-3">Validation</th>
                <th className="px-5 py-3">Approval</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {recentInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-slate-400">
                    No invoices uploaded yet.
                  </td>
                </tr>
              ) : (
                recentInvoices.map((inv) => (
                  <tr key={inv._id} className="hover:bg-slate-50">
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {inv.vendor?.name || inv.originalFileName}
                    </td>
                    <td className="px-5 py-3 text-slate-600">{inv.invoiceNumber || '—'}</td>
                    <td className="px-5 py-3 text-slate-600">{formatDate(inv.invoiceDate)}</td>
                    <td className="px-5 py-3 font-medium text-slate-900">
                      {formatCurrency(inv.grandTotal, inv.currency)}
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={inv.validationResults?.status} />
                    </td>
                    <td className="px-5 py-3">
                      <StatusBadge status={inv.reviewStatus} />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <Link
                        to={`/invoices/${inv._id}`}
                        className="text-slate-900 hover:underline font-medium"
                      >
                        Review
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

