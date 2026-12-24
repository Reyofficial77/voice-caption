import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';

const color = z.string().regex(/^#[0-9a-fA-F]{6}$/u);
const settingsSchema = z.object({
  fontFamily: z.string().min(1).max(120),
  fontSize: z.number().int().min(16).max(100),
  fontWeight: z.union([z.literal(700), z.literal(800)]),
  textColor: color,
  highlightColor: color,
  outlineColor: color,
  outlineWidth: z.number().min(0).max(8),
  shadow: z.boolean(),
  alignment: z.enum(['left', 'center', 'right']),
  verticalPosition: z.enum(['top', 'middle', 'bottom']),
  widthPercent: z.number().int().min(25).max(100),
  maxLines: z.number().int().min(1).max(4),
  backgroundOpacity: z.number().min(0).max(0.9),
  disappearanceDelayMs: z.number().int().min(0).max(10000),
  entranceAnimation: z.enum(['none', 'fade', 'fade-up', 'fade-down', 'slide-up', 'slide-down', 'slide-left', 'slide-right', 'zoom', 'pop', 'flip', 'blur', 'bounce']),
  exitAnimation: z.enum(['none', 'fade', 'fade-up', 'fade-down', 'slide-up', 'slide-down', 'slide-left', 'slide-right', 'zoom', 'pop', 'flip', 'blur', 'bounce']),
  animationEasing: z.enum(['linear', 'ease', 'ease-in', 'ease-out', 'ease-in-out', 'ease-out-in']),
  animationDurationMs: z.number().int().min(0).max(2000),
  recognitionLanguage: z.string().min(2).max(20),
});
const wordSchema = z.object({ text: z.string().min(1).max(80), startAt: z.number(), endAt: z.number() });
const snapshotSchema = z.object({
  line: z.object({
    words: z.array(wordSchema).max(80),
    startedAt: z.number(),
    updatedAt: z.number(),
    isFinal: z.boolean(),
    timingQuality: z.enum(['estimated', 'provider']),
  }).nullable(),
  active: z.boolean(),
  updatedAt: z.number(),
});
const createSchema = z.object({ settings: settingsSchema });
const updateSchema = z.object({
  sessionId: z.string().uuid(),
  writeToken: z.string().min(32).max(128),
  settings: settingsSchema,
  snapshot: snapshotSchema,
});
const stopSchema = z.object({ sessionId: z.string().uuid(), writeToken: z.string().min(32).max(128) });

type Settings = z.infer<typeof settingsSchema>;
type Snapshot = z.infer<typeof snapshotSchema>;
class RequestError extends Error {}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, max-age=0' },
  });
}
async function readJson(request: Request): Promise<unknown> {
  const contentLength = Number(request.headers.get('content-length') ?? 0);
  if (contentLength > 20_000) throw new RequestError('Request body is too large.');
  const body = await request.text();
  if (body.length > 20_000) throw new RequestError('Request body is too large.');
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new RequestError('Invalid JSON request body.');
  }
}
function getSql() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('Overlay links are not configured yet. Add DATABASE_URL in your Vercel project settings.');
  return neon(connectionString);
}


class SchemaSetupError extends Error {}

let schemaReady: Promise<void> | null = null;

async function ensureSchema(sql: NeonQueryFunction<false, false>): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS overlay_sessions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          token_hash TEXT NOT NULL UNIQUE,
          write_token_hash TEXT NOT NULL UNIQUE,
          settings JSONB NOT NULL,
          snapshot JSONB NOT NULL DEFAULT '{"line":null,"active":false,"updatedAt":0}'::jsonb,
          status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'stopped')),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          expires_at TIMESTAMPTZ
        )
      `;
      await sql`ALTER TABLE overlay_sessions ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ`;
      await sql`ALTER TABLE overlay_sessions ALTER COLUMN expires_at DROP NOT NULL`;
      await sql`ALTER TABLE overlay_sessions ALTER COLUMN expires_at DROP DEFAULT`;
      await sql`UPDATE overlay_sessions SET expires_at = NULL WHERE status = 'active' AND expires_at IS NOT NULL`;
      await sql`CREATE INDEX IF NOT EXISTS overlay_sessions_expires_at_idx ON overlay_sessions (expires_at)`;
      await sql`CREATE INDEX IF NOT EXISTS overlay_sessions_status_expiry_idx ON overlay_sessions (status, expires_at)`;
    })().catch(() => {
      schemaReady = null;
      throw new SchemaSetupError('Overlay storage could not be initialized. Check that DATABASE_URL points to the intended Neon database and its role can create and alter tables.');
    });
  }
  await schemaReady;
}

export default {
  async fetch(request: Request): Promise<Response> {
    const origin = request.headers.get('origin');
    if (origin) {
      try {
        if (new URL(origin).origin !== new URL(request.url).origin) return json({ error: 'Cross-origin requests are not allowed.' }, 403);
      } catch {
        return json({ error: 'Invalid request origin.' }, 403);
      }
    }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
    if (!['GET', 'POST', 'PATCH', 'DELETE'].includes(request.method)) return json({ error: 'Method not allowed.' }, 405);

    let sql: NeonQueryFunction<false, false>;
    try {
      sql = getSql();
    } catch (cause) {
      return json({ error: cause instanceof Error ? cause.message : 'Database is not configured.' }, 503);
    }

    try {
      await ensureSchema(sql);
      if (request.method === 'POST') {
        const body = createSchema.safeParse(await readJson(request));
        if (!body.success) return json({ error: 'Invalid overlay settings.', details: body.error.issues.map((issue) => issue.message) }, 400);
        const overlayToken = randomBytes(32).toString('base64url');
        const writeToken = randomBytes(32).toString('base64url');
        const settings: Settings = body.data.settings;
        const initialSnapshot: Snapshot = { line: null, active: false, updatedAt: Date.now() };
        await sql`DELETE FROM overlay_sessions WHERE expires_at < NOW()`;
        const rows = await sql`
          INSERT INTO overlay_sessions (token_hash, write_token_hash, settings, snapshot, status)
          VALUES (${hashToken(overlayToken)}, ${hashToken(writeToken)}, ${JSON.stringify(settings)}::jsonb,
            ${JSON.stringify(initialSnapshot)}::jsonb, 'active')
          RETURNING id::text AS "sessionId"
        `;
        const created = rows[0] as { sessionId: string } | undefined;
        if (!created) return json({ error: 'Could not create the overlay session.' }, 500);
        return json({ sessionId: created.sessionId, writeToken, overlayToken });
      }

      if (request.method === 'GET') {
        const token = new URL(request.url).searchParams.get('token') ?? '';
        if (!/^[A-Za-z0-9_-]{32,128}$/u.test(token)) return json({ error: 'Invalid overlay token.' }, 400);
        const rows = await sql`
          SELECT settings, snapshot, status
          FROM overlay_sessions
          WHERE token_hash = ${hashToken(token)} AND (expires_at IS NULL OR expires_at > NOW())
          LIMIT 1
        `;
        const session = rows[0] as { settings: Settings; snapshot: Snapshot; status: 'active' | 'stopped' } | undefined;
        if (!session) return json({ error: 'This overlay link is invalid or has been stopped.' }, 404);
        return json(session);
      }

      if (request.method === 'PATCH') {
        const body = updateSchema.safeParse(await readJson(request));
        if (!body.success) return json({ error: 'Invalid session update.' }, 400);
        const { sessionId, writeToken, settings, snapshot } = body.data;
        const rows = await sql`
          UPDATE overlay_sessions
          SET settings = ${JSON.stringify(settings)}::jsonb,
              snapshot = ${JSON.stringify(snapshot)}::jsonb,
              updated_at = NOW()
          WHERE id = ${sessionId}::uuid
            AND write_token_hash = ${hashToken(writeToken)}
            AND status = 'active'
            AND (expires_at IS NULL OR expires_at > NOW())
          RETURNING id
        `;
        if (!rows.length) return json({ error: 'Session not found, stopped, or write access is invalid.' }, 404);
        return json({ ok: true });
      }

      if (request.method === 'DELETE') {
        const body = stopSchema.safeParse(await readJson(request));
        if (!body.success) return json({ error: 'Invalid session credentials.' }, 400);
        const { sessionId, writeToken } = body.data;
        const rows = await sql`
          UPDATE overlay_sessions SET status = 'stopped', snapshot = ${JSON.stringify({ line: null, active: false, updatedAt: Date.now() })}::jsonb, updated_at = NOW()
          WHERE id = ${sessionId}::uuid AND write_token_hash = ${hashToken(writeToken)} AND status = 'active'
          RETURNING id
        `;
        if (!rows.length) return json({ error: 'Session not found or write access is invalid.' }, 404);
        return json({ ok: true });
      }

      return json({ error: 'Method not allowed.' }, 405);
    } catch (cause) {
      const detail = cause instanceof Error ? cause.message.toLowerCase() : '';
      if (cause instanceof RequestError) return json({ error: cause.message }, 400);
      if (cause instanceof SchemaSetupError) return json({ error: cause.message }, 503);
      if (detail.includes('relation') || detail.includes('does not exist')) {
        return json({ error: 'Overlay storage is unavailable after initialization. Check the Neon database schema and permissions.' }, 500);
      }
      return json({ error: 'The overlay service is temporarily unavailable. Check the server logs and database connection.' }, 500);
    }
  },
};

