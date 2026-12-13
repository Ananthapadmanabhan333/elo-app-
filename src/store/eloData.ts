import type { MonitorState } from './monitor';
import { freshness, roomName, type Room } from '@/lib/sensors';
import type { AppNotification, Caregiver, DashboardEventItem, Device, EmergencyAlert, FallEvent, Household, Resident } from '@/types/epo';

const householdId = 'shared';
const time = (ms: number | null) => ms == null ? '—' : new Date(ms).toLocaleString();
const avatar = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path fill="#e2e8f0" d="M0 0h40v40H0z"/><circle fill="#64748b" cx="20" cy="14" r="8"/><circle fill="#64748b" cx="20" cy="39" r="14"/></svg>'
);

// Bounds of the original five tiles in the company's floor plan, in percent.
const tiles: Record<string, number[]> = {
  '1': [0, 0, 44, 50], '2': [34, 50, 38, 50], '3': [60, 0, 40, 50],
  '5': [0, 50, 34, 50], '6': [72, 50, 28, 50],
};

export function occupancy(room: Room) {
  const count = room.people == null ? (room.present == null ? '—' : room.present ? 'Occupied' : 'Empty')
    : room.people === 1 ? '1 person' : room.people + ' people';
  return [count, room.simulated && 'Simulated', room.state !== 'Live' && room.state,
    room.emergency ? 'Emergency' : room.fall ? 'Fall' : null].filter(Boolean).join(' · ');
}

// The radar has no identity field. Use the existing marker template for one
// measured position per room, without making up a person or a posture.
export function markersFor(rooms: Room[]) {
  return rooms.flatMap(room => {
    const bounds = tiles[room.id];
    const point = room.position;
    if (!bounds || !point || !room.present) return [];
    const [left, top, width, height] = bounds;
    return [{
      id: 'position-' + room.id, room: room.name, name: occupancy(room), avatar,
      posture: null as Resident['posture'], heartRate: 0, respirationRate: 0,
      lastUpdate: time(point.seen), fall: room.fall, stale: room.state !== 'Live',
      coordinates: {
        x: left + width * point.left / 100,
        y: top + height * point.top / 100,
      },
    }];
  });
}

export function eloData(state: MonitorState) {
  const { home, now, rooms, sync } = state;
  const ready = sync === 'Shared' || sync === 'Browser';
  const physical = rooms.filter(r => r.state && !r.simulated);
  const safetyKnown = ready && physical.length > 0 &&
    physical.every(r => r.state === 'Live' && r.fall === false && r.emergency === false);
  const households: Household[] = ready ? [{
    id: householdId, name: home.name ?? 'Shared household', address: home.address ?? '',
    city: '', country: home.region === 'EU' ? 'EU' : home.region === 'IN' ? 'India' : null,
    emergencyNumber: home.emergencyNumber ?? '', timezone: '', regionCode: home.region ?? null,
  }] : [];

  const devices: Device[] = state.devices.map(d => {
    const status = freshness(d.seen, now);
    const assigned = home.residents.find(r => r.assignedDeviceId === d.id);
    return {
      id: d.id, name: d.id + (d.simulated ? ' · Simulated' : ''), householdId, serialNumber: d.id,
      room: roomName(d.room), assignedResidentId: assigned?.id, assignedResidentName: assigned?.name,
      model: null, status: status === 'Live' ? 'Online' : status, signalStrength: 0, batteryLevel: null,
      hasBatteryBackup: false, firmwareVersion: '—', latestFirmwareVersion: '—', lastSeen: time(d.seen),
      coordinates: { x: d.x ?? 0, y: d.y ?? 0 },
      diagnostics: {
        radarFrequencyGhz: 0, pointCloudDensity: null, latencyMs: 0, packetLossPercent: 0,
        cpuTempCelsius: 0, uptimePercent: 0, lastCalibrationDate: '—', mountingHeightMeters: 0, fovDegrees: 0,
      },
    };
  });
  const residents: Resident[] = home.residents.map(r => {
    const device = devices.find(d => d.id === r.assignedDeviceId);
    return {
      id: r.id, householdId, name: r.name, fullName: r.fullName || r.name, age: r.age,
      gender: r.gender ?? 'Other', avatar, room: roomName(r.room ?? ''),
      assignedDeviceId: r.assignedDeviceId ?? '', assignedDeviceName: device?.name ?? '—',
      lastUpdate: device?.lastSeen ?? '—', status: null, posture: null, riskLevel: null,
      heartRate: r.heartRate ?? 0, respirationRate: r.respirationRate ?? 0, sleepHours: r.sleepHours ?? 0,
      inactivityMinutes: 0, coordinates: { x: 0, y: 0 }, medicalConditions: [],
      bloodGroup: r.bloodGroup ?? '', mobilityNotes: r.mobilityNotes ?? '',
      sparkline: [], emergencyContacts: [], activityHistory: [],
    };
  });
  const caregivers: Caregiver[] = home.caregivers.map(c => ({
    ...c, email: c.email ?? '', avatar: '', status: null, assignedResidentIds: c.assignedResidentIds ?? [],
    permissions: { acknowledgeEmergencies: false, manageDevices: false, editResidents: false, viewAnalytics: false, manageBilling: false },
    notifications: { push: false, sms: false, whatsapp: false, voiceCallOnHighRisk: false },
    responseRatePercent: 0, avgResponseTimeMin: 0,
  }));
  const fallEvents: FallEvent[] = home.events.map(e => {
    const timeline: FallEvent['timeline'] = [{
      id: 'detected', time: time(e.time), label: e.manual ? 'Fall reported' : 'Sensor detection', type: 'detection',
    }];
    if (e.emergencyAt) timeline.push({ id: 'emergency', time: time(e.emergencyAt), label: 'Hub emergency', type: 'escalation' });
    if (e.acknowledgedAt) timeline.push({ id: 'ack', time: time(e.acknowledgedAt), label: 'Acknowledged', type: 'acknowledgement' });
    if (e.resolvedAt) timeline.push({ id: 'resolved', time: time(e.resolvedAt), label: 'Resolved', type: 'resolution' });
    return {
      id: e.id, householdId, recordedAt: e.time, fullTimestamp: time(e.time), timestamp: time(e.time),
      residentId: e.residentId ?? '', residentName: e.residentName ?? '—', residentAvatar: avatar,
      room: roomName(e.room), confidence: e.confidence ?? 0, severity: e.severity ?? (e.emergencyAt ? 'High' : null),
      status: e.status, durationSeconds: 0, assignedCaregiverId: e.caregiverId,
      assignedCaregiverName: caregivers.find(c => c.id === e.caregiverId)?.name, notes: e.notes,
      falseAlarmReason: e.falseAlarmReason, aiExplanation: '—', impactVelocityG: e.impactVelocityG ?? 0,
      postFallImmobilitySeconds: e.postFallImmobilitySeconds ?? 0, timeline,
    };
  });
  const emergencyAlerts: EmergencyAlert[] = home.events.flatMap<EmergencyAlert>((e, index) => {
    if (!e.emergencyAt || e.status === 'False Alarm' || e.status === 'Fall detected') return [];
    const event = fallEvents[index];
    return [{
      id: e.id, fallEventId: e.id, title: 'Emergency in ' + event.room, subtitle: e.id,
      residentId: event.residentId, residentName: event.residentName, residentAvatar: avatar,
      room: event.room, severity: 'High', status: e.status === 'Active Emergency' ? 'Confirmed Emergency' : e.status,
      escalationStage: 0, detectedAt: time(e.emergencyAt), resolvedAt: e.resolvedAt ? time(e.resolvedAt) : undefined,
      caregiverAlertsSent: [],
    }];
  });
  const notifications: AppNotification[] = fallEvents.map((e, i) => {
    const id = e.id + '-' + home.events[i].emergencyAt;
    return { id, title: e.status, description: e.id + ' · ' + e.room, time: e.timestamp,
      type: e.status === 'Active Emergency' ? 'emergency' : 'warning', read: state.read.includes(id),
      link: '/fall-events?eventId=' + e.id };
  });
  const dashboardEvents: DashboardEventItem[] = fallEvents.map(e => ({
    id: e.id, title: e.status, subtitle: e.room, room: e.room, residentName: e.residentName,
    severity: e.severity === 'Low' ? 'Normal' : e.severity, time: e.timestamp, linkedFallEventId: e.id,
  }));
  const plan = home.plan === 'family' ? 'pro' : home.plan === 'complete' ? 'enterprise' : home.plan;
  const currentPlanId: 'essential' | 'pro' | 'enterprise' | null = plan === 'essential' || plan === 'pro' || plan === 'enterprise' ? plan : null;
  const summary = rooms.filter(r => r.state).map(r => r.name + ' · ' + occupancy(r)).join('. ');
  return {
    households, currentHouseholdId: ready ? householdId : '', backendConnected: ready,
    devices, residents, caregivers, fallEvents, emergencyAlerts, notifications, dashboardEvents, currentPlanId,
    rooms, sync, realtime: state.realtime, safetyKnown, aiSummaryText: summary || state.error || 'No sensor data available.',
  };
}
