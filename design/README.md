<p align="center"><img src="logo/app-icon.png" width="112" alt="The Third Space logo: three rings, and the space they share lit in indigo"></p>

<h1 align="center">The Third Space</h1>

<p align="center">
  <b>A social event-discovery app — designed and built end to end.</b><br>
  <sub>Figma → React Native → shipped at <a href="https://thethirdspaceapp.com">thethirdspaceapp.com</a></sub>
</p>

<p align="center">
  <a href="https://thethirdspaceapp.com"><b>Live app</b></a>
</p>

<!-- ─────────────────────────────────────────────────────────────
     The app's source repo (TheThirdSpaceApp) is currently private,
     so it is deliberately not linked here — a 404 in a portfolio
     piece reads worse than no link. If you make it public, add:
       · <a href="https://github.com/bm-Yassine/TheThirdSpaceApp"><b>Source code</b></a>
     ───────────────────────────────────────────────────────────── -->

---

## Discovery — three ways to decide

<table>
<tr>
<td width="33%"><img src="screens/discover.png" alt="Discover — one activity fills the screen"></td>
<td width="33%"><img src="screens/cards.png" alt="Cards — a list to search, filter and sort"></td>
<td width="33%"><img src="screens/map.png" alt="Map — activities by location"></td>
</tr>
<tr>
<td align="center"><b>Discover</b><br><sub>"Show me something I'll want to do"</sub></td>
<td align="center"><b>Cards</b><br><sub>"What are my options?"</sub></td>
<td align="center"><b>Map</b><br><sub>"What's near me?"</sub></td>
</tr>
</table>

| | |
|---|---|
| **Six seconds each** | An activity fills the screen with its photo or video and six seconds of its song, then the next one takes over. Hold or pause to stop the clock |
| **Ordered for you** | By interests, weather, personality, distance, timing and people you've met. It says why: *"Because you like Cooking"* |
| **Ordered by you** | Cards sort by soonest, nearest or popular. Their pictures are blurred and silent |

<!-- ─────────────────────────────────────────────────────────────
     YOUR WORDS: why three views instead of one list?
     A short paragraph in your voice goes further than anything
     I could infer. Delete this comment when you've written it.
     ───────────────────────────────────────────────────────────── -->

---

## Committing to an event

<table>
<tr>
<td width="33%"><img src="screens/event-detail.png" alt="Event detail"></td>
<td width="33%"><img src="screens/payment.png" alt="Checkout"></td>
<td width="33%"><img src="screens/manage-attendees.png" alt="Organizer attendee management"></td>
</tr>
<tr>
<td align="center"><b>Event detail</b><br><sub>State-aware call to action</sub></td>
<td align="center"><b>Checkout</b><br><sub>Stripe, in euros. Built, off while activities are free</sub></td>
<td align="center"><b>Manage attendees</b><br><sub>Approvals, payment, waitlist</sub></td>
</tr>
</table>

Joining isn't one action. The button names the state you're actually in:

| | |
|---|---|
| **Join** | Free, open, space available |
| **Ask to join** | The host decides |
| **Join for €38** | Payment confirms the place |
| **Join the waitlist** | Full. The next person moves up automatically |

Afterwards it says where you stand: **You're in**, **Asked**, **Pay €38** or **On the waitlist**.

<!-- ─────────────────────────────────────────────────────────────
     YOUR WORDS: the thinking behind the four commitment states.
     What made you split them out rather than ship one "Join"?
     ───────────────────────────────────────────────────────────── -->

---

## Creating and organizing

<table>
<tr>
<td width="33%"><img src="screens/create-event.png" alt="Create event"></td>
<td width="33%"><img src="screens/organizer.png" alt="Public profile"></td>
<td width="33%"><img src="screens/chats.png" alt="Messages"></td>
</tr>
<tr>
<td align="center"><b>Create</b><br><sub>Day, time and length in three taps</sub></td>
<td align="center"><b>Public profile</b><br><sub>Everyone has one, with real ratings</sub></td>
<td align="center"><b>Messages</b><br><sub>Realtime, 1:1, unread dots</sub></td>
</tr>
</table>

<!-- ─────────────────────────────────────────────────────────────
     YOUR WORDS: anything about the event creation flow —
     what you cut, what you fought to keep.
     ───────────────────────────────────────────────────────────── -->

---

## Reputation and history

<table>
<tr>
<td width="33%"><img src="screens/rating.png" alt="Post-event rating"></td>
<td width="33%"><img src="screens/profile.png" alt="Profile"></td>
<td width="33%"><img src="screens/favorites.png" alt="Saved activities"></td>
</tr>
<tr>
<td align="center"><b>Rate</b><br><sub>Qualities, not just stars</sub></td>
<td align="center"><b>Profile</b><br><sub>Overview · Activity · Hosting</sub></td>
<td align="center"><b>Saved</b><br><sub>Kept for later</sub></td>
</tr>
</table>

Ratings are qualitative first — **Super organized**, **Very welcoming**, **High energy** — so reputation reads as *"Super organized, 15 times"* before it reads as a number. Hosts rate guests on a different set, because hosting well and attending well are different skills.

Turning up is what earns something:

| | |
|---|---|
| **Levels** | Newcomer, Regular, Local, Pillar. Progress is the ring around your picture |
| **Stamps** | Twelve, for firsts and milestones |
| **Familiar faces** | "5 people you've met are going" |
| **Next pick** | Offered right after you rate the last one |

<!-- ─────────────────────────────────────────────────────────────
     YOUR WORDS: why qualities over a 5-star average.
     ───────────────────────────────────────────────────────────── -->

---

## Identity system

**The mark.** Three rings, and the space they share lit in indigo. Each ring is
thick on the outside, starts thinning where it crosses into another, and is
lightest at its closest point to the centre. It is drawn once, in code, and the
app, the avatars, the join animation and every icon file come from it.

**The ring.** The mark's shape is also the app's way of counting: it times the
six seconds in the feed, fills as an activity fills, and shows a person's level
around their picture.

**Icons.** 91 glyphs in one style, set by the navigation: a 24 grid, a 2.5
stroke, round caps, as few strokes as the idea allows. There are no emoji and no
icon library, and a test fails if either appears.

**Avatars.** A photo when someone uploads one. Otherwise a generated avatar
derived from their user id: a gradient from a curated palette, their initials,
and the mark ghosted behind. It is deterministic, so the same person looks the
same on every screen and every device.

**Quality icons.** The badges people award each other are drawn in that same
icon set and tinted by hue. Each quality has one definition shared between the
screen where you award it and every place it is later displayed.

---

## Design system

Two palettes, **Dusk** and **Daylight**. The app follows the phone's own setting; there is no switch to find. Every colour has one name and two values.

<table>
<tr><th align="left">Role</th><th align="left">Dusk</th><th align="left">Daylight</th><th align="left">Used for</th></tr>
<tr><td>Ground</td><td><code>#0B0F1A</code></td><td><code>#F6F2EC</code></td><td>What everything sits on</td></tr>
<tr><td>Raised</td><td><code>#141B2D</code></td><td><code>#FFFFFF</code></td><td>Cards, sheets, fields</td></tr>
<tr><td>Text</td><td><code>#F4F5F9</code></td><td><code>#16182D</code></td><td>Titles and body</td></tr>
<tr><td>Supporting text</td><td><code>#AEB5CB</code></td><td><code>#4C5070</code></td><td>Descriptions</td></tr>
<tr><td>Captions</td><td><code>#8E97B4</code></td><td><code>#5E627D</code></td><td>Times, placeholders</td></tr>
</table>

Three hues, one per ring, each with a single job. Gold and red have one each too.

<table>
<tr><th align="left">Hue</th><th align="left">Dusk</th><th align="left">Daylight</th><th align="left">Job</th><th align="left">As a status</th></tr>
<tr><td>Indigo</td><td><code>#8083F7</code></td><td><code>#5558E6</code></td><td>The shared space: main action, your level</td><td>Waiting on someone else</td></tr>
<tr><td>Coral</td><td><code>#FF8466</code></td><td><code>#F07352</code></td><td>People and warmth, places running out</td><td>Needs you: pay, or answer a request</td></tr>
<tr><td>Mint</td><td><code>#35D9BA</code></td><td><code>#22B79C</code></td><td>Go</td><td>You have a place</td></tr>
<tr><td>Gold</td><td><code>#FFD08A</code></td><td><code>#E0A32E</code></td><td>Ratings</td><td>Something to look back on</td></tr>
<tr><td>Red</td><td><code>#FF5D73</code></td><td><code>#D42A45</code></td><td>Failed and destructive</td><td>Cancelled</td></tr>
</table>

Controls over a photo or video stay dark in both modes: the picture decides the light there. Tests check the contrast of text in both palettes.

**Type** — Space Grotesk for titles and numbers, Inter for everything read. Hero 32·700 · Title 27·700 · Heading 21·700 · Subhead 17·700 · Body 15·400 · Small 13.5·400 · Caption 12·500

**Shape** — radius 999 (pills, avatars, nav) · 26 (sheets) · 20 (cards) · 16 (controls) · 14 (inputs) · 12 (tiles)

**Rhythm** — 4pt base, 18pt screen gutter, 40–48pt touch targets. Pages stop at 640 wide, so a laptop gets a page and not a stretched phone

**Motion** — 120, 220 and 380 ms, and 6 seconds per activity. All of it respects the reduced-motion setting

Machine-readable: [`design-system/tokens.json`](design-system/tokens.json)

---

## Wireframe → shipped

The concept began as a scrollable Figma Make wireframe. What changed on the way to a real product:

| Wireframe | Shipped |
|---|---|
| Hardcoded "Tomorrow · 2:00 PM - 4:00 PM" | Computed from a real timestamp |
| Favorite and Join equally weighted | Join primary, Save secondary |
| One "Join" action | Four labelled commitment states |
| Music as a static chip | Six seconds of the song, fading in and out with its activity |

<!-- ─────────────────────────────────────────────────────────────
     YOUR WORDS: the honest version of what the wireframe got
     wrong, and what you only learned by building it.
     ───────────────────────────────────────────────────────────── -->

---

<sub>Design and development by <b>Yassine</b> · <a href="https://github.com/bm-Yassine">@bm-Yassine</a><br>
Built for a client and published with their permission. Screens captured from the running app at 390×844, in Dusk, with sample data.</sub>
