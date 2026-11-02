const API_BASE =
  typeof window !== 'undefined' && window.location?.port === '5173'
    ? '/api/v1'
    : 'http://127.0.0.1:8000/api/v1';

const WS_BASE =
  typeof window !== 'undefined' && window.location?.port === '5173'
    ? `${window.location?.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location?.host}/api/v1`
    : 'ws://127.0.0.1:8000/api/v1';

let accessToken: string | null = null;
let refreshToken: string | null = null;

export function setAuthTokens(access: string | null, refresh: string | null = null) {
  accessToken = access;
  if (refresh !== null) {
    refreshToken = refresh;
  }
}

export function getAccessToken(): string | null {
  return accessToken;
}

export async function apiFetch<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  if (typeof window === 'undefined') {
    throw new Error('SSR mode');
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (accessToken) {
    headers['Authorization'] = `Bearer ${accessToken}`;
  }

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && refreshToken && !endpoint.includes('/auth/')) {
    const refreshRes = await fetch(`${API_BASE}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (refreshRes.ok) {
      const tokens = await refreshRes.json();
      setAuthTokens(tokens.access_token, tokens.refresh_token);
      headers['Authorization'] = `Bearer ${tokens.access_token}`;
      const retryRes = await fetch(`${API_BASE}${endpoint}`, {
        ...options,
        headers,
      });
      if (!retryRes.ok) {
        const errBody = await retryRes.json().catch(() => ({}));
        throw new Error(errBody.detail || `API Error ${retryRes.status}`);
      }
      return retryRes.json();
    }
  }

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.detail || `API Error ${res.status}`);
  }

  return res.json();
}

export function connectLiveWebSocket(
  householdId: string,
  onEvent: (payload: Record<string, any>) => void
): WebSocket | null {
  if (typeof window === 'undefined' || typeof WebSocket === 'undefined') {
    return null;
  }
  try {
    const ws = new WebSocket(`${WS_BASE}/ws/live/${householdId}`);
    ws.onmessage = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        onEvent(parsed);
      } catch {
        // ignore malformed frame
      }
    };
    return ws;
  } catch {
    return null;
  }
}
