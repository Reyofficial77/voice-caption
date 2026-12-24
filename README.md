# VoiceCaption

Free, open-source live captions for individual streamers and creators. VoiceCaption turns browser speech-recognition results into a live subtitle preview and an OBS Browser Source overlay. It does not require accounts or local AI model downloads.

## Product scope

- Designed for individuals. There are no accounts, organizations, team workspaces, tenant administration screens, or billing features.
- Organizations that need a managed deployment should fork this repository and deploy their own instance on infrastructure they control.
- React + Vite + TypeScript + Tailwind CSS.
- Browser-native Web Speech API is the zero-setup primary recognition path. If it is missing or returns a fatal service/language/network error, VoiceCaption automatically falls back to Deepgram Nova-3 streaming STT.
- The interface uses an electric-blue primary accent and a readable responsive type scale. Subtitle font size is calibrated to a 1920px canvas and scales down proportionally for smaller preview/OBS widths.
- The overlay editor supports Fade, Fade up/down, Slide up/down/left/right, Zoom, Pop, 3D Flip, Blur, and Bounce entrance animations, separate exit animations, adjustable duration, and configurable easing. Animation playback uses the Web Animations API and preserves the subtitle line through exit transitions.
- Neon PostgreSQL is optional and is used for shareable OBS overlay sessions. Links do not expire automatically; they remain active until stopped or replaced.
- Vercel is the primary deployment target. A small Node server is included for self-hosting the built app and API on a server you control.

## Important capability notes

This is VoiceCaption v0.1.4: an honest browser-recognition MVP, not a claim that every item in the long-term PRD is already solved. See [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) for the phase-by-phase delivery and remaining release gates:

1. **No local AI model:** VoiceCaption does not download or run Whisper, ONNX, or another local speech model.
2. **Browser recognition varies:** Web Speech API is not supported by every browser. Some browsers send audio to a browser-vendor service. VoiceCaption does not control that provider's retention or processing terms. See [MDN's SpeechRecognition documentation](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition).
3. **Word timing is estimated:** The standard Web Speech recognition result does not provide reliable word-level timestamps. The current active-word highlight uses an estimated timing distribution and labels it as estimated. Do not treat this as exact word alignment.
4. **Microphone selection limitation:** The selected microphone is used for the VoiceCaption audio meter. The browser's built-in speech service manages its own input stream, so the selected device and the meter's audio constraints are not guaranteed to be used by speech recognition.
5. **Speaker verification is not implemented:** The UI reports it as unavailable. The input meter uses a simple amplitude threshold; it is not full VAD or speaker identity verification.
6. **OBS sync uses polling:** The separate OBS browser context polls the session endpoint approximately every 900 ms. This is not a persistent WebSocket and does not promise sub-200 ms propagation.
7. **Neon is optional for the studio:** The landing page, settings, microphone meter, browser recognition, and local preview work without Neon. A separate OBS overlay URL requires `DATABASE_URL`; the API creates and migrates its table automatically on first use.

The optional Deepgram fallback streams selected-microphone PCM audio directly from the browser to Deepgram over a secure WebSocket. A short-lived access token is minted by the server; the permanent API key never enters the browser. The fallback is disabled until the deployment owner configures `DEEPGRAM_API_KEY`. Provider processing may incur usage charges; it is not silently enabled or advertised as unlimited/free.

## Requirements

- Node.js 26.x (the project pins this major version to keep Vercel builds consistent).
- pnpm 12+.
- A current browser with microphone access. Web Speech Recognition is used when available; the optional Deepgram fallback works in browsers with MediaDevices, Web Audio, and WebSocket support. Use HTTPS in production.
- Optional: a Neon PostgreSQL database for OBS overlay links.

## Local development

Install dependencies:

```bash
pnpm install
```

This source archive does not include a generated `pnpm-lock.yaml` because package installation could not be run in the build environment. The first successful install generates it; commit that lockfile to GitHub so future Vercel builds use a reproducible dependency graph.

Run the frontend dev server:

```bash
pnpm dev
```

To test the Vercel Function at `/api/v1/session` locally as well, run Vercel CLI (after linking/logging in to your Vercel project):

```bash
pnpm dev:vercel
```

Open the local URL printed by Vercel CLI. The local-only studio can run without a database. Creating a shareable OBS overlay URL requires a valid `DATABASE_URL`; the API initializes the table automatically.

## Neon setup (optional, required for OBS overlay links)

1. Create a Neon PostgreSQL project.
2. Copy its pooled or direct connection string.
3. The API automatically creates and migrates the `overlay_sessions` table when an OBS link is first created. [`scripts/schema.sql`](scripts/schema.sql) is available as a manual fallback.
4. For local Vercel development, put the connection string in `.env.local`:

```env
DATABASE_URL=postgresql://USER:PASSWORD@HOST/DATABASE?sslmode=require
```

5. Never prefix `DATABASE_URL` with `VITE_`. It must remain server-side.

The database stores only a random session ID, hashes of the read/write tokens, overlay settings, the latest subtitle snapshot, and session status. It does not store raw microphone recordings or a transcript history. Public overlay links are bearer links: anyone with the URL can read that session's captions until the session is stopped or replaced.

## Deploy to Vercel

1. Push this project to a GitHub repository.
2. In Vercel, select **Add New → Project** and import the repository.
3. Set the project root to the folder containing this `package.json` (the repository root if you extracted this project directly).
4. Framework preset: **Vite**.
5. Build command: `pnpm build`.
6. Output directory: `dist`.
7. Use Node.js 26.x in Project Settings → Build and Deployment → Node.js Version. The `engines.node` setting in `package.json` also pins Vercel builds and Functions to 26.x.
8. If you want users to create OBS overlay links, connect Neon and add `DATABASE_URL` under Project Settings → Environment Variables for Production, Preview, and Development as needed.
9. No manual schema step is needed; the API initializes the table on first use.
10. Deploy. Test `/`, `/studio`, `/overlay-editor`, and a real `/overlay/:token` URL in a Preview Deployment before sharing it.

The `vercel.json` file includes the SPA rewrite needed for direct navigation to React Router paths. API functions are available at `/api/v1/session` and `/api/v1/speech-token`.

### Vercel environment variables

| Variable | Required | Purpose |
|---|---:|---|
| `DATABASE_URL` | No | Enables persistent OBS overlay sessions. The core studio still works without it. |
| `DEEPGRAM_API_KEY` | No | Enables automatic cloud STT fallback when browser speech recognition is unavailable. Keep this server-side; use a Deepgram key with Member permissions or higher. |

Do not add speech-provider secrets or any database credential to a `VITE_*` variable.

### Enable cloud speech fallback

1. Create a Deepgram account and a project API key with **Member** permissions or higher. New accounts currently include trial credit; continued use is subject to Deepgram's current pricing and account limits.
2. In Vercel → Project → Settings → Environment Variables, add `DEEPGRAM_API_KEY` for the environments you deploy.
3. Redeploy the project. Do not use a `VITE_*` prefix and never paste the permanent key into the browser.
4. Start a session. VoiceCaption tries the browser speech service first, then switches to Deepgram when the browser API is missing or reports an unsupported language/service/network failure.

The fallback uses Nova-3 streaming transcription. Indonesian is supported. The temporary token is only needed to open the streaming connection; an established WebSocket can continue for a long stream even after that token expires. See [Deepgram token authentication](https://developers.deepgram.com/guides/fundamentals/token-based-authentication) and [Nova-3 language support](https://developers.deepgram.com/docs/models-languages-overview). Usage is billed or deducted from account credits according to the provider's current terms.


## OBS Browser Source

1. Start a studio session and select **Create OBS overlay link**.
2. Copy the generated URL.
3. In OBS, add **Browser** as a source.
4. Paste the URL.
5. Set width to `1920` and height to `1080` (or the same canvas dimensions as your stream).
6. Keep custom CSS blank unless you have a specific reason to override it.
7. Position/scale the Browser Source as needed. The background is transparent.

The overlay link does not expire automatically, so it can be used for long streams. Stopping or replacing the session invalidates the previous link. Do not share an overlay URL publicly unless you intend those viewers to see the captions.

## Self-host on your own server

The included Node server serves `dist/` and forwards `/api/v1/session` and `/api/v1/speech-token` to the same API handlers used by Vercel. Configure your reverse proxy to forward the original `Host` and `X-Forwarded-Proto` headers.

```bash
pnpm install
pnpm build
```

Set `DATABASE_URL` on your own host if you want OBS overlay links. Set `DEEPGRAM_API_KEY` if you want cloud speech fallback, then run:

```bash
pnpm start:server
```

The server listens on `PORT` (default `3000`). Put it behind HTTPS using your reverse proxy (for example, Caddy or nginx). Microphone access requires a secure context such as HTTPS or localhost. If you do not configure a database, the app's local browser-recognition workflow still works, but creating a separate OBS overlay link is disabled.

A minimal Docker build can be performed with:

```bash
docker build -t voicecaption .
docker run --rm -p 3000:3000 -e DATABASE_URL='your-neon-connection-string' voicecaption
```

Self-hosters should use their own database and credentials. Do not point an organization's deployment at another operator's Neon database.

## Tests and quality checks

```bash
pnpm typecheck
pnpm test
pnpm build
```

For browser smoke tests, install Chromium once and run:

```bash
pnpm exec playwright install chromium
pnpm test:e2e
```

Microphone and OBS end-to-end testing still needs a real browser permission grant and an actual OBS Browser Source. Automated UI smoke tests do not prove transcription accuracy, real-time latency, speaker rejection, or word-timestamp accuracy.

## Project structure

See [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) for what is implemented in this MVP and what remains before calling it a complete PRD v1.0.

```text
api/v1/session.ts          Vercel function for OBS overlay sessions
api/v1/speech-token.ts     Server-only Deepgram temporary-token endpoint
server/index.ts            Node self-host server
scripts/schema.sql          Optional Neon schema
src/components/             Shared app shell and subtitle renderer
src/features/               Reserved feature boundaries for audio/STT/subtitles/overlay
src/hooks/                  Browser audio, recognition, cloud fallback, and settings hooks
src/lib/                    Settings, timing, API client, and shared types
src/pages/                  Landing, studio, editor, settings, privacy, overlay
src/styles/globals.css      Product UI and responsive styling
tests/                      Unit tests
e2e/                        Playwright smoke tests
```

## Privacy and security

- Microphone permission is requested only after the user starts a session.
- The application does not persist raw audio. When the Deepgram fallback is used, audio is streamed to Deepgram for live processing and is not stored by VoiceCaption.
- Browser recognition may send audio to a browser-vendor speech service. When fallback is active, audio is streamed to Deepgram; users should be informed before enabling this path.
- Overlay tokens are generated with cryptographic randomness. Only SHA-256 token hashes are persisted.
- Overlay sessions have no automatic expiry. A link remains active until its session is stopped or replaced.
- The write token is held in the active browser tab's `sessionStorage`; the public read token is present in the overlay URL.
- Validate deployment origins and configure platform-level abuse protection/rate limits before opening a high-traffic public instance.
- HTTPS is required for microphone capture outside localhost.

## License

MIT. See [LICENSE](LICENSE). Check licenses for any additional provider, font, or model you add in the future. This repository does not bundle speech model weights.


## v0.1.3 UI and animation update

- Changed the primary accent palette to electric blue while retaining the dark interface.
- Improved responsive typography and raised the smallest utility text to a readable 12px baseline. Subtitle text scales against the 1920px canvas reference with a 20px minimum preview size.
- Replaced CSS attribute-based animation triggering with the Web Animations API. The subtitle renderer now retains its last line while the exit animation completes, fixing the previous instant-disappearance bug.
- Added Slide left/right, Pop, and 3D Flip presets alongside Fade, Fade up/down, Slide up/down, Zoom, Blur, and Bounce.
- Preview text now updates interactively in the live canvas; animation is triggered by content/settings changes without a replay control.
- Added unit tests for every animation preset and easing mapping.


## Official repository

Source code and issue tracking: [github.com/Reyofficial77/voice-caption](https://github.com/Reyofficial77/voice-caption).

## Icon attribution

VoiceCaption uses Feather-style SVG icons from [Feather](https://feathericons.com/), licensed under the MIT License.
