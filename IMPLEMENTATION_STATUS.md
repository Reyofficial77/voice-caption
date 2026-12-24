# VoiceCaption implementation status

This repository is the first deployable MVP foundation (v0.1.5 Node.js 26 runtime revision). It is deliberately not labelled a complete PRD v1.0 because some product requirements need a real recognition-provider integration and testing in the OBS runtime.

| Phase | Status | Delivered |
|---|---|---|
| 1. Foundation | Implemented | React, Vite, TypeScript, Tailwind, React Router, responsive desktop/mobile app shell, Vercel configuration, MIT license |
| 2. Audio capture | MVP implemented | Permission flow, device list, selectable meter input, audio activity meter, supported browser capture constraints |
| 3. Speech recognition | MVP implemented | Browser-native Web Speech API adapter, language selection, partial/final updates, restart and error handling |
| 4. Speaker verification | Not implemented | Studio reports this feature as unavailable; no simulated identity filtering |
| 5. Live subtitle rendering | MVP implemented | Shared dashboard/OBS renderer, white/yellow word state, estimated word timeline, responsive 1920px-reference font scaling, configurable hide delay, Web Animations API entrance/exit transitions, retained subtitle during exit, easing and duration controls |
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


## v0.1.2 UI improvements

- Increased the application typography scale. Secondary labels are generally 12px or larger, normal controls are 13–14px, and explanatory text is 14–16px. Touch controls are taller for easier use.
- Subtitle font size is set against a 1920px-wide canvas and scales proportionally on smaller preview and OBS canvases, with an 18px readability floor.
- Added configurable entrance and exit animations: Fade, Fade up/down, Slide up/down, Zoom, Blur, and Bounce entrance.
- Added Linear, Ease, Ease in, Ease out, Ease in-out, and custom Ease out-in easing options, plus adjustable duration.
- Added a replay button to preview the selected entrance animation. Reduced-motion preferences disable animation.
- Updated the Neon session schema validation so animation settings are preserved by shared OBS overlay sessions. Older stored overlay settings receive current defaults when loaded.

## Validation note for v0.1.2

The system TypeScript compiler is available, but project dependencies are not installed in this environment. An npm install attempt timed out, so a complete dependency-backed typecheck, Vite production build, Vitest, and Playwright run could not be performed here.


## v0.1.3 UI and animation fixes

- Switched the primary accent theme to electric blue while preserving the existing dark visual design.
- Expanded responsive typography overrides to keep small utility labels at a 12px minimum, with larger body and explanatory text. Subtitle type scales from the 1920px canvas reference with a 20px minimum.
- Reimplemented subtitle animation playback through the Web Animations API rather than CSS data-attribute selectors.
- Fixed exit transitions by retaining the last subtitle line until the exit animation finishes.
- Added Slide left/right, Pop, and 3D Flip effects.
- Added Vitest coverage for all animation presets and easing mapping.

## Validation note for v0.1.3

Unit tests and production build should be run after dependency installation. Real OBS Browser Source playback and reduced-motion behavior should still be verified in the deployed browser runtime.


## v0.1.4 streaming UI polish

- Changed the application accent to electric blue and added consistent animated hover/press states for buttons.
- Added pinned official GitHub repository links in the landing navigation, application header, and sidebar.
- Replaced the product brand mark with a local Feather-style microphone SVG and added the Feather GitHub icon asset; credited Feather in the landing footer.
- Removed the Karaoke Mode label and updated user-facing copy to describe live streaming captions.
- Removed the Replay animation button. The overlay editor preview is now interactive: editing sample caption text updates the preview and retriggers the configured entrance animation automatically.
- Added reduced-motion styling for interface micro-interactions.

## Validation note for v0.1.4

The project source was inspected after changes. A full build could not be completed because the local dependency installation is incomplete after the npm install attempt timed out; run `npm install` and `npm run build` in the repository before deployment.


## v0.1.5 Node.js runtime update

- Set `package.json` `engines.node` to `26.x`, which takes precedence over the Vercel project Node.js setting on new deployments.
- Updated `.nvmrc` and added `.node-version` to select Node.js 26 for local development and compatible version managers.
- Updated both Docker build and runtime stages to use the official `node:26-alpine` image.
- Updated the README installation and Vercel configuration instructions to Node.js 26.x.

## Validation note for v0.1.5

- Runtime-version declarations and package JSON were checked for consistency. The local execution environment still runs Node.js 22, so a Node.js 26 dependency install, build, and test run was not performed here. Verify with Node.js 26 before deploying.
