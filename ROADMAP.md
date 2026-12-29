# Roadmap

What The Third Space does today, what stands between it and launch, and what
was decided against. The working plan, with every problem found along the way,
is [`docs/launch-plan.md`](docs/launch-plan.md).

---

## Built

**Looking around, no account needed**
- Activity view: one activity at a time, swapping every six seconds with its song. Hold or pause to stop the clock
- Ordered by interests, distance, personality, timing, weather, familiar faces, how full it is, the host's reputation and novelty, with the reasons shown
- Cards: search, filters, and sorting by soonest, nearest or popular
- Map, "near me", and share links that preview as the activity they point to

**Joining**
- Instant, on approval, or a waitlist that moves by itself, all decided on the server
- The exact address only once you have a place; everyone else sees the area
- Stripe Checkout in euros, built and tested, switched off while activities are free

**Hosting**
- Day, time, length, place, places, approval, tags
- A photo, a video or one of 36 library covers; a library track or your own, with the six seconds chosen by ear
- Editing, calling off, approving, declining, messaging

**People**
- One-to-one chat with unread dots
- Ratings in both directions, and a public history for everyone
- Stamps, four levels, familiar faces, and a next pick after every rating
- Reporting, blocking that works both ways, and a private moderation page

**Reaching people**
- An inbox in the app
- Email: reminders, rating prompts, three ideas for the weekend, news about your places, new messages. Two switches in the profile and a link in every email turn them off

**Look and access**
- One hand-drawn icon set, no emoji, light and dark following the device
- Every page passes an automated WCAG AA check, in light and dark; reduced motion is respected

---

## Before launch

1. Deploy the app together with its rules and indexes. Both are tested on a local Firebase; neither is live yet.
2. Connect an email service.
3. Turn on App Check, so scripts cannot flood the app.
4. Put real activities in it.
5. Walk through it once more on the live site.

---

## Later

- Learn the feed's weights from what people actually open and join. `lib/signals.ts` already records it
- Load each screen's code only when it is opened
- Recurring activities
- Paid activities, with automatic refunds and payouts to hosts

## Decided against, for now

Group chat, French, browser push, a crash-reporting service, app store builds,
and weekly streaks.

---

## Known limitations

- **The privacy policy and terms have not been reviewed by a lawyer.** They describe what the app does; they are a starting point, not legal advice.
- **Paid activities are switched off.** The platform would be holding ticket money, which needs professional advice first.
- **Blocking hides, it cannot erase.** Activities are public, so someone who is blocked can still see them signed out, with the area and not the address.
- **The feed is fetched, then sorted on the device.** Fine at this size; it needs a server query once there are thousands of activities.
- **The daily emails go out once a day**, so an activity added in the afternoon for the same evening gets no reminder.
