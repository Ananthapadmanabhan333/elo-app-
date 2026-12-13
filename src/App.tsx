import { useState, useEffect } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { monitor } from '@/store/useEpoStore';
import { ToastContainer } from '@/components/ui/Primitives';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppLayout } from '@/components/layout/AppLayout';
import { PreLoginPage } from '@/pages/PreLoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { LiveMonitoringPage } from '@/pages/LiveMonitoringPage';
import { FallEventsPage } from '@/pages/FallEventsPage';
import { EmergencyCentrePage } from '@/pages/EmergencyCentrePage';
import { ResidentsPage } from '@/pages/ResidentsPage';
import { DevicesPage } from '@/pages/DevicesPage';
import { AiAssistantPage } from '@/pages/AiAssistantPage';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { CaregiversPage } from '@/pages/CaregiversPage';
import { SubscriptionsPage } from '@/pages/SubscriptionsPage';
import { SettingsPage } from '@/pages/SettingsPage';

export function App() {
  const [user, setUser] = useState<User | null | undefined>();
  const [recovering, setRecovering] = useState(() =>
    new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery'
  );
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      if (!session) setRecovering(false);
      setUser(session?.user ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (user && !recovering) return monitor(user);
  }, [user?.id, recovering]);

  if (user === undefined) return <div className="p-8 text-center">Checking session…</div>;
  if (!user || recovering) return (
    <BrowserRouter>
      <PreLoginPage recoveryEmail={recovering ? user?.email : undefined}
        onLoginSuccess={() => setRecovering(false)} />
      <ToastContainer />
    </BrowserRouter>
  );
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/live-monitoring" element={<LiveMonitoringPage />} />
          <Route path="/fall-events" element={<FallEventsPage />} />
          <Route path="/emergency-centre" element={<EmergencyCentrePage />} />
          <Route path="/residents" element={<ResidentsPage />} />
          <Route path="/devices" element={<DevicesPage />} />
          <Route path="/ai-assistant" element={<AiAssistantPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/caregivers" element={<CaregiversPage />} />
          <Route path="/subscriptions" element={<SubscriptionsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
export default App;
