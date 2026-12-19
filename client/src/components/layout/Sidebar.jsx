import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  FileText,
  Upload,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  History,
  Settings,
  ShieldCheck,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export default function Sidebar() {
  const { user, logout } = useAuth();

  const navItems = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/invoices', label: 'All Invoices', icon: FileText },
    { to: '/upload', label: 'Upload Invoice', icon: Upload },
    { to: '/invoices?validationStatus=NEEDS_ATTENTION', label: 'Needs Attention', icon: AlertTriangle },
    { to: '/invoices?reviewStatus=APPROVED', label: 'Approved', icon: CheckCircle2 },
    { to: '/invoices?reviewStatus=REJECTED', label: 'Rejected', icon: XCircle },
  ];

  if (user?.role === 'ADMIN') {
    navItems.push({ to: '/audit-logs', label: 'Audit Logs', icon: History });
    navItems.push({ to: '/settings', label: 'Settings', icon: Settings });
  }

  return (
    <aside className="w-64 bg-slate-900 text-slate-100 flex flex-col sticky top-0 h-screen overflow-y-auto shrink-0">
      <div className="p-5 border-b border-slate-800 flex items-center gap-3">
        <div className="p-2 bg-emerald-500/10 rounded-lg border border-emerald-500/30">
          <ShieldCheck className="w-6 h-6 text-emerald-400" />
        </div>
        <div>
          <h1 className="font-bold text-base tracking-tight text-white">InvoiceGuard AI</h1>
          <p className="text-xs text-slate-400">City Council Accounts</p>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.label}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800">
        <div className="mb-3 px-2">
          <p className="text-sm font-medium text-white truncate">{user?.name}</p>
          <p className="text-xs text-slate-400 truncate">{user?.email}</p>
          <span className="inline-block mt-1 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider bg-slate-800 text-emerald-400 rounded">
            {user?.role}
          </span>
        </div>
        <button
          onClick={logout}
          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-300 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
}

