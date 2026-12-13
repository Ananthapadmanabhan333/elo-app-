import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'vite';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement as element } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

test('all web views render with empty and populated readings', async t => {
  mkdirSync('node_modules/.tmp', { recursive: true });
  const outDir = mkdtempSync(resolve('node_modules/.tmp/web-test-'));
  t.after(() => rmSync(outDir, { recursive: true, force: true }));
  const pages = ['PreLogin', 'Dashboard', 'LiveMonitoring', 'Devices', 'Residents', 'Caregivers',
    'FallEvents', 'EmergencyCentre', 'Analytics', 'Settings', 'Subscriptions', 'AiAssistant'];
  const entry = [
    ...pages.map(p => "export * from '@/pages/" + p + "Page';"),
    "export * from '@/components/layout/AppLayout';",
    "export * from '@/lib/household';",
    "export * from '@/lib/sensors';",
    "export * from '@/store/useEpoStore';",
    "export * from '@/store/eloData';",
    "export { monitorStore } from '@/store/monitor';",
    "export * from '@/lib/supabase';",
  ].join('\n');
  await build({
    configFile: false,
    logLevel: 'error',
    resolve: { alias: { '@': resolve('src') } },
    esbuild: { jsx: 'automatic' },
    plugins: [{ name: 'test-views',
      resolveId(id) { if (id.endsWith('test-views')) return id; },
      load(id) { if (id.endsWith('test-views')) return entry; },
    }],
    build: { ssr: 'test-views', outDir, rollupOptions: { output: { entryFileNames: 'app.mjs' } } },
  });
  const app = await import(outDir + '/app.mjs');
  const render = Component => renderToStaticMarkup(element(MemoryRouter, {}, element(Component)));
  const check = () => {
    for (const page of pages) {
      const html = render(app[page + 'Page']);
      assert.doesNotMatch(html, /undefined|NaN|Invalid Date|Grandma|Grandpa/);
      assert.ok(html.length > 100, page);
    }
    assert.match(render(app.AppLayout), /Live Monitoring/);
  };
  check();
  for (const label of ['New Household', 'Forgot password?', 'Create a household account', 'Live Room Telemetry',
    'Remember caregiver station', 'Plans &amp; Pricing', 'Elderly Care Video']) {
    assert.ok(render(app.PreLoginPage).includes(label), label);
  }
  assert.match(render(app.LiveMonitoringPage), /Floor Plan/);
  assert.match(render(app.DashboardPage), /Avg. Heart Rate/);
  assert.doesNotMatch(render(app.DashboardPage), /All clear/);
  const now = Date.now();
  const devices = [app.readDevice({ device_id: 'esp32_HUB', room_id: 'ROOM_001',
    updated_at: new Date(now).toISOString(), emergency: true, presence: true, x: 0, y: 0 })];
  const rooms = app.roomsFor(devices, now);
  const home = app.applyAction(app.emptyHome(), { type: 'resident', name: 'Fixture', age: 75, room: '1' });
  home.events = app.detect([], rooms);
  const feed = app.eloData({ devices, rooms, home, now, sync: 'Shared', read: [] });
  assert.equal(feed.residents[0].posture, null);
  assert.equal(feed.residents[0].heartRate, 0);
  assert.equal(feed.devices[0].signalStrength, 0);
  assert.equal(feed.fallEvents[0].confidence, 0);
  assert.equal(feed.fallEvents[0].residentName, '—');
  const markers = app.markersFor(rooms);
  assert.equal(markers.length, 1);
  assert.ok(markers[0].coordinates.x < 44 && markers[0].coordinates.y < 50);
  const initial = { ...app.useEpoStore.getInitialState() };
  app.useEpoStore.setState(feed);
  // React's server renderer reads Zustand's initial snapshot.
  Object.assign(app.useEpoStore.getInitialState(), app.useEpoStore.getState());
  check();
  assert.match(render(app.DevicesPage), /esp32_HUB/);
  assert.match(render(app.EmergencyCentrePage), /Acknowledge/);
  assert.match(render(app.LiveMonitoringPage), /esp32_HUB/);
  Object.assign(app.useEpoStore.getInitialState(), initial);
  app.useEpoStore.setState(initial, true);
  assert.doesNotMatch(render(app.PreLoginPage), /Fixture|esp32_HUB/);

  // Exercise the actual browser store with a stubbed channel and HTTP transport.
  globalThis.document = new EventTarget();
  globalThis.window = new EventTarget();
  t.after(() => { delete globalThis.document; delete globalThis.window; });
  const user = { id: 'test' };
  window.location = { origin: 'https://example.test' };
  const login = app.useEpoStore.getState().initializeBackendSync;
  const signup = app.useEpoStore.getState().registerHouseholdAccount;
  const identity = { email: 'care@example.test', password: 'test-fixture' };
  t.mock.method(app.supabase.auth, 'signInWithPassword', async credentials => {
    assert.deepEqual(credentials, identity);
    return { error: new Error('Invalid login credentials') };
  });
  await assert.rejects(login(identity.email, identity.password), /Invalid login credentials/);
  assert.equal(app.useEpoStore.getState().backendConnected, false);
  t.mock.method(app.supabase.auth, 'signUp', async credentials => {
    assert.equal(credentials.options.data.household_name, 'Fixture household');
    assert.equal(credentials.options.emailRedirectTo, 'https://example.test/');
    return { data: { session: null }, error: null };
  });
  const toast = t.mock.method(app.useEpoStore.getState(), 'addToast', () => {});
  assert.equal(await signup({ ...identity, householdName: 'Fixture household', fullName: 'Fixture', regionCode: 'IN' }), false);
  assert.match(toast.mock.calls[0].arguments[0].title, /confirm/);
  toast.mock.restore();
  t.mock.method(app.supabase.auth, 'getSession', async () => ({ data: { session: { user, access_token: 'test' } } }));
  let receive;
  const channel = {
    on(event, filter, callback) {
      assert.equal(event, 'postgres_changes');
      assert.equal(filter.table, 'sensor_data');
      receive = callback;
      return channel;
    },
    subscribe(status) { status('SUBSCRIBED'); return channel; },
  };
  t.mock.method(app.supabase, 'channel', () => channel);
  const remove = t.mock.method(app.supabase, 'removeChannel', async () => {});
  const row = { device_id: 'live', room_id: 2, people_count: 0, updated_at: new Date(now).toISOString() };
  t.mock.method(globalThis, 'fetch', async (_, options) => {
    assert.equal(options.headers.Authorization, 'Bearer test');
    return Response.json({ home: app.emptyHome(), rows: [row] });
  });
  const stop = app.monitor(user);
  try {
    await new Promise(resolve => setImmediate(resolve));
    const state = app.useEpoStore.getState;
    assert.equal(state().sync, 'Shared');
    assert.equal(state().rooms[1].people, 0);
    receive({ eventType: 'UPDATE', new: { ...row, people_count: 2 } });
    assert.equal(state().rooms[1].people, 2);
    receive({ eventType: 'DELETE', old: row });
    assert.equal(state().devices.length, 0);
  } finally {
    stop();
  }
  assert.equal(remove.mock.callCount(), 1);
  assert.equal(app.monitorStore.getState().user, null);
  assert.equal(app.useEpoStore.getState().devices.length, 0);
  assert.equal(app.useEpoStore.getState().activeEmail, '');
});
