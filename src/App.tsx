import { useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Layout } from './components/Layout';
import { FiatDashboard } from './components/FiatDashboard';
import { InsightsDashboard } from './components/InsightsDashboard';
import { SettingsDashboard } from './components/SettingsDashboard';
import { GlobalLoadingScreen } from './components/GlobalLoadingScreen';
import { LoginScreen } from './components/LoginScreen';
import { Dashboard } from './pages/Dashboard';
import { MarketDashboard as InvestDashboard } from './components/MarketDashboard';
import { MarketTerminal } from './pages/MarketTerminal';
import { NotificationsPage } from './pages/NotificationsPage';
import { OnboardingWizard } from './components/OnboardingWizard';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { getLocalSession } from './lib/localAuth';
import { useAuthStore } from './store/useAuthStore';
import { useFiatStore } from './store/useFiatStore';
import { useMarketStore } from './store/useMarketStore';
import { useAppStore } from './store/useAppStore';

function useAuthBootstrap() {
  const setUser = useAuthStore((s) => s.setUser);
  const setSession = useAuthStore((s) => s.setSession);
  const setLoadingAuth = useAuthStore((s) => s.setLoadingAuth);
  const setHydrating = useAuthStore((s) => s.setHydrating);

  useEffect(() => {
    let alive = true;

    // ── Local (offline) mode: restore the device session, no network. ──
    if (!isSupabaseConfigured) {
      const localSession = getLocalSession();
      setSession(localSession);
      setUser(localSession?.user ?? null);
      setLoadingAuth(false);
      setHydrating(false);
      return () => {
        alive = false;
      };
    }

    const hydrateUserData = async (session: Awaited<ReturnType<typeof supabase.auth.getSession>>['data']['session']) => {
      if (!alive) return;

      if (!session?.user) {
        setHydrating(false);
        return;
      }

      setHydrating(true);
      try {
        await Promise.all([
          useFiatStore.getState().fetchUserData(),
          useMarketStore.getState().fetchUserData(),
        ]);
      } catch (err) {
        console.error('[Auth] Failed to hydrate user data:', err);
      } finally {
        if (alive) setHydrating(false);
      }
    };

    const bootstrap = async () => {
      setLoadingAuth(true);
      setHydrating(true);

      const { data, error } = await supabase.auth.getSession();
      if (!alive) return;

      if (error) {
        console.error('[Auth] Failed to read Supabase session:', error);
      }

      const session = data.session;
      setSession(session);
      setUser(session?.user ?? null);
      setLoadingAuth(false);
      await hydrateUserData(session);
    };

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoadingAuth(false);
      void hydrateUserData(session);
    });

    void bootstrap();

    return () => {
      alive = false;
      listener.subscription.unsubscribe();
    };
  }, [setHydrating, setLoadingAuth, setSession, setUser]);
}

/**
 * Cross-device sync (cloud mode only): refresh both stores whenever the app
 * regains focus / network, and poll every 60s while the tab is visible so a
 * change saved on the phone shows up on the laptop (same Supabase account).
 */
function useCloudAutoSync() {
  const session = useAuthStore((s) => s.session);

  useEffect(() => {
    if (!isSupabaseConfigured || !session) return;

    let busy = false;
    const refresh = async () => {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      try {
        await Promise.all([
          useFiatStore.getState().fetchUserData(),
          useMarketStore.getState().fetchUserData(),
        ]);
      } catch (err) {
        console.error('[Sync] Auto refresh failed:', err);
      } finally {
        busy = false;
      }
    };

    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };

    window.addEventListener('online', onVisible);
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, 60_000);

    return () => {
      window.removeEventListener('online', onVisible);
      window.removeEventListener('focus', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [session]);
}

function App() {
  useAuthBootstrap();
  useCloudAutoSync();

  const session = useAuthStore((s) => s.session);
  const isLoadingAuth = useAuthStore((s) => s.isLoadingAuth);
  const isHydrating = useAuthStore((s) => s.isHydrating);
  const isFirstTimeSetup = useAppStore((s) => s.isFirstTimeSetup);

  if (isLoadingAuth || isHydrating) {
    return <GlobalLoadingScreen />;
  }

  if (!session) {
    return <LoginScreen />;
  }

  if (isFirstTimeSetup) {
    return <OnboardingWizard />;
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="fiat" element={<FiatDashboard />} />
          <Route path="invest" element={<InvestDashboard />} />
          <Route path="markets" element={<MarketTerminal />} />
          <Route path="insights" element={<InsightsDashboard />} />
          <Route path="notifications" element={<NotificationsPage />} />
          <Route path="settings" element={<SettingsDashboard />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
