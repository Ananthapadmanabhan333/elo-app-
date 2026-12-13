import type { Incident } from './sensors.ts';

type ResidentDetails = {
  fullName?: string;
  gender?: 'Female' | 'Male' | 'Other';
  assignedDeviceId?: string;
  bloodGroup?: string;
  mobilityNotes?: string;
};
export type Resident = ResidentDetails & {
  id: string;
  name: string;
  age: number;
  room: string | null;
  posture: string | null;
  heartRate: number | null;
  respirationRate: number | null;
  sleepHours: number | null;
};
export type Contact = { id: string; name: string; phone: string; role: string; email?: string; assignedResidentIds?: string[] };
export type Household = {
  name: string | null;
  owner: string | null;
  address?: string;
  emergencyNumber?: string;
  region?: 'IN' | 'EU';
  residents: Resident[];
  caregivers: Contact[];
  events: Incident[];
  plan: string | null;
};
export const emptyHome = (): Household => ({
  name: null, owner: null, residents: [], caregivers: [], events: [], plan: null,
});
export type Action =
  | ({ type: 'resident'; id?: string; name: string; age: number; room: string | null } & ResidentDetails)
  | ({ type: 'contact'; id?: string } & Omit<Contact, 'id'>)
  | { type: 'configure'; address: string; emergencyNumber: string }
  | { type: 'initialize'; name: string; owner: string; region: 'IN' | 'EU' }
  | { type: 'assign'; id: string; caregiverId: string }
  | { type: 'falseAlarm'; id: string; reason: string }
  | { type: 'report'; residentId: string; room: string; severity: 'Low' | 'Medium' | 'High'; notes: string; confidence: number }
  | { type: 'profile'; name: string; owner: string }
  | { type: 'plan'; id: string }
  | { type: 'acknowledge' | 'resolve'; id: string };

function optional(value: string | undefined, limit = 100) {
  if (value == null) return undefined;
  if (typeof value !== 'string' || value.length > limit) throw Error('Invalid field');
  return value.trim();
}
function required(value: string) {
  if (typeof value !== 'string' || !value.trim() || value.length > 100) throw Error('Invalid field');
  return value.trim();
}
export function applyAction(home: Household, action: Action): Household {
  switch (action.type) {
    case 'resident': {
      if (!Number.isInteger(action.age) || action.age < 1 || action.age > 130) throw Error('Invalid age');
      const person: Resident = {
        id: action.id ?? crypto.randomUUID(), name: required(action.name), age: action.age,
        fullName: optional(action.fullName), gender: action.gender && ['Male','Female','Other'].includes(action.gender) ? action.gender : undefined,
        assignedDeviceId: optional(action.assignedDeviceId), bloodGroup: optional(action.bloodGroup),
        mobilityNotes: optional(action.mobilityNotes, 1000),
        room: action.room == null ? null : required(action.room),
        posture: null, heartRate: null, respirationRate: null, sleepHours: null,
      };
      if (action.id && !home.residents.some(r => r.id === action.id)) throw Error('Unknown resident');
      return { ...home, residents: action.id ? home.residents.map(r => r.id === action.id ? person : r)
        : [...home.residents, person] };
    }
    case 'contact': {
      const id = action.id ?? crypto.randomUUID();
      const contact = { id, name: required(action.name), phone: required(action.phone), role: required(action.role),
        email: optional(action.email, 254), assignedResidentIds: home.residents.filter(r =>
          action.assignedResidentIds?.includes(r.id)).map(r => r.id) };
      return { ...home, caregivers: action.id
        ? home.caregivers.map(c => c.id === id ? contact : c)
        : [...home.caregivers, contact] };
    }
    case 'initialize':
      if (home.name) return home;
      return { ...home, name: required(action.name), owner: required(action.owner), region: action.region === 'EU' ? 'EU' : 'IN' };
    case 'configure':
      return { ...home, address: optional(action.address, 500), emergencyNumber: optional(action.emergencyNumber) };
    case 'assign':
      if (action.caregiverId && !home.caregivers.some(c => c.id === action.caregiverId)) throw Error('Unknown contact');
      return { ...home, events: home.events.map(e => e.id === action.id
        ? { ...e, caregiverId: action.caregiverId || undefined } : e) };
    case 'falseAlarm':
      return { ...home, events: home.events.map(e => e.id === action.id
        ? { ...e, status: 'False Alarm', falseAlarmReason: required(action.reason) } : e) };
    case 'report': {
      const person = home.residents.find(r => r.id === action.residentId);
      if (!person || !['Low','Medium','High'].includes(action.severity) ||
          !Number.isFinite(action.confidence) || action.confidence < 0 || action.confidence > 100) throw Error('Invalid report');
      const event: Incident = {
        id: 'FALL-' + (home.events.length + 1), room: required(action.room), time: Date.now(), emergencyAt: null,
        status: 'Fall detected', fallActive: false, emergencyActive: false, manual: true,
        residentName: person.name, residentId: person.id, notes: optional(action.notes, 1000), severity: action.severity,
        confidence: action.confidence, impactVelocityG: null, postFallImmobilitySeconds: null,
      };
      return { ...home, events: [event, ...home.events] };
    }
    case 'profile':
      return { ...home, name: required(action.name), owner: required(action.owner) };
    case 'plan':
      if (!['essential','pro','enterprise'].includes(action.id)) throw Error('Unknown plan');
      return { ...home, plan: action.id };
    case 'acknowledge':
    case 'resolve': {
      const event = home.events.find(e => e.id === action.id);
      if (!event || event.status !== (action.type === 'resolve' ? 'Acknowledged' : 'Active Emergency'))
        throw Error('Incident changed');
      return { ...home, events: home.events.map(e => e === event
        ? { ...e, status: action.type === 'resolve' ? 'Resolved' : 'Acknowledged',
          ...(action.type === 'resolve' ? { resolvedAt: Date.now() } : { acknowledgedAt: Date.now() }) } : e) };
    }
    default: throw Error('Unknown action');
  }
}
