import test from 'node:test';
import assert from 'node:assert/strict';
import { roomKey, readDevice, roomsFor, freshness, detect, Sensors } from '../src/lib/sensors.ts';
import { applyAction, emptyHome } from '../src/lib/household.ts';

const now = Date.now();
const base = {
  device_id: 'esp32_HUB', room_id: 'ROOM_001', updated_at: new Date(now).toISOString(),
  simulated: false, x: -3.6, y: 2.4, people_count: 2, emergency: false, fall_detected: false,
};
const room = (patch = {}) => roomsFor([readDevice({ ...base, ...patch })], now)[0];

test('stable rooms, coordinate bounds, real hub priority and duplicate counts', () => {
  assert.equal(roomKey('Room-0002'), '2');
  assert.equal(roomKey('003'), '3');
  assert.equal(roomKey('porch'), 'porch');
  const rooms = roomsFor([
    readDevice({ ...base, device_id: 'sim', simulated: true, emergency: true, people_count: 9 }),
    readDevice(base),
    readDevice({ ...base, device_id: 'other', people_count: 1 }),
    readDevice({ ...base, device_id: 'third', room_id: 'porch', x: 2.5, y: 1 }),
  ], now);
  assert.equal(rooms.length, 7);
  assert.equal(rooms[0].people, 2);
  assert.equal(rooms[0].emergency, false);
  assert.equal(rooms[0].position.left, 0);
  assert.equal(rooms[0].position.top, 0);
  assert.equal(rooms[6].position.left, 50);
  assert.equal(rooms[6].position.top, 80);
  assert.equal(rooms[1].name, 'Living Room');
  assert.equal(rooms[1].state, null);
  assert.equal(rooms[1].people, null);
  assert.equal(room({ people_count: 0, presence: true }).position, null);
});

test('missing fields stay null, distinct from zero and false', () => {
  const d = readDevice({ device_id: 'test', people_count: '', x: null, y: 0 });
  for (const key of ['x','people','fall','presence','emergency','simulated','seen','signalStrength']) assert.equal(d[key], null);
  assert.equal(d.y, 0);
  assert.equal(room({ people_count: 0 }).present, false);
  assert.equal(room({ people_count: null, presence: true }).people, null);
  assert.equal(room({ fall_detected: null }).fall, null);
  assert.equal(room({ x: null }).position, null);
  assert.equal(room({ emergency: false }).emergency, false);
  assert.equal(room({ people_count: -1 }).people, null);
});

test('freshness, offline and simulated incident suppression', () => {
  for (const [age, state] of [[0,'Live'],[5000,'Live'],[5001,'Delayed'],[15000,'Delayed'],[15001,'Offline']])
    assert.equal(freshness(now - age, now), state);
  assert.equal(freshness(null, now), 'Offline');
  assert.deepEqual(detect([], [room({ simulated: true, emergency: true })]), []);
  const stale = readDevice({ ...base, updated_at: new Date(now - 16000).toISOString(), emergency: true });
  assert.deepEqual(detect([], roomsFor([stale], now)), []);
  assert.deepEqual(detect([], roomsFor([stale, readDevice({ ...base, device_id: 'live' })], now)), []);
});

test('fall, escalation, replay, acknowledgement and resolution', () => {
  const fall = room({ fall_detected: true });
  const alert = room({ fall_detected: true, emergency: true });
  let events = detect([], [fall]);
  assert.equal(events[0].status, 'Fall detected');
  assert.equal(events[0].residentName, null);
  assert.equal(events[0].confidence, null);
  assert.equal(detect(events, [room({ fall_detected: null })]), events);
  events = detect(events, [alert]);
  assert.equal(events[0].status, 'Active Emergency');
  assert.equal(events.length, 1);
  assert.equal(detect(events, [alert]), events);
  let home = { ...emptyHome(), events };
  assert.throws(() => applyAction(home, { type: 'resolve', id: 'FALL-1' }));
  home = applyAction(home, { type: 'acknowledge', id: 'FALL-1' });
  home = applyAction(home, { type: 'resolve', id: 'FALL-1' });
  assert.equal(detect(home.events, [alert])[0].status, 'Resolved');
  events = detect(detect(home.events, [room()]), [fall]);
  assert.equal(events.length, 2);
  assert.equal(events[0].status, 'Fall detected');
  assert.equal(detect([], [room({ emergency: true })])[0].status, 'Active Emergency');
});

test('changes and deletes win over in-flight snapshots, coordinate changes count as new samples', () => {
  const sensors = new Sensors();
  sensors.snapshot([base, { ...base, people_count: 5 }], now);
  assert.equal(sensors.devices.get(base.device_id).people, 2);
  sensors.changed.clear();
  sensors.snapshot([{ ...base, x: 0 }], now + 4000);
  assert.equal(sensors.devices.get(base.device_id).seen, now + 4000);
  sensors.changed.clear();
  sensors.change({ ...base, people_count: 3 }, false, now + 4500);
  sensors.snapshot([base], now + 5000);
  assert.equal(sensors.devices.get(base.device_id).people, 3);
  sensors.changed.clear();
  sensors.change(base, true, now + 6000);
  sensors.snapshot([base], now + 6100);
  assert.equal(sensors.devices.size, 0);
});
