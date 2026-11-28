# Game Builder implementation

The Game Builder creates browser games in the existing game workspace. New 3D games use the platform's bundled Three.js module. A request that explicitly asks for 2D uses Canvas 2D. The current generation contract is a single HTML file with procedural assets and audio.

The game skillbook contains focused techniques for game loops, characters, terrain, genre mechanics, accessibility, performance and testing. The builder selects up to six relevant specialist methods from the current request and project context, and it can retrieve any skill by ID with `use_game_skill`. These methods guide the model. They do not represent executed tools or playtest results.

## Provider setup

The server prefers a configured NVIDIA game provider, then the existing configured house-provider chain. These are the model providers supported by the repository's router and its existing server-side key adapters. A user's NVIDIA connection is used only with BYOK enabled, and that run remains on the selected key. A secret being present does not establish that its provider or model is healthy. API keys are never sent to the browser.

## Verification and rollout

```sh
node --import tsx src/lib/game-engine.check.ts
node --import tsx src/lib/game-mode.check.ts
node --import tsx scripts/check-game-preview.mjs
```

The game preview audit reports static results without claiming that gameplay or rendering was tested. The browser check starts a loopback server, reproduces a blocked cross-origin module request, then loads the actual bundled Three.js modules into an opaque-origin sandbox and renders a WebGL frame with the application's CSP. It requires Chromium and tests a fixture. A production game build, provider fallback, game controls and the hosted cross-origin headers require an authenticated Lovable preview or deployment test.

The public Three.js module and its companion core file need the headers defined by `.vite-plugins/security-headers.ts`. Nitro emits the matching `_headers` rules for the Cloudflare build. Verify both the game-studio and public player hosts after publishing, including any redirects between them.

Image-to-3D conversion, native engine features, imported 3D models, multiplayer services and gameplay verification are not established by this skillbook. They require appropriate real adapters or services and their own tests.
