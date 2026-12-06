# 🪔 Diya: Light your diya. Unlock your day.

A private diary + "CEO" planner with an app lock. Every night your chosen apps (Instagram, YouTube…)
stay locked until you **reflect** on today, **review** today's plan and **plan tomorrow's top 3 with times**.
Each morning you get **a note from last night's you** before your first scroll.

- `apps/mobile`: the Android + iOS app (Expo)
- `apps/web`: website (landing + invite links) (Next.js)
- `packages/core`: shared streak logic, types, brand colours
- `supabase`: database, security rules, server functions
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

```bash
npm run web          # http://localhost:3000   (invite page: /i/DIYA-TEST)
```

## Voice typing
Tap any 🎤 mic: in tonight's reflection, or **Speak your plan** ("gym at 7, client call at 11 for an hour, call Mom in the evening") → timed tasks.
Uses on-device speech recognition (`expo-speech-recognition`, language `en-IN`, which handles Hinglish well). Like the lock, it needs a development build (not Expo Go). In the web preview it uses Chrome's speech API.

## AI assist (Gemini)
Switch it on in **Me → AI assist**. Features:
- **Speak your plan → timed tasks** (AI; offline it uses the built-in parser in `packages/core/src/parse.ts`)
- **Tidy** a rambling voice note into a clean diary line + suggested mood
- **Lau replies** after each ritual, and asks one question that becomes tomorrow night's prompt (offline: a kind built-in reply)
- **CEO coach** insight on the Week tab

The Gemini key lives **only on the server** (Supabase edge function `ai`), never in the app:
```bash
npx supabase secrets set GEMINI_API_KEY=your-key            # from aistudio.google.com
npx supabase secrets set GEMINI_MODEL=gemini-3.8-flash      # optional
npx supabase functions deploy ai
```
Text sent to AI is processed and discarded: it's never stored and never used for training. There's a limit of 80 AI calls per user per day.

## Turn on the backend (pairing + AI)

1. Create a free project at [supabase.com](https://supabase.com) and enable **Anonymous sign-ins** (Auth → Providers).
2. Install the CLI and push the schema + functions:
   ```bash
   npx supabase login
   npx supabase link --project-ref <your-project-ref>
   npx supabase db push
   npx supabase functions deploy invite-create invite-accept nudge ai
   ```
3. Copy `apps/mobile/.env.example` to `apps/mobile/.env` and fill in your project URL + anon key.

## Build for the stores

```bash
cd apps/mobile
npx eas-cli@latest build --platform android   # .aab for Play Store
npx eas-cli@latest build --platform ios       # needs an Apple Developer account
```

## Checks

```bash
npm run typecheck
node --experimental-strip-types packages/core/src/streak.test.ts
```
