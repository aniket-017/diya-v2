# Diya: Architecture

**Product (v0.2):** private diary + nightly "CEO" ritual (reflect → review → plan tomorrow's top 3 with times) + Diya Lock (apps stay locked until the ritual is done; morning note before the first scroll). The accountability buddy is optional.

**Goal:** one codebase for Android + iOS, a website now (landing and invite links) that can grow into a web app later, and a backend that never sees diary text.

```
diya/
├─ apps/
│  ├─ mobile/      Expo SDK 58 (React Native 0.88): Android + iOS (+ web preview)
│  └─ web/         Next.js 16: landing page, invite links (/i/CODE), later the web app
├─ packages/
│  └─ core/        Shared TypeScript: types, streak rules, dates, brand tokens (tested)
├─ supabase/
│  ├─ migrations/  Postgres schema + Row Level Security + RPCs
│  └─ functions/   Edge functions: invite-create, invite-accept, nudge
└─ docs/
```

## Why this stack

| Layer | Choice | Why |
|---|---|---|
| Mobile | **Expo + React Native + Expo Router** | One TypeScript codebase → Android, iOS (and web). File-based routing. EAS builds both stores without needing a Mac. OTA updates for quick fixes. |
| Web | **Next.js** | SEO landing page, fast invite pages, and room to grow into a web diary later. Shares `@diya/core` with the app. |
| Shared logic | **`@diya/core`** | Streak rules live in ONE place, used by the app, the website and (later) server checks. Unit-tested. |
| Backend | **Supabase** (Postgres, Auth, Edge Functions, Realtime) | Managed Postgres with Row Level Security = privacy enforced in the database. Anonymous auth for no-sign-up onboarding. Realtime makes the friend's diya light up live. Generous free tier. |
| Push | **Expo Push** (via edge functions) | One API for Android (FCM) and iOS (APNs). |
| State | **Zustand** + AsyncStorage persist | Tiny, fast, offline-first. |
| Animation | **Reanimated 4** | 60 fps on the UI thread; the flame "breathes". |

## The privacy model (our promise)

```
 PHONE (yours)                                SERVER (Supabase)
 ─────────────────────────────                ─────────────────────────────
 Diary text, moods, tags  ── never sent ──✗   ·
 "I lit my diya on 2026-12-05 (mood 4)"  ───▶ lit_days(user_id, day, mood)
                                              RLS: only you + your jodi can read
 Friend's lit days   ◀─── my_pair() RPC ───── pair_members, profiles(name)
```

- The **server never stores diary text**. It only stores which day each person lit their diya (+ optional mood).
- **Row Level Security:** you can read only your own rows and your paired friend's rows.
- `pairs`, `invites` and `nudges` are written only by edge functions (service role) with checks.

## Data model

| Table | Purpose |
|---|---|
| `profiles(id, name)` | Display name your friend sees |
| `pairs(id)` + `pair_members(pair_id, user_id unique)` | One jodi per user in v1 (drop the unique for groups later) |
| `invites(code, inviter, expires_at, used_by)` | `DIYA-XXXX` codes, valid for 14 days |
| `lit_days(user_id, day, mood)` | The only streak data. Realtime-enabled |
| `refills(pair_id, day)` | Oil refills (1 per pair per week, enforced in `use_refill`) |
| `push_tokens`, `nudges` | Push delivery + nudge rate limit (2 / day) |

## Key flows

1. **First open:** onboarding → name → first entry. No account needed. The app works fully offline.
2. **Invite:** the app calls `invite-create` (anonymous session is created silently) → shares `https://diya.app/i/DIYA-XXXX` on WhatsApp.
3. **Friend taps the link:** App Link / Universal Link opens the app (or the web page shows store buttons + code) → `invite-accept` creates the pair → the inviter gets a push.
4. **Daily:** write a line → saved locally → `lit_days` upsert → the friend's app updates live via Realtime → the streak is computed by `@diya/core`.
5. **Nudge:** `nudge` function → Expo Push to the friend.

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
 app (lib/ai.ts) ──supabase.functions.invoke('ai', {action, payload})──▶ edge fn `ai` ──▶ Gemini generateContent
                                                                         (JSON-schema structured output)
```
- Actions: `plan` (speech → tasks), `tidy` (voice note → clean entry + mood), `reply` (Lau's reply + tomorrow's question), `week` (coach insight).
- Opt-in (Me → AI assist) with a consent dialog. The key is a server secret. Content is never written to the DB; `ai_usage` counts calls only (80/day).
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
3. **Encrypted backup:** optional E2E-encrypted backup blob (client-side key) to Supabase Storage.
4. **Realtime subscription** to `lit_days` for the partner (the hook point is in `lib/api.ts`).
5. **App Links / Universal Links:** host `/.well-known/assetlinks.json` and `apple-app-site-association` on diya.app (Next.js `public/.well-known/`).
6. **Voice entry:** on-device speech-to-text (`expo-speech-recognition`), kept on the device.
7. **Analytics:** PostHog with no entry content, ever.

## Scaling notes
- Hot path = `lit_days` upsert (one row per user per day): trivial for Postgres even at millions of users.
- Partner reads are indexed by primary key `(user_id, day)`.
- Edge functions are stateless; Expo Push batches up to 100 messages per request.
