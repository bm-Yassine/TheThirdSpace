# Roadmap

What The Third Space does today, what stands between it and launch, and what
was decided against. The working plan, with every problem found along the way,
is [`docs/launch-plan.md`](docs/launch-plan.md).

---

## Built

**Looking around, no account needed**
- Activity view: one activity at a time, swapping every six seconds with its song. Hold or pause to stop the clock
- Ordered by interests, distance, personality, timing, weather, familiar faces, how full it is, the host's reputation, price and novelty, with the reasons shown
- Cards: search, filters, and sorting by soonest, nearest, price or popular
- Map, "near me", and share links that preview as the activity they point to

**Joining**
- Instant, on approval, paid, or a waitlist that moves by itself, all decided on the server
- Stripe Checkout in euros, with the price read on the server and refunds owed kept as a list

**Hosting**
- Day, time, length, place, places, price, approval, tags
- A photo, a video or one of 36 library covers; a library track or your own, with the six seconds chosen by ear
- Editing, calling off, approving, declining, messaging

**People**
- One-to-one chat with unread dots
- Ratings in both directions, and a public history for everyone
- Stamps, four levels, familiar faces, and a next pick after every rating
- Reporting, blocking, and a private moderation page

**Reaching people**
- An inbox in the app
- Email: reminders, rating prompts, three ideas for the weekend, news about your places, new messages. Two switches in the profile and a link in every email turn them off

**Look and access**
- One hand-drawn icon set, no emoji, light and dark following the device
- Every page passes an automated WCAG AA check, in light and dark; reduced motion is respected

---

## Before launch

1. **Run it against a real database.** Every screen has been checked in demo mode and the server logic is unit-tested, but the security rules have never run, on an emulator or live, in their current form.
2. Deploy the rules and indexes.
3. Connect an email service.
4. Turn on App Check, so scripts cannot flood the app.
5. Put real activities in it.

---

## Later

- Learn the feed's weights from what people actually open and join. `lib/signals.ts` already records it
- Load each screen's code only when it is opened
- Recurring activities
- Automatic refunds and payouts to hosts

## Decided against, for now

Group chat, French, browser push, a crash-reporting service, app store builds,
and weekly streaks.

---

## Known limitations

- **The privacy policy and terms have not been reviewed by a lawyer.** They describe what the app does; they are a starting point, not legal advice.
- **Ticket money is collected by the platform.** Paying hosts and refunding guests is done by hand.
- **Blocking is one-directional in the feed.** The blocked person can still see the blocker's activities.
- **The feed is fetched, then sorted on the device.** Fine at this size; it needs a server query once there are thousands of activities.
- **The daily emails go out once a day**, so an activity added in the afternoon for the same evening gets no reminder.
