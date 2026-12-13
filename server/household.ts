import { watchSensors } from './realtime.ts';
import { mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { applyAction, emptyHome, type Household } from '../src/lib/household.ts';
import { columns, detect, publishableKey, roomsFor, Sensors, table, url, type Row } from '../src/lib/sensors.ts';

// Only server code opens the shared household file. Sensor rows are always fetched as the caller.
export function householdHandler(directory = '.household', watch = watchSensors) {
  let db: DatabaseSync | undefined;
  const sensors = new Sensors();
  let lastApplied = 0;
  let sequence = 0;

  const changes = new Map<string, number>();

  function transaction(action?: string): Household | null {
    if (!db) {
      mkdirSync(directory, { recursive: true, mode: 0o700 });
      db = new DatabaseSync(directory + '/shared.sqlite');
      db.exec('CREATE TABLE IF NOT EXISTS household (id INTEGER PRIMARY KEY, data TEXT NOT NULL)');
    }
    db.exec('BEGIN IMMEDIATE');
    try {
      const stored = db.prepare('SELECT data FROM household WHERE id=1').get();
      let home: Household = stored ? JSON.parse(String(stored.data)) : emptyHome();
      home.events = detect(home.events, roomsFor([...sensors.devices.values()], Date.now()));
      if (action !== undefined) {
        try {
          home = applyAction(home, JSON.parse(action));
        } catch {
          db.exec('ROLLBACK');
          return null;
        }
      }
      const data = JSON.stringify(home);
      if (stored?.data !== data) db.prepare('INSERT OR REPLACE INTO household VALUES (1, ?)').run(data);
      db.exec('COMMIT');
      return home;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  const observe = watch((row, deleted) => {
    if (!row.device_id) return;
    const id = String(row.device_id);
    changes.set(id, ++sequence);
    const before = sensors.devices.get(id);
    sensors.change(row, deleted, Date.now());
    const after = sensors.devices.get(id);
    if (before?.fall === after?.fall && before?.emergency === after?.emergency &&
        before?.room === after?.room && before?.simulated === after?.simulated) return;
    try {
      transaction();
    } catch {
      console.error('Could not record sensor change. Retrying on the next snapshot.');
    }
  });

  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'private, no-store');
    const reply = (code: number, body: unknown) => {
      res.statusCode = code;
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'GET' && req.method !== 'POST') return reply(405, null);
    const authorization = req.headers.authorization;
    if (!authorization?.startsWith('Bearer ')) return reply(401, null);
    const headers = { authorization, apikey: publishableKey };
    const order = ++sequence;
    try {
      // Use the caller's token for both Auth and PostgREST. An empty RLS view
      // must never unlock the shared contact directory or incident history.
      const signal = AbortSignal.timeout(9000);
      const [auth, snapshot] = await Promise.all([
        fetch(url + '/auth/v1/user', { headers, signal }),
        fetch(url + '/rest/v1/' + table + '?select=' + columns + '&order=updated_at.desc.nullslast', { headers, signal }),
      ]);
      if (!auth.ok || !snapshot.ok) {
        const denied = [auth.status, snapshot.status].some(code => code === 401 || code === 403);
        return reply(denied ? 403 : 503, null);
      }
      const user = await auth.json() as { id?: string; is_anonymous?: boolean };
      if (!user.id || user.is_anonymous) return reply(403, null);
      const rows = await snapshot.json() as Row[];
      if (!rows.some(row => row.device_id)) return reply(200, { rows, home: null });
      let body = '';
      if (req.method === 'POST') {
        if (!req.headers['content-type']?.startsWith('application/json')) return reply(415, null);
        req.setEncoding('utf8');
        for await (const chunk of req) {
          body += chunk;
          if (body.length > 4096) return reply(413, null);
        }
      }
      if (order > lastApplied) {
        sensors.changed.clear();
        for (const [id, version] of changes) {
          if (version > order) sensors.changed.add(id);
          else changes.delete(id);
        }
        sensors.snapshot(rows, Date.now());
        lastApplied = order;
      }
      const home = transaction(req.method === 'POST' ? body : undefined);
      if (!home) return reply(409, null);
      observe(authorization.slice(7));
      reply(200, { rows, home });
    } catch {
      reply(503, null);
    }
  };
}
