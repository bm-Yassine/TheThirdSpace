# Roadmap

What The Third Space does today, what stands between it and launch, and what
was decided against. The working plan, with every problem found along the way,
is [`docs/launch-plan.md`](docs/launch-plan.md).

---

## Built

**Looking around, no account needed**
- Activity view: one activity at a time, swapping every six seconds with its song. Hold or pause to stop the clock
- Ordered by interests, distance, personality, timing, weather, familiar faces, how full it is, the host's ratings and the price, with the reasons shown. What you've already joined goes last
- Learns from what each person opens, saves, joins and scrolls past, and a little from everyone: what is popular, most of all among people alike, and how much each part of the order should count
- Cards: search, filters, and sorting by soonest, nearest or popular
- Map, "near me", and share links that preview as the activity they point to

**Joining**
- Instant, on approval, or a waitlist that moves by itself, all decided on the server
- The exact address only once you have a place; everyone else sees the area
- Paid activities through Stripe Checkout, in euros. Paying is what puts someone on the list; money owed back is listed for whoever moderates

**Hosting**
- Day, time, length, place, places, approval, tags
- A photo, a video or one of 36 library covers; a library track or your own, with the six seconds chosen by ear
- Editing, calling off, approving, declining, messaging

**People**
- One-to-one chat with unread dots
- Ratings in both directions, and a public history for everyone
- Stamps, four levels, familiar faces, and a next pick after every rating
- Reporting, blocking that works both ways, a list to unblock from, and a private moderation page
- At most 10 new activities and 200 messages a day from one person, held by the database

**Reaching people**
- An inbox in the app
- Email: reminders, rating prompts, three ideas for the weekend, news about your places, new messages. Two switches in the profile and a link in every email turn them off

**Look and access**
- One hand-drawn icon set, no emoji, light and dark following the device
- Every page passes an automated WCAG AA check, in light and dark; reduced motion is respected

---

## Before launch

1. See one real email arrive. The email service is connected.
2. Pay for one activity on the live site with Stripe's test card, then switch Stripe to live.
3. Enforce App Check for the database and storage, once nearly all requests show as verified.
4. Put real activities in it.
5. Walk through it once more on the live site.

---

## Later

- Load each screen's code only when it is opened
- Recurring activities
- Automatic refunds, and payouts to hosts through Stripe Connect

## Decided against, for now

Group chat, French, browser push, a crash-reporting service, app store builds,
and weekly streaks.

---

## Known limitations

- **The privacy policy and terms have not been reviewed by a lawyer.** They describe what the app does; they are a starting point, not legal advice.
- **Ticket money lands with the platform, not the host.** Refunds and payouts are done by hand. Holding money for others can need a licence, so real payments wait for professional advice, or for Stripe Connect.
- **Blocking hides, it cannot erase.** Activities are public, so someone who is blocked can still see them signed out, with the area and not the address.
- **The feed is fetched, then sorted on the device.** Fine at this size; it needs a server query once there are thousands of activities.
- **Trends are a day old and need people.** They are added up each morning, and say nothing until three people agree on something.
- **The daily emails go out once a day**, so an activity added in the afternoon for the same evening gets no reminder.
