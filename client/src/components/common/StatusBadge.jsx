const STATUS_STYLES = {
  READY_FOR_REVIEW: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  NEEDS_ATTENTION: 'bg-amber-50 text-amber-700 border-amber-200',
  BLOCKED: 'bg-red-50 text-red-700 border-red-200',
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REJECTED: 'bg-red-50 text-red-700 border-red-200',
  PENDING_APPROVAL: 'bg-blue-50 text-blue-700 border-blue-200',
  PENDING_REVIEW: 'bg-slate-100 text-slate-700 border-slate-200',
  High: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Medium: 'bg-amber-50 text-amber-700 border-amber-200',
  Low: 'bg-red-50 text-red-700 border-red-200',
  Unavailable: 'bg-slate-100 text-slate-500 border-slate-200',
};

export default function StatusBadge({ status }) {
  if (!status) return null;
  const style = STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200';
  const label = String(status).replace(/_/g, ' ');
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-medium border ${style}`}
    >
      {label}
    </span>
  );
}

