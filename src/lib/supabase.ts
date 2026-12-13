import { createClient } from '@supabase/supabase-js';
import { publishableKey, url } from './sensors';

// Keep the same project storage key as epo-care. An unchecked Remember option
// limits the new session to the current tab.
let remember = true;
export function rememberStation(enabled: boolean) {
  remember = enabled;
}
const storage = {
  getItem(key: string) {
    const session = sessionStorage.getItem(key);
    if (session !== null) remember = false;
    return session ?? localStorage.getItem(key);
  },
  setItem(key: string, value: string) {
    (remember ? sessionStorage : localStorage).removeItem(key);
    (remember ? localStorage : sessionStorage).setItem(key, value);
  },
  removeItem(key: string) {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  },
};

export const supabase = createClient(url, publishableKey, {
  auth: {
    persistSession: true, autoRefreshToken: true, detectSessionInUrl: true,
    storage: typeof window !== 'undefined' ? storage : undefined,
  },
  realtime: { params: { eventsPerSecond: 10 } },
});
