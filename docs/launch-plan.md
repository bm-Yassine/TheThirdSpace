# The Third Space — launch plan

Written 16 November 2026 from an audit of the code, the live site and every
screen. This is the working document: phases get ticked off here as they land.

**Where it stands in one paragraph.** The logic of the app is largely built and
unit-tested (222 tests), and the deploy pipeline works. What it is not yet is
*proven* or *finished-looking*: every signed-in flow has only ever been run
against fake data, production has no events in it, the screens speak three
different visual languages, and a handful of things you asked for (six-second
swap, weather, personality, sorting, rewards, other people's history) are
missing or half-wired. There are also a few problems that would matter on day
one of a public launch that were not on your list.

---

## 1. What the app will do at launch

Status key: **Works** = built and verified · **Finish** = built, needs the work
named · **New** = you asked for it, not built yet · **Extra** = my suggestion,
not built unless you approve it (section 5).

### Looking around (no account needed)

| Functionality | Status |
|---|---|
| **Activity view** — one activity fills the screen, with its photo or video and its song | Works |
| Swaps to the next activity every 6 seconds, the song changing with it; visible timer; hold to pause; tap for sound | New (7s today, no timer, whole track loops) |
| Ordered for *you*: interests, distance, timing, how full it is, organizer reputation, price | Works |
| …and by weather and by personality | New |
| Each activity says why it was picked ("Matches your interest in…") | Works |
| **Cards view** — blurred-background cards, search, filters (type, date, price, distance) | Works |
| Sort by soonest / nearest / price / popular | New |
| **Map view** — activities on a map, "near me" | Works |
| **Activity page** — background, soundtrack with credit, details, organizer, who is going | Works |
| Share link that previews as that activity | Works |

### Account

| Functionality | Status |
|---|---|
| Sign up and sign in with email or Google; reset password | Finish (never run end to end; screen is off-brand) |
| Email verification | Finish (sent, but nothing depends on it) |
| Onboarding: pick interests, allow location | Works |
| Onboarding: four taps about how you like to go out (personality) | New |
| Edit profile and photo; delete account and all data | Works |

### Joining

| Functionality | Status |
|---|---|
| Join instantly, or request when the organizer approves people | Finish (logic tested; never run against the real database) |
| Waitlist when full, automatic promotion when a place frees up | Finish (same) |
| Leave an activity | Finish (same) |
| Pay to join a paid activity, in euros | Finish (US dollars today; terms must say the platform collects) |
| Save activities to favourites | Works |

### Hosting

| Functionality | Status |
|---|---|
| Create: title, type, date, time, duration, place (searchable map), capacity, approval, tags (suggested for you) | Works on the form; saving has never succeeded in production |
| Background: your own photo or video, or one from the library of 36 covers | Works |
| Song: from the library of 14 tracks, or your own file | Works |
| Choose *which* six seconds of the song plays, and hear it | New (a "seconds" number field today) |
| Edit, cancel, reopen | Finish |
| Manage requests: approve, decline, see who has paid, message people | Finish |

### People

| Functionality | Status |
|---|---|
| Chat one-to-one with an organizer or attendee | Finish (no way to see you have an unread message) |
| Rate people after an activity ends — attendees rate the host and each other, the host rates attendees | Finish |
| See anyone's history: what they hosted, what they went to, what people say about them | New (hosts only today; attendees have no page) |
| Report or block someone | Works to submit; nobody can review reports |
| Rewards for going to things | New — mechanics need your approval (section 5) |

### Notifications

| Functionality | Status |
|---|---|
| In-app: approved, declined, promoted off the waitlist, cancelled, new message | Works |
| Phone push (native builds) | Built, untested on a device |
| Reminder before an activity; "rate your last activity" | Defined, never sent — Extra |

---

## 2. Audit — your list against reality

1. **Six-second swap.** The timer is 7000 ms. The song loops the whole track
   from its start point rather than playing a six-second clip. No timer is
   shown and there is no hold-to-pause.
2. **Weather.** The ranking has a slot for it and a tested penalty function,
   but nothing ever fetches a forecast, so it is always empty. Activities also
   do not record whether they are outdoors.
3. **Personality.** Nothing collects it. The profile stores interests only.
4. **Cards sorting.** Filtering exists; there is no sort control at all.
5. **Other people's history.** `organizer_info` is the only public profile, and
   only organizers are linked to it. Attendees in a list cannot be opened.
6. **Rewards.** Nothing exists.
7. **Emoji.** 72 lines. Six are live UI (empty states in Chats, Favourites and
   Map, the heart burst and a default description in the feed, a remove
   button); nine are stored on rating qualities; the rest are sample data.
8. **Icons.** Two families: 10 custom icons in the navigation's style and
   about 50 Lucide icons at a lighter weight everywhere else.
9. **Identity.** Three visual languages — the dark glass feed and onboarding,
   white utility pages for everything else, and a flat indigo sign-in screen.
   No brand typeface, no colour for categories, no shared components.
10. **Chat.** Text only, no unread state anywhere.

## 3. Audit — launch problems that were not on your list

| # | Problem | Why it matters |
|---|---|---|
| B1 | **The real backend has never been exercised end to end.** Every signed-in screen was verified in demo mode, which swaps in a fake data layer. Production has 0 events. | The first real sign-up, create, join, chat and rating will be the first time that code and the security rules meet. Your failed attempt to create an event was this. |
| B2 | **Any signed-in user can read every other user's email address.** The whole `users` document is readable, and it contains `email`. | A privacy breach under GDPR, and trivially scrapable. |
| B3 | **Payments go to you, not to the organizer.** Checkout charges into the platform's own Stripe account, in US dollars. There is no payout to the host and no refund when a host cancels. | In Paris, in dollars, with you holding strangers' ticket money, this is a legal and trust problem, not a missing feature. |
| B4 | **The website is a phone layout stretched across a monitor.** At 1440 px the profile is one long line of tiny text and the feed's buttons run edge to edge. | It "already has a website", and this is what a visitor on a laptop sees. |
| B5 | The checkout accepts a return address from the caller without checking it. | A crafted link could send someone to another site after paying. |
| B6 | No error boundary and no error reporting. | One uncaught error is a white screen, and you would never hear about it. |
| B7 | Reports are written to the database and never surface anywhere. | Moderation exists in name only. |
| B8 | 4 accessibility labels across 142 buttons; no reduced-motion handling. | Screen readers get "button, button, button"; animation cannot be turned down. |
| B9 | No 404 page, `robots.txt` or sitemap. Expo template files and a sample-data file full of emoji still ship. The web bundle is 5.1 MB. | Polish and load time. |
| B10 | No App Check or rate limiting. | Anyone can script sign-ups, events or messages. |
| B11 | Storage rules exist in the repo; whether they are deployed is unverified. | If not, uploads fail or the bucket is open. |

---

## 4. The plan

Each phase ends with the app deployable and with a stated proof.

### Phase 0 — A test bed, so "works" means something

- [ ] Point the app at the Firebase emulators (auth, database, storage) behind a flag
- [ ] A seed script: a handful of accounts and activities in known states
- [ ] Walk every flow as real test accounts in a browser: sign up → onboard →
      create → join → request/approve → waitlist/promote → leave → chat → end
      the activity → rate both ways → delete account
- [ ] Security-rule tests for every collection, including "user A cannot read user B's private data"
- **Proof:** a pass/fail table of every flow, and every failure fixed.
- **Needs you:** Java and the Firebase tools installed (section 6). Without
  them I can keep verifying screens in demo mode, but not the real data path.

### Phase 1 — Safe to open to the public (no visible redesign)

- [ ] B2: split the public profile (name, photo, bio, interests, stats) from private data (email); rules to match
- [ ] B5: only accept return addresses on our own domains
- [ ] B3: euros everywhere; terms state that the platform collects and passes on; refunds manual
- [ ] B6: error boundary with a way back; server-side error logging
- [ ] B9: 404 page, `robots.txt`, sitemap; delete template leftovers and shipped sample data
- [ ] B11: verify rules deployment with you
- **Proof:** rule tests from Phase 0; a second account cannot fetch the first one's email.

### Phase 2 — One identity

Direction: **Dusk**, as mocked in `design/identity/proposal.html`.

- [ ] Tokens: ground, surfaces, three hues (coral, indigo, mint) with one job each, type scale, radii, motion durations
- [ ] Typeface: Space Grotesk for titles and numbers, Inter for text
- [ ] One icon set on the navigation's grid (24, 2.5 stroke, round caps) — replaces Lucide and every emoji; includes drawn icons for the 12 categories and 10 rating qualities
- [ ] The ring: one component for the six-second timer, levels and loading
- [ ] Shared pieces: screen frame, header, button, chip, card, sheet, field, empty state (drawn, not emoji)
- [ ] Motion: screen transitions, press feedback, list entrances, the join moment — all respecting reduced motion
- [ ] A real desktop layout: centred column for pages, phone-proportioned feed with context beside it (B4)
- [ ] Repaint every screen: sign in/up, onboarding, feed, cards, map, activity page, create, manage, favourites, chats, notifications, profile, public profile, payment, rating, legal
- **Proof:** screenshots of all 16 screens at phone and desktop width; zero emoji and zero Lucide imports in `app/` and `components/` (enforced by a test).

### Phase 3 — The feed and the cards, as you described them

- [ ] Six-second advance, with the bar and ring timer; hold to pause; swipe still works
- [ ] The song plays as a six-second clip from the chosen moment, fading in and out with the swap
- [ ] In Create: pick the moment on a simple strip and hear exactly what the feed will play
- [ ] Weather: forecast from Open-Meteo (free, no key, no account) for the activity's time and place; an "outdoors" switch on activities, pre-set from the type; rain pushes outdoor activities down and a clear day lifts them, with the reason shown
- [ ] Personality: four taps in onboarding, editable in the profile —
      *small groups ↔ big crowds · calm ↔ high energy · last-minute ↔ planned ahead · familiar ↔ something new*.
      Matched against what an activity already says about itself (capacity, type, how soon it is, whether you have been to that kind before), so hosts answer nothing extra
- [ ] Cards: sort control — soonest, nearest, price, popular
- **Proof:** unit tests for the ranking features and sort orders; a timed recording of the feed advancing at 6.0 s; weather verified against a live forecast.

### Phase 4 — People

- [ ] A public profile for everyone: what they hosted, what they went to, what people say about them; reachable from every avatar
- [ ] Unread dots on conversations and a count on the chat tab
- [ ] Stamps and levels, shown on the profile and as the ring around the avatar
- [ ] Familiar faces on activities; the next pick offered straight after rating
- [ ] Email: a morning reminder for today's activities, a prompt to rate yesterday's, a weekly "three for your weekend" (one daily scheduled job — the free Vercel plan allows daily, not hourly)
- [ ] Verified email required to create an activity or to message someone first
- [ ] Moderation page, visible to you only: reports, hide an activity, suspend an account
- **Proof:** Phase 0 walkthrough extended; rule tests for what a stranger can and cannot see.

### Phase 5 — Launch

- [ ] Accessibility pass: a label on every control, contrast check, keyboard path on web (B8)
- [ ] Load time: route splitting, bundle under control (B9)
- [ ] Abuse controls: App Check, sensible limits (B10)
- [ ] Full regression of the Phase 0 walkthrough on the production build
- [ ] Launch checklist with you: live keys, key restrictions, first real activities
- **Proof:** the walkthrough table, all green, on production.

---

## 5. Extras — not built unless you say yes

**Rewards (you asked for the outcome; these are the mechanics I would propose)**

| | What the person sees | Cost |
|---|---|---|
| R1 **Weekly rhythm** | "4 weeks running" — go to at least one thing a week to keep it. Gentle: it pauses rather than shaming you | Small |
| R2 **Stamps and levels** | Drawn stamps for firsts and milestones (first activity, three different types, first time hosting, 10, 25…); a level — Newcomer, Regular, Local, Pillar — shown as the ring around your avatar | Medium |
| R3 **Familiar faces and what's next** | "Two people you have met are going" on activities; after you rate, the next activity picked for you is offered straight away | Medium |
| R4 **Reminders and a weekly nudge** | "Starts in 2 hours", "Rate last night", and a weekly "three for your weekend". Needs a scheduled job on Vercel | Medium |

**Other**

| | What | Cost |
|---|---|---|
| X1 Group chat per activity | Everyone going can talk before and after | Medium |
| X2 Web push | Notifications in the browser when the tab is closed (needs a service worker and keys) | Medium |
| X3 French | The app in French as well as English, following the device | Large |
| X4 Moderation page | A private page where you see reports and can hide an activity or suspend an account | Medium |
| X5 Unread dots in chat | A dot on the conversation and a count on the tab | Small |
| X6 Verified email to host | Must confirm your email before creating an activity or messaging first | Small |
| X7 Error reporting service | Sentry (or similar) so crashes reach you. Needs an account | Small |
| X8 Native app builds | iOS and Android store submissions. Needs Apple and Google developer accounts | Large |

## 6. Things only you can do

| When | What | Why |
|---|---|---|
| Now | `brew install openjdk` and `npm install -g firebase-tools` | Lets me run the real data layer locally with test accounts (Phase 0). I cannot sign in to real accounts, so this is the only way I can test signed-in flows myself |
| Now | Try creating an activity on the live site | Alerts work now; whatever blocks you will say so. Tell me the message |
| Phase 1 | `firebase deploy --only firestore:rules,firestore:indexes,storage` after I change the rules | Rules only take effect when deployed from your account |
| Phase 1 | Google Cloud Console → restrict the Firebase web API key to your domains | The real fix for the key warning you were emailed about |
| Phase 5 | Firebase Console → enable App Check (reCAPTCHA Enterprise key for the web app) | Abuse control (B10) |
| Phase 5 | Stripe → switch to live keys in Vercel, if paid activities ship | Test keys cannot take real payments |
| Before launch | Create the first 10–15 real activities, or invite hosts who will | An empty feed is the worst possible first impression |
| Phase 4 | Create a Resend account, verify `thethirdspaceapp.com` as a sending domain, add `RESEND_API_KEY` to Vercel | Reminder and weekly emails cannot send without it. Free tier is enough |
| Phase 4 | Tell me your own account's email, to mark it as the moderator | The moderation page must only open for you |
| Optional | Listen to the 14 library tracks and tell me which to drop | I verified their licences, not their sound |

## 7. Decisions — made 16 November 2026

1. **Visual direction: Dusk.** Dark from sign-in to profile, raised glass surfaces.
2. **Paid activities: in euros, collected by the platform.** Ticket money lands
   in your Stripe account and you pay hosts yourself. The terms have to say so
   plainly. Refunds when a host cancels are manual, from your Stripe dashboard,
   unless you later ask for them to be automatic.
3. **Rewards approved:** stamps and levels (R2), familiar faces and what's
   next (R3), reminders and a weekly nudge (R4). **Not** the weekly streak (R1).
4. **Other extras approved:** unread dots in chat (X5), moderation page (X4),
   verified email to host (X6).
5. **Notifications outside the app are by email only for now** — no browser
   push (X2 declined). Reminders and the weekly nudge are emails; the in-app
   bell stays. Needs an email-sending account (section 6).
6. **Not approved, not planned:** group chat (X1), French (X3), error-reporting
   service (X7), native store builds (X8).

## 8. Done means

- Every row in section 1 is **Works**, proven by the Phase 0 walkthrough on the production build
- No emoji, one icon family, one visual language, at phone and desktop width
- A stranger cannot read anyone's private data (rule tests)
- You have created an activity on the live site, someone else has joined it, you have chatted, and after it ended you rated each other
