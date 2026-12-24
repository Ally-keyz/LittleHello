# LittleHello

> A voice gift, made personal. Record a message, add a melody, and send it as a private link.

**Current state:** the React web app is connected end-to-end to the Fastify API and **MongoDB**. A gift published in one browser — with its voice recording, PIN and melody choice — can be opened, verified, played, replied to and managed from any other browser or device that has the link and PIN. Audio is stored in MongoDB **GridFS** (`audio` bucket) and streamed only with a short-lived token issued after the PIN check (or the sender's management token).

Security hardening, email recovery, expiry cleanup, **Socket.IO realtime management updates** (opens, replies, reactions and deletions without refreshing), the **FFmpeg server-side final mix** (voice + melody with prelude and sidechain ducking), CI, Docker builds and frontend tests are in place. **Payment/Stripe is the remaining planned feature** (deferred by request); replies are free and visible on every gift for now.

| Phase | Scope | Status |
|---|---|---|
| 1 | Monorepo, Fastify base, design tokens | ✅ Done |
| — | UI brief: all screens, components, motion, PIN-gated recipient flow, free replies | ✅ Done |
| 2 | API + MongoDB persistence: publish gift + audio upload, gift links, PIN open counting, replies, management, delete | ✅ Done |
| 3 | Hardening: hashed/encrypted PINs + lockout, signed audio tokens, magic-byte checks, shared rate limits, email delivery/recovery, expiry purge, readiness + request IDs, CI, Docker | ✅ Done |
| 4 | FFmpeg final mix (prelude + sidechain ducking) stored in GridFS, Socket.IO realtime management updates | ✅ Done |
| — | Real iPhone Safari / Android Chrome device test gate | ⏭ Next |
| 5 | Upgrade with `PaymentProvider`, verified idempotent webhooks, paid reply gating | Planned (deferred by request) |
| 6 | Reporting, privacy page, analytics, landing pages | Planned |

---

## Quick start

Requirements: **Node.js ≥ 20.19** (built and tested on 20.20.2), **pnpm 12.5.1**, **FFmpeg** with `ffprobe` (on `PATH`, or set `FFMPEG_PATH`/`FFPROBE_PATH`; if unavailable, publishing still works and the browser falls back to its live mixer), and **MongoDB** — either Docker (`pnpm db:up`, which enables auth and matches `.env.example`) or a locally installed MongoDB service on `127.0.0.1:27017`.

On Windows, FFmpeg can be installed with `winget install Gyan.FFmpeg` or by extracting the [gyan.dev essentials build](https://www.gyan.dev/ffmpeg/builds/) and adding its `bin` folder to `PATH`. This environment has it at `%LOCALAPPDATA%\Programs\ffmpeg\bin`.

```bash
pnpm install
cp .env.example .env            # PowerShell: Copy-Item .env.example .env
pnpm db:up                      # optional: MongoDB 8 in Docker (with auth, matching .env.example)
pnpm dev                        # web: http://localhost:5173 · api: http://localhost:3001
```

> **Using a local MongoDB service without auth?** Change `MONGODB_URI` in `.env` to
> `mongodb://127.0.0.1:27017/littlehello`. The Compose default
> (`mongodb://littlehello:littlehello-dev-secret-change-me@127.0.0.1:27017/littlehello?authSource=admin`)
> matches `docker-compose.yml`.

No migrations or seed step are needed: collections, indexes, the rate-limit TTL index and the GridFS bucket are created lazily on first use.

### Demo URLs that never touch the database

| Review URL | What it shows |
|---|---|
| `/` | Landing, letter-envelope Lottie, sample gift player |
| `/create/occasion` → `/create/share` | Full sender flow; publishing saves the gift to the API and emails the links |
| `/gift/demo` | Built-in demo birthday gift (PIN **`1234`**) → open → listen → reply |
| `/manage/demo` | Built-in demo management, Free plan, all 3 sample replies visible |
| `/manage/demo?plan=full` | Demo management with the Full moment badge (same replies, gift player) |

The built-in demo gift, demo management page and the sender **preview** step are local-only. Everything else in dev/preview/E2E uses the API.

---

## Folder structure

```text
LittleHello/
├─ .github/workflows/ci.yml             CI: typecheck, lint, tests, build + Playwright E2E with MongoDB
├─ apps/
│  ├─ api/                              Fastify 5 + official MongoDB driver + GridFS
│  │  ├─ Dockerfile                     production API image
│  │  ├─ src/
│  │  │  ├─ config/env.ts               Zod-validated environment
│  │  │  ├─ config/loadRootEnv.ts       .env loader for src/ and dist/
│  │  │  ├─ db/mongo.ts                 lazy MongoStore, typed docs, GridFS, purge, rate-limit collection
│  │  │  ├─ jobs/purgeExpired.ts        scheduled cleanup of expired gifts/replies/audio
│  │  │  ├─ realtime.ts                 Socket.IO server: management-token handshake + per-gift rooms
│  │  │  ├─ lib/security.ts             PIN hash/encrypt/verify, audio tokens, opaque tokens, UUIDs
│  │  │  ├─ lib/audioSniff.ts           magic-byte audio container checks
│  │  │  ├─ lib/mixService.ts           FFmpeg final mix: prelude, sidechain ducking, MP3 output
│  │  │  ├─ lib/placeholderMelodyAudio.ts  server-side placeholder melody WAV synthesizer
│  │  │  ├─ lib/email.ts                console / Resend / disabled email providers
│  │  │  ├─ lib/emailTemplates.ts       gift link + PIN + management link emails
│  │  │  ├─ lib/rateLimitStore.ts       shared MongoDB rate-limit store
│  │  │  ├─ routes/health.ts            GET /api/v1/health + GET /api/v1/ready
│  │  │  ├─ routes/gifts.ts             gifts, PIN open, token-gated audio, replies, management, email
│  │  │  ├─ scripts/purge.ts            one-off purge script (`pnpm --filter @littlehello/api purge`)
│  │  │  ├─ app.ts                      buildApp(): helmet, CORS, rate limit, multipart, request id
│  │  │  └─ server.ts                   entry point
│  │  ├─ test/                          app, env, MongoDB gift-flow, realtime, security, email, mix tests (59)
│  │  └─ package.json · tsconfig*.json · vitest.config.ts
│  └─ web/                              React 19 + Vite 8 + React Router 7 + lottie-react 3
│     ├─ Dockerfile · nginx.conf        static production image with SPA fallback
│     ├─ e2e/                           Playwright: landing, recording, Lottie, 360px, reduced motion,
│     │                                 full sender flow, realtime management and cross-browser shared-link test (26)
│     ├─ e2e/fixtures/                  generated WAV uploads (no downloaded audio)
│     ├─ public/favicon.svg
│     ├─ src/
│     │  ├─ assets/lottie/              supplied animations: letter-envelope.json, confetti.json, gift-box.json, gift-premium.json
│     │  ├─ components/                 Button, ScreenLayout, Envelope, Waveform, Recorder, MelodyPicker,
│     │  │                              VolumeSlider, GiftCard, PlanPicker, ReplyPanel, FlowHeader, Icons,
│     │  │                              OccasionIcon, PaperPlaneFold, RecipientMoment (+ ListenContent),
│     │  │                              ManageGift/ManageGiftView, Wordmark, Lottie* components
│     │  ├─ hooks/useDocumentMeta.ts    title + noindex for private pages
│     │  ├─ lib/
│     │  │  ├─ api.ts                   API client factory + singleton (mock fallback only in Vitest / demo routes)
│     │  │  ├─ models.ts                Gift / Reply domain types (decoupled from the mock store)
│     │  │  ├─ useGiftRealtime.ts       Socket.IO client hook for live management updates
│     │  │  ├─ useAudioBlob.ts          generic audio blob loader (gift voice / final mix / voice replies)
│     │  │  ├─ audio/                   Web Audio synth, placeholder voice, mix engine (live voice swap), analyser
│     │  │  ├─ lottie/recolor.ts        one orange / black / white palette + runtime recolouring
│     │  │  ├─ mock/                    local mock store used by unit tests, the preview step and demo routes
│     │  │  └─ config.ts · cx.ts · format.ts · useRecorder.ts · giftPin.ts · melodyCatalog.ts · occasionMood.ts
│     │  ├─ screens/                    LandingPage (lazy), OccasionPage, DedicationPage, RecordPage, PreviewPage,
│     │  │                              PlanPage, SharePage, GiftPage, ManagePage, NotFoundPage
│     │  ├─ state/                      GiftDraft context + session persistence
│     │  ├─ styles/tokens.css           Tailwind CSS v4 entry: theme tokens + base layer (single light palette)
│     │  ├─ test/                       setup, renderApp, WCAG contrast guard, lottie-react jsdom stand-in
│     │  └─ App.tsx · main.tsx · vite-env.d.ts
│     └─ index.html · package.json · vite/vitest/playwright/tsconfig
├─ packages/shared/                     @littlehello/shared (Zod schemas, limits, plans, melodies, reactions) — 21 tests
├─ .dockerignore · .env.example · .gitignore
├─ docker-compose.yml                   MongoDB 8 with auth + healthcheck (optional; local MongoDB also works)
├─ eslint.config.js · tsconfig.base.json · pnpm-workspace.yaml
└─ package.json · README.md
```

---

## Data model (MongoDB)

Database name comes from the path in `MONGODB_URI` (default `littlehello`). Collections, indexes and the GridFS bucket are created lazily.

| Collection | Purpose and key fields |
|---|---|
| **`gifts`** | `_id` (UUID string), `occasion`, `plan`, `recipientName`, `senderName`, `dedication`, `senderEmail`, `melodySlug`, `melodyExternal`, `musicVolume`, `voiceVolume`, `pinHash` (peppered HMAC-SHA256), `pinSalt`, `pinEncrypted` (AES-256-GCM), `pinFailedAttempts`, `pinLockedUntil`, `managementTokenHash`, `createdAt`, `publishedAt`, `expiresAt`, `firstOpenedAt`, `lastOpenedAt`, `openCount`, `upgradedAt`, `voiceDurationMs`, `hasStoredVoice`, `audio` (raw voice `{ fileId, mimeType, bytes }` or `null`), `mix` (server-rendered final MP3 reference or `null`). Indexes: unique `managementTokenHash`; cleanup index on `expiresAt`. |
| **`replies`** | `_id` (UUID string), `giftId`, `kind` (`VOICE` / `TEXT` / `REACTION`), `createdAt`, optional `text` / `emoji` / `audioDurationMs`, `deleteTokenHash`, `audio` (`{ fileId, mimeType, bytes }` or `null`). Index: `(giftId, createdAt)`. |
| **`audio.files` / `audio.chunks`** | GridFS bucket named `audio` holding raw voice recordings (gift or reply) and the server-rendered final mix MP3, with `metadata.mimeType`, `metadata.kind` (`voice` / `reply` / `mix`) and ownership metadata. |
| **`rate_limits`** | `_id` (rate-limit key), `current`, `expiresAt` (TTL index, `expireAfterSeconds: 0`). Shared across API instances. |

### API routes

| Method & path | Purpose |
|---|---|
| `GET /api/v1/health` | Liveness JSON (does not touch MongoDB) |
| `GET /api/v1/ready` | Readiness probe: pings MongoDB, returns 200 `{status:"ready"}` or 503 |
| `POST /api/v1/gifts` | Multipart publish: `metadata` JSON + optional `audio` file. Stores the voice, then renders the FFmpeg final mix (voice + melody, prelude, ducking) into GridFS when audio is present; a failed mix never fails publish. Returns the public gift (including `hasFinalMix`) plus `pin`, `managementToken`, `senderEmail`, `emailSent` (only at creation). Sends the confirmation email. |
| `GET /api/v1/gifts/:id` | Public gift for the recipient; omits PIN material, `managementToken`, `senderEmail`. 404 when missing or expired. |
| `GET /api/v1/gifts/:id/audio?token=…` or `?manage=…` | Streams the voice recording from GridFS. Requires a valid audio token from `POST /open` or the management token; otherwise `401`. |
| `GET /api/v1/gifts/:id/mix?token=…` or `?manage=…` | Streams the server-rendered final mix MP3 with the same auth as raw audio. `404` when the mix was skipped/failed. |
| `POST /api/v1/gifts/:id/open` | `{ pin }` — verifies the peppered PIN hash (lockout after `PIN_MAX_ATTEMPTS`), atomically sets `firstOpenedAt`/`lastOpenedAt`/increments `openCount`, and returns `{ ok, openCount, audioToken, audioTokenExpiresAt }`. Wrong PIN → `401`; locked → `429` with `Retry-After`. |
| `POST /api/v1/gifts/:id/replies` | Multipart reply: `pin`, `kind`, `text` / `emoji` / `audioDurationMs`, optional `audio`. Requires the PIN and respects lockout. Returns the reply plus its one-time `deleteToken`. |
| `POST /api/v1/replies/:id/delete` | `{ deleteToken }` — deletes the reply and its GridFS audio. |
| `GET /api/v1/replies/:id/audio?manage=…` or `?token=…` | Streams a voice reply from GridFS. Requires the gift's management token or a valid audio token; otherwise `401`. |
| `GET /api/v1/manage/:token` | Management data: gift (including decrypted `pin` and `senderEmail`) + replies, sorted oldest first. |
| `POST /api/v1/manage/:token/email` | Emails the gift link, PIN and private management link to `senderEmail` again. `502` if the provider fails. |
| `DELETE /api/v1/manage/:token` | Deletes the gift, every reply and all associated GridFS audio. |

**Realtime (Socket.IO)**

`GiftRealtime` attaches Socket.IO to the same Fastify HTTP server at `/socket.io`. Clients connect from the management page with `auth: { token: managementToken }`; the handshake hashes the token, looks up the gift, and joins that socket only to room `manage:<giftId>` (invalid tokens get `connect_error: unauthorized`). Emitted events:

| Event | Payload |
|---|---|
| `gift:opened` | `{ openCount, firstOpenedAt, lastOpenedAt }` after a valid PIN open |
| `reply:created` | The public reply shape (no `deleteToken`) for notes, reactions and voice replies |
| `reply:deleted` | `{ replyId }` after a reply deletion |
| `gift:deleted` | `{ giftId }` after the gift is deleted |

The client re-fetches management data on every connect/reconnect to close any missed-event gap. Demo and Vitest mock mode never open a socket.

**Design decisions worth reviewing**

- Gift IDs are random **UUID v4** values; management and reply-deletion tokens are separate random secrets stored only as **SHA-256 hashes**.
- PINs are never stored in plaintext. A per-gift salted HMAC-SHA256 (keyed from `APP_SECRET`) verifies entries; an AES-256-GCM ciphertext (also keyed from `APP_SECRET`) lets the sender re-read the PIN on their private management link. Changing `APP_SECRET` invalidates existing PINs and audio tokens.
- PIN verification and open counting happen in `POST /api/v1/gifts/:id/open`, so loading the gift page or a link preview never counts as an open. Five wrong attempts (configurable) lock that gift's PIN for 15 minutes; other gifts are unaffected.
- Audio never streams from a public URL: the recipient page starts playback from the tap with a placeholder voice, fetches the recording with the short-lived audio token returned by `/open`, and swaps the real voice into the running mix engine; the management page uses its private management token.
- Email delivery goes through an `EmailProvider` (`console` default, `resend` HTTP provider, or `disabled`); a failed confirmation email never fails publishing (`emailSent: false`) and the management page can resend the links.
- Expired gifts are hidden from reads immediately and physically removed (gift, replies, GridFS audio including the final mix) by the purge job every `PURGE_INTERVAL_MINUTES` (or `pnpm --filter @littlehello/api purge`).
- **Final mix:** on publish the API renders the final mix with FFmpeg (or ffmpeg-static equivalent on `PATH`): placeholder melodies are synthesized to WAV server-side from the shared pattern table, external Apple previews are fetched (https only, `*.apple.com`/`*.mzstatic.com` allowlist, no redirects, 8 MB cap), the voice is delayed by the 1.2 s melody prelude, music is ducked under voice via `sidechaincompress`, and the result is stored as a 128 kbps MP3 in GridFS. The recipient/management pages prefer this premix when `hasFinalMix` is true and fall back to the live browser mixer otherwise (demo, preview, mock, or FFmpeg failure).
- Reply content is **not** a property of `Gift`, so the API can gate reply content in one place when payment gating returns. Until then, replies are free and visible to every sender.

---

## Environment variables

Copy `.env.example` to `.env` at the repository root. Never commit `.env`.

| Variable | Default / example | Notes |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test`, `production` |
| `API_HOST` / `API_PORT` | `127.0.0.1` / `3001` | Fastify listen address |
| `WEB_ORIGIN` | `http://localhost:5173` | Allowed browser origin; outside production, localhost/127.0.0.1 on any port is also allowed for dev |
| `APP_PUBLIC_URL` | `WEB_ORIGIN` | Public origin used in emailed links |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW` | `240` / `1 minute` | Global rate limit stored in MongoDB (`rate_limits`), shared across API instances |
| `MONGODB_URI` | `mongodb://littlehello:…@127.0.0.1:27017/littlehello?authSource=admin` | Must start with `mongodb://` or `mongodb+srv://`; database name comes from the URI path |
| `MAX_AUDIO_BYTES` | `10485760` (10 MB) | Maximum accepted audio upload per request (minimum 1024) |
| `MONGO_ROOT_USER` / `MONGO_ROOT_PASSWORD` | dev-only values | Only used by Docker Compose to initialise MongoDB auth |
| `APP_SECRET` | dev default in `.env.example` | **Required in production** (≥ 32 chars). Peppers PIN hashes, encrypts PINs at rest, signs audio tokens |
| `AUDIO_TOKEN_TTL_SECONDS` | `7200` | Lifetime of the audio token returned after a successful PIN check (60 s – 24 h) |
| `PIN_MAX_ATTEMPTS` / `PIN_LOCK_MINUTES` | `5` / `15` | Per-gift PIN lockout after consecutive failures |
| `PURGE_INTERVAL_MINUTES` | `60` | Expired gift/reply/audio purge cadence (`0` disables the scheduler; the script still works) |
| `FFMPEG_PATH` / `FFPROBE_PATH` | `ffmpeg` / `ffprobe` | Binaries used for the server-side final mix; on Windows point at `ffmpeg.exe`/`ffprobe.exe` if not on `PATH` |
| `FINAL_MIX_ENABLED` | `true` | Set `false` to skip server mixing (gifts then use the live browser mixer) |
| `EMAIL_PROVIDER` | `console` | `console` (logs metadata only), `resend` (delivers via Resend) or `disabled` |
| `RESEND_API_KEY` | — | Required when `EMAIL_PROVIDER=resend` |
| `EMAIL_FROM` | `LittleHello <hello@littlehello.test>` | Sender address for emails |
| `VITE_API_BASE_URL` | `http://127.0.0.1:3001` | API origin used by the web app |
| `VITE_FULL_MOMENT_PRICE_MINOR` | `300` | Display price only; real pricing comes with Stripe |
| `VITE_FULL_MOMENT_CURRENCY` | `USD` | 3-letter code |

---

## Scripts

| Command | What it does |
|---|---|
| `pnpm dev` | Builds shared, starts API (`tsx watch`) and web (Vite) in parallel |
| `pnpm dev:web` / `pnpm dev:api` | Run one side only |
| `pnpm build` | Builds shared → API (`tsc`) and web (`vite build`, route-level code splitting) |
| `pnpm typecheck` | Strict TypeScript in shared, API and web |
| `pnpm lint` | ESLint 10 flat config across the workspace |
| `pnpm test` | Builds shared then runs all Vitest suites (**124 tests**: shared 21, API 59 against MongoDB/FFmpeg, web 44) |
| `pnpm test:e2e` | Playwright (**26 tests**, 390 × 844, 360 × 800 and desktop). Boots the API on port 3001 against `littlehello_e2e` in MongoDB plus Vite; requires MongoDB on `127.0.0.1:27017` (override with `E2E_MONGODB_URI`) and FFmpeg |
| `pnpm db:up` / `pnpm db:down` | Start/stop MongoDB 8 (with auth) via Docker Compose |
| `pnpm --filter @littlehello/api purge` | Delete expired gifts, replies and GridFS audio immediately |
| `pnpm format` | Prettier |

**Pinned for Node 20:** React Router **7.18.8** (v8 requires Node ≥ 22.22), Vitest **4.1.12** (v5 requires Node 22), TypeScript **5.9.3** (newest 6.x/7.x not yet supported by typescript-eslint 8.77). Vite 8.4.6, React 19.3.1, Fastify 5.12.10, Zod 4.6.7, Motion 15.0.3, `mongodb` 8.x and `lottie-react` **3.1.2** run on Node 20.19+.

---

## Deployment

Build images from the repository root (Docker daemon required):

```bash
docker build -f apps/api/Dockerfile -t littlehello-api .
docker build -f apps/web/Dockerfile --build-arg VITE_API_BASE_URL=https://api.example.com -t littlehello-web .
```

- **API image:** builds the workspace, installs FFmpeg (`apk add ffmpeg`) and runs `node apps/api/dist/server.js` as the non-root `node` user. Provide `MONGODB_URI` (Atlas/`mongodb+srv` with TLS recommended), a strong `APP_SECRET`, `WEB_ORIGIN`, `APP_PUBLIC_URL`, `EMAIL_PROVIDER=resend` + `RESEND_API_KEY`, and `NODE_ENV=production`. Expose port 3001 behind a TLS-terminating proxy; Socket.IO shares the same port/origin (allow WebSocket upgrade at the proxy).
- **Web image:** nginx serving the Vite build with SPA fallback and immutable caching for hashed assets.
- **Health checks:** use `GET /api/v1/health` for liveness and `GET /api/v1/ready` (MongoDB ping) for readiness. Every response carries `x-request-id`; logs are structured JSON in production.
- **MongoDB:** enable authentication and TLS, restrict network access, and back up the database (gifts, replies and the `audio` GridFS bucket). The Compose file is for local development only.

### CI

`.github/workflows/ci.yml` runs on pushes to `main` and pull requests with a MongoDB 8 service container:

1. Installs FFmpeg, then `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`.
2. Installs FFmpeg + Playwright Chromium (`PLAYWRIGHT_CHANNEL=chromium`), runs E2E, uploading `apps/web/test-results` on failure.

---

## The web experience

The whole web app is styled with **Tailwind CSS v4** (`@tailwindcss/vite`), themed in [`apps/web/src/styles/tokens.css`](apps/web/src/styles/tokens.css): white backgrounds, deep-orange accents (`#f25a1c` fill with black text, `#c2410c` text/icons), near-black text (`#0b0908`), `rounded-xl` (12 px) corners instead of pills, and the same fonts as motion.dev — **TASA Orbiter** for display/body and **Geist Mono** for labels/timers, self-hosted via `@fontsource-variable`.

Layout and density are tuned so each main screen **fits the viewport without scrolling**: compact top padding (10 px mobile / 16 px desktop), smaller fluid type, tighter card padding and gaps. Mobile keeps a centred app-like column (max 480 px), while tablet/desktop breakpoints break out to full-width split layouts with no user-agent sniffing.

- **Palette & mood themes:** the neutral shell stays white / orange / black. Picking a moment auto-advances to step 2, and its mood sets the recording page, preview and final gift page colours through scoped CSS variables (`lib/occasionMood.ts`). Occasion cards show face emojis (🥳 😍 🤗 😔 🤩 😊) and a matching tinted border. Unit tests enforce WCAG AA contrast for the shell and every mood palette.
- **No shadows:** every card, button, control and animation is flat — no `box-shadow`, elevation or drop-shadow filters anywhere.
- **Landing hero:** the supplied `letter envelope` Lottie plays exactly twice (segment `[24, 143]`, ≈4 s), then settles on the closed envelope; reduced motion shows that still envelope. The landing screen is lazy-loaded so the initial shell stays small (initial JS ≈ 466 kB / 151 kB gzip, with each screen in its own chunk).
- **Waveform:** 36 bars; recording uses a live `AnalyserNode` on the microphone stream; playback uses an `AnalyserNode` on the voice path. Still contour when idle, during the melody prelude, while paused, or with `prefers-reduced-motion`.
- **Audio mix (`GiftMixEngine` + server final mix):** for API gifts with a stored voice recording, the API renders a **server-side final mix** with FFmpeg (melody prelude, chosen voice/music volumes, sidechain ducking, MP3) and both recipient and management pages play that premixed track through `GiftMixEngine`'s analyser path (music disabled, no double prelude). While the clip is fetched after PIN entry, playback starts synchronously inside the tap with a placeholder voice and swaps in the real buffer when it arrives (iOS Safari unlock). Local preview, demo and mock flows — and any gift whose mix failed — still use the live Web Audio engine: decoded voice + synthesized placeholder or streamed external preview, 1.2 s prelude, ducking to ~38% whenever voice RMS crosses a threshold. Audio **never autoplays**.
- **Recorder (`useRecorder` + `Recorder`):** ready → asking for microphone → recording → recorded, plus denied and error. MediaRecorder chooses `audio/mp4` or WebM/Opus by capability, auto-stops at 60 s, supports "Record again", and accepts uploads ≤ 10 MB and ≤ 60 s after reading real metadata. Voice replies reuse the same component at 30 s with no upload.
- **Melody search & previews:** search across all 30 built-in placeholder tones and any song via Apple's public iTunes Search API (30-second previews, demo only). Every row has its own Play/Pause button; pressing play never changes the selection, and selecting a melody stops any preview. **No melody** removes the background melody and disables Music volume. External preview metadata is saved on the gift in MongoDB; the mix engine streams the preview through a looping HTML audio element with live volume/ducking and falls back to the synth if it fails. The melody card has a fixed height (230px mobile, 204px at 360px, 340px desktop).
- **Recording step layout:** **Balance the mix sits exactly 2px under the recorder**; once a recording exists the mixer gains a **Listen to your record** player with live Voice/Music sliders.
- **Dedication message emoji:** 12 emoji buttons append to the message. When the recipient view opens, trailing emojis pop large in a fixed full-viewport overlay, then return inline after the message in the card; reduced motion skips the overlay.
- **Preview:** embeds the exact `RecipientMoment` component (arrival → open → listen) inside a rounded-xl card frame. The preview is local and skips the PIN.
- **Plans:** **Replies are free and visible on both plans for now**; Free keeps the gift 30 days with branding, Full moment 1 year without branding. Selecting Full moment is still a preview — no payment is taken.
- **Share:** validates email, **publishes the gift + voice recording to `POST /api/v1/gifts`**, copies the link + PIN, offers WhatsApp (generic message, no names in the URL), shows the private management link, and says whether the confirmation email was sent (with the management link inside). The management page can email the links again.
- **Gift PIN:** generated server-side on publish; shown on the share card and management page. The recipient page verifies through `POST /api/v1/gifts/:id/open`; wrong PIN shows an inline error, repeated failures show the lockout message. A correct PIN starts audio and plays the **Gift Box Lottie**, then reveals the listen view; the sender preview skips the PIN. Demo PIN is `1234`.
- **Recipient:** arrival on the chosen mood background → PIN → gift-box Lottie reveal → listen view with gift card + reply area on desktop, "Reply with your voice", "Write a note instead", "React with emoji", quiet "Make one for someone". No upgrade/paywall wording.
- **ReplyPanel:** Voice / Note / Reaction tabs with keyboard arrow support and a 30-emoji reaction grid. Sending posts to `POST /api/v1/gifts/:id/replies` with the recipient's PIN (voice replies upload their audio), folds a note into a paper plane for 1 s and offers "Delete my reply" via the returned one-time delete token.
- **Management (`ManageGiftView`):** loads `GET /api/v1/manage/:token`; shows opened status/open count, plan, expiry, PIN, **Email me the link again**, replies (text, reactions, voice notes streamed with the management token), gift player, delete with confirmation. There is no upgrade paywall or upgrade sheet; Stripe will be wired later. The delete confirmation calls `DELETE /api/v1/manage/:token`, which removes the gift, replies and GridFS audio, after which the gift link shows a generic unavailable page.
- **Realtime management (Socket.IO):** the management page opens a Socket.IO connection authenticated with the private management token. It live-updates **Opened** status + open count as soon as a recipient enters the PIN, new notes/reactions/voice replies as they are sent, reply deletions, and gift deletion from another tab/window — no refresh needed. On connect/reconnect it re-syncs via REST to close any gap, shows a subtle live dot + screen-reader status, and never exposes other gifts' events (server joins each socket only to its gift's room). Recipients never join a room.
- **Accessibility:** semantic landmarks, real buttons and labels, 44 px minimum targets (E2E-verified), visible focus outlines, `aria-live` audio/recording/reply status, accessible validation errors, skip link, `prefers-reduced-motion`, no horizontal overflow at 360 px, WCAG AA contrast.
- **Lottie moments:** four supplied animations rendered with `lottie-react` and recoloured at runtime (`lib/lottie/recolor.ts`) to orange / deep orange / black / warm white. Letter envelope (landing), Confetti (ending after natural finish), Gift premium (Full moment card), Gift Box (share success + recipient PIN reveal, demand-loaded chunk).
- **Fonts:** self-hosted `@fontsource-variable/tasa-orbiter` and `@fontsource-variable/geist-mono`.

### What is real vs simulated in this drop

| Real (API + MongoDB) | Simulated / still local |
|---|---|
| Publishing a gift with names, dedication, melody choice, volumes and voice audio | External Apple previews are for evaluation only — production gifts need a licensed melodies contract |
| FFmpeg final mix: voice + placeholder/Apple-preview melody, 1.2 s prelude, volume levels, sidechain ducking, MP3 stored in GridFS and streamed with the audio token; playable in recipient and management pages (E2E-verified duration) | The live browser mixer remains for preview/demo/mock and as a graceful fallback when FFmpeg or a mix fails |
| Audio stored in GridFS, magic-byte checked and streamed only with a token / management token | Content is not decoded or malware-scanned beyond container magic bytes + FFmpeg decode attempt |
| Real-time management over Socket.IO (opens, replies, reactions, reply/gift deletion) with management-token-auth rooms | No push notifications/email alerts for opens/replies yet |
| Gift links, hashed + encrypted PINs with lockout, open counting, signed audio tokens, replies (text/reaction/voice), reply delete tokens, management data, resend email, full deletion, expiry purge | Payment/Stripe and paid reply gating; Full moment selection is a preview |
| Email delivery through Resend when configured (console provider otherwise) | No inbox verification/bounce handling |
| Cross-browser sharing: fresh browser contexts see the gift, audio, opens and replies | Real iPhone Safari / Android Chrome testing still pending |
| Draft flow, validation, copy/WhatsApp share URLs | Draft metadata survives reloads in `sessionStorage`; the selected audio blob does not |
| Placeholder tones synthesized in Web Audio | 30 placeholder melodies (5 per occasion), no licensed music |
| Any-song search + 30 s previews via Apple's iTunes Search API (demo) | No licensed catalogue connected; previews are for evaluation only |

The web data layer lives in `apps/web/src/lib/api.ts` as `createApiClient({ baseUrl, apiEnabled, fetchImpl })` plus a default singleton. `API_ENABLED` is true in dev/preview/production and false under Vitest (`import.meta.env.MODE === "test"`), so unit tests stay deterministic against the local mock store; `/gift/demo`, `/manage/demo` and the preview step always use local data. Domain types (`Gift`, `Reply`) live in `lib/models.ts`, and the mock store aliases them so tests and demo data share the same shape.

### Placeholder melodies and licensing

- **30 original placeholder tones**: 5 per occasion, generated from a documented semitone pattern table in [`packages/shared/src/melodies.ts`](packages/shared/src/melodies.ts). **No music was downloaded.**
- Real library tracks should only be added after written confirmation that users may pick tracks and share them inside gifts; never offer a melody as a separate download.
- Any-song search uses Apple's public iTunes Search API and 30-second preview URLs for evaluation only. For launch, connect a licensed catalogue (Jamendo, Epidemic Sound, Soundstripe, Musicbed, Artlist, or direct licensing). Avoid scraping YouTube/Spotify.

---

## Testing

### Run it

```bash
pnpm typecheck
pnpm lint
pnpm test          # 124 Vitest tests: shared 21, API 59, web 44
pnpm test:e2e      # 26 Playwright tests; needs MongoDB + FFmpeg on 127.0.0.1:27017 / PATH
```

The API integration tests use isolated temporary MongoDB databases (dropped afterwards), so local MongoDB must be running. Playwright boots the API against `mongodb://127.0.0.1:27017/littlehello_e2e` and Vite with `VITE_API_BASE_URL=http://127.0.0.1:3001`; set `E2E_MONGODB_URI` to point elsewhere. Playwright uses locally installed Google Chrome by default (`channel: "chrome"`); set `PLAYWRIGHT_CHANNEL=chromium` in CI.

### What the suites cover

- **API security unit tests:** PIN hash salt/pepper behaviour, PIN encryption round-trip/tamper, audio-token gift binding/expiry/tamper, magic-byte sniffing for WAV/WebM/M4A/Ogg/FLAC/MP3/AAC and rejection of text/PDF/empty input.
- **API integration tests (real MongoDB):** publish + confirmation email contents; raw documents contain no plaintext PIN or raw management token; public response stripping; unauthenticated audio rejected while token/management access works; wrong PIN, lockout after N attempts with `Retry-After`, lock shared with replies, reset on success, other gifts unaffected; text/reaction/voice replies with reply audio privacy; management data (decrypted PIN, no delete tokens); resend email; reply deletion idempotency; gift deletion cascade; invalid metadata, non-audio MIME and disguised fake-audio uploads; expiry purge (gifts, replies, GridFS audio, idempotent); email failure does not fail publish and resend returns 502; readiness endpoint; shared MongoDB rate limiting; CORS/Helmet/request id/404.
- **Env validation:** defaults, coercion, production requires `APP_SECRET`, `resend` requires `RESEND_API_KEY`, bounds for token TTL / lockout / purge interval / URLs.
- **Email providers:** Resend request shape + failure handling, console provider never logs the message body, templates contain gift link + PIN + management link.
- **FFmpeg final mix:** placeholder melody WAV synthesis (valid RIFF, audible peak, duration), melody URL allowlist (Apple https only, blocks lookalikes/localhost/http), real FFmpeg mix producing MP3 with prelude/ducking, voice-only "No melody" mix, external preview via injected fetch, non-Apple URL rejection, missing-binary failure, publish integration (`hasFinalMix`, token-gated `/mix`, GridFS cleanup on delete) and graceful raw-voice fallback when FFmpeg is unavailable.
- **Realtime Socket.IO:** handshake rejects invalid tokens, accepts the management token, streams open count increments, text/reaction/voice reply creation (without leaking delete tokens), reply deletion and gift deletion to the matching room, and never delivers another gift's events.
- **Web API client (mocked fetch):** multipart publish + response mapping, error surfacing, public gift load/404, PIN verification + token capture + lockout messages + server errors, token/management query strings on gift, mix and reply audio, management load/resend/delete, reply create/delete with PIN + audio, local mock fallback with zero network calls.
- **Web unit tests:** schema limits, plan rules, melody provenance, contrast of palette/moods, gift PIN/melody/message-emoji helpers, mock store, replies visible on Free, ReplyPanel consent/tabs/emoji reactions/send/delete, metadata/noindex, Lottie palette sync, landing page.
- **Playwright E2E:** landing + sample player; PIN wrong/right + gift-box reveal; melody search/per-row play/No melody/listen-to-record mixer; recording fake mic, denied mic, invalid upload; sender flow against the API (publish with final mix, email-backed share card, management not opened → recipient PIN → premixed audio streamed from API → reply → management opened + reply → delete → unavailable); **realtime management test** (open management page, recipient opens PIN + sends note/reaction + deletes reply in a separate context, management updates live with no reload); **cross-browser fresh-context test** (publish in one context, open/play/reply in a second fresh context, manage in a third, delete and confirm unavailable in a fourth); message emoji surprise; 360 px fit; reduced motion; confetti ending; Lottie moments.

### Verification performed for this drop

| Check | Result |
|---|---|
| `pnpm typecheck` | ✅ Pass |
| `pnpm lint` | ✅ Pass |
| `pnpm test` | ✅ 21 shared + 59 API + 44 web = **124 passed** (API includes real FFmpeg + Socket.IO tests) |
| `pnpm test:e2e` (Chrome, API + local MongoDB + FFmpeg) | ✅ **26 passed** (includes realtime management and premix playback) |
| `pnpm build` | ✅ shared, API, web; initial JS ≈ 466 kB (151 kB gzip), no chunk-size warning (ManagePage chunk ≈ 58 kB with socket.io-client, lazy) |
| FFmpeg final mix | ✅ FFmpeg 9.1 essentials installed locally; API renders MP3 with prelude + sidechain ducking; E2E asserts recipient timer shows the full premixed duration (`0:06` for the 5 s fixture) |
| API dist smoke | ✅ `/api/v1/health` 200, unknown gift 404 |
| Docker Compose config | ✅ `docker compose config --quiet` valid (Docker daemon unavailable here, so containers were not started; local MongoDB service used instead) |
| Visual review (earlier drop) | ✅ 390×844, 360×800 and 1280×800 fit with zero horizontal scroll and zero shadows; re-checked by the 360 px Playwright suite after the management email action was added |

---

## Security status

**Implemented now**

- Random UUID gift IDs; separate random management token (32 bytes, base64url) and per-reply delete token (24 bytes); only SHA-256 hashes stored in MongoDB.
- **PINs:** per-gift salted HMAC-SHA256 hash (peppered with `APP_SECRET`) + AES-256-GCM ciphertext for management display; never plaintext in MongoDB. Per-gift lockout after `PIN_MAX_ATTEMPTS` (default 5) for `PIN_LOCK_MINUTES` (default 15), applied to both `/open` and reply creation, with `Retry-After`.
- **Audio access:** gift and reply audio require either a short-lived HMAC audio token (issued by `/open`, default 2 h) bound to the gift ID, or the private management token. Missing/invalid → `401`.
- **Uploads:** size capped by `MAX_AUDIO_BYTES` via `@fastify/multipart`; MIME must be `audio/*`; magic-byte sniffing must confirm a known audio container (WAV, AIFF, FLAC, Ogg, WebM/Matroska, MP4/M4A, MP3, AAC); the sniffed type is what gets stored. The FFmpeg decode attempt is an additional validation layer for the mix.
- **Realtime:** Socket.IO handshake requires the private management token (hashed lookup); sockets join only their gift's room, so no cross-gift or recipient eavesdropping. Socket.IO CORS uses the same origin allowlist as REST.
- **External melodies:** only `https://` URLs on `*.apple.com` / `*.mzstatic.com` are fetched for the final mix, with redirects disabled, a 10 s timeout, an 8 MB cap and audio magic-byte verification.
- Public gift responses omit PIN material, `managementToken`, `senderEmail`; reply lists from management omit delete tokens.
- Shared **MongoDB rate-limit store** with TTL cleanup; Helmet; CORS restricted to `WEB_ORIGIN` (plus localhost/127.0.0.1 outside production); body limit 64 kB on JSON routes.
- Email goes through a provider abstraction; production uses Resend over HTTPS. Console mode logs metadata only, never message bodies or PINs.
- Expired gifts are hidden from reads and purged on a schedule (or via script), including GridFS blobs.
- Readiness endpoint pings MongoDB; request IDs are echoed and included in error logs; structured logging in production.
- Production config requires `APP_SECRET`; Docker Compose enables MongoDB auth; deployment guide recommends TLS (`mongodb+srv`) and network restriction.
- Gift/management pages add `noindex, nofollow`; titles/Open Graph never contain names or messages; share URLs contain only the random gift ID.
- Replies are free and visible on every plan for now; when Stripe payment gating is added, reply content must be withheld server-side on unpaid plans.

**Still to do before a public launch**

- **Payment/Stripe:** checkout, verified idempotent webhooks, atomic upgrade/unlock and paid reply gating (needs provider credentials and a product decision on pricing/gating). Deferred by request.
- **Real-device gate:** manual/device-farm verification on iPhone Safari and Android Chrome (only Chrome desktop + emulation-style viewports were testable here).
- Optional hardening: PIN pepper rotation strategy, email verification/bounce handling, notify-sender emails/push for opens and replies, per-route rate limits, CSP tuning, prompt-injection/content moderation for user text, and an independent security review before handling sensitive user data at scale.

---

## Known limitations

- Audio, gifts and replies live in MongoDB and are shared across browsers/devices. The built-in demo gift (`/gift/demo`, `/manage/demo`) and the sender preview step remain local and never write to the database.
- Draft metadata survives reloads in `sessionStorage`; the selected audio blob does not (re-record or upload after a reload).
- After publishing, the share screen shows the link, PIN and management link, and the API emails them to the sender when email delivery is configured. With the default `console` provider the email is only logged, not delivered.
- Full moment selection is a preview; there is no payment UI or webhook yet. Replies are free for now.
- A reply can be deleted immediately after sending; after closing the panel there is no "my replies" list yet.
- Any-song melody search uses Apple's public iTunes Search API and its 30-second preview URLs for evaluation only. The server-side final mix fetches those previews from Apple's CDN; if the fetch fails or the host is not allowed, publishing still succeeds and the browser plays the live mix instead.
- Final mixes are rendered synchronously during publish (typically well under a second for a short note) and stored as 128 kbps MP3; if FFmpeg is missing or fails, `hasFinalMix` is false and the browser falls back to live Web Audio mixing. The management page's own player also uses the premix when available.
- Real-time updates require a WebSocket connection to the API origin (Socket.IO shares port 3001). If the socket is down, management shows the reconnecting dot and falls back to refresh/REST re-sync on reconnect.
- Recording mic flow and audio playback were verified in Chrome only; iPhone Safari and Android Chrome are part of the next test gate.
- Changing `APP_SECRET` invalidates existing PIN hashes, encrypted PINs and audio tokens (gifts would need re-issuing).
- The health endpoint (`/api/v1/health`) is intentionally independent of MongoDB; use `/api/v1/ready` for a database-aware probe.

---

## Suggested review path

1. Start MongoDB (`pnpm db:up` with Docker, or use your local service and set `MONGODB_URI=mongodb://127.0.0.1:27017/littlehello` in `.env`), copy `.env.example` to `.env`, then `pnpm install && pnpm dev` → open `http://localhost:5173` at 390 × 844.
2. Tap **Hear a sample**, then walk **Make a little moment** with an uploaded voice note (or record from a phone/mic).
3. On the Record step, try searching a song, press its Play button, then select it; continue to Preview and open the embedded envelope to hear music ducking under the voice.
4. Publish a Free gift: the success card shows the link and 4-digit PIN, and the API has already rendered the final mix. Open the management link in one window and the gift link in a **different browser/private window**: enter the PIN there and watch **Opened** flip live on the management page; send a note or reaction and see it appear live; delete the reply and watch it disappear live. `/gift/demo` uses PIN `1234`.
5. Try a wrong PIN five times on a real gift to see the lockout message.
6. Open `/manage/demo` (Free) and `/manage/demo?plan=full` (Full moment badge).
7. Review `apps/api/src/routes/gifts.ts`, `apps/api/src/realtime.ts`, `apps/api/src/lib/mixService.ts`, `apps/api/src/lib/security.ts`, `apps/api/src/db/mongo.ts`, `.github/workflows/ci.yml`, the Dockerfiles and the security notes above.

## Next phase

The remaining planned product work is Phase 5: the payment provider, verified idempotent webhooks, upgrade/unlock and paid reply gating (deferred by request), plus the manual real-device test gate on iPhone Safari and Android Chrome.
