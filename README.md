# The Third Space

**Find what's happening around you.** A mobile-first event discovery app — scroll a full-screen feed of local events, join them, chat with organizers, and rate each other afterwards.

**Live:** [thethirdspaceapp.com](https://thethirdspaceapp.com) · **Design:** [`design/`](design/) — Figma to shipped app, all in-house

> **About this repo.** This is a project I designed, built, set down, and have since picked back up and substantially reworked. The interface was designed from scratch in Figma before any code existed — that work lives in [`design/`](design/). The application layer has since been rebuilt around a real scheduling model, transactional event participation, and a tested state machine. [`ROADMAP.md`](ROADMAP.md) tracks what is done and what is next.

> The name comes from the sociological idea of a *third place* — the spaces beyond home (first) and work (second) where community actually happens.

---

## What it does

| | |
|---|---|
| **Discover** | One activity fills the screen and swaps every six seconds, song included. Ordered by interests, weather, personality, distance and familiar faces, and it says why. Also as cards to search, filter and sort, and on a map. No account needed. |
| **Create** | Day, time, length, place and tags. A photo, a video or a library cover, and a song with the six seconds chosen by ear. |
| **Join** | Instantly, on approval, or from a waitlist that moves by itself. The exact address comes with your place. |
| **Pay** | Stripe Checkout in euros, with the price read server-side so it can't be tampered with. Nobody is on the list until they have paid. |
| **Host** | Approve or decline, edit, call off, message people. Everyone affected is told. |
| **Chat** | Realtime one-to-one messaging, with unread dots. |
| **Rate** | Afterwards, hosts and guests say what stood out about each other. |
| **Come back** | Stamps, levels, a public history, people you've met, and a next pick after every rating. |
| **Stay safe** | Blocking works both ways, with a list to undo it. Reports, takedowns and suspensions on a private moderation page. |

---

## Tech

| Layer | Choice |
|---|---|
| Framework | Expo SDK 54 · React Native 0.81 · one codebase for web, iOS, Android |
| Routing | Expo Router v6 (file-based) |
| Language | TypeScript |
| Data | Firebase — Auth, Firestore, Storage |
| Payments | Stripe Checkout via Vercel serverless functions |
| Email | Resend, from one daily job and from the events themselves |
| Hosting | Vercel static export + `/api` functions |
| Maps | Custom OpenStreetMap tile renderer (no API key, works on web *and* native) |

---

## Architecture notes

A few decisions worth calling out, because they're the ones that took thought.

**Participation is decided on the server.** Attendees live in `events/{id}/participants/{uid}`. Joining, approving, paying, leaving and waitlist promotion run inside Firestore transactions in `api/_participation.ts`, which move the counters with them, so two people can't take the last place. It used to run in the browser, where promoting the next person meant writing to *their* record, which the rules rightly refuse.

**The state machine is separate from the database.** `lib/participation.ts` holds the join, promote and counter decisions as pure functions. The server applies them, and the tests run both against an in-memory Firestore, including a check that counters return to zero across every transition and its reverse.

**A payment counts once.** Stripe can deliver the same event twice, and the success page reports it too. Both go through one transaction keyed on the checkout session, so a repeat does nothing, and money that arrives after a place is gone is listed as owed back.

**An address is its own record.** An activity is public, so it carries only the area and a position rounded to about a kilometre. The exact place sits in a document of its own, which the rules open to the host and to people with a confirmed place.

**One palette, two modes.** Colours are CSS variables set before the first paint from the device's own light or dark setting. Tests check their contrast, and fail on emoji, borrowed icons or a stray hex value.

**Auth is resolved before it's read.** Firebase restores a web session asynchronously from IndexedDB, so a synchronous `getCurrentUser()` on mount returns `null` for a signed-in user. `lib/auth.tsx` exposes an `initializing` flag; no screen treats "no user" as signed-out until Firebase has actually decided.

**Reputation is computed on read.** Denormalising it onto the user document would mean the *rater* writing to the *ratee's* profile, which needs a security rule loose enough to let anyone forge someone else's reputation. A single indexed query is cheaper than that trade.

**Scheduling degrades gracefully.** Events carry `startsAt`/`endsAt`/`durationMinutes`. Documents created before that existed only had free-text `date`/`time`, so `lib/eventTime.ts` reads the new fields first and parses the old strings as a fallback — old events still sort and render.

**The map has no API key.** `react-native-maps` has no web implementation and the Google Maps JS API needs a billed key. Raster tiles are just images, so a small Web Mercator projection plus `<Image>` gives one map that renders identically on web, iOS and Android.

---

## Running it

```bash
npm install
cp .env.example .env.local
npx expo start
```

Press `w` for web, `i` for iOS, `a` for Android.

To explore every screen without an account or a database, set `EXPO_PUBLIC_DEMO_MODE=true` in `.env.local` and restart. Demo data never mixes with real data.

```bash
npm test        # logic, server and visual identity tests
npm run typecheck
npm run lint
```

The security rules and every signed-in flow run against a throwaway Firebase on your own machine. It needs Java and the Firebase tools (`npm install -g firebase-tools`), and never touches the live project.

```bash
npm run test:local   # rules and flows, about 20 seconds
npm run local        # the whole site with test accounts, on http://localhost:5055
```

---

## Configuration

All client config lives in `.env.local` — see [`.env.example`](.env.example). Everything prefixed `EXPO_PUBLIC_` is bundled into the client, so only publishable values go there. `EXPO_PUBLIC_RECAPTCHA_SITE_KEY` belongs only in Vercel: it switches App Check on, and the key works only on the live domain.

Server-side secrets are Vercel environment variables with **no** `EXPO_PUBLIC_` prefix:

| Variable | Purpose |
|---|---|
| `STRIPE_SECRET_KEY` | Creating Checkout Sessions |
| `STRIPE_WEBHOOK_SECRET` | Verifying webhook signatures |
| `FIREBASE_SERVICE_ACCOUNT_B64` | Base64-encoded service account JSON for the Admin SDK |
| `RESEND_API_KEY` | Sending email. Without it nothing is sent |
| `CRON_SECRET` | Guards the daily job and signs unsubscribe links |
| `MODERATOR_EMAILS` | Who may open `/moderation` |
| `EMAIL_FROM` | Optional sender address |

### Firestore

Rules and indexes are version-controlled:

```bash
npm run deploy:rules
```

Rules are written so that people write only their own documents, email addresses stay private, an activity's address is for people with a place, participation and payments change only through the server, hosting needs a confirmed email, and messages can't be altered once sent.

---

## Project structure

```
app/                      Screens (Expo Router file-based routing)
components/
  home/                   Activity view, cards and map
  ui/                     Buttons, sheets, fields: the shared pieces
  glyphs.ts, Icon.tsx     The icon set
constants/palette.ts      Every colour, in both modes
lib/                      Logic with no screen attached, and its tests
  recommend.ts            Orders the feed
  participation.ts        Join, promote and counter decisions
Backend/firebase.ts       Firebase setup and what the browser may read or write
api/                      Vercel functions: joining, payments, email, moderation
local/                    Tests and a test site on a local Firebase
firestore.rules           Security rules
```

---

## Status

Everything above is built. 378 tests cover the logic, the server and the visual identity, and 68 more run the security rules and every signed-in flow against a local Firebase. What is left is the launch itself.

[`ROADMAP.md`](ROADMAP.md) has what is next and the known limitations.

---

## Design

The interface was designed from scratch in Figma before any code was written — the discovery feed, the floating navigation, the event creation flow and the rating screens.

**[→ Read the design case study in `design/`](design/README.md)** — the three-view discovery model, the four commitment states, the design system, and what changed between the wireframe and the shipped product.
