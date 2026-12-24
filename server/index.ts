import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import sessionApi from '../api/v1/session.ts';
import speechTokenApi from '../api/v1/speech-token.ts';

const root = process.cwd();
const distDir = resolve(root, 'dist');
const port = Number(process.env.PORT ?? 3000);
const mimeTypes: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function sendText(response: ServerResponse, status: number, message: string): void {
  response.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(message);
}

type FetchApi = { fetch(request: Request): Promise<Response> };

async function forwardApi(request: IncomingMessage, response: ServerResponse, api: FetchApi): Promise<void> {
  const contentLength = Number(request.headers['content-length'] ?? 0);
  if (contentLength > 20_000) { sendText(response, 413, 'Request body is too large.'); return; }
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.length;
    if (totalBytes > 20_000) { sendText(response, 413, 'Request body is too large.'); request.resume(); return; }
    chunks.push(buffer);
  }
  const body = chunks.length ? Buffer.concat(chunks).toString('utf8') : undefined;
  const headers = new Headers();
  const hopByHopHeaders = new Set(['connection', 'keep-alive', 'transfer-encoding', 'upgrade', 'host', 'content-length']);
  for (const [key, value] of Object.entries(request.headers)) {
    if (hopByHopHeaders.has(key.toLowerCase())) continue;
    if (Array.isArray(value)) headers.set(key, value.join(', '));
    else if (value) headers.set(key, value);
  }
  const host = request.headers.host ?? `localhost:${port}`;
  const forwardedProto = request.headers['x-forwarded-proto'];
  const protocol = typeof forwardedProto === 'string' ? forwardedProto.split(',')[0]?.trim() || 'http' : 'http';
  const webRequest = new Request(`${protocol}://${host}${request.url ?? '/'}`, {
    method: request.method ?? 'GET',
    headers,
    ...(body !== undefined ? { body } : {}),
  });
  const webResponse = await api.fetch(webRequest);
  const responseHeaders: Record<string, string> = {};
  webResponse.headers.forEach((value, key) => { responseHeaders[key] = value; });
  response.writeHead(webResponse.status, responseHeaders);
  response.end(Buffer.from(await webResponse.arrayBuffer()));
}

function serveStatic(pathname: string, request: IncomingMessage, response: ServerResponse): void {
  let decoded: string;
  try { decoded = decodeURIComponent(pathname); } catch { sendText(response, 400, 'Bad request'); return; }
  const safePath = normalize(decoded).replace(/^([/\\])+/, '');
  let filePath = resolve(distDir, safePath || 'index.html');
  if (filePath !== distDir && !filePath.startsWith(`${distDir}${sep}`)) { sendText(response, 403, 'Forbidden'); return; }
  if (!existsSync(filePath) || !statSync(filePath).isFile()) filePath = join(distDir, 'index.html');
  if (!existsSync(filePath)) { sendText(response, 503, 'Build the app first with pnpm build.'); return; }
  const extension = extname(filePath).toLowerCase();
  response.writeHead(200, {
    'Content-Type': mimeTypes[extension] ?? 'application/octet-stream',
    'Cache-Control': extension === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff',
  });
  if (request.method === 'HEAD') { response.end(); return; }
  createReadStream(filePath).pipe(response);
}


const server = createServer((request, response) => {
  const pathname = new URL(request.url ?? '/', `http://${request.headers.host ?? 'localhost'}`).pathname;
  const api = pathname === '/api/v1/session' ? sessionApi : pathname === '/api/v1/speech-token' ? speechTokenApi : null;
  if (api) {
    void forwardApi(request, response, api).catch((cause: unknown) => {
      const message = cause instanceof Error ? cause.message : 'Internal server error';
      sendText(response, 500, message);
    });
    return;
  }
  if (pathname.startsWith('/api/')) { sendText(response, 404, 'Not found'); return; }
  if (request.method !== 'GET' && request.method !== 'HEAD') { sendText(response, 405, 'Method not allowed'); return; }
  serveStatic(pathname, request, response);
});

server.listen(port, '0.0.0.0', () => {
  process.stdout.write(`VoiceCaption is running at http://localhost:${port}\n`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
