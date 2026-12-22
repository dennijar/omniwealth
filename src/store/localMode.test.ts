import { beforeEach, describe, expect, it } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { format } from 'date-fns';

function createMemoryStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => { data.delete(key); },
    setItem: (key, value) => { data.set(key, String(value)); },
  };
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', {
    value: createMemoryStorage(),
    configurable: true,
    writable: true,
  });
});

describe('local mode stores (no Supabase env)', () => {
  it('persists a bank account, budget, expense and creates a budget alert', async () => {
    const { useAuthStore } = await import('./useAuthStore');
    const { useFiatStore } = await import('./useFiatStore');
    const { useNotificationStore } = await import('./useNotificationStore');

    useAuthStore.setState({
      user: { id: 'local-test', email: 'tamu@omniwealth.local' } as unknown as User,
    });
    useFiatStore.setState({ bankAccounts: [], transactions: [], budgets: [] });
    useNotificationStore.setState({ items: [], prefs: { pushEnabled: false, emailEnabled: false, email: '' } });

    const account = await useFiatStore.getState().addBankAccount({
      bank_name: 'BCA',
      initial_balance: 1_000_000,
      currency: 'IDR',
      color: '#0066AE',
      icon: 'B',
    });
    expect(account).not.toBeNull();

    const monthYear = format(new Date(), 'yyyy-MM');
    const budget = await useFiatStore.getState().upsertBudget({
      month_year: monthYear,
      category: 'Dining',
      limit_amount: 100_000,
    });
    expect(budget).not.toBeNull();

    const result = await useFiatStore.getState().addTransaction({
      bank_account_id: account!.id,
      type: 'EXPENSE',
      category: 'Dining',
      amount: 90_000,
      date: new Date().toISOString(),
    });

    expect(result.success).toBe(true);
    expect(useFiatStore.getState().getBalanceByBank(account!.id)).toBe(910_000);

    const items = useNotificationStore.getState().items;
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('budget');
    expect(items[0].title).toMatch(/Dining/);
  });

  it('creates a transfer pair and removes both rows when one side is deleted', async () => {
    const { useAuthStore } = await import('./useAuthStore');
    const { useFiatStore } = await import('./useFiatStore');

    useAuthStore.setState({
      user: { id: 'local-test', email: 'tamu@omniwealth.local' } as unknown as User,
    });
    useFiatStore.setState({ bankAccounts: [], transactions: [], budgets: [] });

    const source = await useFiatStore.getState().addBankAccount({
      bank_name: 'BCA', initial_balance: 1_000_000, currency: 'IDR', color: '#0066AE', icon: 'B',
    });
    const target = await useFiatStore.getState().addBankAccount({
      bank_name: 'Mandiri', initial_balance: 0, currency: 'IDR', color: '#003D7A', icon: 'M',
    });

    const result = await useFiatStore.getState().addTransaction({
      bank_account_id: source!.id,
      type: 'TRANSFER',
      category: 'Transfer',
      amount: 250_000,
      date: new Date().toISOString(),
      transfer_to_account_id: target!.id,
    });

    expect(result.success).toBe(true);
    expect(useFiatStore.getState().transactions).toHaveLength(2);
    expect(useFiatStore.getState().getBalanceByBank(source!.id)).toBe(750_000);
    expect(useFiatStore.getState().getBalanceByBank(target!.id)).toBe(250_000);

    await useFiatStore.getState().removeTransaction(result.transaction!.id);
    expect(useFiatStore.getState().transactions).toHaveLength(0);
    expect(useFiatStore.getState().getBalanceByBank(source!.id)).toBe(1_000_000);
    expect(useFiatStore.getState().getBalanceByBank(target!.id)).toBe(0);
  });

  it('adds an investment asset locally without a backend', async () => {
    const { useAuthStore } = await import('./useAuthStore');
    const { useMarketStore } = await import('./useMarketStore');
    const { useNotificationStore } = await import('./useNotificationStore');

    useAuthStore.setState({
      user: { id: 'local-test', email: 'tamu@omniwealth.local' } as unknown as User,
    });
    useMarketStore.setState({ assets: [], enrichedAssets: [], syncErrors: [], isSyncing: false });
    useNotificationStore.setState({ items: [], prefs: { pushEnabled: false, emailEnabled: false, email: '' } });

    const asset = await useMarketStore.getState().addAsset({
      name: 'Rumah Kos',
      asset_class: 'REAL_ESTATE',
      quantity: 1,
      average_buy_price: 500_000_000,
      manual_valuation: 550_000_000,
      currency: 'IDR',
    });

    expect(asset).not.toBeNull();
    expect(useMarketStore.getState().assets).toHaveLength(1);
    expect(useNotificationStore.getState().items[0]?.kind).toBe('asset');
  });
});
