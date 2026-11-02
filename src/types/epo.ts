export type PostureState = 'Walking' | 'Sitting' | 'Standing' | 'Lying' | 'Inactivity';

export type RiskLevel = 'Normal' | 'Low Activity' | 'Medium' | 'High' | 'Fall Detected';

export type FallSeverity = 'High' | 'Medium' | 'Low';

export type FallStatus = 'Active Emergency' | 'Acknowledged' | 'Resolved' | 'False Alarm';

export type RoomId = 'Bedroom 1' | 'Bedroom 2' | 'Living Room' | 'Kitchen' | 'Bathroom';

export interface EmergencyContact {
  id: string;
  name: string;
  relation: string;
  phone: string;
  priority: number;
  notifySms: boolean;
  notifyCall: boolean;
}

export interface ActivityLogItem {
  id: string;
  time: string;
  activity: PostureState;
  room: RoomId;
  duration: string;
  notes: string;
}

export interface Resident {
  id: string;
  householdId: string;
  name: string;
  fullName: string;
  age: number;
  gender: 'Female' | 'Male' | 'Other';
  avatar: string;
  room: RoomId;
  assignedDeviceId: string;
  assignedDeviceName: string;
  status: 'Active' | 'Resting' | 'Attention Needed';
  posture: PostureState;
  riskLevel: RiskLevel;
  heartRate: number;
  respirationRate: number;
  sleepHours: number;
  inactivityMinutes: number;
  lastUpdate: string;
  coordinates: { x: number; y: number }; // percentage on floor plan (0-100)
  medicalConditions: string[];
  bloodGroup: string;
  mobilityNotes: string;
  sparkline: number[];
  emergencyContacts: EmergencyContact[];
  activityHistory: ActivityLogItem[];
}

export interface TimelineStep {
  id: string;
  time: string;
  label: string;
  actor?: string;
  type: 'detection' | 'notification' | 'acknowledgement' | 'escalation' | 'resolution' | 'false_alarm';
}

export interface FallEvent {
  id: string; // e.g., FALL-10293
  householdId: string;
  residentId: string;
  residentName: string;
  residentAvatar: string;
  room: RoomId;
  timestamp: string; // e.g. Oct 31, 14:32
  fullTimestamp: string; // e.g. Oct 31, 2026, 14:32:15
  confidence: number; // e.g. 94
  severity: FallSeverity;
  status: FallStatus;
  durationSeconds: number;
  assignedCaregiverId?: string;
  assignedCaregiverName?: string;
  notes?: string;
  falseAlarmReason?: string;
  aiExplanation: string;
  impactVelocityG: number;
  postFallImmobilitySeconds: number;
  timeline: TimelineStep[];
}

export interface DeviceDiagnostics {
  radarFrequencyGhz: number;
  pointCloudDensity: 'Optimal' | 'Moderate' | 'Degraded';
  latencyMs: number;
  packetLossPercent: number;
  cpuTempCelsius: number;
  uptimePercent: number;
  lastCalibrationDate: string;
  mountingHeightMeters: number;
  fovDegrees: number;
}

export interface Device {
  id: string;
  householdId: string;
  name: string; // e.g., EPO Sense #001
  serialNumber: string;
  model: 'EPO Sense Pro 60GHz' | 'EPO Sense Bath IP67' | 'EPO Care Hub LTE';
  room: RoomId;
  assignedResidentId?: string;
  assignedResidentName?: string;
  status: 'Online' | 'Offline' | 'Updating' | 'Maintenance';
  signalStrength: number; // 0-100
  batteryLevel: number | null; // backup battery % or null if AC only
  hasBatteryBackup: boolean;
  firmwareVersion: string;
  latestFirmwareVersion: string;
  lastSeen: string;
  coordinates: { x: number; y: number };
  diagnostics: DeviceDiagnostics;
}

export interface Caregiver {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'Household Owner' | 'Primary Caregiver' | 'Family Member' | 'Medical Specialist';
  avatar: string;
  status: 'On Duty' | 'Available' | 'Off Duty' | 'Invited';
  assignedResidentIds: string[];
  permissions: {
    acknowledgeEmergencies: boolean;
    manageDevices: boolean;
    editResidents: boolean;
    viewAnalytics: boolean;
    manageBilling: boolean;
  };
  notifications: {
    push: boolean;
    sms: boolean;
    whatsapp: boolean;
    voiceCallOnHighRisk: boolean;
  };
  responseRatePercent: number;
  avgResponseTimeMin: number;
}

export interface EmergencyAlert {
  id: string;
  fallEventId?: string;
  title: string;
  subtitle: string;
  residentId: string;
  residentName: string;
  residentAvatar: string;
  room: RoomId;
  severity: 'Critical' | 'High' | 'Medium';
  status: 'Unconfirmed' | 'Confirmed Emergency' | 'Acknowledged' | 'Escalated' | 'Resolved';
  escalationStage: 1 | 2 | 3; // 1: Primary Caregiver, 2: All Family + Neighbour, 3: Emergency Services (108/112)
  detectedAt: string;
  acknowledgedBy?: string;
  resolvedAt?: string;
  resolutionNotes?: string;
  caregiverAlertsSent: {
    caregiverName: string;
    channel: 'Push' | 'SMS' | 'Voice Call' | 'WhatsApp';
    deliveryStatus: 'Delivered' | 'Answered' | 'Pending';
    time: string;
  }[];
}

export interface DashboardEventItem {
  id: string;
  title: string;
  subtitle: string;
  room: RoomId;
  residentName: string;
  severity: 'High' | 'Medium' | 'Normal';
  time: string;
  linkedFallEventId?: string;
}

export interface ChatCitation {
  source_type: string;
  source_id: string;
  label: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  bullets?: string[];
  suggestedActions?: {
    label: string;
    route?: string;
    actionType?: 'acknowledge_all' | 'run_diagnostics' | 'export_report';
  }[];
  citations?: ChatCitation[];
  disclaimer?: string;
}

export type SimulatorScenarioType =
  | 'walking'
  | 'sitting'
  | 'standing'
  | 'lying'
  | 'inactivity'
  | 'possible_fall'
  | 'device_offline'
  | 'battery_alert';

export interface SubscriptionPlan {
  id: 'essential' | 'pro' | 'enterprise';
  name: string;
  tagline: string;
  priceInr: number;
  priceEur: number;
  maxResidents: number;
  maxDevices: number;
  features: string[];
  popular?: boolean;
}

export interface InvoiceItem {
  id: string;
  date: string;
  planName: string;
  amountInr: number;
  amountEur: number;
  status: 'Paid' | 'Pending' | 'Refunded';
  paymentMethod: string;
}

export interface Household {
  id: string;
  name: string;
  city: string;
  country: 'India' | 'Germany (EU)';
  regionCode: 'IN' | 'EU';
  address: string;
  emergencyNumber: string;
  timezone: string;
}

export interface AppNotification {
  id: string;
  title: string;
  description: string;
  time: string;
  type: 'emergency' | 'warning' | 'info' | 'success';
  read: boolean;
  link?: string;
}
