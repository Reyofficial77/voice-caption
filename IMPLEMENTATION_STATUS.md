# VoiceCaption implementation status

This repository is the first deployable MVP foundation (v0.1.1 build-fix revision). It is deliberately not labelled a complete PRD v1.0 because some product requirements need a real recognition-provider integration and testing in the OBS runtime.

| Phase | Status | Delivered |
|---|---|---|
| 1. Foundation | Implemented | React, Vite, TypeScript, Tailwind, React Router, responsive desktop/mobile app shell, Vercel configuration, MIT license |
| 2. Audio capture | MVP implemented | Permission flow, device list, selectable meter input, audio activity meter, supported browser capture constraints |
| 3. Speech recognition | MVP implemented | Browser-native Web Speech API adapter, language selection, partial/final updates, restart and error handling |
| 4. Speaker verification | Not implemented | Studio reports this feature as unavailable; no simulated identity filtering |
| 5. Karaoke subtitles | MVP implemented | Shared dashboard/OBS renderer, white/yellow word state, estimated word timeline, configurable hide delay |
| 6. OBS integration | Implemented with limitations | Transparent overlay route, short-lived tokenized session, Neon-backed state, HTTP polling, reconnect after temporary request errors |
| 7. Optional persistence | Implemented | Neon schema, hashed read/write tokens, 4-hour expiration, no account tables or raw audio storage |
| 8. Release preparation | Partially implemented | README, privacy documentation, Vercel instructions, self-host Node server, Dockerfile, unit and Playwright smoke tests |

## Known release gates

- The Web Speech API is not supported consistently across browsers and may send audio to a browser-vendor service.
- The standard Web Speech recognition result does not provide dependable word-level timestamps. The current highlight timeline is explicitly estimated.
- The selected microphone and audio constraints apply to the input meter. They are not guaranteed to control the browser-managed speech recognition stream.
- The meter's amplitude threshold is not a full VAD implementation. Noise suppression has not been verified on the speech-recognition stream.
- Speaker verification and a cloud STT provider adapter remain future work. No local model is downloaded or executed.
- OBS overlay state is polled approximately every 900 ms. Validate the real browser source in OBS before publishing a public release.
- The Vercel TypeScript errors reported for the Neon client were addressed by typing the SQL client as `NeonQueryFunction<false, false>`, which keeps default row results as arrays of row objects. Re-run the production build on Vercel to verify the fix against the deployed dependency graph. A full Vitest run, Playwright run, and live Neon/Vercel test also remain release gates.
- Configure platform-level rate limiting before a high-traffic public launch.
