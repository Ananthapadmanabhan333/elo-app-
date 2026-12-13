// The same public project and read contract as epo-care. Access is checked by Supabase RLS.
export const url = 'https://yobrdndticgdegaimafy.supabase.co';
export const publishableKey = 'sb_publishable_687OklRsa7pD1CyDRlwYHA_6v_AOMag';
export const table = 'sensor_data';
export const columns = 'device_id,room_id,presence,people_count,fall_detected,emergency,x,y,simulated,updated_at';

const plan = ['Bedroom 1', 'Living Room', 'Bedroom 2', 'Bedroom 3', 'Kitchen', 'Bathroom'];

export function roomKey(value: unknown) {
  const id = String(value ?? '').trim();
  const match = id.match(/^(?:room[-_\s]*)?0*(\d+)$/i);
  return match ? match[1] : id;
}

export function roomName(id: string) {
  return plan[Number(id) - 1] ?? (id ? 'Room ' + id : 'Unassigned');
}

function number(value: unknown) {
  if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) return null;
  return Number.isFinite(Number(value)) ? Number(value) : null;
}

const flag = (value: unknown) => typeof value === 'boolean' ? value : null;
export type Row = Record<string, unknown>;

export function readDevice(row: Row, seenAt?: number) {
  const id = String(row.device_id ?? '').trim();
  const count = number(row.people_count);
  const parsed = Date.parse(String(row.updated_at ?? ''));
  const updated = Number.isFinite(parsed) ? parsed : null;
  return {
    id, room: roomKey(row.room_id), sensorRoom: row.room_id == null ? null : String(row.room_id),
    presence: flag(row.presence),
    people: count != null && Number.isSafeInteger(count) && count >= 0 ? count : null,
    fall: flag(row.fall_detected), emergency: flag(row.emergency), simulated: flag(row.simulated),
    x: number(row.x), y: number(row.y), updated,
    seen: seenAt == null ? updated : Math.max(seenAt, updated ?? 0),
    model: null, firmwareVersion: null, signalStrength: null, batteryLevel: null,
  };
}
export type Device = ReturnType<typeof readDevice>;

export function freshness(seen: number | null, now: number) {
  if (seen == null || now - seen > 15000) return 'Offline';
  return now - seen > 5000 ? 'Delayed' : 'Live';
}

function position(device: Device) {
  if (device.x == null || device.y == null) return null;
  const hub = device.id === 'esp32_HUB' && !device.simulated;
  const percent = (v: number) => Math.min(100, Math.max(0, 100 * v));
  return {
    source: device.id, x: device.x, y: device.y, seen: device.seen,
    left: percent(hub ? (device.x + 3.6) / 5.3 : device.x / 5),
    top: percent(hub ? (2.4 - device.y) / 4.7 : 1 - device.y / 5),
  };
}

function any(values: (boolean | null)[]) {
  return values.includes(true) ? true : values.includes(false) ? false : null;
}

function occupied(d: Device) {
  return d.people == null ? d.presence : d.people > 0;
}

export function roomsFor(devices: Device[], now: number) {
  const groups = new Map<string, Device[]>(plan.map((_, i) => [String(i + 1), []]));
  for (const device of devices) {
    if (!groups.has(device.room)) groups.set(device.room, []);
    groups.get(device.room)!.push(device);
  }
  return [...groups].map(([id, group]) => {
    const physical = group.filter(d => !d.simulated);
    const rows = (physical.length ? physical : group).sort((a,b) => (b.seen ?? 0) - (a.seen ?? 0));
    // A stale sensor must not trigger an incident just because a peer is live.
    const fresh = rows.filter(d => freshness(d.seen, now) !== 'Offline');
    const readings = fresh.length ? fresh : rows;
    const counts = readings.flatMap(d => d.people == null ? [] : [d.people]);
    const tracked = readings.find(d => occupied(d) && d.x != null && d.y != null);
    const latest = readings[0];
    return {
      id, name: roomName(id), sensorRoom: latest?.sensorRoom ?? null,
      devices: rows.map(d => d.id), seen: latest?.seen ?? null,
      state: latest ? freshness(latest.seen, now) : null,
      people: counts.length ? Math.max(...counts) : null,
      present: any(readings.map(occupied)),
      fall: any(readings.map(d => d.fall)), emergency: any(readings.map(d => d.emergency)),
      simulated: latest?.simulated ?? null,
      position: tracked ? position(tracked) : null,
    };
  });
}
export type Room = ReturnType<typeof roomsFor>[number];

export type Incident = {
  id: string;
  room: string;
  time: number;
  emergencyAt: number | null;
  manual?: boolean;
  residentId?: string;
  severity?: 'Low' | 'Medium' | 'High';
  notes?: string;
  caregiverId?: string;
  falseAlarmReason?: string;
  acknowledgedAt?: number;
  resolvedAt?: number;
  status: 'False Alarm' | 'Fall detected' | 'Active Emergency' | 'Acknowledged' | 'Resolved';
  fallActive: boolean;
  emergencyActive: boolean;
  residentName: string | null;
  confidence: number | null;
  impactVelocityG: number | null;
  postFallImmobilitySeconds: number | null;
};

export function openIncident(event: Incident) {
  return event.status === 'Active Emergency' || event.status === 'Acknowledged';
}

// Record rising edges only. Replayed packets and unknown flags cannot rearm an incident.
export function detect(events: Incident[], rooms: Room[]) {
  let next = events;
  for (const room of rooms) {
    if (!room.state || room.state === 'Offline' || room.simulated || room.seen == null) continue;
    const prior = next.find(e => !e.manual && e.room === room.id);
    const fall = room.fall ?? prior?.fallActive ?? false;
    const emergency = room.emergency ?? prior?.emergencyActive ?? false;
    if (fall === (prior?.fallActive ?? false) && emergency === (prior?.emergencyActive ?? false)) continue;
    const escalate = emergency && !prior?.emergencyActive;
    const newFall = fall && !prior?.fallActive && !(emergency && prior?.emergencyActive);
    const create = newFall || (escalate && prior?.status !== 'Fall detected');
    const event: Incident = create || !prior ? {
      id: 'FALL-' + (next.length + 1), room: room.id, time: room.seen,
      emergencyAt: null, status: 'Fall detected', fallActive: fall, emergencyActive: emergency,
      residentName: null, confidence: null, impactVelocityG: null, postFallImmobilitySeconds: null,
    } : { ...prior, fallActive: fall, emergencyActive: emergency };
    if (escalate) {
      event.emergencyAt = room.seen;
      event.status = 'Active Emergency';
    }
    next = create ? [event, ...next] : next.map(e => e === prior ? event : e);
  }
  return next;
}

export class Sensors {
  devices = new Map<string, Device>();
  changed = new Set<string>();
  lastSnapshot = 0;

  change(row: Row, deleted: boolean, now: number) {
    const device = readDevice(row, now);
    if (!device.id) return;
    this.changed.add(device.id);
    if (deleted) this.devices.delete(device.id);
    else this.devices.set(device.id, device);
  }

  // SELECT is newest first. Never overwrite a change that arrived while it was in flight.
  snapshot(rows: Row[], now: number) {
    for (const row of rows) {
      const device = readDevice(row);
      if (!device.id || this.changed.has(device.id)) continue;
      const old = this.devices.get(device.id);
      if (old && old.updated === device.updated) {
        const moved = old.x != null && old.y != null && device.x != null && device.y != null &&
          (old.x !== device.x || old.y !== device.y);
        device.seen = moved && now - this.lastSnapshot <= 15000 ? now : old.seen;
      }
      this.devices.set(device.id, device);
      this.changed.add(device.id);
    }
    for (const id of this.devices.keys()) if (!this.changed.has(id)) this.devices.delete(id);
    this.lastSnapshot = now;
  }
}
