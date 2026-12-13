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
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import type { Action } from '@/lib/household';
import { eloData } from './eloData';
import { monitor as startMonitor, monitorStore, signOut, type MonitorState } from './monitor';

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

interface EpoStoreState {
  rooms: MonitorState['rooms'];
  sync: MonitorState['sync'];
  realtime: boolean;
  safetyKnown: boolean;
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
  currentPlanId: null | 'essential' | 'pro' | 'enterprise';
  subscriptionStatus: null | 'Active' | 'Cancelling at Period End';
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
    posture: PostureState | null,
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

function unsupported() {
  useEpoStore.getState().addToast({ title: 'This action is unavailable on the connected backend.', variant: 'warning' });
}

function save(action: Action) {
  const state = monitorStore.getState();
  if (state.sync !== 'Shared' && state.sync !== 'Browser') {
    useEpoStore.getState().addToast({ title: 'Waiting for household access. Changes were not saved.', variant: 'warning' });
    return;
  }
  void state.save(action);
}

function storeResident(person: Pick<Resident, 'name' | 'age' | 'room' | 'fullName' | 'gender' | 'assignedDeviceId' | 'bloodGroup' | 'mobilityNotes'>, id?: string) {
  const room = monitorStore.getState().rooms.find(r => r.name === person.room);
  save({ type: 'resident', id, name: person.name, fullName: person.fullName, age: person.age,
    gender: person.gender, room: room?.id ?? null, assignedDeviceId: person.assignedDeviceId,
    bloodGroup: person.bloodGroup, mobilityNotes: person.mobilityNotes });
}

export const useEpoStore = create<EpoStoreState>((set, get) => ({
  rooms: [], sync: 'Loading', realtime: false, safetyKnown: false,
  backendConnected: false,
  currentUserRole: '',
  activeEmail: '',

  iotArchitecture: null,
  aiModelGovernance: null,
  cloudMqttConnected: false,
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
  currentPlanId: null,
  subscriptionStatus: null,
  invoices: INITIAL_INVOICES,
  notifications: INITIAL_NOTIFICATIONS,
  toasts: [],

  settings: DEFAULT_SETTINGS,

  initializeBackendSync: async (email, password) => {
    if (!email || !password) return Boolean(monitorStore.getState().user);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return !!data.session;
  },
  registerHouseholdAccount: async ({ fullName, email, password, householdName, regionCode }) => {
    const { data, error } = await supabase.auth.signUp({
      email, password,
      options: {
        emailRedirectTo: window.location.origin + '/',
        data: { full_name: fullName, household_name: householdName, region: regionCode },
      },
    });
    if (error) throw error;
    if (!data.session) get().addToast({ title: 'Check your email to confirm your account before signing in.' });
    return !!data.session;
  },
  signOutReset: () => { void signOut(); },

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

  setCurrentHousehold: () => {}, // All authenticated users share the same feed.
  setSelectedDateLabel: selectedDateLabel => set({ selectedDateLabel }),
  setAiSummaryVisible: aiSummaryVisible => set({ aiSummaryVisible }),
  regenerateAiSummary: () => set({ aiSummaryVisible: true, aiSummaryText: eloData(monitorStore.getState()).aiSummaryText }),
  setGlobalSearchOpen: globalSearchOpen => set({ globalSearchOpen }),
  markNotificationRead: id => monitorStore.setState(state => ({ read: [...state.read, id] })),
  markAllNotificationsRead: () => monitorStore.setState({ read: get().notifications.map(n => n.id) }),

  addResident: person => storeResident(person),
  updateResident: (id, patch) => {
    const person = get().residents.find(r => r.id === id);
    if (person) storeResident({ ...person, ...patch }, id);
  },
  updateResidentPostureAndRoom: unsupported,
  acknowledgeFallEvent: id => {
    const event = get().fallEvents.find(e => e.id === id);
    if (event?.status === 'Active Emergency') save({ type: 'acknowledge', id });
    else get().addToast({ title: 'Only active emergencies need acknowledgement.' });
  },
  resolveFallEvent: id => save({ type: 'resolve', id }),
  markFallFalseAlarm: (id, reason) => save({ type: 'falseAlarm', id, reason }),
  assignCaregiverToFall: (id, caregiverId) => save({ type: 'assign', id, caregiverId }),
  requestAssistanceForFall: unsupported,
  reportNewFallEvent: payload => {
    const room = get().rooms.find(r => r.name === payload.room);
    if (room) save({ ...payload, type: 'report', room: room.id });
    return null;
  },
  simulateLiveEmergency: unsupported,
  confirmEmergencyAlert: unsupported,
  acknowledgeEmergencyAlert: id => save({ type: 'acknowledge', id }),
  resolveEmergencyAlert: id => {
    if (get().emergencyAlerts.find(e => e.id === id)?.status === 'Acknowledged') save({ type: 'resolve', id });
    else get().addToast({ title: 'Acknowledge this emergency before resolving it.', variant: 'warning' });
  },
  escalateEmergencyAlert: unsupported,
  addDevice: unsupported,
  toggleDeviceStatus: unsupported,
  updateDeviceFirmware: unsupported,
  recalibrateDevice: unsupported,
  triggerRadarSimulator: async () => unsupported(),
  toggleCloudMqttConnectivity: async () => unsupported(),
  scheduleOtaUpdate: async () => unsupported(),
  switchActiveAiModelVersion: async () => unsupported(),

  sendAiPrompt: text => {
    const { fallEvents, devices, aiSummaryText } = get();
    const timestamp = new Date().toLocaleTimeString();
    const id = crypto.randomUUID();
    let answer = aiSummaryText;
    if (/fall|alert|emergenc/i.test(text)) {
      answer = fallEvents.slice(0, 5).map(e => [e.id, e.status, e.room, e.timestamp].join(' · ')).join('\n') || 'No recorded events available.';
    } else if (/device|sensor|online|offline/i.test(text)) {
      answer = devices.map(d => [d.name, d.status, d.lastSeen].join(' · ')).join('\n') || 'No device readings available.';
    } else if (/gait|inactivity|vitals|sleep/i.test(text)) {
      answer = 'The connected sensors do not report that measurement.';
    }
    set(state => ({ chatMessages: [...state.chatMessages,
      { id, sender: 'user', text, timestamp },
      { id: id + '-reply', sender: 'ai', text: answer, timestamp },
    ] }));
  },
  clearChatHistory: () => set({ chatMessages: [] }),
  inviteCaregiver: contact => {
    save({ type: 'contact', ...contact });
    get().addToast({ title: 'Contact only. No invitation email was sent.' });
  },
  toggleCaregiverResidentAssignment: (id, residentId) => {
    const contact = get().caregivers.find(c => c.id === id);
    if (!contact) return;
    const ids = contact.assignedResidentIds;
    save({ type: 'contact', id, name: contact.name, email: contact.email, role: contact.role, phone: contact.phone,
      assignedResidentIds: ids.includes(residentId) ? ids.filter(i => i !== residentId) : [...ids, residentId] });
  },
  toggleCaregiverPermission: unsupported,
  toggleCaregiverNotification: unsupported,
  changeSubscriptionPlan: id => {
    save({ type: 'plan', id });
    get().addToast({ title: 'Plan preference only. No payment was taken.' });
  },
  toggleSubscriptionCancellation: unsupported,
  setCurrencyRegion: currencyRegion => get().updateSettings('localization', { currencyRegion }),
  updateSettings: async (section, patch) => {
    if (section === 'security' || section === 'notifications' || section === 'privacy') return unsupported();
    const settings = get().settings;
    const next = { ...settings, [section]: { ...settings[section], ...patch } };
    if (section === 'profile') {
      const { fullName, phone, roleTitle, email } = next.profile;
      const { error } = await supabase.auth.updateUser({
        ...(email !== get().activeEmail ? { email } : {}),
        data: { full_name: fullName, phone, role_title: roleTitle },
      });
      if (error) return get().addToast({ title: error.message, variant: 'danger' });
    }
    set({ settings: next });
    get().addToast({ title: 'Settings saved', variant: 'success' });
  },
  updateHouseholdDetails: (_, patch) => save({ type: 'configure', address: patch.address ?? '',
    emergencyNumber: patch.emergencyNumber ?? '' }),
}));

// Translate the authenticated feed at the store boundary. Preserve form state,
// filter selections and the original page components across sensor updates.
export function monitor(user: User) {
  const meta = user.user_metadata ?? {};
  const field = (key: string) => typeof meta[key] === 'string' ? meta[key] : '';
  const region = meta.region === 'EU' ? 'EU' : 'IN';
  useEpoStore.setState({
    activeEmail: user.email ?? '',
    currentUserRole: user.role ?? '',
    settings: {
      ...DEFAULT_SETTINGS,
      profile: { ...DEFAULT_SETTINGS.profile, fullName: field('full_name'), email: user.email ?? '',
        phone: field('phone'), roleTitle: field('role_title') },
      localization: { ...DEFAULT_SETTINGS.localization, currencyRegion: region },
    },
  });
  let initialized = false;
  const unsubscribe = monitorStore.subscribe((state, previous) => {
    useEpoStore.setState(eloData(state));
    if (state.error && state.error !== previous.error)
      useEpoStore.getState().addToast({ title: state.error, variant: 'warning' });
    for (const item of state.toasts) {
      if (!previous.toasts.includes(item)) useEpoStore.getState().addToast(item);
    }
    if (!initialized && (state.sync === 'Shared' || state.sync === 'Browser')) {
      initialized = true;
      if (!state.home.name && field('household_name') && field('full_name')) {
        save({ type: 'initialize', name: field('household_name'), owner: field('full_name'), region });
      }
      if (state.sync === 'Browser') {
        useEpoStore.getState().addToast({ title: 'Sensor data is shared. Household edits and history are local to this browser.' });
      }
    }
  });
  const stop = startMonitor(user);
  return () => {
    unsubscribe();
    stop();
    useEpoStore.setState(useEpoStore.getInitialState(), true);
  };
}
