import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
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

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
    },
  },
});

export function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return sessionStorage.getItem('epo_authenticated') === 'true';
    }
    return false;
  });

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route
            path="/login"
            element={<PreLoginPage onLoginSuccess={() => setIsAuthenticated(true)} />}
          />
          <Route
            path="/welcome"
            element={<PreLoginPage onLoginSuccess={() => setIsAuthenticated(true)} />}
          />
          <Route
            element={
              isAuthenticated ? (
                <AppLayout onSignOut={() => setIsAuthenticated(false)} />
              ) : (
                <PreLoginPage onLoginSuccess={() => setIsAuthenticated(true)} />
              )
            }
          >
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
    </QueryClientProvider>
  );
}
export default App;
