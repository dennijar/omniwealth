import { NavLink } from 'react-router-dom';
import { Activity, House, Settings, TrendingUp, Wallet } from 'lucide-react';

const items = [
  { label: 'Ringkasan', to: '/', icon: <House size={22} />, end: true },
  { label: 'Kas', to: '/fiat', icon: <Wallet size={22} /> },
  { label: 'Investasi', to: '/invest', icon: <TrendingUp size={22} /> },
  { label: 'Pasar', to: '/markets', icon: <Activity size={22} /> },
  { label: 'Pengaturan', to: '/settings', icon: <Settings size={22} /> },
];

export function BottomNav() {
  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-hairline bg-canvas/85 backdrop-blur-2xl md:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      aria-label="Navigasi bawah"
    >
      <div className="mx-auto flex h-[54px] max-w-lg items-stretch justify-around px-2">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `flex flex-1 flex-col items-center justify-center gap-0.5 transition-colors ${
                isActive ? 'text-accent' : 'text-faint hover:text-muted'
              }`
            }
          >
            {item.icon}
            <span className="text-[10px] font-medium leading-none">{item.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
