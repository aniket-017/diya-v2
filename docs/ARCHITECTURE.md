# Diya: Architecture

**Product (v0.2):** private diary + nightly "CEO" ritual (reflect → review → plan tomorrow's top 3 with times) + Diya Lock (apps stay locked until the ritual is done; morning note before the first scroll). The accountability buddy is optional.

**Goal:** one codebase for Android + iOS, a website now (landing and invite links) that can grow into a web app later, and a backend that never sees diary text.

```
diya/
├─ apps/
│  ├─ mobile/      Expo SDK 58 (React Native 0.88): Android + iOS (+ web preview)
│  ├─ web/         Next.js 16: landing page, invite links (/i/CODE), later the web app
│  └─ server/      Node 22 + Fastify 5 + PostgreSQL: the Diya API (self-hosted, Docker)
├─ packages/
│  └─ core/        Shared TypeScript: types, streak rules, dates, brand tokens (tested)
└─ docs/
```

## Why this stack

| Layer | Choice | Why |
|---|---|---|
| Mobile | **Expo + React Native + Expo Router** | One TypeScript codebase → Android, iOS (and web). File-based routing. EAS builds both stores without needing a Mac. OTA updates for quick fixes. |
| Web | **Next.js** | SEO landing page, fast invite pages, and room to grow into a web diary later. Shares `@diya/core` with the app. |
| Shared logic | **`@diya/core`** | Streak rules live in ONE place, used by the app, the website and (later) server checks. Unit-tested. |
| Backend | **Own Node server**: Fastify 5, PostgreSQL 17, `jose` JWT, `zod` validation, rate limits, Helmet | Fully yours, host anywhere with Docker. Plain SQL migrations. Tested against real Postgres (in-memory PGlite) on every run. |
| Push | **Expo Push** (sent by the server) | One API for Android (FCM) and iOS (APNs). |
| State | **Zustand** + AsyncStorage persist | Tiny, fast, offline-first. |
| Animation | **Reanimated 4** | 60 fps on the UI thread; the flame "breathes". |

## The privacy model (our promise)

```
 PHONE (yours)                                DIYA SERVER (Node + Postgres)
 ─────────────────────────────                ─────────────────────────────
 Diary text, moods, tags  ── never sent ──✗   ·
 "I lit my diya on 2026-12-05 (mood 4)"  ───▶ lit_days(user_id, day, mood)
                                              only you + your buddy can read (checked in every route)
 Friend's lit days   ◀─── GET /v1/pair ─────── pair_members, users(name)
```

- The **server never stores diary text**. It only stores which day each person lit their diya (+ optional mood).
- **Access control in the API:** every route works only on the caller's own rows (JWT `sub`) or their buddy's lit days.
- **Auth:** anonymous account on first use → long-lived JWT (HS256) kept in the phone's Keychain/Keystore (`expo-secure-store`). Phone / Google / Apple linking can be added on the same user id.
- **Abuse limits:** 120 req/min per IP, 10/min for sign-up and invite-accept, 20/min + 80/day for AI, 2 nudges/day.
- **Delete account** (`DELETE /v1/me`) removes everything server-side (store requirement).

## Data model

| Table | Purpose |
|---|---|
| `users(id, name)` | Account + display name your buddy sees |
| `pairs(id)` + `pair_members(pair_id, user_id unique)` | One jodi per user in v1 (drop the unique for groups later) |
| `invites(code, inviter, expires_at, used_by)` | `DIYA-XXXX` codes, valid for 14 days |
| `lit_days(user_id, day, mood)` | The only streak data. Realtime-enabled |
| `refills(pair_id, day)` | Oil refills (1 per pair per week, enforced in `use_refill`) |
| `push_tokens`, `nudges` | Push delivery + nudge rate limit (2 / day) |

## Key flows

1. **First open:** onboarding → name → first entry. No account needed. The app works fully offline.
2. **First server call:** the app silently calls `POST /v1/auth/anonymous` and stores the token securely.
3. **Invite (optional buddy):** `POST /v1/invites` → shares `https://diya.app/i/DIYA-XXXX`. The friend joins with `POST /v1/invites/accept` → the inviter gets a push.
4. **Nightly:** ritual saved locally → `PUT /v1/lit-days/:day` → the buddy screen pulls `GET /v1/pair` → streaks computed by `@diya/core`.
5. **Nudge:** `POST /v1/pair/nudge` → Expo Push to the buddy.

## Diya Lock

```
 JS (store) ──buildLockConfig()──▶ DiyaLock.setConfig(json) ──▶ SharedPreferences
                                                                  │
 Android AccessibilityService (DiyaLockService.kt) ◀──────────────┘ reads on change
   on TYPE_WINDOW_STATE_CHANGED: if foreground app ∈ blocked && LockRules.reason(now) != null
     → open diya://gate?reason=night|morning&app=<pkg>
```
- Rules live in `packages/core/src/lock.ts` (tested) and are mirrored in `LockRules.kt`. Keep them in sync.
- **Night:** from the chosen time (e.g. 10 pm) until 4 am, locked until tonight's ritual is done.
- **Morning:** if a plan exists for today, locked until "I'm on it" on the morning note.
- **Escape hatches:** 3 emergency unlocks / week (15 min each); turning the lock off is always possible.
- **Play Store:** Accessibility use must be declared in the Play Console (Accessibility API declaration + a video) and shown in an in-app prominent disclosure before enabling (done in `lock-setup.tsx`). The service reads no window content (`canRetrieveWindowContent=false`).
- **iOS:** FamilyControls + ManagedSettings shield + DeviceActivity extension, after Apple grants the entitlement. Until then: Shortcuts automation guide.

## AI assist
```
 app (lib/ai.ts) ──POST /v1/ai {action, payload}──▶ Diya server (src/ai.ts) ──▶ Gemini generateContent
                                                                         (JSON-schema structured output)
```
- Actions: `plan` (speech → tasks), `tidy` (voice note → clean entry + mood), `reply` (Lau's reply + tomorrow's question), `week` (coach insight).
- Opt-in (Me → AI assist) with a consent dialog. `GEMINI_API_KEY` lives only in the server's env. Content is never written to the DB; `ai_usage` counts calls only (80/day).
- Every action has an offline fallback, so the app never depends on AI being up.

## Voice
`expo-speech-recognition` (`lib/voice.ts`, `components/voice-button.tsx`): interim results while speaking, `en-IN` locale, works on Android/iOS (dev build) and the web.

## CEO plan
- `Task { day, title, startMinute, durationMin, done, doneAt, carriedFrom }`. The first 3 are priorities, max 12 per day. Editable any time (Edit button / long-press).
- Local notification at each task's start time; nightly reminder 15 min before the lock.
- `weekReport()` → completion %, on-time %, nights lit, best day, average mood, "keeps slipping".

## Streak rules (`packages/core/src/streak.ts`)
- One line = lit. Not writing *yet* today never breaks a streak.
- Jodi day counts only if **both** lit (or it was rescued by a refill).
- Missed yesterday → flame shows **dim** (gentle) and a refill can save it.
- Milestones: 3, 7, 14, 30, 50, 100, 200, 365.

## Before store release (to-do)
1. **Encrypt entries at rest:** move entries from AsyncStorage to `expo-sqlite` with SQLCipher (`useSQLCipher` is already enabled in `app.json`), key stored in `expo-secure-store`.
2. **Account upgrade:** link the anonymous account to phone OTP / Google / Apple so data survives a phone change.
3. **Encrypted backup:** optional E2E-encrypted backup blob (key derived on the phone) uploaded to the server, so diaries survive a phone change.
4. **Live buddy updates:** a push (or Server-Sent Events) when the buddy lights their diya.
5. **App Links / Universal Links:** host `/.well-known/assetlinks.json` and `apple-app-site-association` on diya.app (Next.js `public/.well-known/`).
6. **Backups:** daily `pg_dump` of the Postgres volume (e.g. a cron container), kept off-server.
6. **Voice entry:** on-device speech-to-text (`expo-speech-recognition`), kept on the device.
7. **Analytics:** PostHog with no entry content, ever.

## Scaling notes
- Hot path = `lit_days` upsert (one row per user per day): trivial for Postgres even at millions of users.
- Partner reads are indexed by primary key `(user_id, day)`.
- The API is stateless (JWT), so you can run several copies behind a load balancer; Expo Push batches up to 100 messages per request.
