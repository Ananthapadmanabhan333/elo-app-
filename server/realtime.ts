import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { publishableKey, table, url, type Row } from '../src/lib/sensors.ts';

// A short pulse can clear between HTTP requests. Keep one server subscription
// while a verified viewer is monitoring so both edges enter the shared history.
export function watchSensors(change: (row: Row, deleted: boolean) => void) {
  let client: SupabaseClient | undefined;
  let idle: NodeJS.Timeout | undefined;
  let token = '';
  let renewed = 0;

  function disconnect() {
    const current = client;
    client = undefined;
    token = '';
    if (current) void current.removeAllChannels().catch(() => {});
  }
  return (accessToken: string) => {
    clearTimeout(idle);
    idle = setTimeout(disconnect, 20000);
    idle.unref();
    if (client) {
      if (accessToken !== token && Date.now() - renewed > 15000) {
        token = accessToken;
        renewed = Date.now();
        void client.realtime.setAuth(token).catch(disconnect);
      }
      return;
    }
    token = accessToken;
    renewed = Date.now();
    const current = createClient(url, publishableKey, { accessToken: async () => token });
    client = current;
    current.channel('household-events')
      .on('postgres_changes', { schema: 'public', table, event: '*' }, payload => {
        if (client !== current) return;
        const deleted = payload.eventType === 'DELETE';
        change(deleted ? payload.old : payload.new, deleted);
      }).subscribe();
  };
}
