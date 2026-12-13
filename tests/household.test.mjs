import test from 'node:test';
import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { householdHandler } from '../server/household.ts';
import { url, columns, publishableKey } from '../src/lib/sensors.ts';

test('two authenticated accounts share profiles and incident responses, including across restarts', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'elo-household-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const reading = { device_id: 'esp32_HUB', room_id: 'ROOM_002', fall_detected: true, updated_at: new Date().toISOString() };
  t.mock.method(globalThis, 'fetch', async (address, options) => {
    const token = options.headers.authorization.slice(7);
    assert.equal(options.headers.apikey, publishableKey);
    if (token === 'invalid') return new Response(null, { status: 401 });
    if (address === url + '/auth/v1/user') return Response.json({ id: token });
    assert.equal(address, url + '/rest/v1/sensor_data?select=' + columns + '&order=updated_at.desc.nullslast');
    return Response.json(token === 'empty' ? [] : [reading]);
  });
  let onChange;
  const watch = change => {
    onChange = change;
    return () => {};
  };
  let handler = householdHandler(directory, watch);
  async function call(token, action) {
    const req = Readable.from(action ? [JSON.stringify(action)] : []);
    req.method = action ? 'POST' : 'GET';
    req.headers = { authorization: token && 'Bearer ' + token, 'content-type': 'application/json' };
    const res = { setHeader() {}, end(value) { this.data = JSON.parse(value); } };
    await handler(req, res);
    return { code: res.statusCode, ...res.data };
  }
  assert.equal((await call(null)).code, 401);
  assert.equal((await call('invalid')).code, 403);
  const first = await call('one', { type: 'resident', name: 'Test', age: 70, room: '2' });
  assert.equal(first.code, 200);
  assert.equal(first.home.residents[0].heartRate, null);
  assert.equal(first.home.events[0].status, 'Fall detected');
  reading.emergency = true;
  const second = await call('two');
  assert.deepEqual(second.home.residents, first.home.residents);
  assert.equal(second.home.events[0].status, 'Active Emergency');
  assert.equal((await call('empty')).home, null);
  assert.equal((await call('one', { type: 'resolve', id: 'FALL-1' })).code, 409);
  await call('two', { type: 'acknowledge', id: 'FALL-1' });
  assert.equal((await call('one')).home.events[0].status, 'Acknowledged');
  await call('one', { type: 'resolve', id: 'FALL-1' });
  handler = householdHandler(directory, watch);
  const restored = await call('two');
  assert.equal(restored.home.events.length, 1);
  assert.equal(restored.home.events[0].status, 'Resolved');
  assert.equal((await call('one', { type: 'resident', name: '  ', age: 200 })).code, 409);
  reading.fall_detected = false;
  reading.emergency = false;
  onChange(reading, false);
  onChange({ ...reading, fall_detected: true }, false);
  onChange(reading, false);
  const shortFall = await call('one');
  assert.equal(shortFall.home.events.length, 2);
  assert.equal(shortFall.home.events[0].status, 'Fall detected');
});
