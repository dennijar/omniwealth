import React, { useEffect } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { Bell, Shield } from 'lucide-react';
import { BottomNav } from './BottomNav';
import { Sidebar } from './Sidebar';
import { GlobalFAB } from './GlobalFAB';
import { useNotificationStore } from '../store/useNotificationStore';

export const Layout: React.FC = () => {
  const unread = useNotificationStore((s) => s.items.filter((item) => !item.read).length);

  useEffect(() => {
    // A leftover Workbox service worker can serve stale bundles in dev.
    if (!import.meta.env.DEV) return;
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.getRegistrations().then((regs) => {
      regs.forEach((r) => r.unregister());
    }).catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-canvas text-ink md:flex">
      <Sidebar />

      {/* Mobile top bar */}
      <div className="fixed inset-x-0 top-0 z-40 border-b border-hairline bg-canvas/80 backdrop-blur-xl md:hidden">
        <div className="flex h-12 items-center justify-between px-4">
          <Link to="/" className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-[9px] bg-accent text-white">
              <Shield size={15} strokeWidth={2.4} />
            </span>
            <span className="text-[17px] font-bold tracking-[-0.02em]">OmniWealth</span>
          </Link>
          <Link
            to="/notifications"
            aria-label={unread > 0 ? `Notifikasi, ${unread} belum dibaca` : 'Notifikasi'}
            className="relative flex h-9 w-9 items-center justify-center rounded-full bg-surface text-muted transition-colors hover:text-ink"
          >
            <Bell size={18} />
            {unread > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-negative px-1 text-[10px] font-bold text-white">
                {unread > 9 ? '9+' : unread}
              </span>
            )}
          </Link>
        </div>
      </div>

      <main className="min-h-screen min-w-0 flex-1 pb-24 pt-12 md:pb-0 md:pt-0">
        <Outlet />
      </main>

      <BottomNav />
      <GlobalFAB />
    </div>
  );
};

export default Layout;
