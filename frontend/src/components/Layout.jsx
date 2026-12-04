import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  ChefHat,
  CloudOff,
  HeartHandshake,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Utensils,
  Wifi,
  X,
} from 'lucide-react';
import {
  clearStoredSession,
  flushOfflineQueue,
  getStoredSession,
} from '../services/api';
import { getPendingQueue } from '../services/offlineSync';

const NAV_ITEMS = [
  { to: '/student', label: 'Student Portal', icon: Utensils, badge: 'Student' },
  { to: '/warden', label: 'Warden Command', icon: LayoutDashboard, badge: 'Admin' },
  { to: '/kitchen', label: 'Kitchen Display', icon: ChefHat, badge: 'Chef' },
  { to: '/inventory', label: 'Inventory & Procurement', icon: Package },
  { to: '/analytics', label: 'Waste Analytics', icon: BarChart3 },
  { to: '/surplus', label: 'NGO Food Recovery', icon: HeartHandshake },
];

export default function Layout({ title, subtitle, children }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncBanner, setSyncBanner] = useState('');
  const session = getStoredSession();

  const refreshQueueCount = async () => {
    const q = await getPendingQueue();
    setPendingCount(q.length);
  };

  const handleManualSync = async () => {
    if (!navigator.onLine) return;
    setSyncing(true);
    try {
      const res = await flushOfflineQueue();
      setPendingCount(res.remaining);
      if (res.synced > 0) {
        setSyncBanner(`Synchronized ${res.synced} queued offline record(s).`);
        setTimeout(() => setSyncBanner(''), 4000);
        window.dispatchEvent(new CustomEvent('mealwise:synced'));
      }
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    refreshQueueCount();
    const onOnline = () => {
      setIsOnline(true);
      handleManualSync();
    };
    const onOffline = () => setIsOnline(false);
    const onQueueChange = () => refreshQueueCount();

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('mealwise:queue-updated', onQueueChange);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('mealwise:queue-updated', onQueueChange);
    };
  }, []);

  const handleLogout = () => {
    clearStoredSession();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#080f1e] text-slate-100 flex">
      {/* Mobile Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-50 w-72 bg-[#0b1326] border-r border-slate-800/80 flex flex-col transition-transform duration-200 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5 border-b border-slate-800/80 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-950/50">
              <Utensils className="w-5 h-5 text-white" />
            </div>
            <div>
              <div className="font-bold text-lg tracking-tight text-white">MealWise</div>
              <div className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold">
                PARALLAX 2026
              </div>
            </div>
          </Link>
          <button
            className="lg:hidden text-slate-400 hover:text-white"
            onClick={() => setMobileOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto">
          <div className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Operations & Modules
          </div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = location.pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  active
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shadow-sm'
                    : 'text-slate-300 hover:bg-slate-800/60 hover:text-white border border-transparent'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${active ? 'text-emerald-400' : 'text-slate-400'}`} />
                  {item.label}
                </span>
                {item.badge && (
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                      active
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}

          <div className="pt-4 mt-4 border-t border-slate-800/80 space-y-1.5">
            <Link
              to="/"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm text-slate-400 hover:bg-slate-800/60 hover:text-white"
            >
              <Home className="w-4 h-4" />
              Landing Overview
            </Link>
            <Link
              to="/login"
              className="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm text-slate-400 hover:bg-slate-800/60 hover:text-white"
            >
              <UserCheck className="w-4 h-4" />
              Switch Demo Role
            </Link>
          </div>
        </nav>

        {/* Active User Card */}
        <div className="p-4 border-t border-slate-800/80 bg-[#091020]">
          {session ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-emerald-400 uppercase tracking-wide flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  {session.role} Demo
                </div>
                <div className="text-sm font-medium text-white truncate">{session.user_name}</div>
                {session.roll_no && (
                  <div className="text-xs text-slate-400">
                    {session.roll_no} • Room {session.room_number}
                  </div>
                )}
              </div>
              <button
                onClick={handleLogout}
                title="Switch Role"
                className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="block text-center py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-sm font-semibold text-white transition"
            >
              Select Demo Role
            </Link>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-[#080f1e]/90 backdrop-blur-md border-b border-slate-800/80 px-4 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-slate-800/80 text-slate-200 hover:bg-slate-700"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold text-white tracking-tight">{title}</h1>
              {subtitle && <p className="text-xs sm:text-sm text-slate-400">{subtitle}</p>}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Offline / Sync Status Indicator */}
            {!isOnline ? (
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-orange-500/15 border border-orange-500/40 text-orange-300 text-xs font-semibold">
                <CloudOff className="w-3.5 h-3.5" />
                Offline Mode • {pendingCount} Queued
              </span>
            ) : pendingCount > 0 ? (
              <button
                onClick={handleManualSync}
                disabled={syncing}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 text-xs font-semibold hover:bg-amber-500/25 transition"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                {pendingCount} Pending Sync • Click to Sync
              </button>
            ) : (
              <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-medium">
                <Wifi className="w-3.5 h-3.5" />
                Online • Synchronized
              </span>
            )}
          </div>
        </header>

        {syncBanner && (
          <div className="mx-4 sm:mx-8 mt-4 px-4 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-200 text-sm">
            {syncBanner}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
