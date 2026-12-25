const recentRequests = new Map<string, { count: number; resetAt: number }>();

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
    const origin = request.headers.get('origin');
    if (origin) {
      try {
        if (new URL(origin).origin !== new URL(request.url).origin) return json({ error: 'Cross-origin requests are not allowed.' }, 403);
      } catch {
        return json({ error: 'Invalid request origin.' }, 403);
      }
    }

    const apiKey = process.env.DEEPGRAM_API_KEY;
    if (!apiKey) return json({ error: 'Cloud speech fallback is not configured on this VoiceCaption deployment. The deployment owner must add DEEPGRAM_API_KEY as a server environment variable.' }, 503);

    const now = Date.now();
    const ip = request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const bucket = recentRequests.get(ip);
    if (bucket && bucket.resetAt > now && bucket.count >= 20) return json({ error: 'Too many speech sessions were started from this network. Wait one minute and try again.' }, 429);
    if (!bucket || bucket.resetAt <= now) recentRequests.set(ip, { count: 1, resetAt: now + 60_000 });
    else bucket.count += 1;

    try {
      const response = await fetch('https://api.deepgram.com/v1/auth/grant', {
        method: 'POST',
        headers: { Authorization: 'Token ' + apiKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl_seconds: 60 }),
        cache: 'no-store',
      });
      const data = await response.json().catch(() => ({})) as { access_token?: string; expires_in?: number; err_code?: string; err_msg?: string; message?: string };
      if (!response.ok || !data.access_token) {
        const providerMessage = (data.err_msg || data.message || '').trim().slice(0, 180);
        console.error('[VoiceCaption] Deepgram token request failed:', {
          status: response.status,
          code: data.err_code || 'unknown',
          message: providerMessage || 'No provider error message returned.',
        });
        const detail = providerMessage ? ` Deepgram says: ${providerMessage}` : '';
        return json({ error: response.status === 403
          ? `Deepgram rejected the server key. Use an API key with Member permissions or higher.${detail}`
          : `Deepgram token request failed (HTTP ${response.status}). Check the production DEEPGRAM_API_KEY and project permissions.${detail}` }, 502);
      }
      return json({ accessToken: data.access_token, expiresIn: data.expires_in ?? 60 });
    } catch {
      return json({ error: 'Deepgram token service is unreachable. Check the deployment network and try again.' }, 502);
    }
  },
};
