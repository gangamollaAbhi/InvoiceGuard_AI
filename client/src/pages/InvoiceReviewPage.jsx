import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ZoomIn,
  ZoomOut,
  Download,
  RefreshCw,
  Save,
  Send,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Plus,
  Trash2,
  ArrowLeft,
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/common/StatusBadge';
import { formatDate, formatDateInput } from '../utils/formatters';

export default function InvoiceReviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();

  const [invoice, setInvoice] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showRejectModal, setShowRejectModal] = useState(false);
  const [resolutionNotes, setResolutionNotes] = useState({});

  const loadData = async () => {
    try {
      const [invRes, auditRes] = await Promise.all([
        api.get(`/invoices/${id}`),
        api.get(`/invoices/${id}/audit`),
      ]);
      const inv = invRes.data.data.invoice;
      setInvoice(inv);
      setAuditLogs(auditRes.data.data.logs || []);
      setForm({
        vendor: {
          name: inv.vendor?.name || '',
          address: inv.vendor?.address || '',
          email: inv.vendor?.email || '',
          phone: inv.vendor?.phone || '',
          taxId: inv.vendor?.taxId || '',
        },
        invoiceNumber: inv.invoiceNumber || '',
        invoiceDate: formatDateInput(inv.invoiceDate),
        dueDate: formatDateInput(inv.dueDate),
        purchaseOrderNumber: inv.purchaseOrderNumber || '',
        currency: inv.currency || '',
        paymentTerms: inv.paymentTerms || '',
        lineItems: (inv.lineItems || []).map((item) => ({
          description: item.description || '',
          quantity: item.quantity ?? '',
          unitPrice: item.unitPrice ?? '',
          lineTotal: item.lineTotal ?? '',
          evidence: item.evidence || '',
        })),
        subtotal: inv.subtotal ?? '',
        discount: inv.discount ?? 0,
        taxAmount: inv.taxAmount ?? '',
        shippingCharges: inv.shippingCharges ?? 0,
        grandTotal: inv.grandTotal ?? '',
        amountDue: inv.amountDue ?? '',
      });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load invoice');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    let objectUrl = null;
    api
      .get(`/invoices/${id}/preview`, { responseType: 'blob' })
      .then((res) => {
        objectUrl = URL.createObjectURL(res.data);
        setPreviewUrl(objectUrl);
      })
      .catch(() => {});

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const toNum = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
      const payload = {
        vendor: form.vendor,
        invoiceNumber: form.invoiceNumber || null,
        invoiceDate: form.invoiceDate || null,
        dueDate: form.dueDate || null,
        purchaseOrderNumber: form.purchaseOrderNumber || null,
        currency: form.currency || null,
        paymentTerms: form.paymentTerms || null,
        lineItems: form.lineItems.map((li) => ({
          description: li.description,
          quantity: toNum(li.quantity),
          unitPrice: toNum(li.unitPrice),
          lineTotal: toNum(li.lineTotal),
          evidence: li.evidence || null,
        })),
        subtotal: toNum(form.subtotal),
        discount: toNum(form.discount) ?? 0,
        taxAmount: toNum(form.taxAmount),
        shippingCharges: toNum(form.shippingCharges) ?? 0,
        grandTotal: toNum(form.grandTotal),
        amountDue: toNum(form.amountDue),
      };
      await api.patch(`/invoices/${id}`, payload);
      toast.success('Changes saved and revalidated');
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save changes');
    } finally {
      setSaving(false);
    }
  };

  const handleRetryExtraction = async () => {
    setSaving(true);
    try {
      await api.post(`/invoices/${id}/extract`);
      toast.success('AI extraction completed');
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Extraction failed');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitReview = async () => {
    setSaving(true);
    try {
      await api.post(`/invoices/${id}/submit-review`);
      toast.success('Submitted for approval');
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Cannot submit for approval');
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    setSaving(true);
    try {
      await api.post(`/invoices/${id}/approve`);
      toast.success('Invoice approved');
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Approval failed');
    } finally {
      setSaving(false);
    }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) {
      toast.error('Please provide a rejection reason');
      return;
    }
    setSaving(true);
    try {
      await api.post(`/invoices/${id}/reject`, { reason: rejectReason });
      toast.success('Invoice rejected');
      setShowRejectModal(false);
      setRejectReason('');
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Rejection failed');
    } finally {
      setSaving(false);
    }
  };

  const handleResolveDuplicate = async (matchId) => {
    const note = resolutionNotes[matchId];
    if (!note || note.trim().length < 5) {
      toast.error('Please enter a resolution note (min 5 characters)');
      return;
    }
    setSaving(true);
    try {
      await api.post(`/invoices/${id}/resolve-duplicate`, { matchId, resolutionNote: note });
      toast.success('Duplicate match resolved');
      await loadData();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to resolve duplicate');
    } finally {
      setSaving(false);
    }
  };

  if (loading || !invoice || !form) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-900" />
      </div>
    );
  }

  const isLocked = invoice.reviewStatus === 'APPROVED';
  const isBlocked = invoice.validationResults?.status === 'BLOCKED';
  const confidence = invoice.extractionConfidence || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => navigate('/invoices')}
            className="p-2 bg-white border border-slate-200 rounded-lg hover:bg-slate-50"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-bold text-slate-900">
                {invoice.vendor?.name || invoice.originalFileName}
              </h1>
              <StatusBadge status={invoice.validationResults?.status} />
              <StatusBadge status={invoice.reviewStatus} />
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              File: {invoice.originalFileName} • Source: {invoice.extractionSource} • Uploaded{' '}
              {formatDate(invoice.createdAt)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleRetryExtraction}
            disabled={saving || isLocked}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg disabled:opacity-50"
          >
            <RefreshCw className="w-4 h-4" />
            Retry Extraction
          </button>
          <button
            onClick={handleSave}
            disabled={saving || isLocked}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium rounded-lg disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            Save & Revalidate
          </button>
          {invoice.reviewStatus === 'PENDING_REVIEW' && (
            <button
              onClick={handleSubmitReview}
              disabled={saving || isBlocked}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              Submit for Approval
            </button>
          )}
          {user?.role === 'ADMIN' && invoice.reviewStatus !== 'APPROVED' && (
            <>
              <button
                onClick={handleApprove}
                disabled={saving || isBlocked}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium rounded-lg disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                Approve
              </button>
              <button
                onClick={() => setShowRejectModal(true)}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg disabled:opacity-50"
              >
                <XCircle className="w-4 h-4" />
                Reject
              </button>
            </>
          )}
        </div>
      </div>

      {/* Two-Column Review Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT: Document Preview */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 shadow-sm flex flex-col overflow-hidden h-[750px]">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between bg-slate-50">
            <span className="text-sm font-semibold text-slate-800">Original Document</span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setZoom((z) => Math.max(0.5, z - 0.15))}
                className="p-1.5 bg-white border border-slate-200 rounded hover:bg-slate-100"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <span className="text-xs font-medium text-slate-600 w-12 text-center">
                {Math.round(zoom * 100)}%
              </span>
              <button
                onClick={() => setZoom((z) => Math.min(2.5, z + 0.15))}
                className="p-1.5 bg-white border border-slate-200 rounded hover:bg-slate-100"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              {previewUrl && (
                <a
                  href={previewUrl}
                  download={invoice.originalFileName}
                  className="p-1.5 bg-white border border-slate-200 rounded hover:bg-slate-100 ml-1"
                  title="Download"
                >
                  <Download className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-auto bg-slate-100 p-4 flex items-start justify-center">
            {!previewUrl ? (
              <p className="text-sm text-slate-400 mt-10">Preview unavailable</p>
            ) : invoice.mimeType === 'application/pdf' ? (
              <iframe
                src={previewUrl}
                title="Invoice PDF Preview"
                className="w-full h-full bg-white rounded border border-slate-200"
                style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
              />
            ) : (
              <img
                src={previewUrl}
                alt="Invoice Preview"
                className="max-w-full rounded shadow"
                style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
              />
            )}
          </div>
        </div>

        {/* RIGHT: Extracted Data, Validation & Duplicates */}
        <div className="lg:col-span-7 space-y-5">
          {/* Validation Issues */}
          {invoice.validationResults?.issues?.length > 0 && (
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-2">
              <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-500" />
                Validation Findings ({invoice.validationResults.issues.length})
              </h2>
              <div className="space-y-1.5">
                {invoice.validationResults.issues.map((issue, idx) => (
                  <div
                    key={idx}
                    className={`text-xs px-3 py-2 rounded-lg border ${
                      issue.severity === 'ERROR'
                        ? 'bg-red-50 text-red-800 border-red-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    <span className="font-semibold">{issue.code}:</span> {issue.message}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Duplicate Matches */}
          {invoice.duplicateMatches?.length > 0 && (
            <div className="bg-white p-4 rounded-xl border border-red-200 shadow-sm space-y-3">
              <h2 className="text-sm font-semibold text-red-800">
                Duplicate Detection Alerts ({invoice.duplicateMatches.length})
              </h2>
              {invoice.duplicateMatches.map((dup) => (
                <div
                  key={dup._id}
                  className="p-3 rounded-lg bg-red-50/60 border border-red-200 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-red-900">
                      {dup.matchLevel.replace(/_/g, ' ')} — Matched Invoice:{' '}
                      {dup.matchedInvoiceNumber || dup.matchedInvoiceId}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full font-medium ${
                        dup.resolved
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-800'
                      }`}
                    >
                      {dup.resolved ? 'Resolved' : 'Unresolved'}
                    </span>
                  </div>
                  <p className="text-slate-600">
                    Vendor: {dup.matchedVendorName || '—'} • Total: {dup.matchedGrandTotal ?? '—'}{' '}
                    {dup.matchedCurrency || ''}
                  </p>
                  {dup.resolved ? (
                    <p className="text-emerald-700">Resolution: {dup.resolutionNote}</p>
                  ) : (
                    user?.role === 'ADMIN' && (
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          placeholder="Enter resolution note..."
                          value={resolutionNotes[dup._id] || ''}
                          onChange={(e) =>
                            setResolutionNotes({ ...resolutionNotes, [dup._id]: e.target.value })
                          }
                          className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded bg-white text-xs"
                        />
                        <button
                          onClick={() => handleResolveDuplicate(dup._id)}
                          className="px-3 py-1.5 bg-slate-900 text-white rounded text-xs font-medium"
                        >
                          Resolve
                        </button>
                      </div>
                    )
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Vendor & Invoice Details Form */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
              Vendor & Invoice Details
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-600">Vendor Name *</label>
                  <StatusBadge status={confidence.vendorName} />
                </div>
                <input
                  type="text"
                  disabled={isLocked}
                  value={form.vendor.name}
                  onChange={(e) =>
                    setForm({ ...form, vendor: { ...form.vendor, name: e.target.value } })
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-600">Invoice Number *</label>
                  <StatusBadge status={confidence.invoiceNumber} />
                </div>
                <input
                  type="text"
                  disabled={isLocked}
                  value={form.invoiceNumber}
                  onChange={(e) => setForm({ ...form, invoiceNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-600">Invoice Date *</label>
                  <StatusBadge status={confidence.invoiceDate} />
                </div>
                <input
                  type="date"
                  disabled={isLocked}
                  value={form.invoiceDate}
                  onChange={(e) => setForm({ ...form, invoiceDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-600">Due Date</label>
                  <StatusBadge status={confidence.dueDate} />
                </div>
                <input
                  type="date"
                  disabled={isLocked}
                  value={form.dueDate}
                  onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Currency *</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  placeholder="USD"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">PO Number</label>
                <input
                  type="text"
                  disabled={isLocked}
                  value={form.purchaseOrderNumber}
                  onChange={(e) => setForm({ ...form, purchaseOrderNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2">
              <h2 className="text-sm font-semibold text-slate-900">Line Items</h2>
              {!isLocked && (
                <button
                  type="button"
                  onClick={() =>
                    setForm({
                      ...form,
                      lineItems: [
                        ...form.lineItems,
                        { description: '', quantity: 1, unitPrice: 0, lineTotal: 0, evidence: '' },
                      ],
                    })
                  }
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-slate-900"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Item
                </button>
              )}
            </div>

            {form.lineItems.length === 0 ? (
              <p className="text-xs text-slate-400">No line items extracted.</p>
            ) : (
              <div className="space-y-2">
                {form.lineItems.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      placeholder="Description"
                      disabled={isLocked}
                      value={item.description}
                      onChange={(e) => {
                        const next = [...form.lineItems];
                        next[idx].description = e.target.value;
                        setForm({ ...form, lineItems: next });
                      }}
                      className="col-span-5 px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                    />
                    <input
                      type="number"
                      placeholder="Qty"
                      disabled={isLocked}
                      value={item.quantity}
                      onChange={(e) => {
                        const next = [...form.lineItems];
                        next[idx].quantity = e.target.value;
                        setForm({ ...form, lineItems: next });
                      }}
                      className="col-span-2 px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Unit Price"
                      disabled={isLocked}
                      value={item.unitPrice}
                      onChange={(e) => {
                        const next = [...form.lineItems];
                        next[idx].unitPrice = e.target.value;
                        setForm({ ...form, lineItems: next });
                      }}
                      className="col-span-2 px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                    />
                    <input
                      type="number"
                      step="0.01"
                      placeholder="Total"
                      disabled={isLocked}
                      value={item.lineTotal}
                      onChange={(e) => {
                        const next = [...form.lineItems];
                        next[idx].lineTotal = e.target.value;
                        setForm({ ...form, lineItems: next });
                      }}
                      className="col-span-2 px-2.5 py-1.5 border border-slate-300 rounded text-xs"
                    />
                    {!isLocked && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = form.lineItems.filter((_, i) => i !== idx);
                          setForm({ ...form, lineItems: next });
                        }}
                        className="col-span-1 p-1.5 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Financial Summary */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
              Financial Summary
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Subtotal</label>
                <input
                  type="number"
                  step="0.01"
                  disabled={isLocked}
                  value={form.subtotal}
                  onChange={(e) => setForm({ ...form, subtotal: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Discount</label>
                <input
                  type="number"
                  step="0.01"
                  disabled={isLocked}
                  value={form.discount}
                  onChange={(e) => setForm({ ...form, discount: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Tax Amount</label>
                <input
                  type="number"
                  step="0.01"
                  disabled={isLocked}
                  value={form.taxAmount}
                  onChange={(e) => setForm({ ...form, taxAmount: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Shipping</label>
                <input
                  type="number"
                  step="0.01"
                  disabled={isLocked}
                  value={form.shippingCharges}
                  onChange={(e) => setForm({ ...form, shippingCharges: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-600">Grand Total *</label>
                  <StatusBadge status={confidence.grandTotal} />
                </div>
                <input
                  type="number"
                  step="0.01"
                  disabled={isLocked}
                  value={form.grandTotal}
                  onChange={(e) => setForm({ ...form, grandTotal: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Amount Due</label>
                <input
                  type="number"
                  step="0.01"
                  disabled={isLocked}
                  value={form.amountDue}
                  onChange={(e) => setForm({ ...form, amountDue: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>
          </div>

          {/* Audit History */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
              Audit Trail
            </h2>
            <div className="space-y-2 max-h-56 overflow-y-auto">
              {auditLogs.map((log) => (
                <div key={log._id} className="text-xs flex items-start justify-between py-1.5 border-b border-slate-100 last:border-0">
                  <div>
                    <span className="font-semibold text-slate-800">{log.action.replace(/_/g, ' ')}</span>
                    {log.notes && <p className="text-slate-500">{log.notes}</p>}
                    <p className="text-slate-400">By {log.userId?.name || 'System'}</p>
                  </div>
                  <span className="text-slate-400 shrink-0">
                    {new Date(log.timestamp).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Reject Modal */}
      {showRejectModal && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">Reject Invoice</h3>
            <p className="text-sm text-slate-500">
              Please provide a clear reason for rejecting this invoice.
            </p>
            <textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="e.g. Incorrect PO number or unverified vendor..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowRejectModal(false)}
                className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                onClick={handleReject}
                disabled={saving}
                className="px-4 py-2 text-sm bg-red-600 hover:bg-red-700 text-white font-medium rounded-lg"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

