import { create } from 'zustand';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { columns, detect, roomsFor, Sensors, table, type Device, type Room, type Row } from '@/lib/sensors';
import { applyAction, emptyHome, type Action, type Household } from '@/lib/household';

type Toast = { title: string; description?: string; variant?: 'danger' | 'warning' | 'success' };
export type MonitorState = {
  user: User | null;
  home: Household;
  rooms: Room[];
  devices: Device[];
  now: number;
  sync: 'Loading' | 'Shared' | 'Browser' | 'No rows' | 'Unavailable';
  realtime: boolean;
  error: string | null;
  read: string[];
  save: (action: Action) => Promise<boolean>;
  toasts: (Toast & { id: string })[];
  addToast: (item: Toast) => void;
  dismissToast: (id: string) => void;
};

const initial = () => ({
  user: null, home: emptyHome(), rooms: roomsFor([], Date.now()), devices: [],
  now: Date.now(), sync: 'Loading' as const, realtime: false, error: null, read: [],
  save: async () => false, toasts: [],
});
export const monitorStore = create<MonitorState>((set, get) => ({
  ...initial(),
  addToast(item) {
    const id = crypto.randomUUID();
    set(state => ({ toasts: [...state.toasts, { ...item, id }] }));
    setTimeout(() => get().dismissToast(id), 5000);
  },
  dismissToast: id => set(state => ({ toasts: state.toasts.filter(t => t.id !== id) })),
}));

export async function signOut() {
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) monitorStore.getState().addToast({ title: 'Sign out failed', description: error.message, variant: 'danger' });
}

export function monitor(user: User) {
  const { setState: set, getState: get } = monitorStore;
  const sensors = new Sensors();
  let stopped = false;
  let busy = false;
  let pending = false;
  let lastLoad = 0;
  let staticHost = false;
  let revision = 0;
  const storageKey = 'epo.shared.v1';
  const controller = new AbortController();

  function update(record = false, realtime = false) {
    const now = Date.now();
    const devices = [...sensors.devices.values()].sort((a, b) => a.id.localeCompare(b.id));
    const rooms = roomsFor(devices, now);
    const { home, sync } = get();
    const events = record ? detect(home.events, rooms) : home.events;
    set({ rooms, devices, now });
    if (events !== home.events) {
      const changed = { ...home, events };
      set({ home: changed });
      if (sync === 'Browser') storeLocal(changed);
      if (sync === 'Shared' && realtime) void load();
    }
  }

  function storeLocal(home: Household) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(home));
    } catch {
      set({ error: 'Browser storage unavailable. Changes last only for this session.' });
    }
  }

  async function request(action?: Action) {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data.session || data.session.user.id !== user.id) throw Error('Session expired');
    if (stopped) throw Error('Signed out');
    const response = await fetch('/api/household', {
      method: action ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + data.session.access_token, 'Content-Type': 'application/json' },
      body: action ? JSON.stringify(action) : undefined,
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
    });
    if (!action && (response.status === 404 || response.headers.get('content-type')?.includes('text/html'))) {
      staticHost = true;
      return null;
    }
    if (!stopped && (response.status === 401 || response.status === 403)) {
      sensors.devices.clear();
      set({ home: emptyHome(), devices: [], rooms: roomsFor([], Date.now()), read: [] });
    }
    if (!response.ok) throw Error('Shared household unavailable');
    return await response.json() as { rows: Row[]; home: Household | null };
  }

  async function save(action: Action) {
    try {
      if (get().sync === 'Browser') {
        const home = applyAction(get().home, action);
        storeLocal(home);
        set({ home });
      } else {
        const result = await request(action);
        if (stopped) return false;
        if (!result?.home) throw Error();
        revision++;
        set({ home: result.home });
      }
      get().addToast({ title: 'Changes saved', variant: 'success' });
      return true;
    } catch {
      if (!stopped) {
        get().addToast({ title: 'Could not save changes. Check the connection and try again.', variant: 'danger' });
        void load();
      }
      return false;
    }
  }

  async function load() {
    if (stopped) return;
    if (busy) { pending = true; return; }
    busy = true;
    lastLoad = Date.now();
    sensors.changed.clear();
    const version = revision;
    try {
      const result = staticHost ? null : await request().catch(() => null);
      if (stopped) return;
      if (result) {
        sensors.snapshot(result.rows, Date.now());
        if (version === revision) set({
          home: result.home ?? emptyHome(), sync: result.home ? 'Shared' : 'No rows', error: null,
        });
      } else {
        // Static hosting still supports the original epo-care transport.
        const { data, error } = await supabase.from(table).select(columns)
          .order('updated_at', { ascending: false, nullsFirst: false })
          .abortSignal(AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]));
        if (stopped) return;
        if (error) throw error;
        sensors.snapshot(data, Date.now());
        if (staticHost && data.length) {
          if (get().sync !== 'Browser') {
            try { set({ home: JSON.parse(localStorage.getItem(storageKey) ?? 'null') ?? emptyHome() }); }
            catch { set({ home: emptyHome() }); }
          }
          set({ sync: 'Browser', error: null });
        } else if (!data.length) {
          set({ home: emptyHome(), sync: 'No rows', error: null });
        } else {
          set({ sync: 'Unavailable', error: 'Sensors connected. Shared history and editing are unavailable.' });
        }
      }
      update(true);
    } catch {
      if (!stopped) set({ sync: 'Unavailable', error: 'Could not refresh sensor data. Showing last known readings and retrying.' });
    } finally {
      busy = false;
      if (pending) { pending = false; void load(); }
    }
  }

  set({ ...initial(), user, save });
  void load();
  const channel = supabase.channel('epo-sensor-data-live')
    .on('postgres_changes', { event: '*', schema: 'public', table }, payload => {
      if (stopped) return;
      const deleted = payload.eventType === 'DELETE';
      const row = deleted ? payload.old : payload.new;
      if (!row.device_id) { void load(); return; }
      sensors.change(row, deleted, Date.now());
      update(true, true);
    }).subscribe(status => {
      if (stopped) return;
      set({ realtime: status === 'SUBSCRIBED' });
      if (status === 'SUBSCRIBED') void load();
    });
  const tick = setInterval(() => {
    if (!document.hidden && !busy && Date.now() - lastLoad >= 4000) void load();
    update();
  }, 1000);
  const refresh = () => { if (!document.hidden) void load(); };
  window.addEventListener('online', refresh);
  document.addEventListener('visibilitychange', refresh);
  return () => {
    stopped = true;
    controller.abort();
    clearInterval(tick);
    window.removeEventListener('online', refresh);
    document.removeEventListener('visibilitychange', refresh);
    void supabase.removeChannel(channel);
    set(initial());
  };
}
