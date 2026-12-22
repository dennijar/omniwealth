// ============================================================
// OmniWealth – useMarketStore (Zustand + persist middleware)
// Market Data Aggregation State — Slice 2 of the store layer
//
// Responsibilities:
//   • Hold raw Asset definitions (the "DB" layer in SPA)
//   • Hold enrichedAssets[] after aggregation
//   • Expose syncMarketData() (BATCH SYNC ENGINE with STL Cooldown)
//   • Uses STRICT MATH VWAP logic & Lot Multipliers.
// ============================================================

import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import Decimal from 'decimal.js';

import type {
  Asset,
  AssetStatus,
  EnrichedAsset,
  AssetClass,
  ClassSummary,
  MarketState,
  PortfolioSummary,
  CreateAssetPayload,
} from '../types/market';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { useAuthStore } from './useAuthStore';
import { useNotificationStore } from './useNotificationStore';
import { validateAssetInput, isValidBalance } from '../lib/validate';
import { aggregateMarketData } from '../services/marketAggregator';
import { createId } from '../utils/id';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

const uuid = createId;

export const ASSET_CLASS_CONFIG: Record<AssetClass, { label: string; color: string; bg: string; border: string }> = {
  STOCK:       { label: 'Stocks',      color: '#3B82F6', bg: 'bg-blue-500/10',   border: 'border-blue-500/20'   },
  CRYPTO:      { label: 'Crypto',      color: '#F59E0B', bg: 'bg-amber-500/10',  border: 'border-amber-500/20'  },
  REAL_ESTATE: { label: 'Real Estate', color: '#10B981', bg: 'bg-emerald-500/10',border: 'border-emerald-500/20'},
  COMMODITY:   { label: 'Commodity',   color: '#EF4444', bg: 'bg-red-500/10',    border: 'border-red-500/20'    },
  MUTUAL_FUND: { label: 'Mutual Fund', color: '#8B5CF6', bg: 'bg-purple-500/10', border: 'border-purple-500/20' },
};



export const useMarketStore = create<MarketState>()(
  persist(
    (set, get) => ({
      assets:         [],
      enrichedAssets: [],
      isSyncing:      false,
      lastSyncedAt:   null,
      syncErrors:     [],

      // ── syncMarketData (Public Proxies Eradicated) ─────────
      syncMarketData: async () => {
        const { assets } = get();
        const user = useAuthStore.getState().user;

        if (assets.length === 0) {
          set({
            enrichedAssets: [],
            isSyncing: false,
            lastSyncedAt: new Date().toISOString(),
            syncErrors: [],
          });
          return;
        }

        set({ isSyncing: true, syncErrors: [] });

        try {
          const result = await aggregateMarketData(assets);

          set({
            assets: result.assets,
            enrichedAssets: result.enrichedAssets,
            lastSyncedAt: result.syncedAt,
            syncErrors: result.errors,
            isSyncing: false,
          });

          if (user && isSupabaseConfigured) {
            await Promise.allSettled(
              result.assets.map((asset) =>
                supabase
                  .from('assets')
                  .update({
                    live_price: asset.livePrice,
                    price_source: asset.priceSource,
                    last_synced_at: asset.lastSyncedAt,
                  })
                  .eq('id', asset.id)
                  .eq('user_id', user.id),
              ),
            );
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Unknown market sync error';
          console.error('Market sync failed:', err);
          set({
            isSyncing: false,
            syncErrors: [message],
          });
        }
      },

      // ── fetchUserData (Cloud-First Sync) ────────────────────
      fetchUserData: async () => {
        // Local mode: assets live in persisted localStorage, just re-enrich.
        if (!isSupabaseConfigured) {
          if (get().assets.length > 0) void get().syncMarketData();
          return;
        }
        const user = useAuthStore.getState().user;
        if (!user) return;

        try {
          const { data } = await supabase.from('assets').select('*').eq('user_id', user.id);
          if (data) {
            const mappedAssets: Asset[] = data.map(dbA => ({
              id: dbA.id,
              name: dbA.name,
              symbol: dbA.symbol,
              asset_class: dbA.asset_class as AssetClass,
              quantity: dbA.quantity.toString(),
              average_buy_price: dbA.average_buy_price.toString(),
              manual_valuation: dbA.manual_valuation ? dbA.manual_valuation.toString() : null,
              currency: dbA.currency,
              sector: dbA.sector,
              logo_url: dbA.logo_url,
              livePrice: dbA.live_price ? Number(dbA.live_price) : Number(dbA.average_buy_price),
              priceSource: dbA.price_source as AssetStatus,
              lastSyncedAt: dbA.last_synced_at,
              created_at: dbA.created_at,
            }));
            set({ assets: mappedAssets });
            // re-run enrichment
            get().syncMarketData();
          }
        } catch (err) {
          console.error('Failed to fetch market data from Supabase:', err);
        }
      },

      // ── addAsset ──────────────────────────────────────────
      addAsset: async (payload: CreateAssetPayload): Promise<Asset | null> => {
        const user = useAuthStore.getState().user;
        if (!user) return null;

        const invalid = validateAssetInput(payload);
        if (invalid) {
          console.error('Validation failed (assets):', invalid);
          return null;
        }

        const { assets } = get();

        // TASK 1: VWAP Accumulation
        const existing = payload.symbol
          ? assets.find(a => a.symbol?.toUpperCase() === payload.symbol?.toUpperCase() && a.asset_class === payload.asset_class)
          : undefined;

        if (existing) {
          const oldQty = new Decimal(existing.quantity);
          const oldAvgPrice = new Decimal(existing.average_buy_price);
          const addedQty = new Decimal(payload.quantity);
          const addedBuyPrice = new Decimal(payload.average_buy_price);

          const newQty = oldQty.plus(addedQty);
          // newAvgPrice = ((oldQty * oldAvgPrice) + (addedQty * addedBuyPrice)) / (oldQty + addedQty)
          const newAvgPrice = oldQty.times(oldAvgPrice).plus(addedQty.times(addedBuyPrice)).dividedBy(newQty);

          const updatedAsset: Asset = {
            ...existing,
            quantity: newQty.toFixed(8),
            average_buy_price: newAvgPrice.toFixed(2),
          };

            // Update in Supabase (cloud mode only)
            if (isSupabaseConfigured) {
              const { error: patchErr } = await supabase.from('assets').update({
                quantity: newQty.toFixed(8),
                average_buy_price: newAvgPrice.toFixed(2),
              }).eq('id', existing.id).eq('user_id', user.id);

              if (patchErr) {
                console.error('Supabase patch error (VWAP Accumulation):', patchErr);
                return null;
              }
            }

            set((state) => ({
              assets: state.assets.map(a => a.id === existing.id ? updatedAsset : a)
            }));

            useNotificationStore.getState().notify({
              kind: 'asset',
              title: `Posisi ${updatedAsset.symbol ?? updatedAsset.name} ditambah`,
              body: `Total ${Number(updatedAsset.quantity).toLocaleString('id-ID')} unit · harga rata-rata Rp ${Number(updatedAsset.average_buy_price).toLocaleString('id-ID')}.`,
            });

            // Re-enrich immediately to reflect VWAP locally
            void get().syncMarketData();
            return updatedAsset;
          }

        const newAsset: Asset = {
          id:                uuid(),
          name:              payload.name,
          symbol:            payload.symbol ?? null,
          asset_class:       payload.asset_class,
          quantity:          new Decimal(payload.quantity).toFixed(8),
          average_buy_price: new Decimal(payload.average_buy_price).toFixed(2),
          manual_valuation:  payload.manual_valuation
                               ? new Decimal(payload.manual_valuation).toFixed(2)
                               : null,
          currency:          payload.currency ?? 'IDR',
          sector:            payload.sector ?? null,
          logo_url:          null,
          created_at:        new Date().toISOString(),
          // ── 3-Tier Fallback init ──
          livePrice:         payload.manual_valuation ? Number(payload.manual_valuation) : Number(payload.average_buy_price),
          priceSource:       payload.manual_valuation ? 'manual' : 'cached',
          lastSyncedAt:      null,
        };

        if (isSupabaseConfigured) {
          const { error } = await supabase.from('assets').insert({
            id: newAsset.id,
            user_id: user.id,
            name: newAsset.name,
            symbol: newAsset.symbol,
            asset_class: newAsset.asset_class,
            quantity: newAsset.quantity,
            average_buy_price: newAsset.average_buy_price,
            manual_valuation: newAsset.manual_valuation,
            currency: newAsset.currency,
            sector: newAsset.sector,
            logo_url: newAsset.logo_url,
            live_price: newAsset.livePrice,
            price_source: newAsset.priceSource,
            last_synced_at: newAsset.lastSyncedAt,
          });

          if (error) {
            console.error('Supabase insert error (assets):', error);
            return null;
          }
        }

        set((state) => ({ assets: [...state.assets, newAsset] }));

        useNotificationStore.getState().notify({
          kind: 'asset',
          title: `Aset ${newAsset.symbol ?? newAsset.name} ditambahkan`,
          body: `${Number(newAsset.quantity).toLocaleString('id-ID')} unit · modal Rp ${Number(newAsset.average_buy_price).toLocaleString('id-ID')}.`,
        });

        // Re-enrich immediately
        void get().syncMarketData();
        return newAsset;
      },

      // ── removeAsset ───────────────────────────────────────
      removeAsset: async (id: string) => {
        const user = useAuthStore.getState().user;
        if (!user) return;
        if (isSupabaseConfigured) {
          const { error } = await supabase
            .from('assets')
            .delete()
            .eq('id', id)
            .eq('user_id', user.id);
          if (error) return;
        }
        set((state) => ({
          assets:         state.assets.filter((a) => a.id !== id),
          enrichedAssets: state.enrichedAssets.filter((a) => a.id !== id),
        }));
      },

      // ── updateManualValuation ─────────────────────────────
      updateManualValuation: async (id: string, value: number) => {
        if (!isValidBalance(value)) {
          console.error('Validation failed (assets.manual_valuation): value must be ≥ 0');
          return;
        }
        const user = useAuthStore.getState().user;
        if (!user) return;
        if (isSupabaseConfigured) {
          const { error } = await supabase.from('assets').update({
            manual_valuation: new Decimal(value).toFixed(2),
            live_price: value,
            price_source: 'manual'
          }).eq('id', id).eq('user_id', user.id);
          if (error) return;
        }

        set((state) => ({
          assets: state.assets.map((a) =>
            a.id === id
              ? {
                  ...a,
                  manual_valuation: new Decimal(value).toFixed(2),
                  livePrice: value,
                  priceSource: 'manual'
                }
              : a,
          ),
        }));
        void get().syncMarketData();
      },

      // ══ SELECTORS ══════════════════════════════════════════

      getTotalInvestmentValue: (): number => {
        return get().enrichedAssets.reduce(
          (sum, a) => new Decimal(sum).plus(new Decimal(a.current_value)).toNumber(),
          0,
        );
      },

      getTotalFloatingPnL: (): number => {
        return get().enrichedAssets.reduce(
          (sum, a) => new Decimal(sum).plus(new Decimal(a.floating_pnl_nominal)).toNumber(),
          0,
        );
      },

      getTotalCapital: (): number => {
        return get().enrichedAssets.reduce(
          (sum, a) => new Decimal(sum).plus(new Decimal(a.total_capital)).toNumber(),
          0,
        );
      },

      getTotalReturnPercentage: (): number => {
        const total   = get().getTotalInvestmentValue();
        const capital = get().getTotalCapital();
        if (capital === 0) return 0;
        return new Decimal(total).minus(capital).dividedBy(capital).times(100).toDecimalPlaces(2).toNumber();
      },

      getPortfolioSummary: (): PortfolioSummary => {
        const { enrichedAssets } = get();
        const totalValue = get().getTotalInvestmentValue();
        const byClass = {} as Record<AssetClass, ClassSummary>;

        for (const asset of enrichedAssets) {
          const cls = asset.asset_class;
          if (!byClass[cls]) {
            byClass[cls] = { count: 0, currentValue: 0, capital: 0, pnl: 0, returnPct: 0, allocation: 0 };
          }
          const c = byClass[cls];
          c.count       += 1;
          c.currentValue = new Decimal(c.currentValue).plus(asset.current_value).toNumber();
          c.capital      = new Decimal(c.capital).plus(asset.total_capital).toNumber();
          c.pnl          = new Decimal(c.pnl).plus(asset.floating_pnl_nominal).toNumber();
        }

        for (const cls of Object.keys(byClass) as AssetClass[]) {
          const c = byClass[cls];
          c.returnPct  = c.capital > 0 ? new Decimal(c.currentValue).minus(c.capital).dividedBy(c.capital).times(100).toDecimalPlaces(2).toNumber() : 0;
          c.allocation = totalValue > 0 ? new Decimal(c.currentValue).dividedBy(totalValue).times(100).toDecimalPlaces(1).toNumber() : 0;
        }

        return {
          totalInvestmentValue: totalValue,
          totalCapitalDeployed: get().getTotalCapital(),
          totalFloatingPnL:     get().getTotalFloatingPnL(),
          totalReturnPercentage: get().getTotalReturnPercentage(),
          byClass,
        };
      },

      getEnrichedById: (id: string): EnrichedAsset | undefined => {
        return get().enrichedAssets.find((a) => a.id === id);
      },

      getAssetsByClass: (cls: AssetClass): EnrichedAsset[] => {
        return get().enrichedAssets.filter((a) => a.asset_class === cls);
      },
    }),
    {
      name:    'omniwealth-market-store',
      storage: createJSONStorage(() => localStorage),
      // Only persist raw assets & lastSyncedAt — re-enrich on mount
      partialize: (state) => ({
        assets:       state.assets,
        lastSyncedAt: state.lastSyncedAt,
      }),
    },
  ),
);
