import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Activity, Bell, Brain, House, Settings, Shield, TrendingUp, Wallet,
} from 'lucide-react';
import { useNotificationStore } from '../store/useNotificationStore';
import { useAuthStore } from '../store/useAuthStore';
import { isSupabaseConfigured } from '../lib/supabase';

type NavItem = {
  label: string;
  to: string;
  icon: React.ReactNode;
  end?: boolean;
  badge?: React.ReactNode;
};

const primary: NavItem[] = [
  { label: 'Ringkasan', to: '/', icon: <House size={19} />, end: true },
  { label: 'Kas & Bank', to: '/fiat', icon: <Wallet size={19} /> },
  { label: 'Investasi', to: '/invest', icon: <TrendingUp size={19} /> },
  { label: 'Pasar', to: '/markets', icon: <Activity size={19} /> },
  { label: 'Wawasan', to: '/insights', icon: <Brain size={19} /> },
];

const linkBase =
  'flex items-center gap-3 rounded-[12px] px-3 py-2.5 text-[15px] font-medium transition-colors';

export function Sidebar() {
  const unread = useNotificationStore((s) => s.items.filter((item) => !item.read).length);
  const email = useAuthStore((s) => s.user?.email ?? '');

  const account: NavItem[] = [
    {
      label: 'Notifikasi',
      to: '/notifications',
      icon: <Bell size={19} />,
      badge: unread > 0 ? (
        <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-negative px-1.5 text-[11px] font-bold text-white tabular">
          {unread > 9 ? '9+' : unread}
        </span>
      ) : undefined,
    },
    { label: 'Pengaturan', to: '/settings', icon: <Settings size={19} /> },
  ];

  const renderItem = (item: NavItem) => (
    <NavLink
      key={item.to}
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        `${linkBase} ${isActive ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-white/[0.05] hover:text-ink'}`
      }
    >
      <span className="flex-shrink-0">{item.icon}</span>
      <span className="flex-1">{item.label}</span>
      {item.badge}
    </NavLink>
  );

  return (
    <aside className="sticky top-0 hidden h-screen w-[248px] flex-shrink-0 flex-col border-r border-hairline bg-[#0c0c0e] md:flex">
      <div className="flex items-center gap-3 px-5 pb-5 pt-7">
        <div className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-accent text-white">
          <Shield size={18} strokeWidth={2.4} />
        </div>
        <span className="text-[19px] font-bold tracking-[-0.02em] text-ink">OmniWealth</span>
      </div>

      <nav className="flex-1 space-y-1 px-3 py-2" aria-label="Navigasi utama">
        {primary.map(renderItem)}
        <div className="px-3 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-[0.08em] text-faint">Akun</div>
        {account.map(renderItem)}
      </nav>

      <div className="border-t border-hairline px-5 py-4">
        <div className="flex items-center gap-2 text-[12px] text-muted">
          <span className={`h-2 w-2 rounded-full ${isSupabaseConfigured ? 'bg-positive' : 'bg-warning'}`} />
          {isSupabaseConfigured ? 'Tersinkron ke cloud' : 'Mode lokal'}
        </div>
        {email && <p className="mt-1.5 truncate text-[13px] text-faint">{email}</p>}
      </div>
    </aside>
  );
}

export default Sidebar;
