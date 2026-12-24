# LittleHello

> A voice gift, made personal. Record a message, add a melody, and send it as a private link.

**Current state:** the React web app is connected end-to-end to the Fastify API and **MongoDB**. A gift published in one browser — with its voice recording, PIN and melody choice — can be opened, verified, played, replied to and managed from any other browser or device that has the link and PIN. Audio is stored in MongoDB **GridFS** (`audio` bucket) and streamed only with a short-lived token issued after the PIN check (or the sender's management token).

Security hardening, email recovery, expiry cleanup, CI, Docker builds and frontend tests are in place. **Payment/Stripe and the server-side FFmpeg final mix are the remaining planned features**; replies are free and visible on every gift for now.

| Phase | Scope | Status |
|---|---|---|
| 1 | Monorepo, Fastify base, design tokens | ✅ Done |
| — | UI brief: all screens, components, motion, PIN-gated recipient flow, free replies | ✅ Done |
| 2 | API + MongoDB persistence: publish gift + audio upload, gift links, PIN open counting, replies, management, delete | ✅ Done |
| 3 | Hardening: hashed/encrypted PINs + lockout, signed audio tokens, magic-byte checks, shared rate limits, email delivery/recovery, expiry purge, readiness + request IDs, CI, Docker | ✅ Done |
| 4 | FFmpeg final mix file with sidechain ducking, real iPhone/Android test gate | ⏭ Next |
| 5 | Upgrade with `PaymentProvider`, verified idempotent webhooks, paid reply gating | Planned |
| 6 | Reporting, privacy page, analytics, landing pages | Planned |

---

## Quick start

Requirements: **Node.js ≥ 20.19** (built and tested on 20.20.2), **pnpm 12.5.1**, and **MongoDB** — either Docker (`pnpm db:up`, which enables auth and matches `.env.example`) or a locally installed MongoDB service on `127.0.0.1:27017`.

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
│  │  │  ├─ lib/security.ts             PIN hash/encrypt/verify, audio tokens, opaque tokens, UUIDs
│  │  │  ├─ lib/audioSniff.ts           magic-byte audio container checks
│  │  │  ├─ lib/email.ts                console / Resend / disabled email providers
│  │  │  ├─ lib/emailTemplates.ts       gift link + PIN + management link emails
│  │  │  ├─ lib/rateLimitStore.ts       shared MongoDB rate-limit store
│  │  │  ├─ routes/health.ts            GET /api/v1/health + GET /api/v1/ready
│  │  │  ├─ routes/gifts.ts             gifts, PIN open, token-gated audio, replies, management, email
│  │  │  ├─ scripts/purge.ts            one-off purge script (`pnpm --filter @littlehello/api purge`)
│  │  │  ├─ app.ts                      buildApp(): helmet, CORS, rate limit, multipart, request id
│  │  │  └─ server.ts                   entry point
│  │  ├─ test/                          app, env, MongoDB gift-flow, security and email tests (44)
│  │  └─ package.json · tsconfig*.json · vitest.config.ts
│  └─ web/                              React 19 + Vite 8 + React Router 7 + lottie-react 3
│     ├─ Dockerfile · nginx.conf        static production image with SPA fallback
│     ├─ e2e/                           Playwright: landing, recording, Lottie, 360px, reduced motion,
│     │                                 full sender flow and cross-browser shared-link test (25)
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
│     │  │  ├─ useAudioBlob.ts          generic audio blob loader (gift voice / voice replies)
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
| **`gifts`** | `_id` (UUID string), `occasion`, `plan`, `recipientName`, `senderName`, `dedication`, `senderEmail`, `melodySlug`, `melodyExternal`, `musicVolume`, `voiceVolume`, `pinHash` (peppered HMAC-SHA256), `pinSalt`, `pinEncrypted` (AES-256-GCM), `pinFailedAttempts`, `pinLockedUntil`, `managementTokenHash`, `createdAt`, `publishedAt`, `expiresAt`, `firstOpenedAt`, `lastOpenedAt`, `openCount`, `upgradedAt`, `voiceDurationMs`, `hasStoredVoice`, `audio` (`{ fileId, mimeType, bytes }` or `null`). Indexes: unique `managementTokenHash`, `expiresAt`. |
| **`replies`** | `_id` (UUID string), `giftId`, `kind` (`VOICE` / `TEXT` / `REACTION`), `createdAt`, optional `text` / `emoji` / `audioDurationMs`, `deleteTokenHash`, `audio` (`{ fileId, mimeType, bytes }` or `null`). Index: `(giftId, createdAt)`. |
| **`audio.files` / `audio.chunks`** | GridFS bucket named `audio` holding the raw voice recording (gift or reply) with `metadata.mimeType` and ownership metadata. |
| **`rate_limits`** | `_id` (rate-limit key), `current`, `expiresAt` (TTL index, `expireAfterSeconds: 0`). Shared across API instances. |

### API routes

| Method & path | Purpose |
|---|---|
| `GET /api/v1/health` | Liveness JSON (does not touch MongoDB) |
| `GET /api/v1/ready` | Readiness probe: pings MongoDB, returns 200 `{status:"ready"}` or 503 |
| `POST /api/v1/gifts` | Multipart publish: `metadata` JSON + optional `audio` file. Returns the public gift plus `pin`, `managementToken`, `senderEmail`, `emailSent` (only at creation). Sends the confirmation email. |
| `GET /api/v1/gifts/:id` | Public gift for the recipient; omits PIN material, `managementToken`, `senderEmail`. 404 when missing or expired. |
| `GET /api/v1/gifts/:id/audio?token=…` or `?manage=…` | Streams the voice recording from GridFS. Requires a valid audio token from `POST /open` or the management token; otherwise `401`. |
| `POST /api/v1/gifts/:id/open` | `{ pin }` — verifies the peppered PIN hash (lockout after `PIN_MAX_ATTEMPTS`), atomically sets `firstOpenedAt`/`lastOpenedAt`/increments `openCount`, and returns `{ ok, openCount, audioToken, audioTokenExpiresAt }`. Wrong PIN → `401`; locked → `429` with `Retry-After`. |
| `POST /api/v1/gifts/:id/replies` | Multipart reply: `pin`, `kind`, `text` / `emoji` / `audioDurationMs`, optional `audio`. Requires the PIN and respects lockout. Returns the reply plus its one-time `deleteToken`. |
| `POST /api/v1/replies/:id/delete` | `{ deleteToken }` — deletes the reply and its GridFS audio. |
| `GET /api/v1/replies/:id/audio?manage=…` or `?token=…` | Streams a voice reply from GridFS. Requires the gift's management token or a valid audio token; otherwise `401`. |
| `GET /api/v1/manage/:token` | Management data: gift (including decrypted `pin` and `senderEmail`) + replies, sorted oldest first. |
| `POST /api/v1/manage/:token/email` | Emails the gift link, PIN and private management link to `senderEmail` again. `502` if the provider fails. |
| `DELETE /api/v1/manage/:token` | Deletes the gift, every reply and all associated GridFS audio. |

**Design decisions worth reviewing**

- Gift IDs are random **UUID v4** values; management and reply-deletion tokens are separate random secrets stored only as **SHA-256 hashes**.
- PINs are never stored in plaintext. A per-gift salted HMAC-SHA256 (keyed from `APP_SECRET`) verifies entries; an AES-256-GCM ciphertext (also keyed from `APP_SECRET`) lets the sender re-read the PIN on their private management link. Changing `APP_SECRET` invalidates existing PINs and audio tokens.
- PIN verification and open counting happen in `POST /api/v1/gifts/:id/open`, so loading the gift page or a link preview never counts as an open. Five wrong attempts (configurable) lock that gift's PIN for 15 minutes; other gifts are unaffected.
- Audio never streams from a public URL: the recipient page starts playback from the tap with a placeholder voice, fetches the recording with the short-lived audio token returned by `/open`, and swaps the real voice into the running mix engine; the management page uses its private management token.
- Email delivery goes through an `EmailProvider` (`console` default, `resend` HTTP provider, or `disabled`); a failed confirmation email never fails publishing (`emailSent: false`) and the management page can resend the links.
- Expired gifts are hidden from reads immediately and physically removed (gift, replies, GridFS audio) by the purge job every `PURGE_INTERVAL_MINUTES` (or `pnpm --filter @littlehello/api purge`).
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
| `pnpm test` | Builds shared then runs all Vitest suites (**109 tests**: shared 21, API 44 against MongoDB, web 44) |
| `pnpm test:e2e` | Playwright (**25 tests**, 390 × 844, 360 × 800 and desktop). Boots the API on port 3001 against `littlehello_e2e` in MongoDB plus Vite; requires MongoDB on `127.0.0.1:27017` (override with `E2E_MONGODB_URI`) |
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

- **API image:** builds the workspace and runs `node apps/api/dist/server.js` as the non-root `node` user. Provide `MONGODB_URI` (Atlas/`mongodb+srv` with TLS recommended), a strong `APP_SECRET`, `WEB_ORIGIN`, `APP_PUBLIC_URL`, `EMAIL_PROVIDER=resend` + `RESEND_API_KEY`, and `NODE_ENV=production`. Expose port 3001 behind a TLS-terminating proxy.
- **Web image:** nginx serving the Vite build with SPA fallback and immutable caching for hashed assets.
- **Health checks:** use `GET /api/v1/health` for liveness and `GET /api/v1/ready` (MongoDB ping) for readiness. Every response carries `x-request-id`; logs are structured JSON in production.
- **MongoDB:** enable authentication and TLS, restrict network access, and back up the database (gifts, replies and the `audio` GridFS bucket). The Compose file is for local development only.

### CI

`.github/workflows/ci.yml` runs on pushes to `main` and pull requests with a MongoDB 8 service container:

1. `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`.
2. Playwright E2E with Chromium (`PLAYWRIGHT_CHANNEL=chromium`), uploading `apps/web/test-results` on failure.

---

## The web experience

The whole web app is styled with **Tailwind CSS v4** (`@tailwindcss/vite`), themed in [`apps/web/src/styles/tokens.css`](apps/web/src/styles/tokens.css): white backgrounds, deep-orange accents (`#f25a1c` fill with black text, `#c2410c` text/icons), near-black text (`#0b0908`), `rounded-xl` (12 px) corners instead of pills, and the same fonts as motion.dev — **TASA Orbiter** for display/body and **Geist Mono** for labels/timers, self-hosted via `@fontsource-variable`.

Layout and density are tuned so each main screen **fits the viewport without scrolling**: compact top padding (10 px mobile / 16 px desktop), smaller fluid type, tighter card padding and gaps. Mobile keeps a centred app-like column (max 480 px), while tablet/desktop breakpoints break out to full-width split layouts with no user-agent sniffing.

- **Palette & mood themes:** the neutral shell stays white / orange / black. Picking a moment auto-advances to step 2, and its mood sets the recording page, preview and final gift page colours through scoped CSS variables (`lib/occasionMood.ts`). Occasion cards show face emojis (🥳 😍 🤗 😔 🤩 😊) and a matching tinted border. Unit tests enforce WCAG AA contrast for the shell and every mood palette.
- **No shadows:** every card, button, control and animation is flat — no `box-shadow`, elevation or drop-shadow filters anywhere.
- **Landing hero:** the supplied `letter envelope` Lottie plays exactly twice (segment `[24, 143]`, ≈4 s), then settles on the closed envelope; reduced motion shows that still envelope. The landing screen is lazy-loaded so the initial shell stays small (initial JS ≈ 466 kB / 151 kB gzip, with each screen in its own chunk).
- **Waveform:** 36 bars; recording uses a live `AnalyserNode` on the microphone stream; playback uses an `AnalyserNode` on the voice path. Still contour when idle, during the melody prelude, while paused, or with `prefers-reduced-motion`.
- **Audio mix (`GiftMixEngine`):** Web Audio only. The voice (decoded from the blob fetched with the audio token, or a synthetic placeholder murmur while it loads / when none exists) and a synthesized arpeggio play together. On the first play, the melody leads for 1.2 s while the envelope opens, then the voice joins; the engine supports a **live voice swap** so playback starts synchronously inside the PIN tap (iOS Safari unlock) and upgrades to the real recording as soon as it arrives. Music ducks to ~38% whenever voice RMS crosses a threshold. Audio **never autoplays**.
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
- **Management (`ManageGiftView`):** loads `GET /api/v1/manage/:token`; shows opened status/open count, plan, expiry, PIN, **Email me the link again**, replies (text, reactions, voice notes streamed with the management token), gift player, and delete with confirmation. Deleting calls `DELETE /api/v1/manage/:token`, removing the gift, replies and GridFS audio.
- **Accessibility:** semantic landmarks, real buttons and labels, 44 px minimum targets (E2E-verified), visible focus outlines, `aria-live` audio/recording/reply status, accessible validation errors, skip link, `prefers-reduced-motion`, no horizontal overflow at 360 px, WCAG AA contrast.
- **Lottie moments:** four supplied animations rendered with `lottie-react` and recoloured at runtime (`lib/lottie/recolor.ts`) to orange / deep orange / black / warm white. Letter envelope (landing), Confetti (ending after natural finish), Gift premium (Full moment card), Gift Box (share success + recipient PIN reveal, demand-loaded chunk).
- **Fonts:** self-hosted `@fontsource-variable/tasa-orbiter` and `@fontsource-variable/geist-mono`.

### What is real vs simulated in this drop

| Real (API + MongoDB) | Simulated / still local |
|---|---|
| Publishing a gift with names, dedication, melody choice, volumes and voice audio | Final FFmpeg mix file with sidechain ducking is not generated — the browser mixes voice and melody live |
| Audio stored in GridFS, magic-byte checked and streamed only with a token / management token | Content is not decoded or malware-scanned; magic bytes only confirm the container type |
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
pnpm test          # 109 Vitest tests: shared 21, API 44, web 44
pnpm test:e2e      # 25 Playwright tests; needs MongoDB on 127.0.0.1:27017
```

The API integration tests use isolated temporary MongoDB databases (dropped afterwards), so local MongoDB must be running. Playwright boots the API against `mongodb://127.0.0.1:27017/littlehello_e2e` and Vite with `VITE_API_BASE_URL=http://127.0.0.1:3001`; set `E2E_MONGODB_URI` to point elsewhere. Playwright uses locally installed Google Chrome by default (`channel: "chrome"`); set `PLAYWRIGHT_CHANNEL=chromium` in CI.

### What the suites cover

- **API security unit tests:** PIN hash salt/pepper behaviour, PIN encryption round-trip/tamper, audio-token gift binding/expiry/tamper, magic-byte sniffing for WAV/WebM/M4A/Ogg/FLAC/MP3/AAC and rejection of text/PDF/empty input.
- **API integration tests (real MongoDB):** publish + confirmation email contents; raw documents contain no plaintext PIN or raw management token; public response stripping; unauthenticated audio rejected while token/management access works; wrong PIN, lockout after N attempts with `Retry-After`, lock shared with replies, reset on success, other gifts unaffected; text/reaction/voice replies with reply audio privacy; management data (decrypted PIN, no delete tokens); resend email; reply deletion idempotency; gift deletion cascade; invalid metadata, non-audio MIME and disguised fake-audio uploads; expiry purge (gifts, replies, GridFS audio, idempotent); email failure does not fail publish and resend returns 502; readiness endpoint; shared MongoDB rate limiting; CORS/Helmet/request id/404.
- **Env validation:** defaults, coercion, production requires `APP_SECRET`, `resend` requires `RESEND_API_KEY`, bounds for token TTL / lockout / purge interval / URLs.
- **Email providers:** Resend request shape + failure handling, console provider never logs the message body, templates contain gift link + PIN + management link.
- **Web API client (mocked fetch):** multipart publish + response mapping, error surfacing, public gift load/404, PIN verification + token capture + lockout messages + server errors, token/management query strings on gift and reply audio, management load/resend/delete, reply create/delete with PIN + audio, local mock fallback with zero network calls.
- **Web unit tests:** schema limits, plan rules, melody provenance, contrast of palette/moods, gift PIN/melody/message-emoji helpers, mock store, replies visible on Free, ReplyPanel consent/tabs/emoji reactions/send/delete, metadata/noindex, Lottie palette sync, landing page.
- **Playwright E2E:** landing + sample player; PIN wrong/right + gift-box reveal; melody search/per-row play/No melody/listen-to-record mixer; recording fake mic, denied mic, invalid upload; sender flow against the API (publish, email-backed share card, management not opened → recipient PIN → audio streamed from API → reply → management opened + reply → delete → unavailable); **cross-browser fresh-context test** (publish in one context, open/play/reply in a second fresh context, manage in a third, delete and confirm unavailable in a fourth); message emoji surprise; 360 px fit; reduced motion; confetti ending; Lottie moments.

### Verification performed for this drop

| Check | Result |
|---|---|
| `pnpm typecheck` | ✅ Pass |
| `pnpm lint` | ✅ Pass |
| `pnpm test` | ✅ 21 shared + 44 API + 44 web = **109 passed** |
| `pnpm test:e2e` (Chrome, API + local MongoDB) | ✅ **25 passed** |
| `pnpm build` | ✅ shared, API, web; initial JS ≈ 466 kB (151 kB gzip), no chunk-size warning |
| API dist smoke | ✅ `/api/v1/health` 200, unknown gift 404 |
| Docker Compose config | ✅ `docker compose config --quiet` valid (Docker daemon unavailable here, so containers were not started; local MongoDB service used instead) |
| Visual review (earlier drop) | ✅ 390×844, 360×800 and 1280×800 fit with zero horizontal scroll and zero shadows; re-checked by the 360 px Playwright suite after the management email action was added |

---

## Security status

**Implemented now**

- Random UUID gift IDs; separate random management token (32 bytes, base64url) and per-reply delete token (24 bytes); only SHA-256 hashes stored in MongoDB.
- **PINs:** per-gift salted HMAC-SHA256 hash (peppered with `APP_SECRET`) + AES-256-GCM ciphertext for management display; never plaintext in MongoDB. Per-gift lockout after `PIN_MAX_ATTEMPTS` (default 5) for `PIN_LOCK_MINUTES` (default 15), applied to both `/open` and reply creation, with `Retry-After`.
- **Audio access:** gift and reply audio require either a short-lived HMAC audio token (issued by `/open`, default 2 h) bound to the gift ID, or the private management token. Missing/invalid → `401`.
- **Uploads:** size capped by `MAX_AUDIO_BYTES` via `@fastify/multipart`; MIME must be `audio/*`; magic-byte sniffing must confirm a known audio container (WAV, AIFF, FLAC, Ogg, WebM/Matroska, MP4/M4A, MP3, AAC); the sniffed type is what gets stored.
- Public gift responses omit PIN material, `managementToken`, `senderEmail`; reply lists from management omit delete tokens.
- Shared **MongoDB rate-limit store** with TTL cleanup; Helmet; CORS restricted to `WEB_ORIGIN` (plus localhost/127.0.0.1 outside production); body limit 64 kB on JSON routes.
- Email goes through a provider abstraction; production uses Resend over HTTPS. Console mode logs metadata only, never message bodies or PINs.
- Expired gifts are hidden from reads and purged on a schedule (or via script), including GridFS blobs.
- Readiness endpoint pings MongoDB; request IDs are echoed and included in error logs; structured logging in production.
- Production config requires `APP_SECRET`; Docker Compose enables MongoDB auth; deployment guide recommends TLS (`mongodb+srv`) and network restriction.
- Gift/management pages add `noindex, nofollow`; titles/Open Graph never contain names or messages; share URLs contain only the random gift ID.
- Replies are free and visible on every plan for now; when Stripe payment gating is added, reply content must be withheld server-side on unpaid plans.

**Still to do before a public launch**

- **Payment/Stripe:** checkout, verified idempotent webhooks, atomic upgrade/unlock and paid reply gating (needs provider credentials and a product decision on pricing/gating).
- **Server-side FFmpeg final mix** with music volume/ducking (needs licensed audio files and an FFmpeg runtime; not available in this environment).
- **Real-device gate:** manual/device-farm verification on iPhone Safari and Android Chrome (only Chrome desktop + emulation-style viewports were testable here).
- Optional hardening: PIN pepper rotation strategy, email verification/bounce handling, per-route rate limits, CSP tuning, and independent security review before handling sensitive user data at scale.

---

## Known limitations

- Audio, gifts and replies live in MongoDB and are shared across browsers/devices. The built-in demo gift (`/gift/demo`, `/manage/demo`) and the sender preview step remain local and never write to the database.
- Draft metadata survives reloads in `sessionStorage`; the selected audio blob does not (re-record or upload after a reload).
- After publishing, the share screen shows the link, PIN and management link, and the API emails them to the sender when email delivery is configured. With the default `console` provider the email is only logged, not delivered.
- Full moment selection is a preview; there is no payment UI or webhook yet. Replies are free for now.
- A reply can be deleted immediately after sending; after closing the panel there is no "my replies" list yet.
- Any-song melody search uses Apple's public iTunes Search API and its 30-second preview URLs for evaluation only.
- Recording mic flow and audio playback were verified in Chrome only; iPhone Safari and Android Chrome are part of the next test gate.
- Changing `APP_SECRET` invalidates existing PIN hashes, encrypted PINs and audio tokens (gifts would need re-issuing).
- The health endpoint (`/api/v1/health`) is intentionally independent of MongoDB; use `/api/v1/ready` for a database-aware probe.

---

## Suggested review path

1. Start MongoDB (`pnpm db:up` with Docker, or use your local service and set `MONGODB_URI=mongodb://127.0.0.1:27017/littlehello` in `.env`), copy `.env.example` to `.env`, then `pnpm install && pnpm dev` → open `http://localhost:5173` at 390 × 844.
2. Tap **Hear a sample**, then walk **Make a little moment** with an uploaded voice note (or record from a phone/mic).
3. On the Record step, try searching a song, press its Play button, then select it; continue to Preview and open the embedded envelope to hear music ducking under the voice.
4. Publish a Free gift: the success card shows the link and 4-digit PIN. Copy the link + PIN and the management link, then open the gift in a **different browser or private window**, enter the PIN to see the gift-box reveal and hear the voice streamed from the API, then send a note or reaction. Open the management link in a third window to see **Opened**, the reply, the PIN, the **Email me the link again** action and delete. `/gift/demo` uses PIN `1234`.
5. Try a wrong PIN five times on a real gift to see the lockout message.
6. Open `/manage/demo` (Free) and `/manage/demo?plan=full` (Full moment badge).
7. Review `apps/api/src/routes/gifts.ts`, `apps/api/src/lib/security.ts`, `apps/api/src/db/mongo.ts`, `.github/workflows/ci.yml`, the Dockerfiles and the security notes above.

## Next phase

Phase 4 adds the server-side final mix (FFmpeg with music volume and sidechain ducking stored in GridFS), upload content checks beyond magic bytes, and the real-device test gate on iPhone Safari and Android Chrome. Phase 5 adds the payment provider, verified idempotent webhooks and paid reply gating.
