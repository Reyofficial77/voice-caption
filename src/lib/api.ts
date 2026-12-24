import type { OverlaySnapshot, SessionCredentials, SubtitleSettings } from './types';

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); this.name = 'ApiError'; }
}

async function request<T>(method: string, body?: unknown, query?: string): Promise<T> {
  const response = await fetch(`/api/v1/session${query ?? ''}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
      ? data.error
      : `Request failed (${response.status})`;
    throw new ApiError(message, response.status);
  }
  return data as T;
}

export function createOverlaySession(settings: SubtitleSettings): Promise<SessionCredentials> {
  return request<SessionCredentials>('POST', { settings });
}

export function updateOverlaySession(
  credentials: Pick<SessionCredentials, 'sessionId' | 'writeToken'>,
  settings: SubtitleSettings,
  snapshot: OverlaySnapshot,
): Promise<{ ok: true }> {
  return request<{ ok: true }>('PATCH', { ...credentials, settings, snapshot });
}

export function stopOverlaySession(
  credentials: Pick<SessionCredentials, 'sessionId' | 'writeToken'>,
): Promise<{ ok: true }> {
  return request<{ ok: true }>('DELETE', credentials);
}

export function getOverlaySnapshot(token: string): Promise<{
  settings: SubtitleSettings;
  snapshot: OverlaySnapshot;
  status: 'active' | 'stopped';
}> {
  return request('GET', undefined, `?token=${encodeURIComponent(token)}`);
}
