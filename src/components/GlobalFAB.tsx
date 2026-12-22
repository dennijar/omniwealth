import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Banknote, Building2, Plus, Wallet } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { requestUiAction, type UiAction } from '../lib/uiActions';
import { Sheet } from './ui';

type ActionId = 'log_tx' | 'add_bank' | 'add_invest';

type Action = {
  id: ActionId;
  label: string;
  description: string;
  target: 'fiat' | 'invest';
  icon: React.ReactNode;
  onFire: () => void;
};

function contextFromPath(pathname: string): 'home' | 'fiat' | 'invest' | 'passive' {
  if (pathname.startsWith('/fiat')) return 'fiat';
  if (pathname.startsWith('/invest')) return 'invest';
  if (pathname.startsWith('/insights') || pathname.startsWith('/settings') || pathname.startsWith('/notifications') || pathname.startsWith('/markets')) return 'passive';
  return 'home';
}

export function GlobalFAB() {
  const navigate = useNavigate();
  const location = useLocation();
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const [open, setOpen] = React.useState(false);

  const ctx = contextFromPath(location.pathname);

  const go = (to: string, tab: Parameters<typeof setActiveTab>[0], action: UiAction) => {
    setActiveTab(tab);
    navigate(to);
    requestUiAction(action);
  };

  const actions: Action[] = React.useMemo(
    () => [
      {
        id: 'log_tx',
        label: 'Catat transaksi',
        description: 'Pemasukan, pengeluaran, atau transfer',
        target: 'fiat',
        icon: <Wallet size={18} />,
        onFire: () => go('/fiat', 'fiat', 'tx'),
      },
      {
        id: 'add_bank',
        label: 'Tambah rekening',
        description: 'Bank, e-wallet, atau kas',
        target: 'fiat',
        icon: <Building2 size={18} />,
        onFire: () => go('/fiat', 'fiat', 'bank'),
      },
      {
        id: 'add_invest',
        label: 'Tambah aset',
        description: 'Saham, crypto, properti, reksa dana',
        target: 'invest',
        icon: <Banknote size={18} />,
        onFire: () => go('/invest', 'market', 'asset'),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  if (ctx === 'passive') return null;

  const filtered = actions.filter((a) => {
    if (ctx === 'home') return true;
    if (ctx === 'fiat') return a.target === 'fiat';
    if (ctx === 'invest') return a.target === 'invest';
    return true;
  });

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Aksi cepat"
        className="fixed bottom-[74px] right-4 z-[60] flex h-[52px] w-[52px] items-center justify-center rounded-full bg-accent text-white shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-transform active:scale-95 md:bottom-8 md:right-8"
      >
        <Plus size={24} strokeWidth={2.4} />
      </button>

      {open && (
        <Sheet title="Aksi cepat" subtitle="Tambah data ke OmniWealth" onClose={() => setOpen(false)} size="sm">
          <div className="space-y-1.5 pb-2">
            {filtered.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => {
                  setOpen(false);
                  a.onFire();
                }}
                className="flex w-full items-center gap-3.5 rounded-[16px] bg-surface-2 px-4 py-3.5 text-left transition-colors hover:bg-surface-3 active:scale-[0.99]"
              >
                <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[12px] bg-accent-soft text-accent">
                  {a.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold text-ink">{a.label}</span>
                  <span className="mt-0.5 block truncate text-[13px] text-muted">{a.description}</span>
                </span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </>
  );
}

export default GlobalFAB;
