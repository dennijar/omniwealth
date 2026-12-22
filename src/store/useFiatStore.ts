// ============================================================
// OmniWealth – useFiatStore (Zustand + persist middleware)
// Acts as the client-side mini-ledger with zero-latency UI
// ============================================================

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import Decimal from 'decimal.js';
import { format } from 'date-fns';
import {
  BankAccount,
  Transaction,
  MonthlyBudget,
  CreateBankAccountPayload,
  CreateTransactionPayload,
  CreateBudgetPayload,
  BudgetProgress,
  MonthSummary,
  TransactionType,
} from '../types/fiat';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { useAuthStore } from './useAuthStore';
import { useNotificationStore } from './useNotificationStore';
import { createId } from '../utils/id';
import {
  validateBankAccountInput,
  validateBudgetInput,
  validateTransactionInput,
} from '../lib/validate';

// ── Precision config ──────────────────────────────────────────
Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

// ── Helpers ──────────────────────────────────────────────────
const uuid = createId;

const BANK_COLORS: string[] = [
  '#3B82F6', '#8B5CF6', '#10B981', '#F59E0B',
  '#EF4444', '#06B6D4', '#EC4899', '#84CC16',
];

const BANK_ICONS: Record<string, string> = {
  BCA: 'B', Mandiri: 'M', BNI: 'N', BRI: 'R',
  CIMB: 'C', Jenius: 'J', GoPay: 'G', OVO: 'O',
  Cash: '$', Other: '#',
};

// No seed data — app starts with a clean slate.
// Initial data is created by the OnboardingWizard.

// ── Store Interface ───────────────────────────────────────────
interface FiatState {
  bankAccounts: BankAccount[];
  transactions: Transaction[];
  budgets: MonthlyBudget[];

  // ── Mutations ──
  addBankAccount: (payload: CreateBankAccountPayload) => Promise<BankAccount | null>;
  removeBankAccount: (id: string) => Promise<void>;
  addTransaction: (payload: CreateTransactionPayload) => Promise<{ success: boolean; warning?: string; transaction?: Transaction }>;
  removeTransaction: (id: string) => Promise<void>;
  upsertBudget: (payload: CreateBudgetPayload) => Promise<MonthlyBudget | null>;
  removeBudget: (id: string) => Promise<void>;
  fetchUserData: () => Promise<void>;

  // ── Selectors ──
  getTotalFiatBalance: () => number;
  getBalanceByBank: (bankId: string) => number;
  getBudgetProgress: (monthYear: string, category?: string) => BudgetProgress[];
  getMonthSummary: (monthYear: string) => MonthSummary;
  getRecentTransactions: (limit?: number) => (Transaction & { bankName: string; bankColor: string })[];
  getTransactionsByMonth: (monthYear: string) => Transaction[];
}

// ── Store Implementation ──────────────────────────────────────
export const useFiatStore = create<FiatState>()(
  persist(
    (set, get) => ({
      bankAccounts: [],
      transactions: [],
      budgets: [],

      // ── fetchUserData (Cloud-First Sync) ────────────────────
      fetchUserData: async () => {
        // Local mode: data lives in persisted localStorage — nothing to fetch.
        if (!isSupabaseConfigured) return;
        const user = useAuthStore.getState().user;
        if (!user) return;

        try {
          const [banksRes, txsRes, budgetsRes] = await Promise.all([
            supabase.from('bank_accounts').select('*').eq('user_id', user.id),
            supabase.from('transactions').select('*').eq('user_id', user.id),
            supabase.from('budgets').select('*').eq('user_id', user.id),
          ]);
          
          if (banksRes.data) set({ bankAccounts: banksRes.data.map(b => ({...b, initial_balance: b.initial_balance.toString()})) });
          if (txsRes.data) set({ transactions: txsRes.data.map(t => ({...t, amount: t.amount.toString()})) });
          if (budgetsRes.data) set({ budgets: budgetsRes.data.map(b => ({...b, limit_amount: b.limit_amount.toString()})) });
        } catch (err) {
          console.error('Failed to fetch user data from Supabase:', err);
        }
      },

      // ── addBankAccount ──────────────────────────────────────
      addBankAccount: async (payload) => {
        const user = useAuthStore.getState().user;
        if (!user) return null;

        const invalid = validateBankAccountInput(payload);
        if (invalid) {
          console.error('Validation failed (bank_accounts):', invalid);
          return null;
        }

        const colorIndex = get().bankAccounts.length % BANK_COLORS.length;
        const newAccount: BankAccount = {
          id: uuid(),
          bank_name: payload.bank_name,
          account_number: payload.account_number ?? null,
          initial_balance: new Decimal(payload.initial_balance).toFixed(2),
          currency: payload.currency,
          color: payload.color || BANK_COLORS[colorIndex],
          icon: payload.icon || BANK_ICONS[payload.bank_name] || '#',
          created_at: new Date().toISOString(),
        };

        if (isSupabaseConfigured) {
          const { error } = await supabase.from('bank_accounts').insert({
            ...newAccount,
            user_id: user.id
          });

          if (error) {
            console.error('Supabase insert error (bank_accounts):', error);
            return null;
          }
        }

        set((state) => ({ bankAccounts: [...state.bankAccounts, newAccount] }));
        return newAccount;
      },

      // ── removeBankAccount ───────────────────────────────────
      removeBankAccount: async (id) => {
        const user = useAuthStore.getState().user;
        if (!user) return;
        if (isSupabaseConfigured) {
          // user_id predicate = defence-in-depth on top of RLS
          const { error } = await supabase
            .from('bank_accounts')
            .delete()
            .eq('id', id)
            .eq('user_id', user.id);
          if (error) return;
        }
        set((state) => ({
          bankAccounts: state.bankAccounts.filter((a) => a.id !== id),
          transactions: state.transactions.filter((t) => t.bank_account_id !== id),
        }));
      },

      // ── addTransaction (ACID-like client ledger) ────────────
      addTransaction: async (payload) => {
        const user = useAuthStore.getState().user;
        if (!user) return { success: false, warning: 'Unauthenticated user.' };

        const invalid = validateTransactionInput(payload);
        if (invalid) return { success: false, warning: invalid };

        const { bankAccounts, getBalanceByBank } = get();
        const account = bankAccounts.find((a) => a.id === payload.bank_account_id);
        if (!account) return { success: false, warning: 'Bank account not found.' };

        const amountDecimal = new Decimal(payload.amount);

        // Insufficient funds guard (EXPENSE / TRANSFER)
        if (payload.type === 'EXPENSE' || payload.type === 'TRANSFER') {
          const currentBalance = new Decimal(getBalanceByBank(payload.bank_account_id));
          if (amountDecimal.greaterThan(currentBalance)) {
            return {
              success: false,
              warning: `Insufficient funds. Current balance: Rp ${currentBalance.toNumber().toLocaleString('id-ID')}`,
            };
          }
        }

        const newTx: Transaction = {
          id: uuid(),
          bank_account_id: payload.bank_account_id,
          type: payload.type,
          category: payload.category,
          amount: amountDecimal.toFixed(2),
          date: payload.date || new Date().toISOString(),
          description: payload.description ?? null,
          transfer_to_account_id: payload.transfer_to_account_id ?? null,
        };

        // For TRANSFER: create mirror credit on destination account
        const updates: Transaction[] = [newTx];
        if (payload.type === 'TRANSFER' && payload.transfer_to_account_id) {
          const creditTx: Transaction = {
            id: uuid(),
            bank_account_id: payload.transfer_to_account_id,
            type: 'INCOME',
            category: 'Transfer In',
            amount: amountDecimal.toFixed(2),
            date: payload.date || new Date().toISOString(),
            description: `Transfer from ${account.bank_name}`,
          };
          updates.push(creditTx);
        }

        // Cloud Insert (skipped in local mode — localStorage persist handles it)
        if (isSupabaseConfigured) {
          const insertPayloads = updates.map(tx => ({
            ...tx,
            user_id: user.id
          }));

          const { error } = await supabase.from('transactions').insert(insertPayloads);

          if (error) {
            console.error('Supabase insert error (transactions):', error);
            return { success: false, warning: 'Database synchronization failed.' };
          }
        }

        set((state) => ({ transactions: [...state.transactions, ...updates] }));

        // Budget alerts -> notification center (+ push/email if enabled).
        if (payload.type === 'EXPENSE') {
          const monthYear = format(new Date(newTx.date), 'yyyy-MM');
          const progress = get().getBudgetProgress(monthYear, payload.category)[0];
          if (progress) {
            const rupiah = (value: number) => `Rp ${value.toLocaleString('id-ID')}`;
            if (progress.isOverBudget) {
              useNotificationStore.getState().notify({
                kind: 'budget',
                title: `Anggaran ${payload.category} terlampaui`,
                body: `Pengeluaran ${rupiah(progress.spent)} melebihi batas ${rupiah(progress.limit)} bulan ini.`,
              });
            } else if (progress.percentage >= 80) {
              useNotificationStore.getState().notify({
                kind: 'budget',
                title: `Anggaran ${payload.category} hampir habis`,
                body: `Sudah terpakai ${progress.percentage}% (${rupiah(progress.spent)} dari ${rupiah(progress.limit)}). Sisa ${rupiah(progress.remaining)}.`,
              });
            }
          }
        }

        return { success: true, transaction: newTx };
      },

      // ── removeTransaction ───────────────────────────────────
      removeTransaction: async (id) => {
        const user = useAuthStore.getState().user;
        if (!user) return;

        // Transfers create a paired row (debit on source + "Transfer In" credit
        // on destination). Deleting either side removes the pair to keep
        // balances consistent.
        const transactions = get().transactions;
        const target = transactions.find((t) => t.id === id);
        if (!target) return;
        const isMirror = target.type === 'INCOME' && target.category === 'Transfer In';
        const pair = transactions.find((t) => {
          if (t.id === target.id || t.amount !== target.amount || t.date !== target.date) return false;
          if (target.type === 'TRANSFER') return t.category === 'Transfer In';
          if (isMirror) return t.type === 'TRANSFER' && t.transfer_to_account_id === target.bank_account_id;
          return false;
        });
        const ids = pair ? [target.id, pair.id] : [target.id];

        if (isSupabaseConfigured) {
          const { error } = await supabase
            .from('transactions')
            .delete()
            .in('id', ids)
            .eq('user_id', user.id);
          if (error) return;
        }
        set((state) => ({ transactions: state.transactions.filter((t) => !ids.includes(t.id)) }));
      },

      // ── upsertBudget ────────────────────────────────────────
      upsertBudget: async (payload) => {
        const user = useAuthStore.getState().user;
        if (!user) return null;

        const invalid = validateBudgetInput(payload);
        if (invalid) {
          console.error('Validation failed (budgets):', invalid);
          return null;
        }

        const existing = get().budgets.find(
          (b) => b.month_year === payload.month_year && b.category === payload.category
        );
        
        let targetBudget: MonthlyBudget;
        let isUpdate = false;

        if (existing) {
          targetBudget = {
            ...existing,
            limit_amount: new Decimal(payload.limit_amount).toFixed(2),
          };
          isUpdate = true;
        } else {
          targetBudget = {
            id: uuid(),
            month_year: payload.month_year,
            category: payload.category,
            limit_amount: new Decimal(payload.limit_amount).toFixed(2),
          };
        }

        if (isSupabaseConfigured) {
          const { error } = await supabase.from('budgets').upsert({
            ...targetBudget,
            user_id: user.id
          });

          if (error) {
            console.error('Supabase upsert error (budgets):', error);
            return null;
          }
        }

        if (isUpdate) {
          set((state) => ({
            budgets: state.budgets.map((b) => (b.id === targetBudget.id ? targetBudget : b)),
          }));
        } else {
          set((state) => ({ budgets: [...state.budgets, targetBudget] }));
        }
        return targetBudget;
      },

      // ── removeBudget ────────────────────────────────────────
      removeBudget: async (id) => {
        const user = useAuthStore.getState().user;
        if (!user) return;
        if (isSupabaseConfigured) {
          const { error } = await supabase
            .from('budgets')
            .delete()
            .eq('id', id)
            .eq('user_id', user.id);
          if (error) return;
        }
        set((state) => ({ budgets: state.budgets.filter((b) => b.id !== id) }));
      },

      // ══ SELECTORS ══════════════════════════════════════════

      // Sum of all accounts' computed balances
      getTotalFiatBalance: () => {
        const { bankAccounts, getBalanceByBank } = get();
        return bankAccounts.reduce((sum, acc) => {
          return new Decimal(sum).plus(getBalanceByBank(acc.id)).toNumber();
        }, 0);
      },

      // initial_balance + SUM(INCOME) - SUM(EXPENSE) for one account
      getBalanceByBank: (bankId: string) => {
        const { bankAccounts, transactions } = get();
        const account = bankAccounts.find((a) => a.id === bankId);
        if (!account) return 0;

        const initial = new Decimal(account.initial_balance);
        const accountTxs = transactions.filter((t) => t.bank_account_id === bankId);

        const balance = accountTxs.reduce((acc, tx) => {
          const amt = new Decimal(tx.amount);
          if (tx.type === 'INCOME') return acc.plus(amt);
          if (tx.type === 'EXPENSE' || tx.type === 'TRANSFER') return acc.minus(amt);
          return acc;
        }, initial);

        return balance.toNumber();
      },

      // Budget progress for a given month (optionally filter by category)
      getBudgetProgress: (monthYear: string, category?: string) => {
        const { budgets, transactions } = get();
        const filtered = budgets.filter(
          (b) => b.month_year === monthYear && (!category || b.category === category)
        );

        return filtered.map((budget): BudgetProgress => {
          const spent = transactions
            .filter(
              (t) =>
                t.type === 'EXPENSE' &&
                t.category === budget.category &&
                format(new Date(t.date), 'yyyy-MM') === monthYear
            )
            .reduce((sum, t) => sum.plus(new Decimal(t.amount)), new Decimal(0));

          const limit = new Decimal(budget.limit_amount);
          const remaining = limit.minus(spent);
          const percentage = limit.isZero()
            ? 0
            : spent.dividedBy(limit).times(100).toDecimalPlaces(1).toNumber();

          return {
            category: budget.category,
            limit: limit.toNumber(),
            spent: spent.toNumber(),
            remaining: remaining.toNumber(),
            percentage: Math.min(percentage, 100),
            isOverBudget: spent.greaterThan(limit),
          };
        });
      },

      // Month Income / Expense summary
      getMonthSummary: (monthYear: string): MonthSummary => {
        const { transactions } = get();
        const monthTxs = transactions.filter(
          (t) => format(new Date(t.date), 'yyyy-MM') === monthYear
        );

        const totalIncome = monthTxs
          .filter((t) => t.type === 'INCOME')
          .reduce((sum, t) => sum.plus(new Decimal(t.amount)), new Decimal(0));

        const totalExpense = monthTxs
          .filter((t) => t.type === 'EXPENSE')
          .reduce((sum, t) => sum.plus(new Decimal(t.amount)), new Decimal(0));

        return {
          totalIncome: totalIncome.toNumber(),
          totalExpense: totalExpense.toNumber(),
          netFlow: totalIncome.minus(totalExpense).toNumber(),
          month_year: monthYear,
        };
      },

      // Last N transactions enriched with bank metadata
      getRecentTransactions: (limit = 8) => {
        const { transactions, bankAccounts } = get();
        return [...transactions]
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
          .slice(0, limit)
          .map((tx) => {
            const bank = bankAccounts.find((a) => a.id === tx.bank_account_id);
            return { ...tx, bankName: bank?.bank_name ?? 'Unknown', bankColor: bank?.color ?? '#6B7280' };
          });
      },

      // All transactions in a given month
      getTransactionsByMonth: (monthYear: string) => {
        const { transactions } = get();
        return transactions.filter(
          (t) => format(new Date(t.date), 'yyyy-MM') === monthYear
        );
      },
    }),
    {
      name: 'omniwealth-fiat-store',
      storage: createJSONStorage(() => localStorage),
    }
  )
);

// ── Export helper ─────────────────────────────────────────────
export const TRANSACTION_CATEGORIES: Record<TransactionType, string[]> = {
  INCOME: ['Salary', 'Freelance', 'Investment Return', 'Business', 'Gift', 'Bonus', 'Other Income'],
  EXPENSE: ['Rent', 'Groceries', 'Dining', 'Transport', 'Subscriptions', 'Utilities', 'Healthcare', 'Entertainment', 'Shopping', 'Education', 'Insurance', 'Other Expense'],
  TRANSFER: ['Transfer'],
};

export const BANK_OPTIONS = [
  { name: 'BCA', icon: 'B', color: '#0066AE' },
  { name: 'Mandiri', icon: 'M', color: '#003D7A' },
  { name: 'BNI', icon: 'N', color: '#FF6600' },
  { name: 'BRI', icon: 'R', color: '#004B87' },
  { name: 'CIMB', icon: 'C', color: '#D01929' },
  { name: 'Jenius', icon: 'J', color: '#00B9C9' },
  { name: 'GoPay', icon: 'G', color: '#00AAD4' },
  { name: 'OVO', icon: 'O', color: '#4B3F9E' },
  { name: 'Cash', icon: '$', color: '#10B981' },
  { name: 'Other', icon: '#', color: '#6B7280' },
];
