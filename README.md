# 🪔 Diya: Light your diya. Unlock your day.

A private diary + "CEO" planner with an app lock. Every night your chosen apps (Instagram, YouTube…)
stay locked until you **reflect** on today, **review** today's plan and **plan tomorrow's top 3 with times**.
Each morning you get **a note from last night's you** before your first scroll.

- `apps/mobile`: the Android + iOS app (Expo)
- `apps/frontend`: **website** (landing, privacy, terms, support, delete-account, invite links): plain HTML/CSS in `public/`, served by the server
- `packages/core`: shared streak logic, types, brand colours
- `apps/server`: **Diya API (Node 22 + Fastify + MongoDB)**: accounts, buddy pairing, nudges, AI proxy
- `docs/ARCHITECTURE.md`: how it all fits together

## Run the app on your phone (5 minutes)

Requirements: [Node.js 22 LTS](https://nodejs.org) and the **Expo Go** app on your phone (Play Store / App Store).

```bash
cd diya-app
npm install
cd apps/mobile && npx expo install --fix && cd ../..   # aligns versions with Expo SDK 58
npm run mobile                             # starts Expo; scan the QR code with Expo Go
```

The app works **fully offline**. On the Today screen tap **"Load a sample week"** to explore every screen.

> Expo Go runs everything **except the real app lock** (it needs native code). For the lock, use a development build (below).

## Run the real Diya Lock (Android)

The lock lives in `apps/mobile/modules/diya-lock` (Kotlin Accessibility Service, autolinked).

**Option A: cloud build (no Android Studio needed)**
```bash
cd apps/mobile
npx eas-cli@latest login
npx eas-cli@latest build --profile development --platform android
```
Install the APK from the link on your phone, then run `npx expo start --dev-client` and open it.

**Option B: local build** (needs Android Studio + a phone with USB debugging)
```bash
cd apps/mobile
npx expo run:android
```

Then in the app: **Me → Diya Lock → Agree & turn on** → enable "Diya Lock" in Android Accessibility settings → pick apps → set the time.

**iPhone:** the hard lock needs Apple's *Family Controls (Distribution)* entitlement. Request it at
developer.apple.com/contact/request/family-controls-distribution as early as possible. Until then the app shows a 1-minute Shortcuts automation.

## Run the website

The website lives in `apps/frontend/public` (plain HTML + CSS + a little JS, no build step).
The Node server serves it on the same address as the API, so forms and invite pages call `/v1/...` directly.

```bash
npm run site         # API + website with an in-memory DB → http://localhost:7412
```

Live site: **https://diya.jasdigitaltechnologies.com** (API + static frontend on the same host).

Pages: `/` · `/privacy` · `/terms` · `/support` · `/delete-account` · `/i/DIYA-XXXX` (invite) · 404 page ·
`robots.txt` · `sitemap.xml` · `/.well-known/assetlinks.json` · `/.well-known/apple-app-site-association`.

**Before store release, finish these:**
- `hello@diya.app` / `privacy@diya.app` in the pages → your real support email
- `.well-known/assetlinks.json` → SHA-256 from Play Console → *Test and release → App integrity*
- `.well-known/apple-app-site-association` → your Apple Team ID
- Have the privacy policy and terms reviewed by a lawyer before launch (they match how the app works today).

For Play Console: **Privacy policy URL** = `https://diya.jasdigitaltechnologies.com/privacy`, **Delete account URL** = `https://diya.jasdigitaltechnologies.com/delete-account`.
Website form submissions are saved in the MongoDB `requests` collection (check it daily, or ask me to add email alerts).

## Voice typing
Tap any 🎤 mic: in tonight's reflection, or **Speak your plan** ("gym at 7, client call at 11 for an hour, call Mom in the evening") → timed tasks.
Uses on-device speech recognition (`expo-speech-recognition`, language `en-IN`, which handles Hinglish well). Like the lock, it needs a development build (not Expo Go). In the web preview it uses Chrome's speech API.

## AI assist (Gemini)
Switch it on in **Me → AI assist**. Features:
- **Speak your plan → timed tasks** (AI; offline it uses the built-in parser in `packages/core/src/parse.ts`)
- **Tidy** a rambling voice note into a clean diary line + suggested mood
- **Lau replies** after each ritual, and asks one question that becomes tomorrow night's prompt (offline: a kind built-in reply)
- **CEO coach** insight on the Week tab

The Gemini key lives **only on your server** (`GEMINI_API_KEY` in the server's `.env`), never in the app.
Text sent to AI is processed and discarded: it's never stored and never used for training. There's a limit of 80 AI calls per user per day.

## Run the server (your own Node backend)

**Local development**
```bash
# 1. MongoDB: Docker is easiest (or install MongoDB Community, or use a free Atlas cluster)
docker run -d --name diya-mongo -p 27017:27017 mongo:8
# 2. Config
cp apps/server/.env.example apps/server/.env      # set JWT_SECRET (and GEMINI_API_KEY for AI)
# 3. Run (indexes are created automatically on start)
npm run server                                     # http://localhost:7412/health  (+ website at /)
```
No MongoDB yet? `npm run site` runs the real API + website with an in-memory database (data resets on restart, fake AI).

Point the app at it with `apps/mobile/.env` → `EXPO_PUBLIC_API_URL=http://<your-laptop-IP>:7412` (your phone can't reach "localhost").

**Production (PM2 on VPS — used by GitHub Actions)**
```bash
# on the server (once)
cp apps/server/.env.example .env
# set MONGODB_URI, JWT_SECRET, GEMINI_API_KEY
# PORT=7412
# PUBLIC_URL=https://diya.jasdigitaltechnologies.com
# CORS_ORIGINS=https://diya.jasdigitaltechnologies.com

npm ci
npm run build -w server
pm2 startOrReload ecosystem.config.cjs --env production
pm2 save
```

The API serves `apps/frontend/public` on the same process. Point your reverse proxy (nginx / Caddy) at `127.0.0.1:7412`:

```
# Caddy example
diya.jasdigitaltechnologies.com {
  reverse_proxy localhost:7412
}
```

Then set the mobile app to `EXPO_PUBLIC_API_URL=https://diya.jasdigitaltechnologies.com`.

CI/CD: push to `main` → tests → rsync to `admin@154.53.42.27` → `npm ci` + build + `pm2 startOrReload` (secret: `SSH_PRIVATE_KEY`).

**API overview** (all under `/v1`, JSON, `Authorization: Bearer <token>`)
| Method | Path | What |
|---|---|---|
| POST | `/auth/anonymous` | create account (no sign-up wall) → token |
| POST | `/auth/refresh` | new token |
| GET / PATCH / DELETE | `/me` | profile, rename, delete account + data |
| PUT | `/lit-days/:day` | "I lit my diya on this day" (+ mood). The only diary data on the server |
| GET / DELETE | `/pair` | buddy status / leave |
| POST | `/invites`, `/invites/accept` | DIYA-XXXX invite codes |
| POST | `/pair/nudge`, `/pair/refill` | nudge (2/day), oil refill (1/week) |
| POST | `/push-tokens` | Expo push token |
| POST | `/ai` | AI assist: `plan`, `tidy`, `reply`, `week` |
| GET | `/health` | liveness |

## Build Android (EAS / Expo)

Expo project: [@jue17/diya](https://expo.dev/accounts/jue17/projects/diya)  
Builds point at `https://diya.jasdigitaltechnologies.com`.

```bash
# from repo root (or cd apps/mobile)
npm run build:apk              # testing APK  (profile: preview)
npm run build:aab              # Play Store AAB (profile: production)
npm run build:production-apk   # production-signed APK for sideload testing

# optional: submit latest AAB to Play Console (draft / internal track)
npm run submit:android -w mobile
```

First time only: `npx eas-cli@latest login` (already linked as `jue17`).  
Download the artifact from the Expo build page when it finishes.

## Checks

```bash
npm run typecheck
npm test                                  # core logic + 14 API tests (in-memory database)
npm run test:mongo -w server              # the same 14 API tests against your local MongoDB
```
