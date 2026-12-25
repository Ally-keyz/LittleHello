# LittleHello

> A voice gift, made personal. Record a message, add a melody, and send it as a private link.

**Current state:** the React web app is connected end-to-end to the Fastify API and **MongoDB**. A gift published in one browser — with its voice recording, melody choice and an optional 4-digit gift PIN — can be opened, replied to and managed from any other browser or device that has the link (and PIN when the sender requires one). Audio is stored in MongoDB **GridFS** (`audio` bucket) and streamed only with a short-lived token issued by `POST /open` (or the sender's management token).

Security hardening, email recovery, expiry cleanup, **Socket.IO realtime management updates** (opens, replies, reactions and deletions without refreshing), the **FFmpeg server-side final mix** (voice + melody with prelude and sidechain ducking), **optional photo memories** (up to 6 Cloudinary-hosted photos as clear borderless tags hanging off the bottom edge of the voice note, fading in one by one 2 seconds after the message opens; everything including “Make one for someone” fits one screen on mobile and desktop with no scrolling), an **optional gift PIN** (on by default; the sender can switch it off on the Plan step so the link opens without one), **branded HTML emails** (site palette, `LittleHello.` wordmark, CTA button, PIN card or “No PIN needed” card and private management link) delivered through **Gmail SMTP** (`nodemailer`) or Resend, CI, Docker builds and frontend tests are in place. **Payment/Stripe is the remaining planned feature** (deferred by request); replies are free and visible on every gift for now.

| Phase | Scope | Status |
|---|---|---|
| 1 | Monorepo, Fastify base, design tokens | ✅ Done |
| — | UI brief: all screens, components, motion, optional-PIN recipient flow, free replies | ✅ Done |
| 2 | API + MongoDB persistence: publish gift + audio upload, gift links, PIN open counting, replies, management, delete | ✅ Done |
| 3 | Hardening: hashed/encrypted PINs + lockout, signed audio tokens, magic-byte checks, shared rate limits, email delivery/recovery, expiry purge, readiness + request IDs, CI, Docker | ✅ Done |
| 4 | FFmpeg final mix (prelude + sidechain ducking) stored in GridFS, Socket.IO realtime management updates | ✅ Done |
| — | Optional photo memories (Cloudinary uploads, borderless photo tags hanging off the voice note, staggered fade-in 2 s after the message opens, zero-scroll mobile/desktop layout) | ✅ Done |
| — | Optional 4-digit gift PIN (default on; sender toggle on Plan) + branded HTML emails via Gmail SMTP / Resend | ✅ Done |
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
>
> **Production uses MongoDB Atlas, not a local MongoDB/Compass instance.** Copy
> `.env.production.example` to `.env.production` (gitignored) or set the variables on
> your host; `NODE_ENV=production` loads `.env.production`, `MONGODB_URI` is required
> and must be a remote Atlas URI (localhost/127.0.0.1 are rejected). See
> [Deployment → MongoDB Atlas](#deployment).

No migrations or seed step are needed: collections, indexes, the rate-limit TTL index and the GridFS bucket are created lazily on first use.

Immediately after that, copy the three Cloudinary values from `C:\Users\user\Documents\projects\wizzo\server\.env` into the root `.env` as `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` and `CLOUDINARY_API_SECRET`, and set `IMAGE_PROVIDER=cloudinary` (or leave `auto`: it uses Cloudinary when all three are present and otherwise stores photos in GridFS). Never commit `.env`.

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
├─ .github/workflows/keep-alive.yml     Scheduled ping every 5 min to keep the Render free API awake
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
│  │  │  ├─ lib/imageStore.ts            Cloudinary signed uploads / GridFS fallback / delete
│  │  │  ├─ lib/imageSniff.ts            JPEG/PNG/WebP/GIF/AVIF magic-byte validation
│  │  │  ├─ lib/email.ts                console / Resend / SMTP (nodemailer) / disabled providers, branded HTML
│  │  │  ├─ lib/emailTemplates.ts       branded HTML + text emails: gift link, PIN or no-PIN card, management link
│  │  │  ├─ lib/rateLimitStore.ts       shared MongoDB rate-limit store
│  │  │  ├─ routes/health.ts            GET /api/v1/health + GET /api/v1/ready
│  │  │  ├─ routes/gifts.ts             gifts, PIN open, token-gated audio, replies, management, email
│  │  │  ├─ scripts/purge.ts            one-off purge script (`pnpm --filter @littlehello/api purge`)
│  │  │  ├─ app.ts                      buildApp(): helmet, CORS, rate limit, multipart, request id
│  │  │  └─ server.ts                   entry point
│  │  ├─ test/                          app, env, mongo URI helpers, MongoDB gift-flow (incl. no-PIN), realtime, security, email/SMTP, mix, image tests (99)
│  │  └─ package.json · tsconfig*.json · vitest.config.ts
│  └─ web/                              React 19 + Vite 8 + React Router 7 + lottie-react 3
│     ├─ Dockerfile · nginx.conf        static production image with SPA fallback
│     ├─ e2e/                           Playwright: landing, recording, Lottie, 360px, reduced motion,
│     │                                 full sender flow, optional-PIN flow, no-dummy-voice check, realtime management, photo memories and shared-link test (30)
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
│     │  │  ├─ audio/                   Web Audio synth, mix engine (real recording only), analyser, sample-voice loader
│     │  │  ├─ lottie/recolor.ts        one orange / black / white palette + runtime recolouring
│     │  │  ├─ mock/                    local mock store used by unit tests, the preview step and demo routes
│     │  │  └─ config.ts · cx.ts · format.ts · useRecorder.ts · giftPin.ts · melodyCatalog.ts · occasionMood.ts
│     │  ├─ components/ImageAttach/     multi-photo picker (up to 6, previews, remove, validation)
│     │  ├─ components/RecipientMoment/  arrival/listen flow, ListenContent, MemoryTags (borderless photo tags hanging off the voice note)
│     │  ├─ screens/                    LandingPage (lazy), OccasionPage, DedicationPage, RecordPage, PreviewPage,
│     │  │                              PlanPage, SharePage, GiftPage, ManagePage, NotFoundPage
│     │  ├─ state/                      GiftDraft context + session persistence (incl. optional `requirePin` choice)
│     │  ├─ styles/tokens.css           Tailwind CSS v4 entry: theme tokens + base layer (single light palette)
│     │  ├─ test/                       setup, renderApp, WCAG contrast guard, lottie-react jsdom stand-in
│     │  └─ App.tsx · main.tsx · vite-env.d.ts
│     └─ index.html · package.json · vite/vitest/playwright/tsconfig
├─ packages/shared/                     @littlehello/shared (Zod schemas, limits, plans, melodies, reactions) — 21 tests
├─ .dockerignore · .env.example · .env.production.example · .gitignore · .node-version
├─ render.yaml                           Render Blueprint: API web service + static web site (Atlas/Cloudinary) 
├─ docker-compose.yml                   MongoDB 8 with auth + healthcheck (optional; local MongoDB also works)
├─ eslint.config.js · tsconfig.base.json · pnpm-workspace.yaml
└─ package.json · README.md
```

---

## Data model (MongoDB)

Database name comes from the path in `MONGODB_URI` (default `littlehello`). Collections, indexes and the GridFS bucket are created lazily.

| Collection | Purpose and key fields |
|---|---|
| **`gifts`** | `_id` (UUID string), `occasion`, `plan`, `recipientName`, `senderName`, `dedication`, `senderEmail`, `melodySlug`, `melodyExternal`, `musicVolume`, `voiceVolume`, `pinRequired` (boolean; `false` when the sender turned the PIN off), `pinHash` (peppered HMAC-SHA256), `pinSalt`, `pinEncrypted` (AES-256-GCM) — all three PIN fields are `null` when `pinRequired` is `false` — `pinFailedAttempts`, `pinLockedUntil`, `managementTokenHash`, `createdAt`, `publishedAt`, `expiresAt`, `firstOpenedAt`, `lastOpenedAt`, `openCount`, `upgradedAt`, `voiceDurationMs`, `hasStoredVoice`, `audio` (raw voice `{ fileId, mimeType, bytes }` or `null`), `mix` (server-rendered final MP3 reference or `null`), `images` (ordered array of `{ url, publicId }` for optional Cloudinary / GridFS photos). Legacy documents without `pinRequired` are treated as PIN-protected. Indexes: unique `managementTokenHash`; cleanup index on `expiresAt`. |
| **Cloudinary** | Gift photos are uploaded server-side to the Cloudinary folder from `CLOUDINARY_FOLDER` (default `littlehello/gifts`) using the `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` credentials (copied from the wizzo project's `server/.env`); delivery URLs are width/quality optimised by the web app (`f_auto,q_auto:eco,w_720,c_limit`). When Cloudinary isn't configured or `IMAGE_PROVIDER=gridfs`, the GridFS store is used directly. Uploads are retried once on timeout/5xx; if Cloudinary is still unreachable the photo is transparently stored in GridFS and served via `/api/v1/images/:id`, so publishing does not fail because of a Cloudinary network hiccup (only if both stores fail). |
| **`replies`** | `_id` (UUID string), `giftId`, `kind` (`VOICE` / `TEXT` / `REACTION`), `createdAt`, optional `text` / `emoji` / `audioDurationMs`, `deleteTokenHash`, `audio` (`{ fileId, mimeType, bytes }` or `null`). Index: `(giftId, createdAt)`. |
| **`audio.files` / `audio.chunks`** | GridFS bucket named `audio` holding raw voice recordings (gift or reply) and the server-rendered final mix MP3, with `metadata.mimeType`, `metadata.kind` (`voice` / `reply` / `mix`) and ownership metadata. |
| **`images.files` / `images.chunks`** | GridFS bucket named `images` used only as the local/test fallback image provider (when Cloudinary is not configured or `IMAGE_PROVIDER=gridfs`); production uses Cloudinary secure URLs. |
| **`rate_limits`** | `_id` (rate-limit key), `current`, `expiresAt` (TTL index, `expireAfterSeconds: 0`). Shared across API instances. |

### API routes

| Method & path | Purpose |
|---|---|
| `GET /api/v1/health` | Liveness JSON (does not touch MongoDB) |
| `GET /api/v1/ready` | Readiness probe: pings MongoDB, returns 200 `{status:"ready"}` or 503 |
| `POST /api/v1/gifts` | Multipart publish: `metadata` JSON + optional `audio` file + up to 6 optional `image` files (JPEG/PNG/WebP/GIF/AVIF, ≤ 8 MB each). `metadata.requirePin` defaults to `true`; set `false` to publish a gift with no PIN material (returns `pin: null`). Stores the voice, renders the FFmpeg final mix into GridFS when audio is present, and uploads photos to Cloudinary (or the GridFS fallback). Returns the public gift (including `pinRequired`, `hasFinalMix` and ordered `images` URLs) plus `pin` (or `null`), `managementToken`, `senderEmail`, `emailSent` (only at creation). An image upload failure aborts publish cleanly (`502`); a failed mix never fails publish. |
| `GET /api/v1/gifts/:id` | Public gift for the recipient, including `pinRequired`; omits PIN material, `managementToken`, `senderEmail`. 404 when missing or expired. |
| `GET /api/v1/gifts/:id/audio?token=…` or `?manage=…` | Streams the voice recording from GridFS. Requires a valid audio token from `POST /open` or the management token; otherwise `401`. |
| `GET /api/v1/gifts/:id/mix?token=…` or `?manage=…` | Streams the server-rendered final mix MP3 with the same auth as raw audio. `404` when the mix was skipped/failed. |
| `GET /api/v1/images/:id` | Local GridFS fallback image provider: streams a stored gift photo by its random ObjectId with immutable caching. `404` for invalid/missing ids. |
| `POST /api/v1/gifts/:id/open` | `{ pin }` — for PIN-required gifts verifies the peppered PIN hash (lockout after `PIN_MAX_ATTEMPTS`); for no-PIN gifts `pin` is optional/empty and the check is skipped. Atomically sets `firstOpenedAt`/`lastOpenedAt`/increments `openCount`, and returns `{ ok, openCount, audioToken, audioTokenExpiresAt }`. Wrong PIN → `401`; locked → `429` with `Retry-After`. |
| `POST /api/v1/gifts/:id/replies` | Multipart reply: `pin`, `kind`, `text` / `emoji` / `audioDurationMs`, optional `audio`. Requires the PIN when the gift has one (and respects lockout); no-PIN gifts accept replies without a PIN. Returns the reply plus its one-time `deleteToken`. |
| `POST /api/v1/replies/:id/delete` | `{ deleteToken }` — deletes the reply and its GridFS audio. |
| `GET /api/v1/replies/:id/audio?manage=…` or `?token=…` | Streams a voice reply from GridFS. Requires the gift's management token or a valid audio token; otherwise `401`. |
| `GET /api/v1/manage/:token` | Management data: gift (including decrypted `pin` — or `null` for a no-PIN gift — `pinRequired` and `senderEmail`) + replies, sorted oldest first. |
| `POST /api/v1/manage/:token/email` | Emails the gift link, PIN (or “No PIN needed” card) and private management link to `senderEmail` again as branded HTML + text. `502` if the provider fails. |
| `DELETE /api/v1/manage/:token` | Deletes the gift, every reply and all associated GridFS audio. |

**Realtime (Socket.IO)**

`GiftRealtime` attaches Socket.IO to the same Fastify HTTP server at `/socket.io`. Clients connect from the management page with `auth: { token: managementToken }`; the handshake hashes the token, looks up the gift, and joins that socket only to room `manage:<giftId>` (invalid tokens get `connect_error: unauthorized`). Emitted events:

| Event | Payload |
|---|---|
| `gift:opened` | `{ openCount, firstOpenedAt, lastOpenedAt }` after an accepted open (valid PIN, or no PIN required) |
| `reply:created` | The public reply shape (no `deleteToken`) for notes, reactions and voice replies |
| `reply:deleted` | `{ replyId }` after a reply deletion |
| `gift:deleted` | `{ giftId }` after the gift is deleted |

The client re-fetches management data on every connect/reconnect to close any missed-event gap. Demo and Vitest mock mode never open a socket.

**Design decisions worth reviewing**

- Gift IDs are random **UUID v4** values; management and reply-deletion tokens are separate random secrets stored only as **SHA-256 hashes**.
- PINs are optional and never stored in plaintext. When the sender requires one (the default), a per-gift salted HMAC-SHA256 (keyed from `APP_SECRET`) verifies entries and an AES-256-GCM ciphertext (also keyed from `APP_SECRET`) lets the sender re-read the PIN on their private management link. Gifts published with `requirePin: false` store `pinRequired: false` with no hash, salt or ciphertext, and both `/open` and replies skip the PIN check; legacy documents without `pinRequired` are treated as PIN-protected. Changing `APP_SECRET` invalidates existing PINs and audio tokens.
- PIN verification and open counting happen in `POST /api/v1/gifts/:id/open`, so loading the gift page or a link preview never counts as an open. When a PIN is required, five wrong attempts (configurable) lock that gift's PIN for 15 minutes; other gifts are unaffected. A no-PIN gift counts an open from the single “Open your gift” tap (sent as an empty PIN).
- Audio never streams from a public URL: the tap only unlocks the AudioContext, then the recipient page verifies the PIN/open (when required), fetches the real recording with the short-lived audio token returned by `/open`, decodes it, and **only then starts playback** — there is no synthetic placeholder/dummy voice at any point. The management page uses its private management token.
- Email delivery goes through an `EmailProvider` (`console` default, `resend` HTTP provider, `smtp` via nodemailer for Gmail/generic SMTP, or `disabled`); a failed confirmation email never fails publishing (`emailSent: false`) and the management page can resend the links. Both gift-created and management-link emails are multipart: plain text plus a **branded HTML** version built in `emailTemplates.ts` from the site palette (paper `#faf7f4` page, white card, ink `#0b0908`, orange `#f25a1c` accents and button, soft accent `#fff1e8`), with the `LittleHello.` wordmark, CTA button, link box, PIN card or “No PIN needed” card, dashed management-link card and footer; all user-supplied names are HTML-escaped.
- **Gmail SMTP:** `EMAIL_PROVIDER=smtp` uses nodemailer with `SMTP_HOST`/`SMTP_PORT`/`SMTP_SECURE` (`false` on port 587 ⇒ STARTTLS via `requireTLS`; `true` on 465 ⇒ implicit TLS). Gmail App Passwords are commonly pasted with spaces, so whitespace is stripped from `SMTP_PASS`; the `SMTP_USER` address authenticates and `SMTP_FROM` (default `EMAIL_FROM`) is the From header. Gmail only allows sending as the authenticated account or a verified “Send mail as” alias, so if `SMTP_FROM` is rejected as an unowned/unverified alias (not a credentials error), the provider retries once with the same display name and `SMTP_USER` as the address. Bad credentials (`535 … Username and Password not accepted`) are never retried as an alias fallback.
- Expired gifts are hidden from reads immediately and physically removed (gift, replies, GridFS audio including the final mix) by the purge job every `PURGE_INTERVAL_MINUTES` (or `pnpm --filter @littlehello/api purge`).
- **Final mix:** on publish the API renders the final mix with FFmpeg (or ffmpeg-static equivalent on `PATH`): placeholder melodies are synthesized to WAV server-side from the shared pattern table, external Apple previews are fetched (https only, `*.apple.com`/`*.mzstatic.com` allowlist, no redirects, 8 MB cap), the voice is delayed by the 1.2 s melody prelude, music is ducked under voice via `sidechaincompress`, and the result is stored as a 128 kbps MP3 in GridFS. The recipient/management pages prefer this premix when `hasFinalMix` is true and fall back to the live browser mixer otherwise (demo, preview, mock, or FFmpeg failure).
- Reply content is **not** a property of `Gift`, so the API can gate reply content in one place when payment gating returns. Until then, replies are free and visible to every sender.

---

## Environment variables

Copy `.env.example` to `.env` at the repository root for local development, and `.env.production.example` to `.env.production` for production (or set the same variables in your host's environment). Never commit `.env` or `.env.production` — both are gitignored. When `NODE_ENV=production`, the API loads `.env.production` first and falls back to `.env` for missing keys; real process environment variables always win.

| Variable | Default / example | Notes |
|---|---|---|
| `NODE_ENV` | `development` | `development`, `test`, `production` |
| `API_HOST` / `API_PORT` | `127.0.0.1` / `3001` | Fastify listen address. Use `API_HOST=0.0.0.0` in containers/Render. **`PORT`** (injected by Render and similar hosts) overrides `API_PORT` when present, so the service binds to the platform-assigned port automatically |
| `WEB_ORIGIN` | `http://localhost:5173` | Allowed browser origin; outside production, localhost/127.0.0.1 on any port is also allowed for dev |
| `APP_PUBLIC_URL` | `WEB_ORIGIN` | Public origin used in emailed links |
| `RATE_LIMIT_MAX` / `RATE_LIMIT_WINDOW` | `240` / `1 minute` | Global rate limit stored in MongoDB (`rate_limits`), shared across API instances |
| `MONGODB_URI` | Local dev default: `mongodb://127.0.0.1:27017/littlehello` | `mongodb://` or `mongodb+srv://`. **Production: required** and must be a remote URI — the MongoDB Atlas connection string (`mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/littlehello?retryWrites=true&w=majority`); missing or `localhost`/`127.0.0.1` URIs are rejected when `NODE_ENV=production`. Include credentials in the URI; the database name comes from the URI path (default `littlehello`). Local dev may keep using local MongoDB / `pnpm db:up` |
| `MONGODB_DNS_SERVERS` | — | Optional comma-separated DNS servers (e.g. `8.8.8.8,1.1.1.1`) used by Node for `mongodb+srv://` SRV lookups when the host's resolver refuses SRV queries |
| `MAX_AUDIO_BYTES` | `10485760` (10 MB) | Maximum accepted audio upload per request (minimum 1024) |
| `MONGO_ROOT_USER` / `MONGO_ROOT_PASSWORD` | dev-only values | Only used by Docker Compose to initialise MongoDB auth |
| `APP_SECRET` | dev default in `.env.example` | **Required in production** (≥ 32 chars). Peppers PIN hashes, encrypts PINs at rest, signs audio tokens |
| `AUDIO_TOKEN_TTL_SECONDS` | `7200` | Lifetime of the audio token returned after a successful PIN check (60 s – 24 h) |
| `PIN_MAX_ATTEMPTS` / `PIN_LOCK_MINUTES` | `5` / `15` | Per-gift PIN lockout after consecutive failures |
| `PURGE_INTERVAL_MINUTES` | `60` | Expired gift/reply/audio purge cadence (`0` disables the scheduler; the script still works) |
| `FFMPEG_PATH` / `FFPROBE_PATH` | `ffmpeg` / `ffprobe` | Binaries used for the server-side final mix; on Windows point at `ffmpeg.exe`/`ffprobe.exe` if not on `PATH` |
| `FINAL_MIX_ENABLED` | `true` | Set `false` to skip server mixing (gifts then use the live browser mixer) |
| `IMAGE_PROVIDER` | `auto` | `auto` uses Cloudinary when all three credentials are set, otherwise GridFS; `cloudinary` requires credentials; `gridfs` for offline/local tests; `disabled` turns photos off |
| `MAX_IMAGE_BYTES` | `8388608` (8 MB) | Maximum size per attached gift photo (minimum 1024) |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | — | Server-side Cloudinary credentials (keys from the wizzo project). Never exposed to the browser; required when `IMAGE_PROVIDER=cloudinary` |
| `CLOUDINARY_FOLDER` | `littlehello/gifts` | Cloudinary folder for uploaded gift photos |
| `EMAIL_PROVIDER` | `console` | `console` (logs metadata only), `resend` (delivers via Resend HTTP API), `smtp` (delivers via nodemailer — Gmail App Password or any SMTP server) or `disabled` |
| `RESEND_API_KEY` | — | Required when `EMAIL_PROVIDER=resend` |
| `EMAIL_FROM` | `LittleHello <hello@littlehello.test>` | Fallback sender when `SMTP_FROM` is not set |
| `SMTP_HOST` | — | SMTP server host; required when `EMAIL_PROVIDER=smtp` (e.g. `smtp.gmail.com`) |
| `SMTP_PORT` | `587` | SMTP port (`587` with STARTTLS, `465` with `SMTP_SECURE=true`) |
| `SMTP_SECURE` | `false` | `false` uses STARTTLS (`requireTLS`); `true` uses implicit TLS |
| `SMTP_USER` / `SMTP_PASS` | — | Required when `EMAIL_PROVIDER=smtp`. For Gmail: the full Gmail address and a 16-character **App Password** (requires 2-Step Verification); spaces in the app password are stripped automatically |
| `SMTP_FROM` | `EMAIL_FROM` | From header for SMTP email, e.g. `LittleHello <you@gmail.com>` or a verified “Send mail as” alias; unverified aliases fall back once to `SMTP_USER` |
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
| `pnpm test` | Builds shared then runs all Vitest suites (**173 tests**: shared 21, API 99 against MongoDB/FFmpeg/image store incl. SMTP + no-PIN flows + production env/URI/PORT validation, web 53) |
| `pnpm test:e2e` | Playwright (**30 tests**, 390 × 844, 360 × 800 and desktop). Boots the API on port 3001 against `littlehello_e2e` in MongoDB with `IMAGE_PROVIDER=gridfs` and `EMAIL_PROVIDER=console` plus Vite; requires MongoDB on `127.0.0.1:27017` (override with `E2E_MONGODB_URI`) and FFmpeg; never calls Cloudinary or Gmail |
| `pnpm db:up` / `pnpm db:down` | Start/stop MongoDB 8 (with auth) via Docker Compose |
| `pnpm --filter @littlehello/api purge` | Delete expired gifts, replies and GridFS audio immediately |
| `pnpm format` | Prettier |

**Pinned for Node 20:** React Router **7.18.8** (v8 requires Node ≥ 22.22), Vitest **4.1.12** (v5 requires Node 22), TypeScript **5.9.3** (newest 6.x/7.x not yet supported by typescript-eslint 8.77). Vite 8.4.6, React 19.3.1, Fastify 5.12.10, Zod 4.6.7, Motion 15.0.3, `mongodb` 8.x and `lottie-react` **3.1.2** run on Node 20.19+.

---

## Deployment

### Deploy on Render (Blueprint included)

[`render.yaml`](render.yaml) defines both services. Production data stays in **MongoDB Atlas**, **Cloudinary** and **Gmail SMTP** — no Render database or disk is needed.

| Render service | Type | Default URL | What it does |
|---|---|---|---|
| `littlehello-ally-api` | Web Service — native Node runtime, `free` plan | `https://littlehello-ally-api.onrender.com` | `pnpm install --frozen-lockfile --prod=false`, builds shared + API, starts `node apps/api/dist/server.js`. Render's Node runtime includes FFmpeg and pnpm. Binds to Render's injected `PORT` on `0.0.0.0`; health check `/api/v1/ready` (Atlas ping). |
| `littlehello-ally-web` | Static Site (global CDN) | `https://littlehello-ally-web.onrender.com` | Builds shared + Vite web with `VITE_API_BASE_URL=https://littlehello-ally-api.onrender.com`, publishes `apps/web/dist`, rewrites `/*` → `/index.html` for React Router and caches `/assets/*` immutably. |

**Steps**

1. **Allow Render to reach Atlas:** in Atlas → **Network Access**, allow Render's outbound IPs. Services without static outbound IPs need `0.0.0.0/0` (connections still require your database user and TLS); narrow it if your Render workspace has static outbound IPs. Use the Atlas connection string with the database name included: `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/littlehello?retryWrites=true&w=majority`. Render's resolver handles `mongodb+srv` SRV records, so `MONGODB_DNS_SERVERS` is not needed there.
2. **Apply the Blueprint:** Render Dashboard → **New → Blueprint** → select `Ally-keyz/LittleHello` (branch `main`). Render reads `render.yaml` and prompts for the `sync: false` secrets:
   - API secrets: `MONGODB_URI`, `SMTP_USER`, `SMTP_PASS`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` — copy them from your local `.env.production` / `.env`; never commit them. `APP_SECRET` is generated by Render on first sync.
   - Public settings are already in `render.yaml`: `NODE_ENV=production`, `API_HOST=0.0.0.0`, `WEB_ORIGIN`/`APP_PUBLIC_URL` = the static site URL, SMTP host/port/from, Cloudinary folder, `VITE_API_BASE_URL` = the API URL.
3. **First deploy:** Render builds and starts both services. Verify `https://littlehello-ally-api.onrender.com/api/v1/ready` returns `{"status":"ready",...,"mongo":"up"}` and open `https://littlehello-ally-web.onrender.com`. Atlas creates the `littlehello` database, collections, indexes and GridFS buckets lazily on first use.
4. **Smoke test on Render:** make a gift on the site, open the link on a phone, reply, and watch the management page update live (Socket.IO connects to the API origin, allowed by `WEB_ORIGIN`). "Email me the link again" exercises SMTP (fix the Gmail App Password first — see Known limitations).
5. **If a service name is unavailable or you add custom domains:** update the API's `WEB_ORIGIN` and `APP_PUBLIC_URL` to the web origin and the static site's `VITE_API_BASE_URL` to the API origin, then redeploy both. Vite bakes `VITE_API_BASE_URL` at build time, so a change requires a rebuild.

**Render notes**

- `plan: free` on the API is fine for a first publish, but free web services **spin down after 15 minutes without traffic** and cold-start on the next request (management sockets reconnect afterwards). To keep it awake, `.github/workflows/keep-alive.yml` curls `https://littlehello-ally-api.onrender.com/api/v1/health` **every 5 minutes** (GitHub Actions' minimum cron interval; 15-second pings are unnecessary because sleep is triggered by 15 *minutes* idle). GitHub schedules are best-effort and are disabled after 60 days without repository activity, so for guaranteed 24/7 uptime add a free uptime monitor (UptimeRobot, cron-job.org, etc.) on the same URL every 5–10 minutes and/or switch the API to `starter` (or higher) in `render.yaml`/dashboard for always-on production. If you rename the API service or use a custom domain, update `API_HEALTH_URL` in the workflow.
- `region: virginia` pairs with an Atlas `us-east-1` cluster; change it before first apply if your cluster is in another region (a service's region cannot be changed later). Static sites are CDN-hosted and need no region.
- The filesystem is ephemeral: gifts, audio, replies and GridFS fallback images live in Atlas, photos in Cloudinary, and FFmpeg writes only temporary files under `/tmp` during publish.
- `.env.production` is gitignored and **not** on Render; configure production through the Blueprint/dashboard environment variables. Pushes to `main` auto-deploy.

### Docker images

Build images from the repository root (Docker daemon required):

```bash
docker build -f apps/api/Dockerfile -t littlehello-api .
docker build -f apps/web/Dockerfile --build-arg VITE_API_BASE_URL=https://api.example.com -t littlehello-web .
```

- **API image:** builds the workspace, installs FFmpeg (`apk add ffmpeg`) and runs `node apps/api/dist/server.js` as the non-root `node` user. It listens on `0.0.0.0` (`API_HOST=0.0.0.0`) on `API_PORT` (default 3001) or on the platform-injected `PORT` when present. Provide `MONGODB_URI` (the MongoDB Atlas connection string, required in production), a strong `APP_SECRET`, `WEB_ORIGIN`, `APP_PUBLIC_URL`, email delivery (`EMAIL_PROVIDER=resend` + `RESEND_API_KEY`, or `EMAIL_PROVIDER=smtp` + `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`), and for photo memories `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` and `IMAGE_PROVIDER=cloudinary` (or `auto`). Put it behind a TLS-terminating proxy; Socket.IO shares the same port/origin (allow WebSocket upgrade at the proxy).
- **Web image:** nginx serving the Vite build with SPA fallback and immutable caching for hashed assets.
- **Health checks:** use `GET /api/v1/health` for liveness and `GET /api/v1/ready` (MongoDB ping) for readiness. Every response carries `x-request-id`; logs are structured JSON in production.
- **MongoDB Atlas (production):** create an Atlas cluster and a database user, then copy the connection string from Atlas → Connect → Drivers into `MONGODB_URI` (with the database name `littlehello` and `retryWrites=true&w=majority`; credentials are carried inside `MONGODB_URI` — `MONGODB_USERNAME` / `MONGODB_PASSWORD` are only the parts of that URI). Add your API host's outbound IP to Atlas **Network Access** (or `0.0.0.0/0` only if your host has no static egress IP — restrict it where possible). The database, collections, indexes and GridFS buckets are created lazily on first connection; `/api/v1/ready` reports `mongodb` status. `.env.production` is loaded when `NODE_ENV=production` (the API image sets it), and the local Compose MongoDB is **only** for development/testing — production refuses `localhost`/`127.0.0.1` URIs. If the host resolver refuses SRV queries, set `MONGODB_DNS_SERVERS=8.8.8.8,1.1.1.1` (or use the standard seed-list URI from Atlas). Keep Atlas backups enabled; the Compose file is for local development only.

### CI

`.github/workflows/ci.yml` runs on pushes to `main` and pull requests with a MongoDB 8 service container:

1. Installs FFmpeg, then `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`.
2. Installs FFmpeg + Playwright Chromium (`PLAYWRIGHT_CHANNEL=chromium`), runs E2E, uploading `apps/web/test-results` on failure.

---

## The web experience

The whole web app is styled with **Tailwind CSS v4** (`@tailwindcss/vite`), themed in [`apps/web/src/styles/tokens.css`](apps/web/src/styles/tokens.css): white backgrounds, deep-orange accents (`#f25a1c` fill with black text, `#c2410c` text/icons), near-black text (`#0b0908`), `rounded-xl` (12 px) corners instead of pills, and the same fonts as motion.dev — **TASA Orbiter** for display/body and **Geist Mono** for labels/timers, self-hosted via `@fontsource-variable`.

Layout and density are tuned so each main screen **fits the viewport without scrolling** (including photo gifts on mobile and desktop — the “Make one for someone” link is always visible without scrolling): compact top padding (10 px mobile / 16 px desktop), smaller fluid type, tighter card padding and gaps. Mobile keeps a centred app-like column (max 480 px), while tablet/desktop breakpoints break out to full-width split layouts with no user-agent sniffing.

- **Palette & mood themes:** the neutral shell stays white / orange / black. Picking a moment auto-advances to step 2, and its mood sets the recording page, preview and final gift page colours through scoped CSS variables (`lib/occasionMood.ts`). Occasion cards show face emojis (🥳 😍 🤗 😔 🤩 😊) and a matching tinted border. Unit tests enforce WCAG AA contrast for the shell and every mood palette.
- **No shadows:** every card, button, control and animation is flat — no `box-shadow`, elevation or drop-shadow filters anywhere.
- **Landing hero:** the supplied `letter envelope` Lottie plays exactly twice (segment `[24, 143]`, ≈4 s), then settles on the closed envelope; reduced motion shows that still envelope. The landing screen is lazy-loaded so the initial shell stays small (initial JS ≈ 466 kB / 151 kB gzip, with each screen in its own chunk).
- **Waveform:** 36 bars; recording uses a live `AnalyserNode` on the microphone stream; playback uses an `AnalyserNode` on the voice path. Still contour when idle, during the melody prelude, while paused, or with `prefers-reduced-motion`.
- **Audio mix (`GiftMixEngine` + server final mix):** for API gifts with a stored voice recording, the API renders a **server-side final mix** with FFmpeg (melody prelude, chosen voice/music volumes, sidechain ducking, MP3) and both recipient and management pages play that premixed track through `GiftMixEngine`'s analyser path (music disabled, no double prelude). **No dummy/placeholder voice is ever played:** tapping “Open your gift” (or submitting the PIN) only unlocks the AudioContext for iOS Safari while `/open` and the audio download run; the listen view stays silent (showing “Play message”) until the real recording/mix blob has arrived and decoded, then playback starts automatically. Local preview, demo and mock flows — and any gift whose mix failed — use the live Web Audio engine with the real decoded recording plus a synthesized placeholder *melody* or streamed external preview, 1.2 s prelude, ducking to ~38% whenever voice RMS crosses a threshold. Audio **never autoplays**. The built-in demo gift, demo management voice reply and landing “Hear a sample” card play a bundled **5 s real sample clip** (`apps/web/public/sample-voice.mp3`, labelled “Sample voice & melody”) instead of synthesizing a voice. The synthetic voice generator has been removed entirely (`placeholderVoice.ts` deleted).
- **Recorder (`useRecorder` + `Recorder`):** ready → asking for microphone → recording → recorded, plus denied and error. MediaRecorder chooses `audio/mp4` or WebM/Opus by capability, auto-stops at 60 s, supports "Record again", and accepts uploads ≤ 10 MB and ≤ 60 s after reading real metadata. Voice replies reuse the same component at 30 s with no upload.
- **Melody search & previews:** search across all 30 built-in placeholder tones and any song via Apple's public iTunes Search API (30-second previews, demo only). Every row has its own Play/Pause button; pressing play never changes the selection, and selecting a melody stops any preview. **No melody** removes the background melody and disables Music volume. External preview metadata is saved on the gift in MongoDB; the mix engine streams the preview through a looping HTML audio element with live volume/ducking and falls back to the synth if it fails. The melody card has a fixed height (230px mobile, 204px at 360px, 340px desktop).
- **Recording step layout:** **Balance the mix sits exactly 2px under the recorder**; once a recording exists the mixer gains a **Listen to your record** player with live Voice/Music sliders.
- **Photo memories (optional):** on the dedication step the sender can attach up to **6 photos** (JPG, PNG, WebP, GIF or AVIF, 8 MB each) in a compact single-row strip: 44 px rounded thumbnails with a small remove cross beside an Add photos button, plus clear type/size feedback. This keeps the whole Dedication step inside 360×800 / 390×844 with all 6 photos attached — **no vertical scrolling**. Photos are optional and kept in memory with the draft; Preview shows them before publishing, and publish uploads them (validated by magic bytes) to **Cloudinary** using signed server-side uploads with the keys from the wizzo project (GridFS fallback when Cloudinary isn't configured). On the listen page the photos become **borderless photo tags hanging off the bottom edge of the voice note** (the voice card sits above them; thin strings tuck slightly under the card edge and a small orange clip attaches each tag). Each tag hangs in a fixed slot across the card width (first photo at the left slot for multiple photos, or centred for one) with varied drop lengths and gentle tilts, fanned like memory tags. They are fully clear — no tint/veil/fog overlays, full opacity — and larger than before (28vw, ~109 px on a 390 px phone, 140 px on desktop). On large screens (≥ 900 px) the voice section with its hanging tags is on the **left** and the reply buttons are on the **right**, just like other gifts; on mobile everything stacks (voice + hanging tags → reply buttons → “Make one for someone”). **Two seconds after the message opens** (when the listen view appears), the tags fade in **one by one** (0.34 s stagger, 0.9 s opacity-only fade to 100% — no pop, no full-screen overlay, no layout shift) and stay fully visible. They stay visible when replaying; reduced motion shows them after the same 2 s without animated fade. Every gift page fits one screen at **390×844, 360×800 and 1280×800 without scrolling** (voice, hanging tags, reply section, footer link and photos all inside the viewport), verified in Playwright, with no scroll indicator. The Dedication attachment step also fits 360×800 / 390×844 with all 6 thumbnails and no scrolling. Photos are deleted from Cloudinary (or GridFS when a photo fell back to it) when the gift is deleted or purged. If Cloudinary is unreachable the upload is retried and then stored in GridFS automatically; if both stores fail, publishing aborts cleanly with a clear message.
- **Dedication message emoji:** 12 emoji buttons append to the message. When the recipient view opens, trailing emojis pop large in a fixed full-viewport overlay, then return inline after the message in the card; reduced motion skips the overlay.
- **Preview:** embeds the exact `RecipientMoment` component (arrival → open → listen) inside a rounded-xl card frame. The preview is local and skips the PIN. It plays only the real recording in the draft; if there is no recording in this browser session it shows a note and the open button stays disabled (no placeholder voice).
- **Plans:** **Replies are free and visible on both plans for now**; Free keeps the gift 30 days with branding, Full moment 1 year without branding. Selecting Full moment is still a preview — no payment is taken. The Plan step also carries the **“Require a 4-digit PIN to open”** switch (default on). Turning it off is stored in the draft (`requirePin`) and saved with it; drafts saved before the switch existed stay PIN-protected.
- **Share:** validates email, **publishes the gift + voice recording + optional photos to `POST /api/v1/gifts`** (sending `requirePin` from the draft), copies the link + PIN when a PIN is required (or just the link when it isn’t), offers WhatsApp (generic message, no names in the URL, PIN included only when required), shows the private management link, and says whether the confirmation email was sent. A no-PIN gift’s success card shows a **“No PIN needed”** panel instead of the PIN and explains that anyone with the link can open it. The management page can email the links again.
- **Gift PIN (optional):** when required (the default) it is generated server-side on publish and shown on the share card and management page. The recipient page verifies through `POST /api/v1/gifts/:id/open`; a wrong PIN shows an inline error, repeated failures show the lockout message, and a correct PIN starts audio and plays the **Gift Box Lottie** before revealing the listen view. When the sender turns the PIN off, no PIN material is stored or returned; the share card, copy/WhatsApp text, success notes and branded emails omit the PIN; the recipient page shows no PIN input — just a **“Open your gift”** button with “No PIN needed for this gift.” that opens straight to the gift-box reveal, counts the open and obtains the audio token by calling `/open` with an empty PIN; replies send an empty PIN and are accepted; the management page shows **“No PIN”**. The sender preview always skips the PIN. Demo PIN is `1234`.
- **Recipient:** arrival on the chosen mood background → PIN (only when the gift requires one) → gift-box Lottie reveal → listen view with gift card + reply area on desktop, "Reply with your voice", "Write a note instead", "React with emoji", quiet "Make one for someone". No upgrade/paywall wording.
- **ReplyPanel:** Voice / Note / Reaction tabs with keyboard arrow support and a 30-emoji reaction grid. Sending posts to `POST /api/v1/gifts/:id/replies` with the recipient’s PIN (empty when the gift requires none; voice replies upload their audio), folds a note into a paper plane for 1 s and offers "Delete my reply" via the returned one-time delete token.
- **Management (`ManageGiftView`):** loads `GET /api/v1/manage/:token`; shows opened status/open count, plan, expiry, PIN (or **“No PIN”**), **Email me the link again**, replies (text, reactions, voice notes streamed with the management token), gift player, delete with confirmation. There is no upgrade paywall or upgrade sheet; Stripe will be wired later. The delete confirmation calls `DELETE /api/v1/manage/:token`, which removes the gift, replies and GridFS audio, after which the gift link shows a generic unavailable page.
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
| Optional photo memories: up to 6 JPEG/PNG/WebP/GIF/AVIF images (≤ 8 MB each), magic-byte sniffed, signed server-side Cloudinary uploads (from wizzo credentials), clear borderless photo tags hanging off the bottom edge of the voice note (voice left / replies right on large screens, stacked on mobile), staggered fade-in one by one to full opacity 2 s after the message opens, everything fits one screen with no scrolling, deleted with the gift/purge | No in-app cropping/filters, HEIC not accepted, no image moderation; Cloudinary delivery URLs are public (unguessable asset ids); GridFS fallback stores locally for tests/dev without Cloudinary |
| Real-time management over Socket.IO (opens, replies, reactions, reply/gift deletion) with management-token-auth rooms | No push notifications/email alerts for opens/replies yet |
| Gift links, optional hashed + encrypted PINs with lockout (when the sender requires one), open counting, signed audio tokens, replies (text/reaction/voice), reply delete tokens, management data, resend email, full deletion, expiry purge | Payment/Stripe and paid reply gating; Full moment selection is a preview |
| Email delivery through Gmail SMTP (`nodemailer`) or Resend when configured — branded HTML + text (console provider logs metadata only) | No inbox verification/bounce handling; the Gmail credentials currently in the local `.env` were rejected by Google (`535 5.7.8`), so real delivery waits on a fresh App Password |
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
pnpm test          # 173 Vitest tests: shared 21, API 99, web 53
pnpm test:e2e      # 30 Playwright tests; needs MongoDB + FFmpeg on 127.0.0.1:27017 / PATH
```

The API integration tests use isolated temporary MongoDB databases (dropped afterwards), so local MongoDB must be running. Playwright boots the API against `mongodb://127.0.0.1:27017/littlehello_e2e` and Vite with `VITE_API_BASE_URL=http://127.0.0.1:3001`; set `E2E_MONGODB_URI` to point elsewhere. Playwright uses locally installed Google Chrome by default (`channel: "chrome"`); set `PLAYWRIGHT_CHANNEL=chromium` in CI.

### What the suites cover

- **API security unit tests:** PIN hash salt/pepper behaviour, PIN encryption round-trip/tamper, audio-token gift binding/expiry/tamper, magic-byte sniffing for WAV/WebM/M4A/Ogg/FLAC/MP3/AAC and rejection of text/PDF/empty input.
- **API integration tests (real MongoDB):** publish + confirmation email contents (text + branded HTML); raw documents contain no plaintext PIN or raw management token; public response stripping; unauthenticated audio rejected while token/management access works; wrong PIN, lockout after N attempts with `Retry-After`, lock shared with replies, reset on success, other gifts unaffected; **no-PIN gift** (`requirePin:false` → `pin:null`, `pinRequired:false`, no hash/salt/ciphertext in MongoDB, `{}`/empty PIN opens without lockout, audio token works, replies without a PIN, management `pin:null` and “No PIN needed” emails); text/reaction/voice replies with reply audio privacy; management data (decrypted PIN, no delete tokens); resend email; reply deletion idempotency; gift deletion cascade; invalid metadata, non-audio MIME and disguised fake-audio uploads; expiry purge (gifts, replies, GridFS audio, idempotent); email failure does not fail publish and resend returns 502; readiness endpoint; shared MongoDB rate limiting; CORS/Helmet/request id/404.
- **Env validation:** defaults, coercion, `PORT` (injected by Render) takes precedence over `API_PORT` while an empty `PORT` is ignored, production requires `APP_SECRET` and a remote `MONGODB_URI` (missing or `localhost`/`127.0.0.1` URI rejected; Atlas `mongodb+srv://` and standard remote seed-list URIs accepted), optional `MONGODB_DNS_SERVERS`, `resend` requires `RESEND_API_KEY`, `smtp` requires `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS` and parses `SMTP_PORT`/`SMTP_SECURE`/`SMTP_FROM`, rejects unknown email providers/invalid SMTP port/flag, bounds for token TTL / lockout / purge interval / URLs. MongoDB URI helpers cover database-name extraction from SRV/standard URIs and DNS server list parsing.
- **Email providers:** Resend request shape + failure handling (text and HTML); console provider never logs the message body; SMTP provider options (Gmail STARTTLS, app-password spaces stripped, injected transport); unverified-alias retry once from `SMTP_USER` with the same display name; credentials errors are not retried as alias fallback; templates contain gift link + PIN or “No PIN needed” + management link, branded site palette, escaped HTML and the “No PIN needed” variant.
- **FFmpeg final mix:** placeholder melody WAV synthesis (valid RIFF, audible peak, duration), melody URL allowlist (Apple https only, blocks lookalikes/localhost/http), real FFmpeg mix producing MP3 with prelude/ducking, voice-only "No melody" mix, external preview via injected fetch, non-Apple URL rejection, missing-binary failure, publish integration (`hasFinalMix`, token-gated `/mix`, GridFS cleanup on delete) and graceful raw-voice fallback when FFmpeg is unavailable.
- **Realtime Socket.IO:** handshake rejects invalid tokens, accepts the management token, streams open count increments, text/reaction/voice reply creation (without leaking delete tokens), reply deletion and gift deletion to the matching room, and never delivers another gift's events.
- **Web API client (mocked fetch):** multipart publish + response mapping (including `requirePin:false` → `pin:""`, `pinRequired:false`), error surfacing, public gift load/404, PIN verification + token capture + lockout messages + server errors, empty-PIN open for no-PIN gifts, token/management query strings on gift, mix and reply audio, management load/resend/delete, reply create/delete with PIN + audio, local mock fallback with zero network calls (including a no-PIN mock gift opened and counted without a PIN).
- **API image storage tests:** image magic-byte sniffing (JPEG/PNG/GIF/WebP/AVIF; rejects text/PDF/HEIC), Cloudinary signed upload/delete requests with injected fetch (signature, form fields, failure statuses), multi-photo publish via GridFS (2 images stored/served/returned in public + management responses, public ids never exposed), non-image/disguised/7-photo rejections, 413 over `MAX_IMAGE_BYTES`, provider failure returning 502 without creating a gift, image cleanup on gift delete and expiry purge.
- **Web unit tests:** schema limits, plan rules, melody provenance, contrast of palette/moods, gift PIN/melody/message-emoji helpers, mock store (including a no-PIN gift showing “No PIN” on management), replies visible on Free, **PlanPage optional-PIN toggle** (on by default, turning it off persists `requirePin:false` in the draft, saved off choice restored, legacy drafts without the field stay PIN-protected), ReplyPanel consent/tabs/emoji reactions/send/delete, metadata/noindex, Lottie palette sync, landing page, `MemoryTags` (hidden until visible, 28vw borderless image classes, fixed hanging slots 18%…82% with varied drops/clips/strings, no fog/scrim children, aria-hidden toggling, opacity fade-in to full visibility, single centred tag), `giftImageUrl` Cloudinary/API-path resolution.
- **Playwright E2E:** landing + sample player (bundled real sample clip); PIN wrong/right + gift-box reveal; **no-dummy-voice test** (holds the recipient’s real audio response for 6 s: the listen view shows “Play message” and no “Pause message” while audio is in flight, then automatically plays the real final mix when it arrives); **optional-PIN flow** (sender switches “Require a 4-digit PIN to open” off on Plan, publishes, share card shows “No PIN needed” with no PIN in the copied/WhatsApp text, a fresh recipient context sees no PIN input, opens with one tap, plays and replies without a PIN, and management shows “No PIN” plus the reply); melody search/per-row play/No melody/listen-to-record mixer; recording fake mic, denied mic, invalid upload; sender flow against the API (publish with final mix, email-backed share card, management not opened → recipient PIN → premixed audio streamed from API → reply → management opened + reply → delete → unavailable); **photo memories tests** (attach 3 photos, remove/re-add one, Dedication no-scroll check, preview tags hidden then fade-in 2 s after open, publish, fresh-context recipient sees tags hidden then fade in **in order [0,1,2]** 2 s after opening at full opacity; clear borderless hanging tags (≥ 95 px mobile / ≥ 125 px desktop) tucked under the voice card, fanned left → right with no fog/scrim children; **no scrolling on mobile**: `scrollHeight ≤ innerHeight` at 390×844 and 360×800 with the “Make one for someone” link fully visible and all photos inside the viewport; **desktop 1280×800**: voice section left with hanging tags, reply buttons right, everything fits with `scrollHeight ≤ innerHeight` and the footer link visible; plus 6 photos on Dedication at 360×800 with `scrollHeight ≤ innerHeight` and zero horizontal overflow); **realtime management test** (open management page, recipient opens PIN + sends note/reaction + deletes reply in a separate context, management updates live with no reload); **cross-browser fresh-context test** (publish in one context, open/play/reply in a second fresh context, manage in a third, delete and confirm unavailable in a fourth); message emoji surprise; 360 px fit; reduced motion; confetti ending; Lottie moments.

### Verification performed for this drop

| Check | Result |
|---|---|
| `pnpm typecheck` | ✅ Pass |
| `pnpm lint` | ✅ Pass |
| `pnpm test` | ✅ 21 shared + 99 API + 53 web = **173 passed** (API includes real FFmpeg + Socket.IO + GridFS image tests, SMTP provider tests, no-PIN API flows, production Atlas URI/env validation and Render `PORT` precedence) |
| `pnpm test:e2e` (Chrome, API + local MongoDB + FFmpeg + GridFS images) | ✅ **30 passed** (adds the no-dummy-voice regression — audio response held 6 s, listen view stays on “Play message” with no Pause until the real recording arrives, then plays it — alongside the optional-PIN end-to-end flow, realtime management, premix playback, hanging photo tags with fog-free one-by-one fade-in, zero-scroll checks for mobile 390×844 / 360×800 / desktop 1280×800 and the 360×800 six-photo Dedication check) |
| No dummy voice | ✅ Synthetic `placeholderVoice.ts` removed; `GiftMixEngine`/`useGiftMix` accept only the real recording blob (or `null` while loading) plus an `unlock()` that resumes the AudioContext on tap without playing anything; recipient pages auto-start playback when the real blob arrives; preview without a recording shows a note with the open button disabled; demo/landing/management sample use the bundled 5 s `public/sample-voice.mp3`. Web unit tests 53 pass (incl. sample-voice mocks), typecheck + lint + build pass |
| Gmail SMTP | ⚠️ **Blocked on credentials:** the `SMTP_USER` / `SMTP_PASS` pair in the local `.env` is rejected by Google with `535-5.7.8 Username and Password not accepted` (tested with spaces kept and stripped, STARTTLS on port 587). Provider wiring, Gmail transport options and branded HTML emails are covered by unit tests with an injected nodemailer transport; generate a fresh Gmail App Password to enable real delivery. Note `SMTP_FROM` (`noreply@littlehello.com`) is also an unverified alias for that Gmail account — the provider retries once from `SMTP_USER` with the same display name |
| Cloudinary | ✅ Credentials from wizzo verified with signed upload + destroy smoke calls (HTTP 200, admin lookup `resources: 0`, cache-busted delivery URL `404`). Also exercised through the real API publish → Cloudinary delivery URL (200 `image/png`) → gift delete path. Automated tests never call Cloudinary (`IMAGE_PROVIDER=gridfs` / fake fetch) |
| `pnpm build` | ✅ shared, API, web; initial JS ≈ 466 kB (151 kB gzip), no chunk-size warning (ManagePage chunk ≈ 58 kB with socket.io-client, lazy) |
| MongoDB Atlas | ✅ Production credentials verified from this machine: admin ping OK, write/read/drop smoke DB OK, and a full API smoke with `NODE_ENV=production` loading `.env.production` (`mongodb+srv://` resolved via `MONGODB_DNS_SERVERS=8.8.8.8,1.1.1.1`) passed `/api/v1/ready`, publish with audio + photo (Atlas GridFS), wrong/right PIN open, audio/image streaming, reply, management and delete → 404. The smoke database was dropped afterwards; the cluster has only `admin` and `local` (the production `littlehello` database was not touched). Node's resolver on this machine (`127.0.0.1`) refuses SRV queries, hence the DNS override; normal production resolvers usually need none |
| Render Blueprint | ✅ `render.yaml` passes Render's official Blueprint JSON schema and Prettier, and YAML parsing. A Render-style production run (`NODE_ENV=production`, `PORT=10000`, `API_HOST=0.0.0.0`, Atlas smoke DB) bound to port 10000, returned `ready`/`mongo:"up"`, published a no-PIN gift `201`, opened it `200` and deleted it `200`; smoke DB dropped (cluster back to `admin`/`local`). A web build with `VITE_API_BASE_URL=https://littlehello-ally-api.onrender.com` emitted that URL into the bundle. Not yet applied to a live Render account from this environment |
| FFmpeg final mix | ✅ FFmpeg 9.1 essentials installed locally; API renders MP3 with prelude + sidechain ducking; E2E asserts recipient timer shows the full premixed duration (`0:06` for the 5 s fixture) |
| API dist smoke | ✅ `/api/v1/health` 200, unknown gift 404 |
| Docker Compose config | ✅ `docker compose config --quiet` valid (Docker daemon unavailable here, so containers were not started; local MongoDB service used instead) |
| Visual review (earlier drop) | ✅ 390×844, 360×800 and 1280×800 fit with zero horizontal scroll and zero shadows; re-checked by the 360 px Playwright suite after the management email action was added |

---

## Security status

**Implemented now**

- Random UUID gift IDs; separate random management token (32 bytes, base64url) and per-reply delete token (24 bytes); only SHA-256 hashes stored in MongoDB.
- **PINs (optional):** when the sender requires one (the default), a per-gift salted HMAC-SHA256 hash (peppered with `APP_SECRET`) + AES-256-GCM ciphertext for management display; never plaintext in MongoDB. Per-gift lockout after `PIN_MAX_ATTEMPTS` (default 5) for `PIN_LOCK_MINUTES` (default 15), applied to both `/open` and reply creation, with `Retry-After`. No-PIN gifts store `pinRequired:false` with `pinHash`/`pinSalt`/`pinEncrypted` set to `null`, skip the PIN check on `/open` and replies, and are protected only by the unguessable link (UUID) — like every gift link, anyone holding it can open and reply.
- **Audio access:** gift and reply audio require either a short-lived HMAC audio token (issued by `/open`, default 2 h) bound to the gift ID, or the private management token. Missing/invalid → `401`.
- **Uploads:** audio size capped by `MAX_AUDIO_BYTES` via `@fastify/multipart`; MIME must be `audio/*`; magic-byte sniffing must confirm a known audio container (WAV, AIFF, FLAC, Ogg, WebM/Matroska, MP4/M4A, MP3, AAC); the sniffed type is what gets stored. The FFmpeg decode attempt is an additional validation layer for the mix.
- **Photos:** up to 6 optional images per gift, each ≤ `MAX_IMAGE_BYTES` (8 MB); MIME must be `image/*` and magic bytes must confirm JPEG, PNG, WebP, GIF or AVIF. Uploads run server-side to Cloudinary with signed requests (API secret stays on the server), only the delivery URL is returned publicly (provider public ids stay in MongoDB), and images are deleted on failed publish rollback, gift deletion and expiry purge. GridFS fallback ids are random ObjectIds served with immutable caching.
- **Realtime:** Socket.IO handshake requires the private management token (hashed lookup); sockets join only their gift's room, so no cross-gift or recipient eavesdropping. Socket.IO CORS uses the same origin allowlist as REST.
- **External melodies:** only `https://` URLs on `*.apple.com` / `*.mzstatic.com` are fetched for the final mix, with redirects disabled, a 10 s timeout, an 8 MB cap and audio magic-byte verification.
- Public gift responses omit PIN material, `managementToken`, `senderEmail`; reply lists from management omit delete tokens.
- Shared **MongoDB rate-limit store** with TTL cleanup; Helmet; CORS restricted to `WEB_ORIGIN` (plus localhost/127.0.0.1 outside production); body limit 64 kB on JSON routes.
- Email goes through a provider abstraction; production uses Resend over HTTPS or SMTP (STARTTLS / implicit TLS) through nodemailer. SMTP credentials stay server-side; console mode logs metadata only, never message bodies or PINs. Branded HTML templates escape all user-supplied names and embed only the gift/management links, PIN (when required) and fixed site copy.
- Expired gifts are hidden from reads and purged on a schedule (or via script), including GridFS blobs.
- Readiness endpoint pings MongoDB; request IDs are echoed and included in error logs; structured logging in production.
- Production config requires `APP_SECRET` and a remote `MONGODB_URI` (MongoDB Atlas; localhost URIs are rejected in production, so production never falls back to a local database). Docker Compose enables MongoDB auth; deployment guide recommends Atlas with TLS (`mongodb+srv`), network restriction and backups.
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
- After publishing, the share screen shows the link, PIN (or “No PIN needed”) and management link, and the API emails them to the sender when email delivery is configured. With the default `console` provider the email is only logged, not delivered.
- **Gmail SMTP is wired but the supplied credentials are rejected:** Google returns `535-5.7.8 Username and Password not accepted` for the `SMTP_USER`/`SMTP_PASS` pair in the local `.env` (tried with spaces kept and stripped, STARTTLS on port 587). With `EMAIL_PROVIDER=smtp` publishing still succeeds when email fails (`emailSent:false`, failure logged) and the management page’s resend returns `502`. To fix delivery: turn on 2-Step Verification for the Google account, create a fresh **App Password** (Google Account → Security → App passwords), put it in `SMTP_PASS` (spaces are fine), keep `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_SECURE=false`, and use `SMTP_FROM` either as that same Gmail address or as a verified “Send mail as” alias. Unverified aliases are retried once from `SMTP_USER` with the same display name.
- **No-PIN gifts** are protected only by the unguessable gift link (random UUID); anyone who receives the link can open, listen and reply. The PIN stays the default and old drafts/gifts remain PIN-protected.
- Full moment selection is a preview; there is no payment UI or webhook yet. Replies are free for now.
- A reply can be deleted immediately after sending; after closing the panel there is no "my replies" list yet.
- Any-song melody search uses Apple's public iTunes Search API and its 30-second preview URLs for evaluation only. The server-side final mix fetches those previews from Apple's CDN; if the fetch fails or the host is not allowed, publishing still succeeds and the browser plays the live mix instead.
- Final mixes are rendered synchronously during publish (typically well under a second for a short note) and stored as 128 kbps MP3; if FFmpeg is missing or fails, `hasFinalMix` is false and the browser falls back to live Web Audio mixing. The management page's own player also uses the premix when available.
- **Photo memories:** photo upload prefers Cloudinary, retries once on timeout/5xx, then falls back to the local MongoDB GridFS image store if Cloudinary stays unreachable (logged as a warning), so publishing succeeds even on a flaky Cloudinary connection; it only returns `502` if both stores fail. Cloudinary delivery URLs are public (unguessable asset paths) so anyone given a URL could fetch the photo. HEIC/HEIF, animated AVIF and in-app cropping/filters are not supported. Like audio, selected photos are kept in memory only and are lost on a page reload before publishing.
- Real-time updates require a WebSocket connection to the API origin (Socket.IO shares port 3001). If the socket is down, management shows the reconnecting dot and falls back to refresh/REST re-sync on reconnect.
- Recording mic flow and audio playback were verified in Chrome only; iPhone Safari and Android Chrome are part of the next test gate.
- Changing `APP_SECRET` invalidates existing PIN hashes, encrypted PINs and audio tokens (gifts would need re-issuing).
- The health endpoint (`/api/v1/health`) is intentionally independent of MongoDB; use `/api/v1/ready` for a database-aware probe.

---

## Suggested review path

1. Start MongoDB (`pnpm db:up` with Docker, or use your local service and set `MONGODB_URI=mongodb://127.0.0.1:27017/littlehello` in `.env`), copy `.env.example` to `.env`, then `pnpm install && pnpm dev` → open `http://localhost:5173` at 390 × 844.
2. Tap **Hear a sample**, then walk **Make a little moment** with an uploaded voice note (or record from a phone/mic).
3. On the **dedication** step, optionally attach 1–6 photos (try 3) to see the hanging photo tags in Preview; on the Record step, try searching a song, press its Play button, then select it; continue to Preview and open the embedded envelope to hear music ducking under the voice — 2 seconds after the message opens, the clear borderless photo tags hanging off the voice note fade in one by one; everything including “Make one for someone” fits one screen without scrolling. Publish with the photos to upload them to Cloudinary (or GridFS in tests).
4. Publish a Free gift with the PIN toggle on (default): the success card shows the link and 4-digit PIN, and the API has already rendered the final mix. Open the management link in one window and the gift link in a **different browser/private window**: enter the PIN there and watch **Opened** flip live on the management page; send a note or reaction and see it appear live; delete the reply and watch it disappear live. `/gift/demo` uses PIN `1234`.
5. Go back to **Plan**, switch **“Require a 4-digit PIN to open”** off (the helper text changes to “Off — no PIN needed; anyone with the gift link can open it.”), continue and publish: the success card shows **“No PIN needed”** instead of a PIN, the copy button becomes “Copy link” and neither copied nor WhatsApp text contains a PIN. Open the link in a fresh browser: there is no PIN field — tap **Open your gift**, listen and reply; the management page shows **No PIN** and still updates live.
6. Try a wrong PIN five times on a real PIN-required gift to see the lockout message.
7. Open `/manage/demo` (Free) and `/manage/demo?plan=full` (Full moment badge).
8. Email: with `EMAIL_PROVIDER=console` (E2E/dev default) the API only logs that an email would be sent. To send real branded HTML emails, set `EMAIL_PROVIDER=smtp` with Gmail credentials in `.env` (or `EMAIL_PROVIDER=resend` + `RESEND_API_KEY`); the confirmation email and “Email me the link again” both send the branded HTML + text version, and publishing still succeeds with `emailSent:false` if the provider fails.
9. Review `apps/api/src/routes/gifts.ts`, `apps/api/src/lib/email.ts`, `apps/api/src/lib/emailTemplates.ts`, `apps/api/src/realtime.ts`, `apps/api/src/lib/mixService.ts`, `apps/api/src/lib/security.ts`, `apps/api/src/db/mongo.ts`, `.github/workflows/ci.yml`, the Dockerfiles and the security notes above.

## Next phase

The remaining planned product work is Phase 5: the payment provider, verified idempotent webhooks, upgrade/unlock and paid reply gating (deferred by request), plus the manual real-device test gate on iPhone Safari and Android Chrome.
