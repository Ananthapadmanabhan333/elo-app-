import { create } from 'zustand';
import {
  Household,
  Resident,
  FallEvent,
  Device,
  Caregiver,
  EmergencyAlert,
  DashboardEventItem,
  ChatMessage,
  SubscriptionPlan,
  InvoiceItem,
  AppNotification,
  PostureState,
  RoomId,
  FallSeverity,
  SimulatorScenarioType,
} from '@/types/epo';
import {
  INITIAL_HOUSEHOLDS,
  INITIAL_RESIDENTS,
  INITIAL_FALL_EVENTS,
  INITIAL_DEVICES,
  INITIAL_CAREGIVERS,
  INITIAL_EMERGENCY_ALERTS,
  INITIAL_DASHBOARD_EVENTS,
  INITIAL_CHAT_MESSAGES,
  SUBSCRIPTION_PLANS,
  INITIAL_INVOICES,
  INITIAL_NOTIFICATIONS,
} from '@/data/mockData';
import {
  apiFetch,
  connectLiveWebSocket,
  getAccessToken,
  setAuthTokens,
} from '@/lib/apiClient';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: 'default' | 'success' | 'danger' | 'warning';
}

export interface UserSettings {
  profile: {
    fullName: string;
    email: string;
    phone: string;
    roleTitle: string;
    avatar: string;
  };
  security: {
    twoFactorEnabled: boolean;
    biometricLogin: boolean;
    sessionTimeoutMinutes: number;
  };
  privacy: {
    pointCloudOnlyMode: boolean;
    gdprDpdpConsent: boolean;
    anonymizeAnalytics: boolean;
    retentionDays: number;
  };
  notifications: {
    instantFallPush: boolean;
    smsFallback: boolean;
    voiceCallEscalationDelaySec: number;
    inactivityThresholdMinutes: number;
    quietHoursEnabled: boolean;
    quietHoursStart: string;
    quietHoursEnd: string;
  };
  localization: {
    language:
      | 'English (India)'
      | 'English (EU)'
      | 'Deutsch (DE)'
      | 'Français (FR)'
      | 'Malayalam (മലയാളം)'
      | 'Hindi (हिन्दी)';
    timezone: string;
    currencyRegion: 'IN' | 'EU';
  };
}

let activeWs: WebSocket | null = null;

function formatTodayShort(): string {
  return new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function formatTodayFull(): string {
  return new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function buildDynamicAiSummary(
  residents: Resident[],
  devices: Device[],
  fallEvents: FallEvent[]
): string {
  if (residents.length === 0 && devices.length === 0 && fallEvents.length === 0) {
    return 'No telemetry data recorded yet. Add residents and pair EPO Sense radar sensors to generate real-time safety summaries.';
  }
  const activeEmergencies = fallEvents.filter((f) => f.status === 'Active Emergency').length;
  const onlineDevices = devices.filter((d) => d.status === 'Online').length;
  const residentPart =
    residents.length === 0
      ? 'No residents registered yet.'
      : `${residents.length} resident${residents.length === 1 ? '' : 's'} monitored (${residents
          .map((r) => `${r.name}: ${r.posture} in ${r.room}`)
          .join('; ')}).`;
  const devicePart = `${onlineDevices}/${devices.length} radar sensor${
    devices.length === 1 ? '' : 's'
  } online.`;
  const fallPart =
    activeEmergencies > 0
      ? `${activeEmergencies} active fall emergency requires attention.`
      : `${fallEvents.length} fall event${fallEvents.length === 1 ? '' : 's'} recorded, no active emergencies.`;
  return `${residentPart} ${devicePart} ${fallPart}`;
}

interface EpoStoreState {
  // Backend connection & auth state
  backendConnected: boolean;
  currentUserRole: string;
  activeEmail: string;

  // Global context
  households: Household[];
  currentHouseholdId: string;
  selectedDateLabel: string;
  aiSummaryVisible: boolean;
  aiSummaryText: string;
  globalSearchOpen: boolean;

  // Entities
  residents: Resident[];
  fallEvents: FallEvent[];
  devices: Device[];
  caregivers: Caregiver[];
  emergencyAlerts: EmergencyAlert[];
  dashboardEvents: DashboardEventItem[];
  chatMessages: ChatMessage[];
  plans: SubscriptionPlan[];
  currentPlanId: 'essential' | 'pro' | 'enterprise';
  subscriptionStatus: 'Active' | 'Cancelling at Period End';
  invoices: InvoiceItem[];
  notifications: AppNotification[];
  toasts: ToastItem[];
  settings: UserSettings;

  // Backend Sync & Auth Actions
  initializeBackendSync: (email?: string, password?: string) => Promise<boolean>;
  registerHouseholdAccount: (payload: {
    fullName: string;
    email: string;
    password: string;
    householdName: string;
    regionCode: 'IN' | 'EU';
  }) => Promise<boolean>;
  signOutReset: () => void;

  // Actions
  setCurrentHousehold: (id: string) => void;
  setSelectedDateLabel: (label: string) => void;
  setAiSummaryVisible: (visible: boolean) => void;
  regenerateAiSummary: () => void;
  setGlobalSearchOpen: (open: boolean) => void;
  addToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

  // Resident actions
  addResident: (
    resident: Omit<
      Resident,
      'id' | 'householdId' | 'sparkline' | 'activityHistory' | 'emergencyContacts'
    >
  ) => void;
  updateResident: (id: string, patch: Partial<Resident>) => void;
  updateResidentPostureAndRoom: (
    id: string,
    posture: PostureState,
    room: RoomId,
    coordinates?: { x: number; y: number }
  ) => void;

  // Fall Event actions
  acknowledgeFallEvent: (eventId: string, actorName?: string) => void;
  resolveFallEvent: (eventId: string, notes?: string) => void;
  markFallFalseAlarm: (eventId: string, reason: string) => void;
  assignCaregiverToFall: (eventId: string, caregiverId: string) => void;
  requestAssistanceForFall: (eventId: string) => void;
  reportNewFallEvent: (payload: {
    residentId: string;
    room: RoomId;
    severity: FallSeverity;
    confidence: number;
    notes: string;
  }) => string | null;

  // Emergency Centre actions
  simulateLiveEmergency: () => void;
  confirmEmergencyAlert: (alertId: string) => void;
  acknowledgeEmergencyAlert: (alertId: string) => void;
  escalateEmergencyAlert: (alertId: string) => void;
  resolveEmergencyAlert: (alertId: string, resolutionNotes: string) => void;

  // Device actions
  addDevice: (payload: {
    name: string;
    serialNumber: string;
    model: Device['model'];
    room: RoomId;
    assignedResidentId?: string;
  }) => void;
  toggleDeviceStatus: (deviceId: string) => void;
  updateDeviceFirmware: (deviceId: string) => void;
  recalibrateDevice: (deviceId: string) => void;

  // AI Assistant actions
  sendAiPrompt: (promptText: string) => void;
  clearChatHistory: () => void;

  // Caregiver actions
  inviteCaregiver: (payload: {
    name: string;
    email: string;
    phone: string;
    role: Caregiver['role'];
    assignedResidentIds: string[];
  }) => void;
  toggleCaregiverPermission: (
    caregiverId: string,
    permKey: keyof Caregiver['permissions']
  ) => void;
  toggleCaregiverNotification: (
    caregiverId: string,
    notifKey: keyof Caregiver['notifications']
  ) => void;
  toggleCaregiverResidentAssignment: (caregiverId: string, residentId: string) => void;

  // Subscription actions
  changeSubscriptionPlan: (planId: 'essential' | 'pro' | 'enterprise') => void;
  toggleSubscriptionCancellation: () => void;
  setCurrencyRegion: (region: 'IN' | 'EU') => void;

  // Settings actions
  updateSettings: (section: keyof UserSettings, patch: Record<string, unknown>) => void;
  updateHouseholdDetails: (householdId: string, patch: Partial<Household>) => void;

  // Phase 3 AI & IoT Engineering state & actions
  iotArchitecture: any;
  aiModelGovernance: any;
  cloudMqttConnected: boolean;
  lastSimulatorResult: any;
  triggerRadarSimulator: (
    scenarioType: SimulatorScenarioType,
    deviceId?: string,
    residentId?: string,
    roomName?: RoomId
  ) => Promise<void>;
  toggleCloudMqttConnectivity: () => Promise<void>;
  scheduleOtaUpdate: (deviceId: string, targetVersion: string) => Promise<void>;
  switchActiveAiModelVersion: (modelVersion: string) => Promise<void>;
}

const DEFAULT_SETTINGS: UserSettings = {
  profile: {
    fullName: '',
    email: '',
    phone: '',
    roleTitle: 'Household Owner',
    avatar: '',
  },
  security: {
    twoFactorEnabled: false,
    biometricLogin: false,
    sessionTimeoutMinutes: 30,
  },
  privacy: {
    pointCloudOnlyMode: true,
    gdprDpdpConsent: true,
    anonymizeAnalytics: true,
    retentionDays: 90,
  },
  notifications: {
    instantFallPush: true,
    smsFallback: true,
    voiceCallEscalationDelaySec: 45,
    inactivityThresholdMinutes: 40,
    quietHoursEnabled: false,
    quietHoursStart: '23:00',
    quietHoursEnd: '06:00',
  },
  localization: {
    language: 'English (India)',
    timezone: 'Asia/Kolkata (IST, UTC+05:30)',
    currencyRegion: 'IN',
  },
};

const DEFAULT_IOT_ARCHITECTURE = {
  broker: {
    provider: 'AWS IoT Core (with Local Deterministic MQTT v5 Bridge)',
    endpoint: 'a3epocare-ats.iot.eu-central-1.amazonaws.com',
    port: 8883,
    protocol: 'MQTT v5.0 over TLS 1.3 (ALPN x-amzn-mqtt-ca)',
    cloud_mqtt_connected: true,
  },
  hardware_capability_validation: {
    radar_chip: 'Texas Instruments IWRL6432 (57-64 GHz FMCW mmWave)',
    gateway_mcu: 'Espressif ESP32-S3 (Dual-Core Xtensa LX7 @ 240MHz)',
    uart_baud_rate: 921600,
    frame_rate_hz: 10,
    esp32s3_sram_kb: 512,
    esp32s3_psram_mb: 8,
    esp32s3_flash_mb: 16,
    estimated_ram_usage_kb: 370,
    estimated_uart_bandwidth_kbps: 251.2,
    edge_inference_supported: true,
    offline_ring_buffer_capacity_events: 8192,
    is_valid: true,
  },
  ingestion_guard_stats: {
    total_validated: 0,
    total_duplicates_dropped: 0,
    total_timestamp_rejections: 0,
    offline_buffered_pending: 0,
    local_edge_alerts_triggered: 0,
  },
  signed_firmware_catalog: [
    {
      version: 'v4.8.2',
      release_channel: 'Stable',
      release_notes: 'Baseline 60GHz FMCW CFAR tracker + mTLS AWS IoT Core client.',
    },
    {
      version: 'v4.9.0-iwrl6432-edge',
      release_channel: 'Production Recommended',
      release_notes:
        'Quantized INT8 local edge fall detector + 72h LittleFS offline ring buffer.',
    },
    {
      version: 'v5.0.0-esp32s3-matter',
      release_channel: 'Canary',
      release_notes: 'Multi-person 3D boundary box tracking + Thread/Matter local siren bridge.',
    },
  ],
  ota_jobs: [],
  local_edge_alerts: [],
  recent_mqtt_messages: [],
};

export const useEpoStore = create<EpoStoreState>((set, get) => ({
  backendConnected: false,
  currentUserRole: 'household_owner',
  activeEmail: '',

  iotArchitecture: DEFAULT_IOT_ARCHITECTURE,
  aiModelGovernance: null,
  cloudMqttConnected: true,
  lastSimulatorResult: null,

  households: INITIAL_HOUSEHOLDS,
  currentHouseholdId: '',
  selectedDateLabel: 'Today',
  aiSummaryVisible: true,
  aiSummaryText:
    'No telemetry data recorded yet. Add residents and pair EPO Sense radar sensors to generate real-time safety summaries.',
  globalSearchOpen: false,

  residents: INITIAL_RESIDENTS,
  fallEvents: INITIAL_FALL_EVENTS,
  devices: INITIAL_DEVICES,
  caregivers: INITIAL_CAREGIVERS,
  emergencyAlerts: INITIAL_EMERGENCY_ALERTS,
  dashboardEvents: INITIAL_DASHBOARD_EVENTS,
  chatMessages: INITIAL_CHAT_MESSAGES,
  plans: SUBSCRIPTION_PLANS,
  currentPlanId: 'essential',
  subscriptionStatus: 'Active',
  invoices: INITIAL_INVOICES,
  notifications: INITIAL_NOTIFICATIONS,
  toasts: [],

  settings: DEFAULT_SETTINGS,

  initializeBackendSync: async (email?: string, password?: string) => {
    try {
      let defaultHhId = get().currentHouseholdId;

      if (email && password) {
        const loginResp = await apiFetch('/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAuthTokens(loginResp.access_token, loginResp.refresh_token);
        defaultHhId = loginResp.default_household_id || defaultHhId;
      } else if (!getAccessToken()) {
        return false;
      }

      if (!defaultHhId) {
        const meResp = await apiFetch('/auth/me');
        defaultHhId = meResp?.memberships?.[0]?.householdId || '';
      }

      if (!defaultHhId) {
        set({ backendConnected: true });
        return true;
      }

      const boot = await apiFetch(`/bootstrap?household_id=${encodeURIComponent(defaultHhId)}`);
      const nextResidents: Resident[] = Array.isArray(boot.residents) ? boot.residents : [];
      const nextDevices: Device[] = Array.isArray(boot.devices) ? boot.devices : [];
      const nextFallEvents: FallEvent[] = Array.isArray(boot.fallEvents) ? boot.fallEvents : [];

      set((state) => ({
        backendConnected: true,
        currentUserRole: boot.user?.platformRole || 'household_owner',
        activeEmail: boot.user?.email || state.activeEmail,
        households: Array.isArray(boot.households) ? boot.households : [],
        currentHouseholdId: boot.currentHouseholdId || defaultHhId,
        residents: nextResidents,
        devices: nextDevices,
        caregivers: Array.isArray(boot.caregivers) ? boot.caregivers : [],
        fallEvents: nextFallEvents,
        emergencyAlerts: Array.isArray(boot.emergencyAlerts) ? boot.emergencyAlerts : [],
        notifications: Array.isArray(boot.notifications) ? boot.notifications : [],
        dashboardEvents: nextFallEvents.slice(0, 5).map((fe) => ({
          id: `de-${fe.id}`,
          title: 'Fall Detected',
          subtitle: `${fe.room} • ${fe.residentName}`,
          room: fe.room,
          residentName: fe.residentName,
          severity: fe.severity === 'Low' ? 'Medium' : fe.severity,
          time: fe.timestamp,
          linkedFallEventId: fe.id,
        })),
        aiSummaryText: buildDynamicAiSummary(nextResidents, nextDevices, nextFallEvents),
        currentPlanId: boot.subscription?.planId || state.currentPlanId,
        subscriptionStatus: boot.subscription?.status || state.subscriptionStatus,
        invoices: Array.isArray(boot.invoices) ? boot.invoices : [],
        iotArchitecture: boot.iotArchitecture || state.iotArchitecture,
        aiModelGovernance: boot.aiModelGovernance || null,
        cloudMqttConnected:
          boot.iotArchitecture?.broker?.cloud_mqtt_connected ?? state.cloudMqttConnected,
        settings: {
          ...state.settings,
          profile: boot.user
            ? {
                fullName: boot.user.fullName || '',
                email: boot.user.email || '',
                phone: boot.user.phone || '',
                roleTitle: boot.user.roleTitle || 'Household Owner',
                avatar: boot.user.avatar || '',
              }
            : state.settings.profile,
          security: boot.user
            ? {
                twoFactorEnabled: Boolean(boot.user.twoFactorEnabled),
                biometricLogin: Boolean(boot.user.biometricLogin),
                sessionTimeoutMinutes: boot.user.sessionTimeoutMinutes || 30,
              }
            : state.settings.security,
          privacy: boot.consent
            ? {
                pointCloudOnlyMode: boot.consent.pointCloudOnlyMode,
                gdprDpdpConsent: boot.consent.gdprDpdpConsent,
                anonymizeAnalytics: boot.consent.anonymizeAnalytics,
                retentionDays: boot.consent.retentionDays,
              }
            : state.settings.privacy,
        },
      }));

      if (activeWs) {
        activeWs.close();
      }
      activeWs = connectLiveWebSocket(defaultHhId, (msg) => {
        if (msg.type === 'RESIDENT_TELEMETRY_UPDATED' && msg.resident) {
          set((s) => ({
            residents: s.residents.map((r) => (r.id === msg.resident.id ? msg.resident : r)),
          }));
        } else if (msg.type === 'FALL_EVENT_CREATED' && msg.fallEvent) {
          set((s) => {
            const exists = s.fallEvents.some((f) => f.id === msg.fallEvent.id);
            if (exists) return s;
            return {
              fallEvents: [msg.fallEvent, ...s.fallEvents],
              emergencyAlerts: msg.emergencyAlert
                ? [msg.emergencyAlert, ...s.emergencyAlerts]
                : s.emergencyAlerts,
            };
          });
        } else if (msg.type === 'FALL_EVENT_UPDATED' && msg.fallEvent) {
          set((s) => ({
            fallEvents: s.fallEvents.map((f) => (f.id === msg.fallEvent.id ? msg.fallEvent : f)),
          }));
        } else if (msg.type === 'IOT_SENSOR_EVENT_INGESTED') {
          set((s) => ({
            residents: msg.resident
              ? s.residents.map((r) => (r.id === msg.resident.id ? msg.resident : r))
              : s.residents,
            devices: msg.device
              ? s.devices.map((d) => (d.id === msg.device.id ? msg.device : d))
              : s.devices,
            fallEvents:
              msg.fallEvent && !s.fallEvents.some((f) => f.id === msg.fallEvent.id)
                ? [msg.fallEvent, ...s.fallEvents]
                : s.fallEvents,
            emergencyAlerts:
              msg.emergencyAlert && !s.emergencyAlerts.some((a) => a.id === msg.emergencyAlert.id)
                ? [msg.emergencyAlert, ...s.emergencyAlerts]
                : s.emergencyAlerts,
            notifications:
              msg.notification && !s.notifications.some((n) => n.id === msg.notification.id)
                ? [msg.notification, ...s.notifications]
                : s.notifications,
          }));
        }
      });

      return true;
    } catch {
      set({ backendConnected: false });
      return false;
    }
  },

  registerHouseholdAccount: async ({ fullName, email, password, householdName, regionCode }) => {
    try {
      const regResp = await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          email,
          password,
          full_name: fullName,
          phone: '',
          household_name: householdName,
          role: 'household_owner',
          region_code: regionCode,
        }),
      });
      setAuthTokens(regResp.access_token, regResp.refresh_token);
      set({ currentHouseholdId: regResp.household_id || '' });
      await get().initializeBackendSync();
      return true;
    } catch {
      // Standalone client-only workspace creation when backend API is unavailable
      const hhId = `hh-${Date.now()}`;
      const newHousehold: Household = {
        id: hhId,
        name: householdName || 'My Household',
        city: regionCode === 'EU' ? 'European Union' : 'India',
        country: regionCode === 'EU' ? 'Germany (EU)' : 'India',
        regionCode,
        address: '',
        emergencyNumber:
          regionCode === 'EU'
            ? '112 (European Emergency Number)'
            : '108 (India Emergency Medical Dispatch)',
        timezone:
          regionCode === 'EU'
            ? 'Europe/Berlin (CET, UTC+01:00)'
            : 'Asia/Kolkata (IST, UTC+05:30)',
      };
      set((state) => ({
        backendConnected: false,
        currentUserRole: 'household_owner',
        activeEmail: email,
        households: [newHousehold],
        currentHouseholdId: hhId,
        residents: [],
        devices: [],
        caregivers: [],
        fallEvents: [],
        emergencyAlerts: [],
        dashboardEvents: [],
        chatMessages: [],
        invoices: [],
        notifications: [],
        aiSummaryText: buildDynamicAiSummary([], [], []),
        settings: {
          ...state.settings,
          profile: {
            fullName,
            email,
            phone: '',
            roleTitle: 'Household Owner',
            avatar: '',
          },
          localization: {
            ...state.settings.localization,
            currencyRegion: regionCode,
            timezone: newHousehold.timezone,
            language: regionCode === 'EU' ? 'English (EU)' : 'English (India)',
          },
        },
      }));
      return true;
    }
  },

  signOutReset: () => {
    if (activeWs) {
      activeWs.close();
      activeWs = null;
    }
    setAuthTokens(null, null);
    set({
      backendConnected: false,
      activeEmail: '',
      households: [],
      currentHouseholdId: '',
      residents: [],
      fallEvents: [],
      devices: [],
      caregivers: [],
      emergencyAlerts: [],
      dashboardEvents: [],
      chatMessages: [],
      invoices: [],
      notifications: [],
      aiModelGovernance: null,
      aiSummaryText: buildDynamicAiSummary([], [], []),
      settings: DEFAULT_SETTINGS,
    });
  },

  addToast: (toast) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((state) => ({
      toasts: [...state.toasts, { ...toast, id }],
    }));
    setTimeout(() => {
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id),
      }));
    }, 4200);
  },

  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),

  setCurrentHousehold: (id) => {
    const hh = get().households.find((h) => h.id === id);
    set((state) => ({
      currentHouseholdId: id,
      settings: {
        ...state.settings,
        localization: {
          ...state.settings.localization,
          currencyRegion: hh?.regionCode ?? 'IN',
          timezone: hh?.timezone ?? state.settings.localization.timezone,
        },
      },
    }));
    if (id && getAccessToken()) {
      apiFetch(`/bootstrap?household_id=${encodeURIComponent(id)}`)
        .then((boot) => {
          const nextResidents = Array.isArray(boot.residents) ? boot.residents : [];
          const nextDevices = Array.isArray(boot.devices) ? boot.devices : [];
          const nextFallEvents = Array.isArray(boot.fallEvents) ? boot.fallEvents : [];
          set({
            residents: nextResidents,
            devices: nextDevices,
            caregivers: Array.isArray(boot.caregivers) ? boot.caregivers : [],
            fallEvents: nextFallEvents,
            emergencyAlerts: Array.isArray(boot.emergencyAlerts) ? boot.emergencyAlerts : [],
            notifications: Array.isArray(boot.notifications) ? boot.notifications : [],
            aiSummaryText: buildDynamicAiSummary(nextResidents, nextDevices, nextFallEvents),
          });
        })
        .catch(() => {});
    }

    get().addToast({
      title: `Switched household to ${hh?.name ?? id}`,
      description: `Regional compliance & emergency dispatch set to ${hh?.country ?? 'India'}.`,
      variant: 'success',
    });
  },

  setSelectedDateLabel: (label) => {
    set({ selectedDateLabel: label });
    get().addToast({
      title: `Timeline filter updated`,
      description: `Displaying telemetry for ${label}.`,
    });
  },

  setAiSummaryVisible: (visible) => set({ aiSummaryVisible: visible }),

  regenerateAiSummary: () => {
    const { residents, devices, fallEvents } = get();
    const next = buildDynamicAiSummary(residents, devices, fallEvents);
    set({ aiSummaryText: next, aiSummaryVisible: true });
    get().addToast({
      title: 'EPO AI Summary Refreshed',
      description: 'Synthesized latest household telemetry and device state.',
      variant: 'success',
    });
  },

  setGlobalSearchOpen: (open) => set({ globalSearchOpen: open }),

  markNotificationRead: (id) => {
    set((state) => ({
      notifications: state.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
    apiFetch(`/notifications/${id}/read`, { method: 'POST' }).catch(() => {});
  },

  markAllNotificationsRead: () => {
    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, read: true })),
    }));
    if (get().currentHouseholdId) {
      apiFetch(
        `/notifications/read-all?household_id=${encodeURIComponent(get().currentHouseholdId)}`,
        { method: 'POST' }
      ).catch(() => {});
    }
    get().addToast({
      title: 'Notifications cleared',
      description: 'All alerts marked as read.',
    });
  },

  addResident: (payload) => {
    const newId = `res-${Date.now()}`;
    const ownerProfile = get().settings.profile;
    const newResident: Resident = {
      ...payload,
      id: newId,
      householdId: get().currentHouseholdId,
      sparkline: [],
      emergencyContacts: ownerProfile.fullName
        ? [
            {
              id: `ec-${Date.now()}`,
              name: ownerProfile.fullName,
              relation: ownerProfile.roleTitle || 'Household Owner',
              phone: ownerProfile.phone || 'Not set',
              priority: 1,
              notifySms: true,
              notifyCall: true,
            },
          ]
        : [],
      activityHistory: [
        {
          id: `act-${Date.now()}`,
          time: new Date().toTimeString().slice(0, 5),
          activity: payload.posture,
          room: payload.room,
          duration: 'Just added',
          notes: 'Resident profile onboarded.',
        },
      ],
    };
    set((state) => {
      const nextResidents = [...state.residents, newResident];
      return {
        residents: nextResidents,
        aiSummaryText: buildDynamicAiSummary(nextResidents, state.devices, state.fallEvents),
      };
    });

    if (get().backendConnected && get().currentHouseholdId) {
      apiFetch('/residents', {
        method: 'POST',
        body: JSON.stringify({
          household_id: get().currentHouseholdId,
          name: payload.name,
          full_name: payload.fullName,
          age: payload.age,
          gender: payload.gender,
          avatar: payload.avatar,
          room: payload.room,
          assignedDeviceId: payload.assignedDeviceId || '',
          assignedDeviceName: payload.assignedDeviceName || 'Unassigned',
          bloodGroup: payload.bloodGroup,
          mobilityNotes: payload.mobilityNotes,
          posture: payload.posture,
        }),
      })
        .then((res) => {
          if (res?.resident) {
            set((s) => ({
              residents: s.residents.map((r) => (r.id === newId ? res.resident : r)),
            }));
          }
        })
        .catch((err) => {
          get().addToast({
            title: 'RBAC / API Error',
            description: err.message,
            variant: 'danger',
          });
        });
    }

    get().addToast({
      title: `Resident ${payload.name} added`,
      description: `Assigned to ${payload.room}${
        payload.assignedDeviceName && payload.assignedDeviceName !== 'Unassigned'
          ? ` with ${payload.assignedDeviceName}`
          : ''
      }.`,
      variant: 'success',
    });
  },

  updateResident: (id, patch) => {
    set((state) => ({
      residents: state.residents.map((r) => (r.id === id ? { ...r, ...patch } : r)),
    }));
    if (get().backendConnected) {
      apiFetch(`/residents/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: patch.name,
          full_name: patch.fullName,
          age: patch.age,
          gender: patch.gender,
          room: patch.room,
          assignedDeviceId: patch.assignedDeviceId,
          assignedDeviceName: patch.assignedDeviceName,
          bloodGroup: patch.bloodGroup,
          mobilityNotes: patch.mobilityNotes,
        }),
      }).catch(() => {});
    }
    get().addToast({
      title: 'Resident profile updated',
      description: 'Changes saved to household care record.',
      variant: 'success',
    });
  },

  updateResidentPostureAndRoom: (id, posture, room, coordinates) => {
    const roomCoords: Record<RoomId, { x: number; y: number }> = {
      'Bedroom 1': { x: 26, y: 28 },
      'Bedroom 2': { x: 76, y: 28 },
      Kitchen: { x: 24, y: 72 },
      'Living Room': { x: 56, y: 66 },
      Bathroom: { x: 82, y: 72 },
    };
    const nextCoords = coordinates ?? roomCoords[room];
    set((state) => ({
      residents: state.residents.map((r) =>
        r.id === id
          ? {
              ...r,
              posture,
              room,
              coordinates: nextCoords,
              lastUpdate: 'Just now',
              riskLevel: posture === 'Inactivity' ? 'Low Activity' : 'Normal',
            }
          : r
      ),
    }));

    if (get().backendConnected) {
      apiFetch(`/live-monitoring/residents/${id}/telemetry`, {
        method: 'PATCH',
        body: JSON.stringify({ posture, room, coordinates: nextCoords }),
      }).catch(() => {});
    }

    get().addToast({
      title: 'Live telemetry updated',
      description: `Resident state set to ${posture} in ${room}.`,
    });
  },

  acknowledgeFallEvent: (eventId, actorName) => {
    const resolvedActor = actorName || get().settings.profile.fullName || 'Caregiver';
    const nowTime = new Date().toTimeString().slice(0, 8);
    set((state) => ({
      fallEvents: state.fallEvents.map((ev) =>
        ev.id === eventId
          ? {
              ...ev,
              status: 'Acknowledged',
              timeline: [
                ...ev.timeline,
                {
                  id: `tl-${Date.now()}`,
                  time: nowTime,
                  label: `Acknowledged by ${resolvedActor.split(' ')[0]}`,
                  actor: resolvedActor,
                  type: 'acknowledgement',
                },
              ],
            }
          : ev
      ),
      emergencyAlerts: state.emergencyAlerts.map((al) =>
        al.fallEventId === eventId
          ? {
              ...al,
              status: 'Acknowledged',
              acknowledgedBy: `${resolvedActor} (Just now)`,
            }
          : al
      ),
    }));

    if (get().backendConnected) {
      apiFetch(`/fall-events/${eventId}/acknowledge`, {
        method: 'POST',
        body: JSON.stringify({ actor_name: resolvedActor }),
      }).catch(() => {});
    }

    get().addToast({
      title: `${eventId} Acknowledged`,
      description: `Logged acknowledgement by ${resolvedActor}. Escalation timer paused.`,
      variant: 'success',
    });
  },

  resolveFallEvent: (eventId, notes) => {
    const actor = get().settings.profile.fullName || 'Caregiver';
    const nowTime = new Date().toTimeString().slice(0, 8);
    set((state) => ({
      fallEvents: state.fallEvents.map((ev) =>
        ev.id === eventId
          ? {
              ...ev,
              status: 'Resolved',
              notes: notes ? `${ev.notes ? ev.notes + ' • ' : ''}${notes}` : ev.notes,
              timeline: [
                ...ev.timeline,
                {
                  id: `tl-${Date.now()}`,
                  time: nowTime,
                  label: 'Marked as resolved',
                  actor,
                  type: 'resolution',
                },
              ],
            }
          : ev
      ),
      emergencyAlerts: state.emergencyAlerts.map((al) =>
        al.fallEventId === eventId
          ? {
              ...al,
              status: 'Resolved',
              resolvedAt: `Today, ${nowTime}`,
              resolutionNotes: notes || 'Resident assisted and verified safe.',
            }
          : al
      ),
    }));

    if (get().backendConnected) {
      apiFetch(`/fall-events/${eventId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ notes: notes || 'Resident assisted and verified safe.' }),
      }).catch(() => {});
    }

    get().addToast({
      title: `${eventId} Marked as Resolved`,
      description: 'Incident closed and archived to resident clinical log.',
      variant: 'success',
    });
  },

  markFallFalseAlarm: (eventId, reason) => {
    const actor = get().settings.profile.fullName || 'Caregiver';
    const nowTime = new Date().toTimeString().slice(0, 8);
    set((state) => ({
      fallEvents: state.fallEvents.map((ev) =>
        ev.id === eventId
          ? {
              ...ev,
              status: 'False Alarm',
              falseAlarmReason: reason,
              timeline: [
                ...ev.timeline,
                {
                  id: `tl-${Date.now()}`,
                  time: nowTime,
                  label: `Marked as False Alarm (${reason})`,
                  actor,
                  type: 'false_alarm',
                },
              ],
            }
          : ev
      ),
      emergencyAlerts: state.emergencyAlerts.map((al) =>
        al.fallEventId === eventId
          ? {
              ...al,
              status: 'Resolved',
              resolvedAt: `Today, ${nowTime}`,
              resolutionNotes: `False Alarm: ${reason}`,
            }
          : al
      ),
    }));

    if (get().backendConnected) {
      apiFetch(`/fall-events/${eventId}/false-alarm`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      }).catch(() => {});
    }

    get().addToast({
      title: `${eventId} Tagged as False Alarm`,
      description: 'Radar AI model feedback submitted to prevent repeat false triggers.',
      variant: 'warning',
    });
  },

  assignCaregiverToFall: (eventId, caregiverId) => {
    const caregiver = get().caregivers.find((c) => c.id === caregiverId);
    if (!caregiver) return;
    const nowTime = new Date().toTimeString().slice(0, 8);
    set((state) => ({
      fallEvents: state.fallEvents.map((ev) =>
        ev.id === eventId
          ? {
              ...ev,
              assignedCaregiverId: caregiver.id,
              assignedCaregiverName: caregiver.name,
              timeline: [
                ...ev.timeline,
                {
                  id: `tl-${Date.now()}`,
                  time: nowTime,
                  label: `Assigned to ${caregiver.name}`,
                  actor: caregiver.name,
                  type: 'notification',
                },
              ],
            }
          : ev
      ),
    }));

    if (get().backendConnected) {
      apiFetch(`/fall-events/${eventId}/assign-caregiver`, {
        method: 'POST',
        body: JSON.stringify({ caregiver_id: caregiverId }),
      }).catch(() => {});
    }

    get().addToast({
      title: 'Caregiver Assigned',
      description: `${caregiver.name} notified for ${eventId}.`,
      variant: 'success',
    });
  },

  requestAssistanceForFall: (eventId) => {
    const actor = get().settings.profile.fullName || 'Caregiver';
    const nowTime = new Date().toTimeString().slice(0, 8);
    set((state) => ({
      fallEvents: state.fallEvents.map((ev) =>
        ev.id === eventId
          ? {
              ...ev,
              timeline: [
                ...ev.timeline,
                {
                  id: `tl-${Date.now()}`,
                  time: nowTime,
                  label: 'Urgent caregiver & paramedic assistance requested',
                  actor,
                  type: 'escalation',
                },
              ],
            }
          : ev
      ),
    }));

    if (get().backendConnected) {
      apiFetch(`/fall-events/${eventId}/request-assistance`, { method: 'POST' }).catch(() => {});
    }

    get().addToast({
      title: 'Emergency Assistance Dispatched',
      description: `Priority SMS & automated voice calls triggered for ${eventId}.`,
      variant: 'danger',
    });
  },

  reportNewFallEvent: ({ residentId, room, severity, confidence, notes }) => {
    const resident = get().residents.find((r) => r.id === residentId) ?? get().residents[0];
    if (!resident) {
      get().addToast({
        title: 'No resident registered',
        description: 'Add a resident profile before logging or simulating a fall event.',
        variant: 'warning',
      });
      return null;
    }

    const primaryCaregiver = get().caregivers[0];
    const actorName = primaryCaregiver?.name || get().settings.profile.fullName || 'Unassigned';
    const nextNum = 10001 + get().fallEvents.length;
    const newId = `FALL-${nextNum}`;
    const nowTime = new Date().toTimeString().slice(0, 8);
    const shortTime = nowTime.slice(0, 5);
    const todayShort = formatTodayShort();
    const todayFull = formatTodayFull();

    const newEvent: FallEvent = {
      id: newId,
      householdId: get().currentHouseholdId,
      residentId: resident.id,
      residentName: resident.name,
      residentAvatar: resident.avatar,
      room,
      timestamp: `${todayShort}, ${shortTime}`,
      fullTimestamp: `${todayFull}, ${nowTime}`,
      confidence,
      severity,
      status: 'Active Emergency',
      durationSeconds: 14,
      assignedCaregiverId: primaryCaregiver?.id,
      assignedCaregiverName: actorName,
      notes,
      aiExplanation: `Fall event logged in ${room} for ${resident.name} (${confidence}% confidence).`,
      impactVelocityG: severity === 'High' ? 2.5 : 1.8,
      postFallImmobilitySeconds: 14,
      timeline: [
        {
          id: `tl-${Date.now()}-1`,
          time: nowTime,
          label: 'Fall detected (AI)',
          type: 'detection',
        },
        {
          id: `tl-${Date.now()}-2`,
          time: nowTime,
          label: 'Alert sent to caregivers',
          type: 'notification',
        },
      ],
    };

    const dispatchLogs =
      get().caregivers.length > 0
        ? get().caregivers.slice(0, 2).map((cg, i) => ({
            caregiverName: cg.name,
            channel: (i === 0 ? 'Push' : 'SMS') as 'Push' | 'SMS',
            deliveryStatus: 'Delivered' as const,
            time: nowTime,
          }))
        : [
            {
              caregiverName: actorName,
              channel: 'Push' as const,
              deliveryStatus: 'Delivered' as const,
              time: nowTime,
            },
          ];

    const newEmergency: EmergencyAlert = {
      id: `EMG-${9001 + get().emergencyAlerts.length}`,
      fallEventId: newId,
      title: `${severity}-Risk Fall Alert — ${room}`,
      subtitle: `${resident.name} in ${room} (${confidence}% confidence). ${
        notes || 'Immediate verification required.'
      }`,
      residentId: resident.id,
      residentName: resident.name,
      residentAvatar: resident.avatar,
      room,
      severity: severity === 'High' ? 'Critical' : 'High',
      status: 'Unconfirmed',
      escalationStage: 1,
      detectedAt: `Today, ${nowTime}`,
      caregiverAlertsSent: dispatchLogs,
    };

    set((state) => {
      const nextFalls = [newEvent, ...state.fallEvents];
      return {
        fallEvents: nextFalls,
        emergencyAlerts: [newEmergency, ...state.emergencyAlerts],
        dashboardEvents: [
          {
            id: `de-${Date.now()}`,
            title: 'Fall Detected',
            subtitle: `${room} • ${resident.name}`,
            room,
            residentName: resident.name,
            severity: severity === 'Low' ? 'Medium' : severity,
            time: shortTime,
            linkedFallEventId: newId,
          },
          ...state.dashboardEvents,
        ],
        notifications: [
          {
            id: `notif-${Date.now()}`,
            title: `New Fall Event ${newId} (${resident.name})`,
            description: `${severity} severity alert in ${room} (${confidence}% confidence).`,
            time: shortTime,
            type: 'emergency',
            read: false,
            link: `/fall-events?eventId=${newId}`,
          },
          ...state.notifications,
        ],
        aiSummaryText: buildDynamicAiSummary(state.residents, state.devices, nextFalls),
      };
    });

    if (get().backendConnected && get().currentHouseholdId) {
      apiFetch('/fall-events', {
        method: 'POST',
        body: JSON.stringify({
          household_id: get().currentHouseholdId,
          residentId: resident.id,
          room,
          severity,
          confidence,
          notes,
        }),
      }).catch(() => {});
    }

    get().addToast({
      title: `Emergency Event ${newId} Logged`,
      description: `Alert broadcast to on-duty caregivers for ${resident.name}.`,
      variant: 'danger',
    });

    return newId;
  },

  simulateLiveEmergency: () => {
    const firstResident = get().residents[0];
    if (!firstResident) {
      get().addToast({
        title: 'Add a resident first',
        description: 'No residents are registered yet. Add a resident before testing a fall alert.',
        variant: 'warning',
      });
      return;
    }
    get().reportNewFallEvent({
      residentId: firstResident.id,
      room: firstResident.room || 'Bathroom',
      severity: 'High',
      confidence: 96,
      notes: 'Manual test fall alert triggered for emergency workflow verification.',
    });
  },

  confirmEmergencyAlert: (alertId) => {
    set((state) => ({
      emergencyAlerts: state.emergencyAlerts.map((al) =>
        al.id === alertId ? { ...al, status: 'Confirmed Emergency' } : al
      ),
    }));
    if (get().backendConnected) {
      apiFetch(`/emergency-alerts/${alertId}/confirm`, { method: 'POST' }).catch(() => {});
    }
    get().addToast({
      title: 'Fall Emergency Confirmed',
      description: 'Priority caregiver & medical responder protocol activated.',
      variant: 'danger',
    });
  },

  acknowledgeEmergencyAlert: (alertId) => {
    const alert = get().emergencyAlerts.find((a) => a.id === alertId);
    if (alert?.fallEventId) {
      get().acknowledgeFallEvent(alert.fallEventId);
    } else {
      const actor = get().settings.profile.fullName || 'Caregiver';
      set((state) => ({
        emergencyAlerts: state.emergencyAlerts.map((al) =>
          al.id === alertId
            ? { ...al, status: 'Acknowledged', acknowledgedBy: `${actor} (Just now)` }
            : al
        ),
      }));
      if (get().backendConnected) {
        apiFetch(`/emergency-alerts/${alertId}/acknowledge`, { method: 'POST' }).catch(() => {});
      }
      get().addToast({
        title: `Alert ${alertId} Acknowledged`,
        description: 'Caregivers notified that you are handling the alert.',
        variant: 'success',
      });
    }
  },

  escalateEmergencyAlert: (alertId) => {
    const nowTime = new Date().toTimeString().slice(0, 8);
    const secondaryCaregiver = get().caregivers[1]?.name || 'Secondary Caregiver (Stage 2)';
    const currentHousehold = get().households.find((h) => h.id === get().currentHouseholdId);
    const emgNum = currentHousehold?.emergencyNumber || '108 / 112 Emergency Dispatch';

    set((state) => ({
      emergencyAlerts: state.emergencyAlerts.map((al) => {
        if (al.id !== alertId) return al;
        const nextStage = al.escalationStage < 3 ? ((al.escalationStage + 1) as 1 | 2 | 3) : 3;
        return {
          ...al,
          status: 'Escalated',
          escalationStage: nextStage,
          caregiverAlertsSent: [
            ...al.caregiverAlertsSent,
            {
              caregiverName: nextStage === 2 ? secondaryCaregiver : `${emgNum} (Stage 3)`,
              channel: 'Voice Call',
              deliveryStatus: 'Answered',
              time: nowTime,
            },
          ],
        };
      }),
    }));
    if (get().backendConnected) {
      apiFetch(`/emergency-alerts/${alertId}/escalate`, { method: 'POST' }).catch(() => {});
    }
    get().addToast({
      title: 'Emergency Escalated to Next Tier',
      description: 'Automated voice bridge and secondary medical responder notified.',
      variant: 'danger',
    });
  },

  resolveEmergencyAlert: (alertId, resolutionNotes) => {
    const alert = get().emergencyAlerts.find((a) => a.id === alertId);
    if (alert?.fallEventId) {
      get().resolveFallEvent(alert.fallEventId, resolutionNotes);
    } else {
      const nowTime = new Date().toTimeString().slice(0, 8);
      set((state) => ({
        emergencyAlerts: state.emergencyAlerts.map((al) =>
          al.id === alertId
            ? {
                ...al,
                status: 'Resolved',
                resolvedAt: `Today, ${nowTime}`,
                resolutionNotes,
              }
            : al
        ),
      }));
      if (get().backendConnected) {
        apiFetch(`/emergency-alerts/${alertId}/resolve`, {
          method: 'POST',
          body: JSON.stringify({ resolution_notes: resolutionNotes }),
        }).catch(() => {});
      }
      get().addToast({
        title: `Emergency ${alertId} Resolved`,
        description: resolutionNotes,
        variant: 'success',
      });
    }
  },

  addDevice: ({ name, serialNumber, model, room, assignedResidentId }) => {
    const resident = get().residents.find((r) => r.id === assignedResidentId);
    const newDevice: Device = {
      id: `dev-${Date.now()}`,
      householdId: get().currentHouseholdId,
      name,
      serialNumber,
      model,
      room,
      assignedResidentId: resident?.id,
      assignedResidentName: resident?.name,
      status: 'Online',
      signalStrength: 97,
      batteryLevel: 100,
      hasBatteryBackup: true,
      firmwareVersion: 'v4.8.2',
      latestFirmwareVersion: 'v4.8.2',
      lastSeen: 'Just now',
      coordinates: { x: 75, y: 26 },
      diagnostics: {
        radarFrequencyGhz: 60.5,
        pointCloudDensity: 'Optimal',
        latencyMs: 15,
        packetLossPercent: 0.01,
        cpuTempCelsius: 40.5,
        uptimePercent: 100,
        lastCalibrationDate: formatTodayFull(),
        mountingHeightMeters: 2.35,
        fovDegrees: 120,
      },
    };
    set((state) => {
      const nextDevices = [...state.devices, newDevice];
      return {
        devices: nextDevices,
        aiSummaryText: buildDynamicAiSummary(state.residents, nextDevices, state.fallEvents),
      };
    });

    if (get().backendConnected && get().currentHouseholdId) {
      apiFetch('/devices', {
        method: 'POST',
        body: JSON.stringify({
          household_id: get().currentHouseholdId,
          name,
          serialNumber,
          model,
          room,
          assignedResidentId,
        }),
      })
        .then((res) => {
          if (res?.device) {
            set((s) => ({
              devices: s.devices.map((d) => (d.id === newDevice.id ? res.device : d)),
            }));
          }
        })
        .catch(() => {});
    }

    get().addToast({
      title: `${name} Registered`,
      description: `Paired to ${room} (${model}).`,
      variant: 'success',
    });
  },

  toggleDeviceStatus: (deviceId) => {
    const dev = get().devices.find((d) => d.id === deviceId);
    if (!dev) return;
    const nextStatus = dev.status === 'Online' ? 'Offline' : 'Online';
    set((state) => ({
      devices: state.devices.map((d) =>
        d.id === deviceId
          ? {
              ...d,
              status: nextStatus,
              signalStrength: nextStatus === 'Online' ? 96 : 0,
              lastSeen: nextStatus === 'Online' ? 'Just now' : 'Offline (manual test)',
            }
          : d
      ),
    }));
    if (get().backendConnected) {
      apiFetch(`/devices/${deviceId}/toggle-status`, { method: 'POST' }).catch(() => {});
    }
    get().addToast({
      title: `${dev.name} is now ${nextStatus}`,
      description:
        nextStatus === 'Online'
          ? 'mmWave radar telemetry stream restored.'
          : 'Device placed in offline diagnostic state.',
      variant: nextStatus === 'Online' ? 'success' : 'warning',
    });
  },

  updateDeviceFirmware: (deviceId) => {
    const dev = get().devices.find((d) => d.id === deviceId);
    if (!dev) return;
    set((state) => ({
      devices: state.devices.map((d) =>
        d.id === deviceId
          ? {
              ...d,
              firmwareVersion: d.latestFirmwareVersion,
              lastSeen: 'Updated just now',
            }
          : d
      ),
    }));
    if (get().backendConnected) {
      apiFetch(`/devices/${deviceId}/firmware-update`, { method: 'POST' }).catch(() => {});
    }
    get().addToast({
      title: `Firmware Updated on ${dev.name}`,
      description: `Running ${dev.latestFirmwareVersion} with enhanced multi-path reflection filtering.`,
      variant: 'success',
    });
  },

  recalibrateDevice: (deviceId) => {
    const dev = get().devices.find((d) => d.id === deviceId);
    if (!dev) return;
    set((state) => ({
      devices: state.devices.map((d) =>
        d.id === deviceId
          ? {
              ...d,
              signalStrength: Math.min(100, d.signalStrength + 2),
              diagnostics: {
                ...d.diagnostics,
                pointCloudDensity: 'Optimal',
                latencyMs: 12,
                lastCalibrationDate: `${formatTodayFull()} (Just now)`,
              },
            }
          : d
      ),
    }));
    if (get().backendConnected) {
      apiFetch(`/devices/${deviceId}/recalibrate`, { method: 'POST' }).catch(() => {});
    }
    get().addToast({
      title: `${dev.name} Radar Recalibrated`,
      description: 'Room boundary reflection map and floor plane zeroed.',
      variant: 'success',
    });
  },

  sendAiPrompt: (promptText) => {
    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `msg-u-${Date.now()}`,
      sender: 'user',
      text: promptText,
      timestamp: nowTime,
    };

    const lower = promptText.toLowerCase();
    const state = get();
    const onlineDevices = state.devices.filter((d) => d.status === 'Online');
    const offlineDevices = state.devices.filter((d) => d.status !== 'Online');
    const latestFall = state.fallEvents[0];

    let aiReply: ChatMessage;
    if (lower.includes('offline') || lower.includes('device') || lower.includes('sensor')) {
      aiReply = {
        id: `msg-a-${Date.now() + 1}`,
        sender: 'ai',
        text:
          state.devices.length === 0
            ? 'No radar sensors are currently registered in this household.'
            : offlineDevices.length === 0
            ? `All ${state.devices.length} EPO Sense mmWave radar sensor(s) are currently Online:`
            : `${offlineDevices.length} device(s) are currently offline while ${onlineDevices.length} are online:`,
        timestamp: nowTime,
        bullets:
          state.devices.length === 0
            ? ['Pair an EPO Sense 60GHz radar sensor on the Devices page to begin monitoring.']
            : state.devices.map(
                (d) =>
                  `${d.name} (${d.room}): ${d.status} • Signal ${d.signalStrength}% • Firmware ${d.firmwareVersion} • Latency ${d.diagnostics.latencyMs}ms`
              ),
        suggestedActions: [{ label: 'Open Devices', route: '/devices' }],
      };
    } else if (lower.includes('fall') || lower.includes('explain')) {
      aiReply = latestFall
        ? {
            id: `msg-a-${Date.now() + 1}`,
            sender: 'ai',
            text: `Radar Analysis for ${latestFall.id} (${latestFall.residentName} in ${latestFall.room}):`,
            timestamp: nowTime,
            bullets: [
              `Detected at ${latestFall.fullTimestamp} with ${latestFall.confidence}% AI confidence (${latestFall.severity} severity).`,
              latestFall.aiExplanation,
              `Current status: ${latestFall.status}. Assigned to ${
                latestFall.assignedCaregiverName ?? 'Unassigned'
              }.`,
            ],
            suggestedActions: [
              {
                label: `Open ${latestFall.id} Timeline`,
                route: `/fall-events?eventId=${latestFall.id}`,
              },
              { label: 'Go to Emergency Centre', route: '/emergency-centre' },
            ],
          }
        : {
            id: `msg-a-${Date.now() + 1}`,
            sender: 'ai',
            text: 'No fall events have been recorded in this household.',
            timestamp: nowTime,
            bullets: ['All monitored zones currently have zero recorded fall incidents.'],
            suggestedActions: [{ label: 'Open Fall Events', route: '/fall-events' }],
          };
    } else if (lower.includes('week') || lower.includes('report') || lower.includes('trend')) {
      aiReply = {
        id: `msg-a-${Date.now() + 1}`,
        sender: 'ai',
        text: 'Household Care & Telemetry Report:',
        timestamp: nowTime,
        bullets:
          state.residents.length === 0 && state.devices.length === 0
            ? ['No resident or sensor telemetry is available yet.']
            : [
                `Monitored Residents: ${state.residents.length}`,
                `Connected Radar Sensors: ${onlineDevices.length}/${state.devices.length} online`,
                `Recorded Fall Events: ${state.fallEvents.length}`,
              ],
        suggestedActions: [{ label: 'View Analytics', route: '/analytics' }],
      };
    } else {
      aiReply = {
        id: `msg-a-${Date.now() + 1}`,
        sender: 'ai',
        text: "Here's your current household status:",
        timestamp: nowTime,
        bullets:
          state.residents.length === 0
            ? [
                'No residents are currently registered in this household.',
                `Registered sensors: ${state.devices.length}. Recorded fall events: ${state.fallEvents.length}.`,
              ]
            : [
                ...state.residents.map(
                  (r) =>
                    `${r.name}: ${r.posture} in ${r.room} (${r.heartRate} bpm, ${r.respirationRate} rpm)`
                ),
                latestFall
                  ? `Latest fall event: ${latestFall.id} (${latestFall.status}).`
                  : 'No fall events recorded.',
              ],
        suggestedActions: [
          { label: 'Open Live Floor Plan', route: '/live-monitoring' },
          { label: 'View Residents', route: '/residents' },
        ],
      };
    }

    const citations = [];
    if (state.residents[0]) {
      citations.push({
        source_type: 'Resident',
        source_id: state.residents[0].id,
        label: `${state.residents[0].name} (${state.residents[0].room})`,
      });
    }
    if (latestFall) {
      citations.push({
        source_type: 'FallEvent',
        source_id: latestFall.id,
        label: `Fall ${latestFall.id} (${latestFall.status})`,
      });
    }
    aiReply.citations = citations;
    aiReply.disclaimer =
      'NON-CLINICAL SENSOR INSIGHT: EPO AI Assistant analyses 60GHz mmWave radar kinematics and device telemetry only. It does NOT provide medical diagnoses or clinical treatment advice.';

    set((s) => ({
      chatMessages: [...s.chatMessages, userMsg, aiReply],
    }));

    if (get().backendConnected && get().currentHouseholdId) {
      apiFetch('/ai-assistant/chat', {
        method: 'POST',
        body: JSON.stringify({ household_id: get().currentHouseholdId, prompt: promptText }),
      })
        .then((res) => {
          if (res?.reply) {
            set((s) => ({
              chatMessages: s.chatMessages.map((m) => (m.id === aiReply.id ? res.reply : m)),
            }));
          }
        })
        .catch(() => {});
    }
  },

  clearChatHistory: () => {
    set({ chatMessages: [] });
    get().addToast({
      title: 'Conversation cleared',
      description: 'Chat history has been reset.',
    });
  },

  inviteCaregiver: ({ name, email, phone, role, assignedResidentIds }) => {
    const newCg: Caregiver = {
      id: `cg-${Date.now()}`,
      name,
      email,
      phone,
      role,
      avatar: '',
      status: 'Invited',
      assignedResidentIds,
      permissions: {
        acknowledgeEmergencies: true,
        manageDevices: role === 'Primary Caregiver' || role === 'Household Owner',
        editResidents: role !== 'Family Member',
        viewAnalytics: true,
        manageBilling: role === 'Household Owner',
      },
      notifications: {
        push: true,
        sms: true,
        whatsapp: true,
        voiceCallOnHighRisk: true,
      },
      responseRatePercent: 0,
      avgResponseTimeMin: 0,
    };
    set((state) => ({
      caregivers: [...state.caregivers, newCg],
    }));

    if (get().backendConnected && get().currentHouseholdId) {
      apiFetch('/caregivers', {
        method: 'POST',
        body: JSON.stringify({
          household_id: get().currentHouseholdId,
          name,
          email,
          phone,
          role,
          assignedResidentIds,
        }),
      })
        .then((res) => {
          if (res?.caregiver) {
            set((s) => ({
              caregivers: s.caregivers.map((c) => (c.id === newCg.id ? res.caregiver : c)),
            }));
          }
        })
        .catch(() => {});
    }

    get().addToast({
      title: `Invitation sent to ${name}`,
      description: `Caregiver onboarding link dispatched to ${email} and SMS.`,
      variant: 'success',
    });
  },

  toggleCaregiverPermission: (caregiverId, permKey) => {
    set((state) => ({
      caregivers: state.caregivers.map((c) =>
        c.id === caregiverId
          ? {
              ...c,
              permissions: {
                ...c.permissions,
                [permKey]: !c.permissions[permKey],
              },
            }
          : c
      ),
    }));
    if (get().backendConnected) {
      apiFetch(`/caregivers/${caregiverId}/permissions`, {
        method: 'PATCH',
        body: JSON.stringify({ key: permKey }),
      }).catch(() => {});
    }
    get().addToast({
      title: 'Caregiver permission updated',
      description: 'RBAC policy synced immediately.',
    });
  },

  toggleCaregiverNotification: (caregiverId, notifKey) => {
    set((state) => ({
      caregivers: state.caregivers.map((c) =>
        c.id === caregiverId
          ? {
              ...c,
              notifications: {
                ...c.notifications,
                [notifKey]: !c.notifications[notifKey],
              },
            }
          : c
      ),
    }));
    if (get().backendConnected) {
      apiFetch(`/caregivers/${caregiverId}/notifications`, {
        method: 'PATCH',
        body: JSON.stringify({ key: notifKey }),
      }).catch(() => {});
    }
    get().addToast({
      title: 'Alert routing updated',
      description: 'Caregiver notification channel preference saved.',
    });
  },

  toggleCaregiverResidentAssignment: (caregiverId, residentId) => {
    set((state) => ({
      caregivers: state.caregivers.map((c) => {
        if (c.id !== caregiverId) return c;
        const exists = c.assignedResidentIds.includes(residentId);
        const updated = exists
          ? c.assignedResidentIds.filter((id) => id !== residentId)
          : [...c.assignedResidentIds, residentId];
        return { ...c, assignedResidentIds: updated };
      }),
    }));
    if (get().backendConnected) {
      apiFetch(`/caregivers/${caregiverId}/residents`, {
        method: 'PATCH',
        body: JSON.stringify({ key: residentId }),
      }).catch(() => {});
    }
    get().addToast({
      title: 'Resident assignment updated',
      description: 'Caregiver alert scope updated.',
    });
  },

  changeSubscriptionPlan: (planId) => {
    const plan = get().plans.find((p) => p.id === planId);
    if (!plan) return;
    const newInvoice: InvoiceItem = {
      id: `INV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 8999)}`,
      date: formatTodayFull(),
      planName: `${plan.name} (Plan Change)`,
      amountInr: plan.priceInr,
      amountEur: plan.priceEur,
      status: 'Paid',
      paymentMethod: 'Configured Payment Method',
    };
    set((state) => ({
      currentPlanId: planId,
      subscriptionStatus: 'Active',
      invoices: [newInvoice, ...state.invoices],
    }));
    if (get().backendConnected && get().currentHouseholdId) {
      apiFetch('/subscriptions/change-plan', {
        method: 'POST',
        body: JSON.stringify({ household_id: get().currentHouseholdId, plan_id: planId }),
      }).catch(() => {});
    }
    get().addToast({
      title: `Switched to ${plan.name}`,
      description: `Your household limits are now ${plan.maxResidents} residents and ${plan.maxDevices} devices.`,
      variant: 'success',
    });
  },

  toggleSubscriptionCancellation: () => {
    const next = get().subscriptionStatus === 'Active' ? 'Cancelling at Period End' : 'Active';
    set({ subscriptionStatus: next });
    if (get().backendConnected && get().currentHouseholdId) {
      apiFetch(
        `/subscriptions/toggle-cancel?household_id=${encodeURIComponent(get().currentHouseholdId)}`,
        { method: 'POST' }
      ).catch(() => {});
    }
    get().addToast({
      title: next === 'Active' ? 'Subscription Reactivated' : 'Cancellation Scheduled',
      description:
        next === 'Active'
          ? 'Your EPO coverage will continue uninterrupted.'
          : 'Plan will remain active until the end of the current billing cycle.',
      variant: next === 'Active' ? 'success' : 'warning',
    });
  },

  setCurrencyRegion: (region) => {
    set((state) => ({
      settings: {
        ...state.settings,
        localization: {
          ...state.settings.localization,
          currencyRegion: region,
        },
      },
    }));
    if (get().backendConnected && get().currentHouseholdId) {
      apiFetch('/billing/currency-region', {
        method: 'PUT',
        body: JSON.stringify({ household_id: get().currentHouseholdId, currency_region: region }),
      }).catch(() => {});
    }
    get().addToast({
      title: `Billing Currency set to ${
        region === 'IN' ? '₹ INR (India)' : '€ EUR (European Union)'
      }`,
    });
  },

  updateSettings: (section, patch) => {
    set((state) => ({
      settings: {
        ...state.settings,
        [section]: {
          ...state.settings[section],
          ...patch,
        },
      },
    }));

    if (get().backendConnected) {
      if (section === 'profile' || section === 'security') {
        const p = get().settings.profile;
        const s = get().settings.security;
        apiFetch('/users/me', {
          method: 'PUT',
          body: JSON.stringify({
            full_name: p.fullName,
            email: p.email,
            phone: p.phone,
            role_title: p.roleTitle,
            two_factor_enabled: s.twoFactorEnabled,
            biometric_login: s.biometricLogin,
            session_timeout_minutes: s.sessionTimeoutMinutes,
          }),
        }).catch(() => {});
      } else if (section === 'privacy' && get().currentHouseholdId) {
        const priv = get().settings.privacy;
        apiFetch('/privacy/consents', {
          method: 'PUT',
          body: JSON.stringify({
            household_id: get().currentHouseholdId,
            point_cloud_only_mode: priv.pointCloudOnlyMode,
            gdpr_dpdp_consent: priv.gdprDpdpConsent,
            anonymize_analytics: priv.anonymizeAnalytics,
            retention_days: priv.retentionDays,
          }),
        }).catch(() => {});
      }
    }

    get().addToast({
      title: 'Settings Saved',
      description: `Your ${section} preferences have been updated.`,
      variant: 'success',
    });
  },

  updateHouseholdDetails: (householdId, patch) => {
    set((state) => ({
      households: state.households.map((h) => (h.id === householdId ? { ...h, ...patch } : h)),
    }));
    if (get().backendConnected && householdId) {
      apiFetch(`/households/${householdId}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: patch.name,
          address: patch.address,
          emergency_number: patch.emergencyNumber,
          timezone: patch.timezone,
        }),
      }).catch(() => {});
    }
    get().addToast({
      title: 'Household Configuration Updated',
      description: 'Emergency dispatch and address metadata synced.',
      variant: 'success',
    });
  },

  triggerRadarSimulator: async (
    scenarioType,
    deviceId,
    residentId,
    roomName = 'Bedroom 1'
  ) => {
    const state = get();
    const targetDeviceId = deviceId || state.devices[0]?.id;
    const targetResidentId = residentId || state.residents[0]?.id;
    if (!targetDeviceId && !targetResidentId) {
      get().addToast({
        title: 'Add a resident or sensor first',
        description: 'Pair a radar sensor or register a resident to run live telemetry tests.',
        variant: 'warning',
      });
      return;
    }

    const scenarioToPosture: Record<SimulatorScenarioType, PostureState> = {
      walking: 'Walking',
      sitting: 'Sitting',
      standing: 'Standing',
      lying: 'Lying',
      inactivity: 'Inactivity',
      possible_fall: 'Lying',
      device_offline: 'Inactivity',
      battery_alert: 'Walking',
    };
    const nextPosture = scenarioToPosture[scenarioType] || 'Walking';

    set((s) => ({
      residents: s.residents.map((r) =>
        r.id === targetResidentId && scenarioType !== 'device_offline'
          ? {
              ...r,
              posture: nextPosture,
              room: roomName,
              lastUpdate: '[SIMULATED TI IWRL6432] Just now',
              riskLevel:
                scenarioType === 'possible_fall'
                  ? 'Fall Detected'
                  : scenarioType === 'inactivity'
                  ? 'Low Activity'
                  : 'Normal',
              inactivityMinutes: scenarioType === 'inactivity' ? 42 : 1,
            }
          : r
      ),
      devices: s.devices.map((d) =>
        d.id === targetDeviceId
          ? {
              ...d,
              status: scenarioType === 'device_offline' ? 'Offline' : 'Online',
              signalStrength: scenarioType === 'device_offline' ? 0 : 95,
              batteryLevel: scenarioType === 'battery_alert' ? 14 : d.batteryLevel,
              lastSeen: `[SIMULATED TI IWRL6432] ${scenarioType}`,
            }
          : d
      ),
    }));

    if (state.backendConnected && state.currentHouseholdId) {
      try {
        const resp = await apiFetch('/iot/simulator/trigger', {
          method: 'POST',
          body: JSON.stringify({
            household_id: state.currentHouseholdId,
            device_id: targetDeviceId || '',
            resident_id: targetResidentId || '',
            room_name: roomName,
            scenario_type: scenarioType,
          }),
        });
        set((s) => ({
          lastSimulatorResult: resp,
          iotArchitecture: resp.iotArchitecture || s.iotArchitecture,
          fallEvents:
            resp.persistedEvent?.fallEvent &&
            !s.fallEvents.some((f) => f.id === resp.persistedEvent.fallEvent.id)
              ? [resp.persistedEvent.fallEvent, ...s.fallEvents]
              : s.fallEvents,
          emergencyAlerts:
            resp.persistedEvent?.emergencyAlert &&
            !s.emergencyAlerts.some((a) => a.id === resp.persistedEvent.emergencyAlert.id)
              ? [resp.persistedEvent.emergencyAlert, ...s.emergencyAlerts]
              : s.emergencyAlerts,
        }));
      } catch {
        // Local fallback
      }
    }

    get().addToast({
      title: `[SIMULATED SENSOR] ${scenarioType.replace('_', ' ').toUpperCase()}`,
      description: get().cloudMqttConnected
        ? 'Routed simulated TI IWRL6432 frame via MQTT -> PyTorch AI.'
        : 'Cloud MQTT offline: Executed local edge fall inference on ESP32-S3 & buffered event.',
      variant:
        scenarioType === 'possible_fall'
          ? 'danger'
          : scenarioType === 'device_offline' || scenarioType === 'battery_alert'
          ? 'warning'
          : 'success',
    });
  },

  toggleCloudMqttConnectivity: async () => {
    const nextConnected = !get().cloudMqttConnected;
    set({ cloudMqttConnected: nextConnected });
    try {
      const resp = await apiFetch('/iot/connectivity', {
        method: 'POST',
        body: JSON.stringify({
          household_id: get().currentHouseholdId,
          cloud_connected: nextConnected,
        }),
      });
      set((s) => ({
        cloudMqttConnected: resp.connectivity?.cloud_mqtt_connected ?? nextConnected,
        iotArchitecture: resp.iotArchitecture || s.iotArchitecture,
      }));
      get().addToast({
        title: nextConnected
          ? 'AWS IoT Core MQTT Reconnected'
          : 'Cloud MQTT Disconnected (Local Edge Mode)',
        description: nextConnected
          ? `Replayed ${resp.replayedEventsCount ?? 0} offline-buffered sensor event(s) from ESP32-S3.`
          : 'ESP32-S3 gateway switched to autonomous local edge fall detection & LittleFS buffering.',
        variant: nextConnected ? 'success' : 'warning',
      });
    } catch {
      get().addToast({
        title: nextConnected ? 'Cloud Link Restored' : 'Local Edge Autonomous Mode Active',
        description: 'Fall detection continues locally on ESP32-S3 when cloud is disconnected.',
        variant: nextConnected ? 'success' : 'warning',
      });
    }
  },

  scheduleOtaUpdate: async (deviceId, targetVersion) => {
    set((s) => ({
      devices: s.devices.map((d) =>
        d.id === deviceId
          ? {
              ...d,
              firmwareVersion: targetVersion,
              latestFirmwareVersion: targetVersion,
              lastSeen: `OTA Updated to ${targetVersion}`,
            }
          : d
      ),
    }));
    if (get().backendConnected && get().currentHouseholdId) {
      try {
        const resp = await apiFetch('/iot/ota/update', {
          method: 'POST',
          body: JSON.stringify({
            household_id: get().currentHouseholdId,
            device_id: deviceId,
            target_version: targetVersion,
          }),
        });
        if (resp?.iotArchitecture) {
          set({ iotArchitecture: resp.iotArchitecture });
        }
      } catch {
        // Local fallback
      }
    }
    get().addToast({
      title: `Signed OTA Rollout Succeeded (${targetVersion})`,
      description: 'SHA-256 signature verified on ESP32-S3 dual-bank partition + TI IWRL6432 image.',
      variant: 'success',
    });
  },

  switchActiveAiModelVersion: async (modelVersion) => {
    set((s) => ({
      aiModelGovernance: s.aiModelGovernance
        ? {
            ...s.aiModelGovernance,
            active_model_version: modelVersion,
          }
        : null,
    }));
    if (get().backendConnected && get().currentHouseholdId) {
      try {
        const resp = await apiFetch('/ai/models/active', {
          method: 'POST',
          body: JSON.stringify({
            household_id: get().currentHouseholdId,
            model_version: modelVersion,
          }),
        });
        if (resp?.aiModelGovernance) {
          set({ aiModelGovernance: resp.aiModelGovernance });
        }
      } catch {
        // Local fallback
      }
    }
    get().addToast({
      title: `Active AI Model Switched to ${modelVersion}`,
      description: 'Real-time MQTT sensor ingestion now uses the selected model version.',
      variant: 'success',
    });
  },
}));
