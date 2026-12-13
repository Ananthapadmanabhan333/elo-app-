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
} from '@/types/epo';

export const INITIAL_HOUSEHOLDS: Household[] = [];

export const INITIAL_RESIDENTS: Resident[] = [];

export const INITIAL_FALL_EVENTS: FallEvent[] = [];

export const INITIAL_DEVICES: Device[] = [];

export const INITIAL_CAREGIVERS: Caregiver[] = [];

export const INITIAL_EMERGENCY_ALERTS: EmergencyAlert[] = [];

export const INITIAL_DASHBOARD_EVENTS: DashboardEventItem[] = [];

export const DAILY_ACTIVITY_TREND_DATA: {
  time: string;
  Walking: number;
  Sitting: number;
  Lying: number;
  Inactivity: number;
}[] = [];

export const TODAY_ACTIVITY_DISTRIBUTION: {
  name: string;
  value: number;
  color: string;
}[] = [];

export const ANALYTICS_ACTIVITY_DISTRIBUTION: {
  name: string;
  value: number;
  color: string;
}[] = [];

export const FALL_EVENTS_TREND_30_DAYS: {
  date: string;
  falls: number;
  label: string;
  highlight?: boolean;
}[] = [];

export const WALKING_SITTING_WEEKLY_DATA: {
  day: string;
  walkingHrs: number;
  sittingHrs: number;
  inactivityMins: number;
  responseMin: number;
}[] = [];

export const INITIAL_CHAT_MESSAGES: ChatMessage[] = [];

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    id: 'essential',
    name: 'EPO Essential',
    tagline: 'Core radar monitoring for single-resident apartments',
    priceInr: 399,
    priceEur: 9,
    maxResidents: 1,
    maxDevices: 2,
    features: [
      'Up to 1 resident profile',
      '2 EPO Sense radar sensors supported',
      'Real-time fall detection & push alerts',
      '7-day event history retention',
      'Standard email & app support',
    ],
  },
  {
    id: 'pro',
    name: 'EPO Home Pro',
    tagline: 'Complete family & clinical safety suite for multi-room homes',
    priceInr: 699,
    priceEur: 19,
    maxResidents: 4,
    maxDevices: 8,
    popular: true,
    features: [
      'Up to 4 residents',
      'Real-time monitoring',
      'AI activity insights',
      'Emergency alerts',
      'Priority support',
    ],
  },
  {
    id: 'enterprise',
    name: 'EPO Care Plus (Clinical / Villa)',
    tagline: '24/7 paramedic dispatch integration & unlimited caregiver seats',
    priceInr: 1499,
    priceEur: 39,
    maxResidents: 10,
    maxDevices: 24,
    features: [
      'Up to 10 residents across 2 households',
      'Automated 108 (India) & 112 (EU) ambulance bridge',
      'Continuous micro-Doppler heart & respiratory vitals',
      '365-day clinical PDF & HL7 FHIR export',
      'Dedicated 24/7 geriatric nurse concierge',
    ],
  },
];

export const INITIAL_INVOICES: InvoiceItem[] = [];

export const INITIAL_NOTIFICATIONS: AppNotification[] = [];
