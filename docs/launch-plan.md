# The Third Space — launch plan

Written 16 November 2026 from an audit of the code, the live site and every
screen. This is the working document: phases get ticked off here as they land.

**Where it stands, 30 December 2026.** Everything you asked for and every extra
you approved is built. Every flow now runs against a real database and the real
security rules, on a local copy with test accounts: 81 tests, plus a walk
through the site in a browser. Another 408 tests cover the logic and the look.
The first version is live since 30 December. Not seen yet on the live site: a
real email arriving, a pretend payment, and the moderation page, which all need
your own sign-in.

---

## 1. What the app does

**Built** = done and tested, on a local copy of the database where it needs one.
Walking through it on the live site is the last part of Phase 5.

### Looking around (no account needed)

| Functionality | Status |
|---|---|
| **Activity view**: one activity fills the screen with its photo or video, and swaps every 6 seconds together with its song. Hold or pause to stop, swipe to move, tap for sound | Built |
| Ordered by interests, distance, personality, timing, weather, people you've met, how full it is, the host's reputation and novelty. Says why each one is there | Built |
| **Cards**: blurred backgrounds, search, filters, and sorting by soonest, nearest or popular | Built |
| **Map** with "near me". Pins show the area, not the address | Built |
| **Activity page**: song with its credit, forecast for outdoor things, host, who is going. The exact address shows only once you have a place | Built |
| Share link that previews as that activity | Built |

### Account

| Functionality | Status |
|---|---|
| Sign up and in with email or Google, reset password, and land back where you were | Built |
| Confirmed email needed to host or to message someone first | Built |
| Onboarding: interests, four taps on how you like to go out, location | Built |
| Edit profile and photo; delete account and all data | Built |

### Joining

| Functionality | Status |
|---|---|
| Join instantly, ask the host, or wait in line. The next person moves up by themselves | Built |
| Give up a place | Built |
| Paid activities in euros: paying is what puts someone on the list. Money owed back is listed for you | Built, proven locally with a stand-in for Stripe; the live site is still in Stripe's test mode |
| Save for later | Built |

### Hosting

| Functionality | Status |
|---|---|
| Create: name, type, day, time, length, place, places, approval, tags | Built |
| One photo or video, yours or one of 36 covers; a song, yours or one of 14, with the six seconds chosen by ear | Built |
| Edit, call off, reopen; everyone with a place is told | Built |
| Approve, decline, message people | Built |

### People

| Functionality | Status |
|---|---|
| One-to-one chat, with unread dots | Built |
| Rate each other afterwards | Built |
| Anyone's history: hosted, been to, what people say | Built |
| **Rewards**: 12 stamps, four levels as a ring around your picture, familiar faces, and a next pick after rating | Built |
| Report someone | Built |
| Block someone: neither sees the other's activities, they can't join or write, and they lose any place at yours. They aren't told | Built |
| See who you have blocked, and unblock them | Built |

### Hearing about things

| Functionality | Status |
|---|---|
| Inbox in the app | Built |
| Email: today's activities, rating prompts, three ideas for the weekend (Thursdays), news about your places, new messages. Can be turned off | Built. The email account is set up; no real email seen yet |
| Phone push (native apps only) | Built, untested on a device |

### For you only

| Functionality | Status |
|---|---|
| `/moderation`: reports, take down or restore an activity, suspend or restore an account, refunds owed with links to Stripe | Built, needs `MODERATOR_EMAILS` |

---

## 2. Audit — your list against reality

*As found on 16 November. All ten are fixed.*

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

*As found on 16 November. Fixed: B1 to B9 (B2 takes effect when the rules are
deployed; B3 in part: euros and a refund list, while payouts to hosts are by
hand). Nearly done: B10. App Check works on the live site since 30 December and still has
to be enforced; the daily limits are built, and hold once the rules are deployed. B11 is settled: the live storage refuses
strangers.*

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

- [x] Point the app at the Firebase emulators (auth, database, storage) behind a flag
- [x] A seed script: a handful of accounts and activities in known states
- [x] Walk every flow as real test accounts in a browser: sign up → onboard →
      create → join → request/approve → waitlist/promote → leave → chat → end
      the activity → rate both ways → delete account
- [x] Security-rule tests for every collection, including "user A cannot read user B's private data"
- **Proof:** `npm run test:local`, 81 of 81 on 30 December. It found two faults
  that would have reached people; both are fixed (section 9). To click around
  yourself: `npm run local`, then http://localhost:5055.

### Phase 1 — Safe to open to the public (no visible redesign)

- [x] B2: split the public profile (name, photo, bio, interests, stats) from private data (email); rules to match
- [x] B5: only accept return addresses on our own domains
- [x] B3: euros everywhere; terms state that the platform collects and passes on; refunds manual
- [x] B6: error boundary with a way back; server-side error logging
- [x] B9: 404 page, `robots.txt`, sitemap; delete template leftovers and shipped sample data
- [ ] B11: verify rules deployment with you
- **Proof:** rule tests from Phase 0; a second account cannot fetch the first one's email.

### Phase 2 — One identity

Direction: **Dusk and Daylight**, following the device's own setting.

- [x] Tokens: ground, surfaces, three hues (coral, indigo, mint) with one job each, type scale, radii, motion durations
- [x] Typeface: Space Grotesk for titles and numbers, Inter for text
- [x] One icon set on the navigation's grid (24, 2.5 stroke, round caps) — replaces Lucide and every emoji; includes drawn icons for the 12 categories and 10 rating qualities
- [x] The ring: one component for the six-second timer, levels and loading
- [x] Shared pieces: screen frame, header, button, chip, card, sheet, field, empty state (drawn, not emoji)
- [x] Motion: screen transitions, press feedback, list entrances, the join moment — all respecting reduced motion
- [x] A real desktop layout: centred column for pages, phone-proportioned feed with context beside it (B4)
- [x] Repaint every screen: sign in/up, onboarding, feed, cards, map, activity page, create, manage, favourites, chats, notifications, profile, public profile, payment, rating, legal
- **Proof:** screenshots of all 16 screens at phone and desktop width; zero emoji and zero Lucide imports in `app/` and `components/` (enforced by a test).

### Phase 3 — The feed and the cards, as you described them

- [x] Six-second advance, with the bar and ring timer; hold to pause; swipe still works
- [x] The song plays as a six-second clip from the chosen moment, fading in and out with the swap
- [x] In Create: pick the moment on a simple strip and hear exactly what the feed will play
- [x] Weather: forecast from Open-Meteo (free, no key, no account) for the activity's time and place; an "outdoors" switch on activities, pre-set from the type; rain pushes outdoor activities down and a clear day lifts them, with the reason shown
- [x] Personality: four taps in onboarding, editable in the profile —
      *small groups ↔ big crowds · calm ↔ high energy · last-minute ↔ planned ahead · familiar ↔ something new*.
      Matched against what an activity already says about itself (capacity, type, how soon it is, whether you have been to that kind before), so hosts answer nothing extra
- [x] Cards: sort control — soonest, nearest, price, popular
- **Proof:** unit tests for the ranking features and sort orders; a timed recording of the feed advancing at 6.0 s; weather verified against a live forecast.

### Phase 4 — People

- [x] A public profile for everyone: what they hosted, what they went to, what people say about them; reachable from every avatar
- [x] Unread dots on conversations and a count on the chat tab
- [x] Stamps and levels, shown on the profile and as the ring around the avatar
- [x] Familiar faces on activities; the next pick offered straight after rating
- [x] Email: a morning reminder for today's activities, a prompt to rate yesterday's, a weekly "three for your weekend" (one daily scheduled job — the free Vercel plan allows daily, not hourly)
- [x] Verified email required to create an activity or to message someone first
- [x] Moderation page, visible to you only: reports, hide an activity, suspend an account
- **Proof:** Phase 0 walkthrough extended; rule tests for what a stranger can and cannot see.

### Phase 5 — Launch

- [x] Accessibility pass: labels, states, contrast, keyboard, dialogs. An automated WCAG AA check is clean on every page, in both modes (B8)
- [x] Load time: the download went from 858 KB to 621 KB compressed by dropping libraries nothing used. Loading each screen separately is still possible later (B9)
- [x] Daily limits: 10 new activities and 200 messages per person (B10)
- [ ] App Check enforced (B10)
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

In this order. The details of each step are in [`next-steps.md`](next-steps.md).

| | What | Why |
|---|---|---|
| 1 | Java and the Firebase tools | Done, 29 December |
| 2 | Add `EXPO_PUBLIC_RECAPTCHA_SITE_KEY` in Vercel, then push | Done, 30 December. The live server answers properly again (section 9) |
| 3 | In Vercel: `MODERATOR_EMAILS`, and `CRON_SECRET` (any long random text) | Done, 30 December |
| 4 | Resend account, verify `thethirdspaceapp.com`, then `RESEND_API_KEY` in Vercel | Set up 30 December; no real email seen yet. The free plan sends 100 a day |
| 5 | Google Cloud Console: restrict the Firebase web key to your domains | Done, 30 December. Other sites are refused |
| 6 | Firebase Console: enforce App Check for Firestore and Storage, once nearly all requests show as verified | Stops scripts flooding the app (B10). Until then it only counts them |
| 7 | Create the first 10 to 15 real activities | An empty feed is the worst first impression |
| 8 | Stripe: one test payment on the live site, then activate the account and switch the three keys | Until then nobody can be charged for real |
| 9 | Before real money: Vercel's paid plan, advice on holding ticket money, and an address and phone number for the legal notice | The free plan is for personal use only; the other two are legal questions |
| | Listen to the 14 tracks | I checked their licences, not their sound. "Extinquish this Flame" may be spoken word |

## 7. Decisions — made 16 November 2026

1. **Visual direction: Dusk and Daylight.** Dark or light following the phone's own
   setting, with no switch in the app.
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
6. **Paid activities stay** (30 December), after a day of being switched off.
   Someone joins the list of a paid activity by paying, and not before.
7. **Addresses and blocking** (29 December): the exact address is for people with
   a place, and blocking works both ways.
8. **The refunds list and the emails for messages and changed times** are
   confirmed (30 December). The legal notice names Yassine Bendimerad as the
   developer and publisher.
9. **A list of the people you have blocked**, to unblock them from (30 December).
10. **Daily limits** (30 December): 10 new activities and 200 messages per person,
    counted from the first one and held by the database itself.
11. **A feed that learns** (30 December): from what each person does, and slightly
    from what everyone joins and saves, most of all people alike. How much each
    part counts moves by a quarter at the most.
12. **Not approved, not planned:** group chat (X1), French (X3), error-reporting
   service (X7), native store builds (X8).

## 8. Done means

- Every row in section 1 is **Works**, proven by the Phase 0 walkthrough on the production build
- No emoji, one icon family, one visual language, at phone and desktop width
- A stranger cannot read anyone's private data (rule tests)
- You have created an activity on the live site, someone else has joined it, you have chatted, and after it ended you rated each other

## 9. Found and fixed along the way

- **Why no activity was ever created:** the database refuses a record with an
  empty optional field, and most activities have one. My first guess, a
  validation rule, was wrong.
- **Nobody could ever be moved up from a waitlist**, and people could mark
  themselves as paid. Both came from deciding places in the browser.
- **On the live site, every signed-in request to the server failed**: joining,
  paying, blocking, message emails, moderation, deleting an account. Vercel loads
  packages in an older way than this machine does, and one inside Firebase's
  refused it. Every test passed here. Found in Vercel's error log on 30 December;
  a test now loads the server the way Vercel does.
- **Every page but the first was built twice in the browser.** Vercel sent the home
  page's HTML for all of them, so each logged an error and was drawn again. Each
  page has its own now.
- **The first activity in the feed was picked too early.** It was chosen before the
  forecast and someone's history had arrived, and then stayed: with rain on the
  way it could open on a picnic. It now waits for them, 0.8 seconds at the most.
- **Two parts of the feed's order did nothing.** The host's ratings were weighed but
  never looked up, and what someone had already scrolled past never made way. Both
  work now.
- **The record of the feed gave away where people were.** It kept how near each
  activity was, and a few of those are enough to work out a place, while the
  privacy text says location never leaves the device. It is no longer kept, and
  the daily job takes it out of the older records.
- **Google sign-in never worked on the live site.** Google was never given the
  app's address, and the app sent people back to a page that couldn't finish the
  sign-in. The app's part is fixed; the address is step 4b in `docs/next-steps.md`.
- **A dropped connection could blank a profile.** Opening the app at the wrong
  moment took "could not read it" for "has none", and wrote an empty one over it.
- **Activities you had already joined kept being recommended.** They go last now.
- **The Thursday email matched interests by exact word**, so "Music" missed
  something tagged "Jazz". It now matches like the feed does.
- **Browsers kept showing an old tab icon.** Its address never changed, so they
  never asked again. It now changes with the logo.
- **App Check would have frozen the app for anyone with a content blocker.**
  Firebase waits for Google's script for ever. It now goes on without it.
- **Joining something you couldn't join hung for over three minutes** instead of
  saying why: a called-off activity, a finished one, or your own. The database
  took the refusal for a passing fault and kept trying. Found on the local copy.
- **After confirming an email, hosting was still refused for up to an hour.** The
  sign-in had to be renewed first. Found on the local copy.
- **The map's credit to OpenStreetMap was hidden behind the navigation.** Their
  terms ask for it to be seen.
- **A repeated payment message could return a removed person's place.** Payments
  now count once, and money that arrives too late is listed as owed.
- **Paying, checked from end to end on 30 December**, on a stand-in for Stripe:
  - No receipt would have been sent, though the app promised one.
  - Slow ways to pay could have kept a place undecided for days. Cards only now,
    with Apple Pay and Google Pay.
  - The host was told someone was waiting for an answer when they only had to pay.
  - Whoever was about to pay as the last place went was stuck. They go to the
    front of the waitlist now, by when they first asked.
  - Someone offered a freed place who never paid blocked everyone behind them.
    The daily job now offers it to the next person too.
  - Making a paid activity free left people stuck at paying.
  - Changing the price changed what the host was shown as collected.
  - Paying for a place that had just gone said "You're in". It says the money is
    coming back.
- **Switches and choices never told screen readers whether they were on.**
- **`npm audit fix` breaks the build** by pulling in a different Expo. Don't run
  it here. It lists 52 findings: the four critical ones are build tools and a
  database client the app doesn't use. I traced those and a handful of the
  others, not all 52. Several need a newer Expo.

## 10. Small things added in service of what you approved

- The refunds list on the moderation page, because refunds are manual (approved)
- Emails for a new message and for a changed time or place, because email is the
  only way to reach someone outside the app (approved)
