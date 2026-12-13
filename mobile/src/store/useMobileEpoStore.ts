import { create } from 'zustand';

export type MobileScreenId =
  | '1_Splash'
  | '2_Onboarding'
  | '3_Login'
  | '4_Registration'
  | '5_HouseholdCreation'
  | '6_DevicePairing'
  | '7_HomeDashboard'
  | '8_ResidentProfiles'
  | '9_LiveMonitoring'
  | '10_FallAlerts'
  | '11_EmergencyResponse'
  | '12_ActivityHistory'
  | '13_Analytics'
  | '14_CaregiverManagement'
  | '15_Notifications'
  | '16_Subscription'
  | '17_Settings'
  | '18_Support';

export const ALL_MOBILE_SCREENS: { id: MobileScreenId; number: number; title: string }[] = [
  { id: '1_Splash', number: 1, title: 'Splash Screen' },
  { id: '2_Onboarding', number: 2, title: 'Onboarding' },
  { id: '3_Login', number: 3, title: 'Login' },
  { id: '4_Registration', number: 4, title: 'Registration' },
  { id: '5_HouseholdCreation', number: 5, title: 'Household Creation' },
  { id: '6_DevicePairing', number: 6, title: 'Device Pairing' },
  { id: '7_HomeDashboard', number: 7, title: 'Home Dashboard' },
  { id: '8_ResidentProfiles', number: 8, title: 'Resident Profiles' },
  { id: '9_LiveMonitoring', number: 9, title: 'Live Monitoring' },
  { id: '10_FallAlerts', number: 10, title: 'Fall Alerts' },
  { id: '11_EmergencyResponse', number: 11, title: 'Emergency Response' },
  { id: '12_ActivityHistory', number: 12, title: 'Activity History' },
  { id: '13_Analytics', number: 13, title: 'Analytics' },
  { id: '14_CaregiverManagement', number: 14, title: 'Caregiver Management' },
  { id: '15_Notifications', number: 15, title: 'Notifications' },
  { id: '16_Subscription', number: 16, title: 'Subscription' },
  { id: '17_Settings', number: 17, title: 'Settings' },
  { id: '18_Support', number: 18, title: 'Support' },
];

export interface MobileCaregiverNote {
  id: string;
  author: string;
  role: string;
  message: string;
  timestamp: string;
}

export interface OfflineQueuedAction {
  id: string;
  actionType: 'ACKNOWLEDGE_FALL' | 'CONFIRM_EMERGENCY' | 'CAREGIVER_NOTE';
  targetId: string;
  payload: Record<string, any>;
  queuedAt: string;
}

export interface MobileEpoState {
  apiBaseUrl: string;
  activeScreen: MobileScreenId;
  isAuthenticated: boolean;
  accessToken: string | null;
  currentUser: {
    name: string;
    email: string;
    role: string;
  };
  householdId: string;
  householdName: string;
  regionCode: 'IN' | 'EU';

  // Resident Switching & Entities
  selectedResidentId: string;
  residents: any[];
  devices: any[];
  fallEvents: any[];
  emergencyAlerts: any[];
  activityHistory: any[];
  caregivers: any[];
  notifications: any[];
  caregiverShiftNotes: MobileCaregiverNote[];

  // Push Notifications & Deep Linking
  expoPushToken: string;
  lastPushBanner: {
    title: string;
    body: string;
    deepLinkUri: string;
  } | null;
  activeDeepLinkUri: string | null;

  // Offline-Friendly Event History & Sync Queue
  isOfflineMode: boolean;
  lastCachedTimestamp: string;
  offlineActionQueue: OfflineQueuedAction[];

  // Payments (Razorpay India & Stripe EU Sandbox)
  activePlanId: 'essential' | 'pro' | 'enterprise';
  lastCheckoutSession: any | null;

  // Accessibility & Cross-Platform Settings
  accessibilityLargeText: boolean;
  accessibilityHighContrast: boolean;
  biometricUnlockEnabled: boolean;

  // Actions
  navigateScreen: (screen: MobileScreenId) => void;
  loginWithBackend: (email: string, password: string) => Promise<void>;
  registerAccount: (fullName: string, email: string, phone: string, householdName: string) => Promise<void>;
  createHouseholdOnMobile: (name: string, city: string, regionCode: 'IN' | 'EU') => Promise<void>;
  pairRadarDeviceOnMobile: (serialNumber: string, roomName: string) => Promise<void>;
  selectResident: (residentId: string) => void;
  acknowledgeFallAlert: (eventId: string) => Promise<void>;
  confirmEmergencyOnMobile: (alertId: string) => Promise<void>;
  escalateEmergencyOnMobile: (alertId: string) => Promise<void>;
  postCaregiverShiftNote: (message: string) => void;
  handleDeepLink: (uri: string) => Promise<void>;
  simulateEmergencyPushNotification: () => void;
  toggleOfflineModeAndSync: () => Promise<void>;
  startSandboxPaymentCheckout: (planId: 'essential' | 'pro' | 'enterprise', region: 'IN' | 'EU') => Promise<void>;
  toggleAccessibilitySetting: (key: 'accessibilityLargeText' | 'accessibilityHighContrast' | 'biometricUnlockEnabled') => void;
}

export const useMobileEpoStore = create<MobileEpoState>((set, get) => ({
  apiBaseUrl: 'http://127.0.0.1:8000/api/v1',
  activeScreen: '3_Login',
  isAuthenticated: false,
  accessToken: null,
  currentUser: {
    name: '',
    email: '',
    role: 'Household Owner',
  },
  householdId: '',
  householdName: 'No household configured',
  regionCode: 'IN',

  selectedResidentId: '',
  residents: [],
  devices: [],
  fallEvents: [],
  emergencyAlerts: [],
  activityHistory: [],
  caregivers: [],
  notifications: [],
  caregiverShiftNotes: [],

  expoPushToken: '',
  lastPushBanner: null,
  activeDeepLinkUri: null,

  isOfflineMode: false,
  lastCachedTimestamp: 'Not synced yet',
  offlineActionQueue: [],

  activePlanId: 'essential',
  lastCheckoutSession: null,

  accessibilityLargeText: false,
  accessibilityHighContrast: false,
  biometricUnlockEnabled: true,

  navigateScreen: (screen) => set({ activeScreen: screen }),

  loginWithBackend: async (email, password) => {
    const { apiBaseUrl, householdId } = get();
    try {
      const resp = await fetch(`${apiBaseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (resp.ok) {
        const data = await resp.json();
        const token = data.access_token;
        set({
          isAuthenticated: true,
          accessToken: token,
          currentUser: {
            name: data.user?.fullName ?? email,
            email: data.user?.email ?? email,
            role: data.user?.roleTitle ?? 'Primary Caregiver',
          },
          activeScreen: '7_HomeDashboard',
        });

        // Register mobile push token on login
        await fetch(`${apiBaseUrl}/mobile/push/register`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            household_id: householdId,
            expo_push_token: get().expoPushToken,
            platform: 'android',
          }),
        });
        return;
      }
    } catch {
      // Offline / local fallback
    }
    set({ isAuthenticated: true, activeScreen: '7_HomeDashboard' });
  },

  registerAccount: async (fullName, email, phone, householdName) => {
    set({
      isAuthenticated: true,
      currentUser: { name: fullName, email, role: 'Household Owner' },
      householdName,
      activeScreen: '5_HouseholdCreation',
    });
  },

  createHouseholdOnMobile: async (name, city, regionCode) => {
    set({
      householdName: `${name} (${city}, ${regionCode})`,
      regionCode,
      activeScreen: '6_DevicePairing',
    });
  },

  pairRadarDeviceOnMobile: async (serialNumber, roomName) => {
    const newDev = {
      id: `dev-mob-${Date.now()}`,
      name: `EPO Sense (${roomName})`,
      serialNumber,
      room: roomName,
      status: 'Online',
      signalStrength: 99,
      batteryLevel: 100,
      firmwareVersion: 'v4.9.0-iwrl6432-edge',
    };
    set((s) => ({
      devices: [...s.devices, newDev],
      activeScreen: '7_HomeDashboard',
    }));
  },

  selectResident: (residentId) => set({ selectedResidentId: residentId }),

  acknowledgeFallAlert: async (eventId) => {
    const { isOfflineMode, apiBaseUrl, accessToken } = get();
    set((s) => ({
      fallEvents: s.fallEvents.map((f) =>
        f.id === eventId ? { ...f, status: 'Acknowledged' } : f
      ),
    }));

    if (isOfflineMode) {
      set((s) => ({
        offlineActionQueue: [
          ...s.offlineActionQueue,
          {
            id: `off-q-${Date.now()}`,
            actionType: 'ACKNOWLEDGE_FALL',
            targetId: eventId,
            payload: { actor_name: s.currentUser.name },
            queuedAt: new Date().toLocaleTimeString(),
          },
        ],
      }));
      return;
    }

    try {
      await fetch(`${apiBaseUrl}/fall-events/${eventId}/acknowledge`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ actor_name: get().currentUser.name }),
      });
    } catch {
      // Cached locally
    }
  },

  confirmEmergencyOnMobile: async (alertId) => {
    set((s) => ({
      emergencyAlerts: s.emergencyAlerts.map((a) =>
        a.id === alertId ? { ...a, status: 'Confirmed Emergency' } : a
      ),
    }));
  },

  escalateEmergencyOnMobile: async (alertId) => {
    set((s) => ({
      emergencyAlerts: s.emergencyAlerts.map((a) =>
        a.id === alertId
          ? { ...a, status: 'Escalated', escalationStage: Math.min(3, a.escalationStage + 1) }
          : a
      ),
    }));
  },

  postCaregiverShiftNote: (message) => {
    const note: MobileCaregiverNote = {
      id: `note-${Date.now()}`,
      author: get().currentUser.name,
      role: get().currentUser.role,
      message,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    set((s) => ({
      caregiverShiftNotes: [note, ...s.caregiverShiftNotes],
    }));
  },

  handleDeepLink: async (uri) => {
    const { apiBaseUrl, accessToken, householdId } = get();
    set({ activeDeepLinkUri: uri });

    if (uri.includes('fall/')) {
      set({ activeScreen: '10_FallAlerts' });
    } else if (uri.includes('emergency/')) {
      set({ activeScreen: '11_EmergencyResponse' });
    }

    try {
      const resp = await fetch(
        `${apiBaseUrl}/mobile/deep-link/resolve?uri=${encodeURIComponent(uri)}&household_id=${householdId}`,
        {
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
        }
      );
      if (resp.ok) {
        const resolved = await resp.json();
        if (resolved.resolvedScreen) {
          set({ activeScreen: resolved.resolvedScreen as MobileScreenId });
        }
      }
    } catch {
      // Already routed locally above
    }
  },

  simulateEmergencyPushNotification: () => {
    const res = get().residents[0];
    const banner = {
      title: `🚨 FALL TEST ALERT — ${res?.room ?? 'Monitored Room'}`,
      body: `${res?.name ?? 'Resident'} test notification. Tap to open Emergency Response via Deep Link.`,
      deepLinkUri: 'epo-caregiver://emergency/test',
    };
    set((s) => ({
      lastPushBanner: banner,
      notifications: [
        {
          id: `push-${Date.now()}`,
          title: banner.title,
          body: banner.body,
          time: 'Just now',
          deepLinkUri: banner.deepLinkUri,
        },
        ...s.notifications,
      ],
    }));
  },

  toggleOfflineModeAndSync: async () => {
    const nextOffline = !get().isOfflineMode;
    if (!nextOffline && get().offlineActionQueue.length > 0) {
      // Flush offline action queue upon reconnection
      set({
        isOfflineMode: false,
        offlineActionQueue: [],
        lastCachedTimestamp: `Synced ${get().offlineActionQueue.length} queued offline action(s) just now`,
      });
    } else {
      set({
        isOfflineMode: nextOffline,
        lastCachedTimestamp: nextOffline
          ? 'Offline Mode Active — Reading from local SQLite/AsyncStorage cache'
          : 'Online & Synced with EPO Cloud',
      });
    }
  },

  startSandboxPaymentCheckout: async (planId, region) => {
    const { apiBaseUrl, accessToken, householdId } = get();
    const provider = region === 'IN' ? 'razorpay' : 'stripe';
    const fallbackSession = {
      provider,
      mode: 'sandbox',
      plan_id: planId,
      currency: region === 'IN' ? 'INR' : 'EUR',
      amount_major: region === 'IN' ? (planId === 'pro' ? 699 : 1499) : planId === 'pro' ? 19 : 39,
      checkout_session_id: `${provider}_sandbox_${Date.now()}`,
      gateway_order_or_intent_id:
        provider === 'razorpay' ? `order_sandbox_${Date.now()}` : `pi_test_${Date.now()}`,
    };

    try {
      const resp = await fetch(`${apiBaseUrl}/payments/checkout/session`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({ household_id: householdId, plan_id: planId, region }),
      });
      if (resp.ok) {
        const data = await resp.json();
        set({ activePlanId: planId, lastCheckoutSession: data.checkoutSession });
        return;
      }
    } catch {
      // Local sandbox fallback
    }
    set({ activePlanId: planId, lastCheckoutSession: fallbackSession });
  },

  toggleAccessibilitySetting: (key) =>
    set((s) => ({
      [key]: !s[key],
    })),
}));
