# Clinic Flow — UI contract and implementation plan

**Rev 1 · proposal, not gospel.** Every line below is meant to be argued with.

**Built from:** the wireframe in `seed.json`, rendered by `make-canvas.mjs` into the openable,
draggable `ui-canvas.html` (canvas `cevhfd4` · 5 screens · 38 blocks · devices desktop + tablet +
mobile). Open that file in a browser to move any block described below.

**One honest limitation, stated up front.** The process behind this document ends with the clinic
dragging the wireframe in a browser and handing it back. Nobody was available to do that, so the
wireframe is *my* draft, treated as provisionally approved. That makes two things weaker than they
should be: the layout is a proposal rather than the clinic's own drawing, and the "Defaults" section
in §9 is carrying more weight than usual. The fastest way to disagree with anything here is to open
`ui-canvas.html`, drag the blocks, and export the JSON again — the layout tables in §3 will move with
it. Nothing in this document depends on a decision that has not been written down.

---

## 1. The system in one paragraph

Clinic Flow moves one patient through one day: **booked → arrived → vitals → in room → done.**
Four roles look at that same visit from four angles, and the device changes with the angle — the
front desk sits at a desktop, the nurses walk around with tablets, the doctor works from the room
desktop and sometimes a laptop, and the manager glances at a phone. There is no admin console, no
settings module and no reporting suite, because a clinic with six staff does not staff them.

---

## 2. Screen map

| # | Screen | Device (cols) | Who is here, and when | What they must accomplish | What is deliberately absent |
|---|---|---|---|---|---|
| s1 | **Front Desk — Arrivals** | desktop (12) | Dana, from 07:45 until the last patient leaves. Open all day; this is her only screen. | Answer three questions in one look: who is here, who is late, who still needs vitals. Check people in and add walk-ins without leaving the page. | No clinical data at all. No vitals, no notes. Dana does not need them and should not see them. |
| s2 | **Nurse — Vitals Round** | tablet (8) | Ana or Priya, standing in the waiting room, tablet in one hand, several times an hour — most heavily 08:15–10:30. | See who still needs vitals, longest wait first, and claim one so the other nurse does not walk to the same patient. | No history, no charts. It is a to-do list with a count at the top. |
| s3 | **Nurse — Record Vitals** | tablet (8) | The same nurse, 90 seconds later, at the patient's side or in the vitals corner. | Record the reading correctly, with the patient's identity and their last reading in view, and get out. | No editing of past readings, no clinical decision support beyond an out-of-range mark. |
| s4 | **Doctor — My Queue** | desktop (12), degrades to laptop | Dr. Okafor, Dr. Reyes or Dr. Adeyemi, all day in the consulting room; same screen on a laptop when moving between rooms. | Know who is next, what happened to them this morning, and move the queue forward — call the next patient in, close the visit. | Not a record system. The note field is two lines and is flagged for deletion in §8. |
| s5 | **Manager — Today** | mobile (4) | The manager, standing in the corridor, two or three times a day, for under ten seconds. | See whether the day is catching up or falling behind, without a single tap. | No names, no per-patient detail, no actions of any kind. |

**Why five and not eight.** The screen list comes straight from the four jobs in the brief, split
where the *moment* changes rather than where the data changes. Three splits were considered and
rejected:

- **Merging s2 and s3** into one tablet screen. Rejected: the round is a list read while walking, the
  form is a focused entry task done standing still. They have different scroll behaviour, different
  hit targets and different failure modes, and merging them makes the identity band compete with the
  queue for the top of the screen — which is exactly the wrong trade at the bedside.
- **Splitting s1** into a schedule page and a waiting-room page. Rejected: one person does both, and
  the question "who is here" needs the schedule and the arrivals side by side. Two screens would mean
  Dana tabbing back and forth all morning.
- **A sixth desktop dashboard** for the manager. Rejected in favour of s5: the brief says "glance",
  and a glance is a phone. If the clinic would rather have a wall-mounted screen in the back office,
  it is the same six blocks at desktop width — see D30.

---

## 3. The spine: one visit state machine

Everything in this system is a view over a single object. Before any screen gets built, this is the
one thing to agree on, because it is what stops the status chip being implemented five times.

| State | Set by | Means | Visible on |
|---|---|---|---|
| `expected` | schedule | booked today, not arrived | s1 |
| `arrived` | front desk — **Check in** | in the building, in the waiting room | s1, s2, s4, s5 (counts) |
| `vitals_recorded` | nurse — **Save & next patient** | readings filed, waiting for the doctor | s1, s2, s4, s5 |
| `in_room` | doctor — **Call next patient** | with the doctor now | s1, s4, s5 |
| `completed` | doctor — **Mark visit complete** | visit over; carries the disposition | s1, s4, s5 |
| `no_show` | front desk | never arrived | s1, s5 (counts) |
| `cancelled` | front desk | called ahead or cancelled at the desk | s1 |
| `left_before_seen` | front desk | gave up in the waiting room | s1, s5 (counts) |

Two fields ride alongside the state, and both exist for reasons the brief implies rather than states:

- **`claimed_by`** — the nurse who opened the record. With two nurses and one shared queue, they will
  otherwise walk to the same patient; the round list shows the tag, and the other nurse can still open
  it (the claim is a courtesy, not a lock).
- **`recorded_at` per event, never per row** — `arrived_at`, `vitals_at`, `in_room_at`, `completed_at`.
  Every number the manager sees in §10 is derived from these timestamps, which is why they are set
  server-side and never by the tablet's clock.

---

## 4. Layout contract

All coordinates are grid cells from `seed.json`: `x` from 0, `y` from 0, per-screen `cols` of
12 (desktop), 8 (tablet), 4 (mobile). **How to read them:** every screen is a CSS Grid of its own
column count, and a block at `x`, width `w` occupies `grid-column: x+1 / span w` with `grid-row`
following `y` — so the tables below convert to layout code directly. The one exception is the
walk-in drawer in s1, which is positioned as a layer over the table, because the stacking in the
wireframe means "this drawer opens on top of the list".

### s1 — Front Desk — Arrivals · desktop · 12 cols

| Block | Type | x/y/w/h | What goes in it | Hard constraints from the note |
|---|---|---|---|---|
| App bar | navbar | 0/0/12/2 | Clinic name, today's date, this role's destinations, signed-in user, connection badge | Identical component on all five screens, role-scoped |
| Arrivals — Wed 12 Jun | heading | 0/2/6/1 | Title + sub-line "34 booked · 21 checked in · 6 still expected" | Today is the only day this screen ever shows |
| Add walk-in | button | 6/2/3/1 | Opens the walk-in drawer | The front desk's primary action; register + check in in one pass |
| Waiting room | kpi | 0/3/3/3 | Count of checked-in, not-yet-called patients | Clicking filters the table |
| Awaiting vitals | kpi | 3/3/3/3 | Checked in, no vitals filed | Amber past 15 minutes' wait |
| Still expected | kpi | 6/3/3/3 | Booked, not arrived | Anything left after 12:00 is a phone call |
| Waiting over 20 min | kpi | 9/3/3/3 | The chase list | This is the number Dana acts on, not a manager metric |
| Arrival status filter | tabs | 0/6/12/1 | All / Expected / Checked in / Waiting for vitals / With doctor / Done | Defaults to All; tab counts and chips share the state machine |
| Today's patients | table | 0/7/12/10 | Time, patient, doctor, reason, status chip, waiting timer, row action | Sorted by appointment time ascending so a new arrival never reorders the list under the cursor; timer computed server-side from check-in, not from the appointment time; status carried by a labelled chip, never colour alone |
| Walk-in check-in | modal | 3/8/6/8 | Name, DOB, phone, doctor (defaults to shortest queue), reason, **Check in** | Drawn over the table; matches an existing patient by phone, otherwise creates one; deletable if the clinic takes no walk-ins |

### s2 — Nurse — Vitals Round · tablet · 8 cols

| Block | Type | x/y/w/h | What goes in it | Hard constraints from the note |
|---|---|---|---|---|
| Round bar | navbar | 0/0/8/1 | "Vitals round", signed-in nurse, sync badge | Badge permanently visible, not only when something is wrong |
| 4 waiting for vitals | heading | 0/1/8/1 | The count | Largest text on the tablet; this is the screen's whole reason to exist |
| Oldest wait | kpi | 0/2/4/3 | Minutes since check-in of the longest waiter | Amber at 20, red at 35 |
| Recorded today | kpi | 4/2/4/3 | Both nurses combined + this nurse's subtotal | — |
| Round filter | tabs | 0/5/8/1 | Waiting (4) / Mine (2) / Done today (11) | Switches to Mine by default once the nurse has claimed anyone |
| Patients waiting for vitals | list | 0/6/8/10 | Room, name, age, checked in at, waiting minutes, doctor, claimed-by tag | Longest wait first, **but the order freezes while a finger is on the screen** and re-sorts only after three idle seconds; 64px rows; tapping a card opens Record Vitals |
| Enter vitals | button | 0/16/8/2 | Primary action for the selected card | Greyed out until a card is selected; bottom of screen; keyboard-accessible path to the same action |

### s3 — Nurse — Record Vitals · tablet · 8 cols

| Block | Type | x/y/w/h | What goes in it | Hard constraints from the note |
|---|---|---|---|---|
| Record bar | navbar | 0/0/8/1 | "← Round", patient name and room, sync badge | Never scrolls away |
| Patient identity band | card | 0/1/8/2 | Name, DOB, MRN, room, doctor, allergies | Sticky while the form scrolls; allergies always render in the danger colour, including the words "No known allergies" |
| Vitals | form | 0/3/8/8 | Temperature, BP (systolic/diastolic), pulse, respiratory rate, SpO2, weight, height, pain 0–10, short note for the doctor | Two columns; numeric keypad; previous reading as grey ghost text under each field with its date |
| Previous readings | list | 0/11/8/4 | Last three visits: date, readings, who recorded them | Read-only; enough to see a trend without opening the record |
| Save & next patient | button | 0/15/5/2 | Main action | Disabled until temperature, BP, pulse and SpO2 are filled; continues to the next patient waiting, else back to the round |
| Flag for doctor | button | 5/15/3/2 | Alert carrying the specific out-of-range reading | Does not save the form; disabled while everything is in range |

### s4 — Doctor — My Queue · desktop · 12 cols

| Block | Type | x/y/w/h | What goes in it | Hard constraints from the note |
|---|---|---|---|---|
| App bar | navbar | 0/0/12/2 | Same bar as s1 | A doctor only ever sees their own queue; nav counts never include another doctor's patients |
| My queue | heading | 0/2/8/1 | Sub-line "4 waiting · 1 in room · running about 12 minutes behind" | "Behind" compares actual start times against booked times |
| Call next patient | button | 8/2/4/1 | Moves the longest-waiting patient who has vitals to `in_room` | Shows the name in a toast so the doctor can call it out; blocked **with a stated reason** when the next patient has no vitals |
| My queue | list | 0/3/4/13 | Name, room, waited, vitals-pending marker | Fixed order: in room → waiting with vitals → waiting without → completed; selecting fills the panels beside it and does not navigate |
| Vitals today | card | 4/3/4/6 | Read-only twin of the nurse's form: same fields, same order, plus recorder and time | With no vitals it says so and offers "Ask the nurse" rather than showing empty fields |
| Visit & history | card | 8/3/4/6 | Reason, appointment type, front-desk note, previous visit summary | Read-only |
| Patient timeline | log | 4/9/4/7 | Today's events for the selected patient: checked in 09:02 by Dana, vitals 09:14 by Ana, in room 09:20 | Newest first; this is the shared audit trail, not a doctor-specific log |
| Note & disposition | form | 8/9/4/5 | Two lines of free text + Done / Needs follow-up / Referred | Deliberately not a clinical record; deletable if notes live elsewhere |
| Mark visit complete | button | 8/14/4/2 | Ends the visit and clears the queue row | No confirmation dialog; Undo in the toast for ten seconds |

### s5 — Manager — Today · mobile · 4 cols

| Block | Type | x/y/w/h | What goes in it | Hard constraints from the note |
|---|---|---|---|---|
| Today bar | navbar | 0/0/4/1 | Clinic name, "Today", "updated 09:41" | Freshness timestamp always visible |
| Seen / booked | kpi | 0/1/2/3 | "21 of 34" + thin progress bar | The headline number |
| Waiting now | kpi | 2/1/2/3 | 5 waiting, longest 22 minutes | Amber once the longest wait passes 30 minutes |
| Behind schedule | kpi | 0/4/4/3 | "The day is 12 minutes behind" | Averaged across the three doctors; no per-doctor detail at this size |
| Seen per hour vs booked | chart | 0/7/4/6 | Hourly seen-bars with the booked curve behind them, 08:00 → now | The only chart on the screen |
| By doctor | list | 0/13/4/7 | Three rows: initials, seen / waiting / minutes behind | **No patient names anywhere on this screen** |

---

## 5. Device and breakpoint contract

Devices are per screen, and the laptop is a width, not a screen. This is the part of the brief that
is easiest to flatten by accident, so it is written out explicitly.

| Context | Width | What changes |
|---|---|---|
| Desktop — front desk, doctor's room | ≥ 1440 | s1 and s4 exactly as drawn, three columns in s4 |
| **Laptop — the doctor, moving between rooms** | 1024–1439 | s4 drops to two columns: queue rail (fixed 320px) + content. The timeline moves under the vitals card, and "Mark visit complete" becomes a sticky bar at the bottom of the content column. **The selected patient lives in the URL** (`/queue/:visitId`), so the doctor can put the desktop down, open the laptop, and land on the same patient. |
| Tablet — nurses | 640–1023 | s2 and s3 are designed landscape-first at 1024×768. In portrait the same blocks stack to one column and the bottom action bar stays pinned. Targets ≥56px; nothing relies on hover, because a tablet has none. |
| Phone — manager | 360–639 | s5 is a single column in the drawn order; the chart scales to width; no horizontal scroll at 360px. |
| Anything narrower | < 360 | Not supported; s5 is the only screen that will ever be opened there. |

Two device realities the layout has to survive rather than treat as errors: the tablets are **carried**,
so a locked screen and a lost connection are the normal case, not a fault (§8 is built around that);
and the front desk desktop is the only machine with a printer, which is why printing is out of scope
in §14 instead of half-built.

---

## 6. Component inventory (deduplicated across screens)

Build these once, then assemble the five screens. One block in the wireframe is one component from
this list — no screen gets its own version.

| # | Component | Used on | Variants / notes |
|---|---|---|---|
| C1 | App bar | s1, s2, s3, s4, s5 | One component, two sizes (desktop 2 rows, tablet/phone 1). Role-scoped destinations, signed-in user, connection badge |
| C2 | Connection / sync badge | all | Three states: online, offline (amber), N waiting to send (accent). Shared with C12 |
| C3 | Visit status chip | s1, s2, s4 | Driven by the §3 enum; always text + colour; five display states |
| C4 | Wait timer | s1, s2, s4 | Server-computed minutes, tabular figures, amber/red thresholds at 20/35 |
| C5 | Patient row (three densities) | s1 table row, s2 card, s4 queue row | Same data, same selection behaviour, three layouts. Not three components with three behaviours |
| C6 | Patient identity band | s3 (editable context), s4 (read-only) | Same fields, same order; allergy always rendered |
| C7 | Vitals panel | s3 (editable), s4 (read-only) | **The single largest dedup in this system.** Same fields, same order, same out-of-range marking; s4 renders the same component with `readOnly` and adds recorder + time |
| C8 | Out-of-range marker | s3, s4, and the alert in s2's flagged count | One threshold table, the same one used for nursing validation |
| C9 | Queue list | s2 (round), s4 (doctor) | One list component, two orderings passed in as props |
| C10 | Empty state | all | One component: what is missing, when the next real thing happens, and the one action if there is one |
| C11 | Toast / undo | s1, s3, s4 | Save confirmation, undo, and clinical flags. `aria-live` polite, assertive for alerts |
| C12 | Outbox badge + replay | s2, s3, and s1 if the desktop is ever offline | Same IndexedDB outbox for every write in the app |
| C13 | KPI tile | s1, s2, s5 | Same tile, optional sparkline/progress, optional click-to-filter |
| C14 | Day chart | s5 | One chart, one implementation |
| C15 | Confirm dialog | s1 (cancel visit), destructive actions | The only modal chrome; the walk-in drawer is a drawer, not a dialog |
| C16 | Patient search | s1 (table filter), walk-in drawer | Server-side, 20-result cap, one component |

**Duplicates caught on purpose while writing this list** — these are the ones that would otherwise
have been built two or three times:

1. **The vitals panel.** The nurse writes it and the doctor reads it. It is one component with a
   `readOnly` flag; if they diverge, the doctor ends up reading a field order the nurse never used,
   which is how misreads happen.
2. **The status chip.** Five screens show patient state. One enum, one chip, one label table.
3. **The wait timer.** Front desk, nurse round and doctor queue all show "waiting 22 min". One
   definition (§9) and one component, or the three screens will disagree in front of a patient.
4. **The patient row.** Table row, tablet card and queue row are three densities of one row.
5. **The connection badge and the outbox.** Offline is a system-wide condition, not a tablet feature.
6. **The empty state.** Four screens need one; the copy differs, the component does not.

---

## 7. Roles and permissions

Role differences are in what each screen *contains*, not in a permissions layer bolted on afterwards.
The front desk screen has no vitals panel to hide, because Dana does not need one.

| Capability | Front desk | Nurse | Doctor | Manager |
|---|---|---|---|---|
| Today's schedule / arrivals list | all patients | names + rooms only | own patients | counts only |
| Check in, undo check-in, mark no-show | ✅ | — | — | — |
| Register a patient / add a walk-in | ✅ | — | — | — |
| Move a patient to another doctor's queue | ✅ (with an audit event) | — | — | — |
| See the waiting room | ✅ | ✅ | own queue | aggregate count |
| **See or write vitals** | ❌ | ✅ all | ✅ own patients, read-only | ❌ |
| Claim a patient for vitals | — | ✅ | — | — |
| Flag an out-of-range reading | — | ✅ | receives it | — |
| Call next patient, start/finish a visit | — | — | ✅ own queue | — |
| Write a disposition | — | — | ✅ own queue | — |
| Any write action at all | | | | ❌ **none** |

Two deliberate asymmetries, both vetoable in §9 and both revisited in Q3: the **front desk cannot see
vitals** (she checks people in; clinical readings are not hers to read over a shoulder in a public
waiting room), and the **manager sees no patient names anywhere** — a glance screen that lives on a
personal phone should not carry a patient list.

**No dead ends.** A forbidden route never returns a blank 403. A doctor opening another doctor's queue
gets "That queue belongs to Dr. Reyes — here is yours" with a link. The front desk opening a vitals
URL gets "Vitals are recorded by the nursing team" and a link back to Arrivals. The manager has no
routes to be forbidden from.

---

## 8. State matrix

Every interactive block, in the five states that decide whether this is usable in a real clinic.

| Block / component | Loading | Empty | Error | No permission | Over limit |
|---|---|---|---|---|---|
| **s1 Today's patients** (C5) | Table skeleton, 8 rows, header already rendered; never a full-page spinner | "Nobody is booked for this afternoon yet. Next arrival tomorrow 08:20." If the *filter* is empty but the day is not: "No patients are waiting for vitals right now" + a Clear filter link | Stale-but-shown: the last successful data stays on screen with a red bar "Couldn't refresh — showing 09:32 data. Retry". Never blank the desk's only screen | Route-level message, link back to the role's home | ≤60 rows: no pagination, sticky header. Above 100 rows the list virtualizes. Patient search caps at 20 results with "Refine your search" |
| **s1 KPI strip** (C13) | Each tile shows a dash and a muted "…" — no layout shift when numbers land | `0` is a real value and renders as `0`, never as an empty tile | Tiles keep their last value, greyed, with the header timestamp | n/a | "Waiting over 20 min" turns red above 5 |
| **s1 Walk-in drawer** (C15) | Submits in place with a spinner on the button; the drawer stays open on failure | Empty form. Phone number is the duplicate-matching key, so it is the second field, not the last | Field-level errors with everything typed preserved; on a transport failure "Couldn't reach the server. Your entry is kept on this screen — retry" | Hidden for non-front-desk roles | Name 80 chars, reason 120 chars, counter appears at 80% |
| **s2 Round list** (C9) | 6 skeleton cards, 64px tall — the same height as the real ones | **"No one is waiting for vitals. 3 patients are due in the next hour."** — the empty state points at the next real thing instead of just saying zero | Banner at the top of the list, cached cards stay tappable and reads still work; the list is not replaced by an error page | — (every nurse sees the whole round) | Above 20 waiting, the header switches to "20+ waiting" and the list virtualizes; sorting stays oldest-first |
| **s3 Vitals form** (C7) | Fields render immediately from cache (identity + last readings); the form is never blocked by a spinner | No previous readings → "First recorded visit" in the ghost-text slot, not an empty area | **The offline case, spelled out:** an amber bar under the record bar — "Offline. Vitals are saved on this tablet and sent automatically." Entry continues normally. Save writes to the outbox, the button becomes "Saved on this tablet · 2 waiting to send", and the next patient is offered. On reconnect entries replay in order | Only a nurse sees this route (see §7) | Notes cap 500 chars with a counter. Out-of-range values are not blocked; they are marked and require a confirming second press on Save, so a genuine 39.8 °C is never refused |
| **s3 Flag for doctor** (C8) | Button spinner ≤1s | Disabled while every value is in range, with a tooltip explaining why | "The alert didn't send. Tell the doctor directly, then retry" — a clinical alert must never fail silently | — | One flag per patient per 5 minutes, to stop a stuck button becoming a pager storm |
| **s4 My queue** (C9) | 6 skeleton rows in the rail | **"Your queue is empty. 2 patients are with the front desk."** — the doctor sees where their next patient is, not a blank panel | Rail shows cached rows with a stale stamp; "Call next" disables rather than acting on stale state | Another doctor's queue → "That queue belongs to Dr. Reyes" + link | A doctor's day is ≤16 patients; no pagination |
| **s4 Vitals / history / timeline** (C7) | Panel skeletons sized to the final content | Vitals: "No vitals recorded yet — Ana has been asked" + the Ask-the-nurse action, never empty fields. History: "First visit". Timeline: "Nothing has happened yet today" | Panel-level retry that does not reload the page | Read-only for doctors by design — no edit affordance exists | Timeline shows today only; previous visits collapse into the history card |
| **s4 Note & disposition** (C15) | Instant | Empty by default, never pre-filled with a guess | "Couldn't save the note. It is still here — retry." | — | 200 characters, counter at 160 |
| **s5 Today** (C14) | Last known numbers with "updated 09:41" and a muted refresh; no full-screen spinner on a glance screen | Before 08:00: "The clinic opens at 08:00. 34 patients booked." After close: the day's final numbers | Stale numbers + "showing 09:32 data" | No actions exist to forbid | The chart buckets to 12 hourly bars, never more; per-doctor rows are fixed at 3 |
| **App shell / connection badge** (C2) | n/a | n/a | Offline: a persistent amber bar, not a toast that disappears. Server error on boot: a full-screen message with Retry and the clinic phone number | The bar shows the current role and nothing it cannot reach | Outbox counters cap their display at "9+" |

### Offline and sync — the tablet case, in full

"**This tablet lost wifi mid-entry**" is the state that decides whether this system is trusted, so it
gets its own rules rather than a cell in a table.

| Situation | What the nurse sees | What the system does |
|---|---|---|
| Wifi drops while the round list is open | Amber bar "Offline"; the list keeps working from cache | Reads served from cache; the outbox starts counting |
| Wifi drops mid-form | Nothing interrupts; the entry continues | Every keystroke is written to an IndexedDB draft keyed by visit id, so a locked screen or a browser kill loses nothing |
| Save while offline | "Saved on this tablet · 2 waiting to send" and straight to the next patient | Entry goes into the outbox with `recorded_at` (device clock, corrected by the offset measured at the last successful sync) |
| Reconnect | The badge counts down and clears; a quiet toast "2 entries sent" | Replay in order, each entry carrying both `recorded_at` and `synced_at` |
| **Both nurses record the same patient** (one offline) | "Ana recorded vitals at 09:41 on the other tablet. Both readings are shown — keep one or both." | **Never silently overwrite a clinical reading.** Both sets are kept, side by side with recorder and time; the nurse resolves it. The doctor's read-only panel shows both until then |

### Concurrency

With six staff the interesting collisions are few, but they are all clinical: the same patient checked
in twice, vitals written twice, a visit completed on the laptop after it was completed on the desktop.

| Collision | Handling |
|---|---|
| A check-in lands while the front desk is checking the same patient in | Optimistic concurrency on `updated_at`; the loser sees "Dana checked this patient in at 09:02" and the row refreshes to the truth |
| A doctor completes a visit already completed elsewhere | The second write is rejected, not merged; the queue row is already gone and a toast explains why |
| A nurse edits a draft the other nurse just submitted | Both preserved, per the offline rule above |
| A doctor opens the same patient on the laptop and the desktop | Allowed and intended — selection is in the URL and read-only panels poll every 5s |

---

## 9. Defaults I will adopt (you can veto these)

The wireframe cannot express colour, type, motion, microcopy or states. Rather than ask about each —
which would turn one canvas round trip into twenty Q&A rounds — these are my picks, written down so
they cost ten seconds to reject. **Veto by number.**

### Stack and foundation

- **D1** React 18 + TypeScript + Vite, React Router, TanStack Query for server state. No Redux, no
  state-management library: there is no client state here beyond the selected patient and an outbox.
- **D2** shadcn/ui (Radix primitives) on Tailwind. Dialogs, popovers, tabs and toasts arrive with
  focus management and ARIA already correct, which is exactly where hand-rolled modals fail.
  **If the clinic already has a design system or brand, veto this** — the wireframe is unaffected.
- **D3** One thin HTTP/JSON API over Postgres (SQLite is honestly enough at this size), all
  timestamps server-side. If the clinic already runs practice-management software, this bullet
  becomes an integration — see Q2.
- **D4** Sign-in is a staff badge/PIN, not email and password; a session lasts a 12-hour shift on
  clinic-owned devices. The signed-in nurse's name is permanently in the tablet bar, because a vitals
  entry attributed to the wrong nurse is a real problem. The manager's own phone may keep a 30-day
  device-bound session so the glance stays one tap.

### Colour and theme

- **D5** One accent colour, no second brand colour: accent `#0E7490`, hover `#155E75`, focus ring
  `#0891B2` at 45% (2px, 2px offset).
- **D6** Neutrals: page `#F8FAFC`, surface `#FFFFFF`, border `#E2E8F0`, primary text `#0F172A`,
  secondary text `#475569` — 16.1:1 and 7.5:1 on white, both far past the 4.5:1 floor.
- **D7** Reserved semantics, used nowhere else: success/done `#15803D`, waiting/attention `#B45309`,
  clinical alert `#B91C1C`. Red means an out-of-range reading or a destructive confirmation, nothing
  decorative.
- **D8** Light theme only in v1, no dark mode; tokens in one CSS variable file so a dark theme is a
  later addition rather than a rewrite. Clinic rooms are bright and the tablets are used standing.
- **D9** Status colour is always doubled by a text label inside the chip. A nurse at 30% brightness in
  a bright corridor, or a colour-blind doctor, must still read the state.

### Typography

- **D10** System font stack (`-apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`).
  No webfont download on clinic wifi, and no FOUT at the bedside.
- **D11** Six-step scale: 12 / 14 / 16 / 20 / 24 / 32. Nothing off-scale, ever.
- **D12** 16px minimum for body text on tablet and phone (prevents iOS zoom-on-focus); table body 14px
  on desktop.
- **D13** All numbers — vitals, timers, counts, table figures — use `font-variant-numeric: tabular-nums`
  and are right-aligned in tables.

### Spacing, shape, density

- **D14** Spacing scale 4 / 8 / 12 / 16 / 24 / 32 / 48 only.
- **D15** Radii 6px controls, 10px cards, 999px chips. Borders 1px `#E2E8F0`. Shadow only on overlays.
- **D16** Row heights: 44px desktop table, 64px tablet round list, 56px phone list. Touch targets
  ≥44×44 everywhere, ≥56 on the tablet.
- **D17** No gradients, no illustrations, no empty-state cartoons, no hero anything. This is a tool
  used two hundred times a day.

### Motion

- **D18** 120ms ease-out on hover/press, 180ms for the walk-in drawer, 0 for page changes. No parallax,
  no shimmer longer than the actual load.
- **D19** `prefers-reduced-motion: reduce` sets every duration to 0; state changes still appear
  immediately, they just do not travel.
- **D20** A new arrival fades in once over 1.5s. Nothing pulses, nothing auto-scrolls, nothing steals
  focus — the front desk is looking at this screen while talking to a patient.

### Microcopy — the exact verbs

| Where | The string |
|---|---|
| Front desk | **Check in** · "Checked in 09:02" · **Undo check-in** · **Add walk-in** · **Mark no-show** |
| Nurse | **Enter vitals** · **Save & next patient** · **Flag for doctor** · "Claimed by you" |
| Doctor | **Call next patient** · **Start visit** · **Mark visit complete** · **Undo** (10s) |
| Manager | "updated 09:41" — never "last sync", never "refreshed" |
| Any failure | Names the next action and never apologises: "Couldn't reach the server. Your entry is kept on this screen — retry." |
| Any validation | Never blames: not "Invalid input" but "Temperature must be between 25 and 45 °C" |

### Data, refresh, concurrency

- **D21** Polling, not websockets: front desk and doctor 5s, nurse round 15s and on focus, manager 60s.
  Six users do not justify realtime infrastructure.
- **D22** Optimistic concurrency on every visit row (`updated_at`), no silent last-write-wins on
  clinical data. See §8.
- **D23** Offline is a first-class state with one IndexedDB outbox for the whole app, and clinical
  readings are never discarded silently. See §8.

### Accessibility

- **D24** WCAG 2.1 AA as the target: visible focus ring everywhere, a complete keyboard path through
  both forms, errors linked with `aria-describedby`, toasts `aria-live` (polite for saved, assertive
  for offline and alerts), no meaning carried by hover alone, 4.5:1 minimum body contrast.
- **D25** The vitals form is usable one-handed with a screen reader: every field has a real label, not
  a placeholder, and the out-of-range marker is text, not just a colour.

### Time, locale, units

- **D26** One site, one time zone (clinic local, server-side), 24-hour clock, dates as "Wed 12 Jun".
  Wait timers come from the server so a tablet with a wrong clock cannot invent a 40-minute wait.
- **D27** Metric units: °C, kg, cm, mmHg, SpO2 %. Blood pressure is one field pair rendered "128/82".
- **D28** No i18n in v1, but every string lives in one `strings.ts`. A second language later is a file,
  not a refactor.

### Volumes and limits

- **D29** Designed for the real volumes: 34–45 booked per day (up to 60), 3 doctors × 12–16 patients,
  a waiting room that peaks at 8–12 people, two nurses filing roughly 11 sets of vitals each before
  noon. Every list in §8 is sized against those numbers.
- **D30** **The manager's glance is a phone screen.** If the clinic would rather have a wall-mounted
  display in the back office, it is the same six blocks at desktop width with 24px larger type — one
  layout variant, not a second product.
- **D31** Hardware assumption: a current Chrome/Edge on the desktop at 1366×768 or better, Safari or
  Chrome on the tablets, any modern phone for the manager. Web app, no native install; the manager may
  add-to-home-screen for a one-tap glance.
- **D32** Privacy floor: TLS everywhere, patient names never on the manager screen, no patient data in
  analytics or logs, the front-desk desktop locks after 10 minutes idle.

---

## 10. Data model, routes, and how each number is computed

**Entities:** `patient` (id, name, dob, phone, mrn, allergies[]) · `staff` (id, name, role, doctor_id)
· `appointment` (id, patient_id, doctor_id, scheduled_at, reason, type booked|walk_in) · `visit`
(id, appointment_id, patient_id, doctor_id, room, state, claimed_by, arrived_at, vitals_at,
in_room_at, completed_at) · `vitals` (id, visit_id, recorded_by, recorded_at, synced_at, values,
note, out_of_range[]) · `audit_event` (id, visit_id, at, actor, kind, payload).

**Routes:** `/arrivals` (front desk) · `/round`, `/round/:visitId/vitals` (nurse) · `/queue`,
`/queue/:visitId` (doctor) · `/today` (manager). Each role lands on its own route; the app bar only
ever lists destinations that role can open.

**Metric definitions** — written down so nobody argues about the dashboard later:

| Number | Definition |
|---|---|
| Waiting now | visits in `arrived` or `vitals_recorded` |
| Wait time | `in_room_at` − `arrived_at`, or now − `arrived_at` while waiting |
| Longest wait | max wait time across waiting visits |
| Seen / booked | `completed` today / appointments scheduled today |
| Behind schedule | mean over the 3 doctors of (actual start of their Nth visit − booked time of their Nth visit) |
| Awaiting vitals | visits in `arrived` (checked in, no `vitals_at`) |

---

## 11. Implementation plan

Sequenced so that each phase retires the biggest risk it can, and so that nothing is built on a
guess about the phase before it. Sizes assume one full-stack developer.

| Phase | Size | What ships | Why here | Test that ends it |
|---|---|---|---|---|
| **0 — Spine** | S | Tokens (D5–D17), app shell, role routing, the §3 state machine, and components C1–C4, C10, C12 | Every screen depends on the enum and the shell; building them first is what makes the rest deduplicated | A fixture day renders all five screens with fake data and no screen-specific status logic |
| **1 — Front desk** | M | s1 complete: arrivals table, filters, check-in / undo / no-show, walk-in drawer | Nothing exists in this system until a patient is checked in | Dana checks in 12 patients in under 3 minutes, including one walk-in, with no page reload |
| **2 — Nurse** | L | s2 + s3: round list, claiming, vitals form, outbox, offline replay, conflict resolution | The riskiest phase — offline correctness and clinical validation — and it validates the tablet early, while the layout can still change | Record vitals with wifi off, walk back into range, watch the entry replay once; then have both nurses record the same patient and confirm nothing is lost |
| **3 — Doctor** | M | s4: queue ordering, three panels, call next, complete + undo, URL-held selection | Depends on states set by phases 1 and 2 | A full 12-patient day on a 1280×800 laptop, including one patient with no vitals |
| **4 — Manager** | S | s5: metrics service, day chart, per-doctor rows, phone layout | Every number it shows is derived from timestamps the earlier phases create | Three glance checks a day, zero taps, correct numbers against the fixture day |
| **5 — Hardening** | M | Empty / error / stale / offline states exercised for real, a11y pass, reduced motion, the fixture-day script, device matrix run | The states in §8 are cheap now and expensive after go-live | The acceptance checklist in §12, run on all four devices |

**Deliberately not built:** websockets, offline conflict-free merging, an audit UI, pagination,
i18n, dark mode, any native app.

---

## 12. Acceptance checklist

Derived block by block from the wireframe notes. If any of these is false, the implementation has
drifted from the contract.

1. The status chip on s1, s2 and s4 renders from the §3 enum; changing a visit's state in one place
   updates all of them.
2. The wait timer reads from server timestamps and is identical on s1, s2 and s4 for the same patient.
3. A new arrival never reorders the front desk table under the cursor.
4. The nurse round list freezes its order while a finger is down.
5. The vitals form is fully usable with the tablet in aeroplane mode, and explains that it is.
6. Two versions of the same patient's vitals are never silently merged; both are shown.
7. The doctor's vitals panel is the same component as the nurse's, read-only, same field order.
8. "Call next patient" refuses with a stated reason when the next patient has no vitals.
9. The manager screen contains no patient names and no actions.
10. Every status is readable with colour removed.
11. Every empty state names what happens next, not just that something is empty.
12. The front desk cannot reach vitals, and a forbidden route never ends in a blank page.

---

## 13. Open questions (3, ranked by how much the answer changes the build)

**Q1 — Does this system own the appointment schedule, or does the schedule live elsewhere?**
The front desk's whole screen assumes there is a list of who is expected today. If this system owns it,
we build a minimal schedule (book, move, cancel, day view) — call it 1–2 weeks more — and "Still
expected" works as drawn. If the schedule stays in the paper book or an existing tool, the arrivals
table is built from check-ins instead, "Still expected" disappears, and the front desk needs a
30-second "add today's patient" path. **This is first because it changes the data model, not just a
screen.**

**Q2 — Is there an existing patient record — paper folders, or practice-management software?**
If yes, we read patient identity from it and write back a link to the encounter; the walk-in drawer
loses its "create a patient" branch and merges by the existing ID, and Q1's schedule may already exist
there too. If no, this system becomes the record of patient identity, which drags in duplicate
handling, allergy data and history — a real scope increase, and the reason it is asked before any
code is written. **Second because it moves the boundary of what we own.**

**Q3 — Who may see clinical data, and how do the shared tablets identify a nurse?**
My defaults: the front desk never sees vitals, the manager never sees names, and each nurse signs in
with a badge/PIN so a reading is attributed to a person. In a six-person clinic someone may reasonably
say "everyone sees everything here". If so, this is a config change to §7, not a rebuild — but it is a
privacy decision I will not make silently, and it is the one answer that touches the tablets' sign-in
flow. **Third because it is the cheapest to change and the most expensive to get wrong quietly.**

---

## 14. Explicitly out of scope

Not asked for, and not built: billing and payments, prescriptions, lab orders and results, SMS or
email reminders, insurance, inventory, staff rostering, multi-site support, patient-facing anything,
analytics beyond the six blocks on s5, and printing (the front desk may ask for a daily paper list —
it is an hour's work, and it is not in v1 until someone asks).
