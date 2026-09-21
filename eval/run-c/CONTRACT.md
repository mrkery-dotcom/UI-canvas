# Clinic Flow — UI Contract & Implementation Plan

**Status:** proposal, v1. Everything below is a decision that can be rejected. Decisions I
made because the brief was silent are marked **D1, D2, …** and collected in §9 so you can
find and overrule them in one place. Questions whose answers would actually change the
build are in §10, ranked.

**How to read this:** §2 is the system in one page. §4 is the part to argue with — each
screen has named regions, sizes, and a diagram. §9 and §10 are what I did *not* know.

---

## 1. What was asked for

Front desk checks patients in. Nurses record vitals before the doctor sees them. Doctors
work through their queue. The manager wants to see how the day is going. Seven staff:
three doctors, two nurses, one front desk person, one manager. Front desk has a desktop;
nurses carry tablets; doctors use a desktop in their room and sometimes a laptop; the
manager wants to glance at something.

That is the whole brief. It says nothing about color, type, motion, copy, errors,
permissions, or volume — so §9 commits to specific answers for all of those, in writing,
so they can be struck out rather than discovered in review.

---

## 2. The system in one page

**It is a work-queue tracker for one day of clinic.** One patient, one visit, six
statuses, four role-specific views of the same list. It answers three questions:

- *Where is this patient right now?* (front desk, doctor)
- *Who needs vitals from me next?* (nurse)
- *Is the day running late, and where?* (manager)

**It is not** an EHR, a scheduler, a billing system, or a patient portal. See §13 for the
full non-goal list and the temptation each one represents.

**The single design commitment everything else follows from:** every screen is a view of
one visit-status enum. There is no such thing as "the nurse's record" or "the doctor's
queue" as separate data. They are filters over the same rows. This is what makes role
differences structural instead of a permissions note bolted onto one interface.

```
                        STATUS        WHO MOVES IT        WHO WATCHES IT
   expected  ──────────► arrived ────► vitals_done ────► with_doctor ────► done
   (on today's          front desk     nurse              doctor            doctor
    schedule)
       │                    │                                                    ▲
       └── no_show ─────────┴── cancelled ───────────────────────────────────────┘
           front desk           front desk
```

Derived queues — no extra state, no extra tables:

| Role | Sees |
|---|---|
| Front desk | all of today, grouped by `expected → arrived → done` |
| Nurse | `arrived` only (these are the patients who physically need vitals) |
| Doctor | `vitals_done` (ready) + `with_doctor` (mine) |
| Manager | counts across all six |

---

## 3. The brief's four sentences, read literally

| The brief says | What that means for the UI |
|---|---|
| "checks patients in when they arrive" | The arrival moment happens **with a patient standing at the counter**. It must be one click and must never block on a form. |
| "record vitals before the doctor sees them" | Vitals are a **gate**, not a note. `vitals_done` is a status transition, and the nurse needs a worklist — not a search box. |
| "work through their queue" | The doctor's screen is ordered by **who has been waiting longest at `vitals_done`**, not by appointment time. |
| "wants to see how the day is going" | A **read-only** screen with zero controls. "Glance" is a hard requirement: one screen, no scrolling, no filters, no login ceremony. |
| "nurses carry tablets around" | One-handed, gloved, mid-task, intermittent wifi. |
| "doctors … desktop … sometimes a laptop" | **One** doctor screen that survives 1280–1920px. Not two screens. |

---

## 4. Screens

Seven screens. Each one is tied to a role and a physical moment. `S0` exists because the
tablets are shared and vitals entries must be attributed to a person.

| # | Screen | Role | Device | The moment |
|---|---|---|---|---|
| S0 | Sign in / claim device | all | tablet + desktop | 08:00, picking up a shared tablet |
| S1 | Today (check-in board) | front desk | desktop | patient walks up to the counter |
| S2 | Vitals station | nurse | tablet | standing at the bedside, cuff in one hand |
| S3 | My patients (nurse worklist) | nurse | tablet | between rooms, "who's next?" |
| S4 | My queue | doctor | desktop + laptop | between patients, in the room |
| S5 | Patient visit | doctor | desktop + laptop | with the patient in front of them |
| S6 | The Day | manager | wall/desk screen + phone | walking past, or from home |

### S0 — Sign in / claim device

Not a username field. Seven people work here.

```
+---------------------------------+
|  Who's using this tablet?       |
|                                 |
|  +--------+  +--------+  +----+ |
|  |  Okafor|  |   Reyes|  | Amin| |   3 doctors
|  |  (Dr)  |  |  (Dr)  |  |(Dr) | |
|  +--------+  +--------+  +----+ |
|  +--------+  +--------+  +----+ |
|  | Adeyemi|  |  Novak |  |Bell| | |   2 nurses + front desk
|  | (Nurse)|  | (Nurse)|  |(FD) | |
|  +--------+  +--------+  +----+ |
|                                 |
|         PIN  [ _ _ _ _ ]        |
+---------------------------------+
```

- Six tiles, 2×3 grid, each ≥140×140px — thumb targets, not mouse targets.
- PIN, never a password. Typing an email on a tablet at 08:00 with a patient waiting is
  the kind of friction that gets the system abandoned by week two.
- **Idle for 10 minutes → back to this screen.** A tablet left on a counter must not stay
  signed in as a specific nurse, or every subsequent vitals entry is attributed to her.
  In-progress entries survive the lock (see §7, offline).
- The doctor's room desktop keeps the session for the day; the laptop asks once.
- Nothing else on this screen. No "forgot password", no clinic logo, no version number.

### S1 — Today (front desk, desktop 1440–1920)

**Regions, with sizes.** Three columns. Left rail is fixed, panel is fixed, list flexes.

| Region | Width | Contains |
|---|---|---|
| R1 header | full, 64px | date, three live counts, search field, `+ Walk-in` |
| R2 rail | 280px fixed | three filter rows with counts: Expected / Waiting / Done |
| R3 list | flex, min 640px | one 72px row per patient |
| R4 panel | 360px, hidden until a row is selected | identity, contact, reason, secondary actions |

```
 +---------------------------------------------------------------------------------+
 | TODAY  Tue 14 May     12 in - 2 waiting - 3 with doctor                          | 64
 | [ search name or MRN ..................... ]                    [ + Walk-in ]    |
 +-------------+-----------------------------------------+-------------------------+
 | Expected  4 | 08:00  Maria Alvarez        ARRIVED     |  Maria Alvarez          |
 | Waiting   2 |        1981-03-02 - F       [Check in]  |  1981-03-02 - F         |
 | Done     11 |        wait 04:12                       |  MRN 448210             |
 |             |-----------------------------------------|  (555) 014-2288         |
 |  280 fixed  | 08:20  Tom Nguyen           EXPECTED    |  Annual physical        |
 |             |        1974-11-30           [Check in]  |  Dr. Okafor, 08:00      |
 |             |        wait --                          |                         |
 |             |-----------------------------------------|  [   CHECK IN   ]  56px |
 |             | 08:40  Priya Raman          READY       |    Mark no-show         |
 |             |        1990-06-17           [ Open ]    |    Cancel today         |
 |             |        wait 12:30  !                    |                         |
 |             |-----------------------------------------|  360 fixed panel,       |
 |             | 09:00  ---- 3 more, collapsed ----      |  hidden until selection |
 +-------------+-----------------------------------------+-------------------------+
        list flexes, min 640, scrolls internally. Page never scrolls.
```

Decisions worth arguing about:

- **The check-in button is in the row, not in the panel.** The front desk can check in a
  patient with one click without opening anything. The panel is for exceptions. If you
  disagree, this is the single change that most affects how the desk feels at 08:15.
- **Rows are ordered by appointment time, always.** Not by status. The front desk's mental
  model is "the 09:00 slot", and a list that reorders itself under the cursor is unusable
  when a patient is standing there.
- **The wait timer sits at the far right of the row and escalates colour** (§9, D7). This
  is the only place in the product where amber and red are allowed to appear.
- **`+ Walk-in`** creates a visit with no appointment and puts it straight into `arrived`.
  It is a button, not a menu item — walk-ins are common, and D4 asks whether they're common
  enough to reorder this whole screen.
- **No clinical values on this screen.** The front desk sees `READY`, never `BP 148/92`
  (D11).

### S2 — Vitals station (nurse, tablet 768–1024 portrait)

**Regions.** Single column. Nothing side by side.

| Region | Height | Contains |
|---|---|---|
| R1 bar | 56px | back, patient name, room, sync badge |
| R2 identity strip | 72px | name 24px, DOB + MRN 15px |
| R3 fields | 6 × 88px | one vital per row, full width |
| R4 keypad | overlay, bottom 45% | numeric, large keys |
| R5 footer | 96px sticky | `Save vitals` |

```
 +-----------------------------------+
 | <   Maria Alvarez       Room 2  * | 56   * = sync badge
 +-----------------------------------+
 | Maria Alvarez                     | 72
 | 1981-03-02 - MRN 448210           |
 +-----------------------------------+
 | Blood pressure          [ 120/80] | 88   required
 | Pulse (bpm)             [    72]  | 88
 | Temp (C)                [  36.8]  | 88
 | Resp rate               [    16]  | 88
 | SpO2 (%)                [    98]  | 88
 | Weight (kg)             [  64.0]  | 88   optional
 |                                   |
 |   +-----------------------------+ |
 |   |   1    2    3   |  4   5  6 | | keypad slides up,
 |   |   7    8    9   |  0   .  < | | covers bottom 45%
 |   +-----------------------------+ |
 +-----------------------------------+
 | [          Save vitals          ] | 96 sticky
 +-----------------------------------+
```

Decisions worth arguing about:

- **One field per row, never a 2-column grid.** The tablet is held in one hand or propped
  against something; the other hand is on the patient. A grid forces the eye to zigzag and
  roughly doubles mis-taps. This costs vertical space and is worth it.
- **Field order = the order the nurse physically takes them**: cuff, pulse, temp, resp,
  SpO2, weight. Not alphabetical, not "most important first".
- **BP is one field typed as `120/80`**, not two. Two fields doubles the taps for the most
  common measurement.
- **The numeric keypad is an in-page overlay, not the OS keyboard.** The OS keyboard on a
  tablet covers half the form and reflows it under the nurse's hand.
- **Only BP is required.** A nurse who has only taken a blood pressure can save and move
  on. Blocking the save on a complete set means the nurse types fake numbers, which is
  worse than missing data. (Confirm this against clinic policy — D9.)
- **Out of range flags, never blocks.** `36.8` turning amber with a small "outside usual
  range" line under it is a nudge. A red border that refuses to save is a system that gets
  worked around.
- **Asterisk in R1 is the sync badge** and it is the same component as on S5 and S6 (§6).

### S3 — My patients (nurse, tablet)

The nurse's home screen. Answers "who's next" without a search.

| Region | Contains |
|---|---|
| R1 header, 64px | `Waiting for vitals (3)` + signed-in nurse name |
| R2 cards, 120px each | name 24px, room, arrival time, wait timer, one CTA |
| R3 collapsed section | `Just done (4)` — reopens S2 for a typo fix |

```
 +-----------------------------------+
 | Waiting for vitals (3)   N. Adeyemi|
 +-----------------------------------+
 | Maria Alvarez          Room 2     |
 | arrived 08:04          wait 12:30!|   <- amber
 | [        Take vitals         ]    |
 +-----------------------------------+
 | Tom Nguyen             Room 5     |
 | arrived 08:22          wait 04:12 |
 | [        Take vitals         ]    |
 +-----------------------------------+
 | v  Just done (4)                  |
 +-----------------------------------+
```

- One card per patient, whole card is tappable, CTA is 56px tall.
- Sorted by **arrival time, oldest first** — which is also the order the doctor will want
  them in. The nurse's worklist order and the doctor's queue order are the same order,
  which removes a whole class of "why did she do room 5 first" conversations.
- **`Just done` is not decoration.** It is the correction path. Without it, fixing a
  mistyped temperature means asking someone with a desktop to do it, and the fix never
  happens.

### S4 — My queue (doctor, desktop 1440 primary / laptop 1280–1366 secondary)

| Region | Contains |
|---|---|
| R1 header 64px | `Dr. Okafor — 6 in queue`, segment control `Ready (4) / With me (2) / Seen (9)`, last-updated |
| R2 left column flex 1.4 | Ready cards, 96px each |
| R3 right column 420px | The patient currently `with_doctor` |

```
 +---------------------------------------------------------------------------------+
 | Dr. Okafor - 6 in queue   [ Ready 4 ][ With me 2 ][ Seen 9 ]   updated 12s ago   |
 +-------------------------------------------------+-------------------------------+
 | READY, longest wait first                       | WITH ME                        |
 | +---------------------------------------------+ | +---------------------------+-+|
 | | Priya Raman        Rm 3     wait 14:02  !   | | | Tom Nguyen        Rm 5    | ||
 | | BP 148/92 - P 88 - 37.4C - SpO2 97          | | | BP 122/78 - P 71 - 36.6C  | ||
 | |                          [ Start visit ]    | | | started 08:41 - 6 min     | ||
 | +---------------------------------------------+ | | [     Finish visit     ]  | ||
 | | Sam Osei           Rm 1     wait 06:20      | | +---------------------------+-+|
 | | BP 118/74 - P 64 - 36.5C - SpO2 99          | |                               |
 | |                          [ Start visit ]    | |  420 fixed                    |
 | +---------------------------------------------+ |  never collapses on desktop,  |
 |                                                 |  drops to a pinned card <1360 |
 +-------------------------------------------------+-------------------------------+
```

- **Vitals appear inline on the card as one condensed line.** The doctor should not have to
  open a patient to find out they're hypertensive. This line is the condensed density of
  the same `VitalsRow` used on S2 and S5 (§6).
- **Sorted by wait-since-vitals-done, descending.** Not appointment time. The doctor's job
  is to clear the room, not to honour a timetable.
- **At <1360px (the laptop) the two columns become one**, with the `With me` card pinned
  to the top. There is no horizontal scroll at any width — a laptop at 1280 is a supported
  target, not a degraded one.
- **Opening a Ready patient's card moves them to `with_doctor` automatically.** In a
  three-doctor clinic, opening the chart means the doctor is in the room. `Finish visit` is
  therefore the only button the doctor must press per patient, and `Back to queue` on S5
  undoes the transition if it was a mis-tap. If you'd rather it be explicit, this is the
  second-most-arguable decision in the document.

### S5 — Patient visit (doctor, desktop + laptop)

| Region | Width | Contains |
|---|---|---|
| R1 header | full, 88px | name 24px, DOB, room, status chip, `Back to queue` |
| R2 left | flex 1.6 | Vitals card, Reason for visit, Note |
| R3 right | 380px | visit timeline + the two state buttons |

```
 +---------------------------------------------------------------------------------+
 | Maria Alvarez   1981-03-02   Rm 2   [WITH DOCTOR]           < Back to queue      |
 +-------------------------------------------------------+-------------------------+
 | VITALS                        taken 08:11  N. Adeyemi | TIMELINE                |
 | 148/92 . 88 . 37.4C . 16 . 97% . 64.0kg               | 08:04 arrived   desk    |
 |                                                       | 08:11 vitals    Adeyemi |
 | REASON FOR VISIT (from front desk)                    | 08:20 in room   you     |
 | "Annual physical, mentions dizziness since Tuesday"   |                         |
 |                                                       | [   Finish visit    ]   |
 | NOTE                                                  |    Back to queue        |
 | +---------------------------------------------------+ |                         |
 | |                                                   | |  380 fixed             |
 | |                                                   | |                         |
 | +---------------------------------------------------+ |                         |
 |   autosaves on blur                          saved 2s |                         |
 +-------------------------------------------------------+-------------------------+
```

- **The note autosaves.** A doctor who has to remember to press Save will lose a note.
- **The timeline is the audit trail made visible** and it comes free from the status
  events (§11). It answers "who had this patient and when" without a separate report.
- **No diagnosis coding, no prescriptions, no orders.** Those belong in the chart. If the
  clinic has no chart, that is the largest open question in §10 (Q1), and it changes this
  screen from a 40-line component into a different project.

### S6 — The Day (manager)

Two modes, one route, one dataset. **The layout is the entire deliverable, so it has no
controls at all.** No date picker, no filters, no export, no refresh button.

**Desk mode** (authenticated, 1440–1920):

```
 +---------------------------------------------------------------------------------+
 | THE DAY   Tue 14 May                                          updated 08:52      |
 +----------------+----------------+----------------+-----------------------------+
 | SEEN           | WAITING        | WITH DOCTOR    | AVG WAIT                    |
 |      12        |       2        |       3        |      14m                    |
 |  of 20 booked  |  longest 14:02 |                |  worst 22m                  |
 +----------------+----------------+----------------+-----------------------------+
 | DR. OKAFOR            | DR. REYES            | DR. AMIN                      |
 | with: Tom Nguyen      | with: --             | with: Lena Fischer            |
 | ready: 1   seen: 5    | ready: 0   seen: 4   | ready: 1   seen: 3            |
 +-----------------------+----------------------+-------------------------------+
 | ARRIVALS AND COMPLETIONS, BY HOUR                                                |
 |  8h ####....  9h ######..  10h #######.  11h ###...  12h ..                     |
 |  # arrived   . completed                                                         |
 +---------------------------------------------------------------------------------+
```

**Board mode** (`/board`, for a wall screen in the hallway or the staff room): the same four
tiles and three doctor rows at 2× scale, no header chrome, **no patient names** — count only.
D10 asks whether names are needed on the wall; my default is no, because a hallway screen is
visible to patients.

**Phone** (≤430px): the four tiles become a 2×2 grid that fits one screen without scrolling;
the doctor row and the hour strip follow below. Nothing is dropped, everything re-stacks.

- **"How the day is going" resolves to exactly four numbers, three rows, one strip.** That
  is the whole definition. Any addition turns a glance into a report, and a report is not
  glanced at.
- **Auto-refresh every 15s.** Stale data is worse than no data, so if the last successful
  poll is >60s old a 4px amber strip appears across the very top: `Not updating since 08:41`.
- **The board is derived, never entered.** If a manager ever types into this screen, the
  design has failed.

---

## 5. Device constraints, per screen

The brief mixes three device classes across four roles. Each screen has one primary target
and explicit rules for the others — there is no "responsive" hand-waving.

| Screen | Primary | Supported | Hard constraint |
|---|---|---|---|
| S0 | tablet 768–1024 | any | tiles ≥140px; works with a thumb |
| S1 | desktop 1440–1920 | 1280 min | page never scrolls; list scrolls internally |
| S2 | tablet 768–1024 portrait | landscape | one column; keypad overlay; no drag, no long-press |
| S3 | tablet 768–1024 portrait | landscape | cards ≥120px tall |
| S4 | desktop 1440 | laptop 1280–1366 | no horizontal scroll at 1280; columns collapse |
| S5 | desktop 1440 | laptop 1280–1366 | same |
| S6 | 1920 wall/desk | phone 390 | one screen, no scroll, no controls |

Cross-cutting device rules:

- **No drag-and-drop anywhere.** Gloves.
- **No hover-only affordances.** The front desk has a mouse, but nothing important may be
  reachable only on hover — the doctor's laptop is used on a lap.
- **Minimum 44×44px targets everywhere; 56px for anything a nurse taps mid-task.**
- **No color-only status.** Every chip carries a text label, because the wall screen is
  viewed from four metres and roughly one in twelve men has a red-green deficiency.
- **Browser targets:** iPad Safari (nurses), Chrome or Edge on Windows (desks). No native
  app, no IE, no install step.

---

## 6. Component reuse

The same things appear on several screens. They are one component with variants, not
independent implementations — the alternative is a status chip that means `amber` on one
screen and `waiting` on another.

| Component | Appears on | Variants |
|---|---|---|
| `StatusChip` | S1 S3 S4 S5 S6 | `sm` / `md`; board mode renders `Waiting` instead of `ARRIVED` |
| `WaitTimer` | S1 S3 S4 S6 | `precise` (mm:ss) on desk/nurse, `coarse` (rounded minutes) on S6 |
| `PatientIdentity` | S1 S2 S4 S5 | `row` (name + time), `bedside` (name 24px + DOB), `desk` (name + DOB + MRN + phone) |
| `VitalsRow` | S2 S4 S5 | `edit` (S2, fields), `condensed` (S4, one line), `read` (S5, labelled grid) |
| `VitalField` | S2 | one definition per vital, shared by all three densities |
| `QueueCard` | S3 S4 | `nurse` (CTA = Take vitals), `doctor` (CTA = Start visit, + vitals line) |
| `SyncBadge` | S2 S4 S5 S6 | `ok` / `pending n` / `stale since hh:mm` |
| `OutOfRangeFlag` | S2 S5 | inline hint (S2), amber dot (S5) |
| `EmptyState` | all | one component; per-screen copy in §7 |
| `PrimaryButton` | all | one height scale (44/56/64), one accent |

**Vital field definitions — the single source of truth** for labels, units, ranges and
required-ness. S2's inputs and S5's read-only display render from this table, so a unit can
never disagree with itself.

| key | label | unit | usual range | decimals | required |
|---|---|---|---|---|---|
| `bp` | Blood pressure | mmHg | 90/60 – 140/90 | — (`120/80`) | **yes** |
| `pulse` | Pulse | bpm | 50 – 100 | 0 | no |
| `temp_c` | Temp | °C | 35.0 – 38.5 | 1 | no |
| `rr` | Resp rate | /min | 10 – 22 | 0 | no |
| `spo2` | SpO2 | % | 94 – 100 | 0 | no |
| `weight_kg` | Weight | kg | — | 1 | no |

---

## 7. States

The two states that decide whether this system is usable are *"nobody is in the queue yet"*
and *"this tablet lost wifi mid-entry"*. Both are specified below, not left to
implementation.

### Empty

| Screen | Copy |
|---|---|
| S1 | `No patients checked in yet. First appointment 08:00 — Tom Nguyen.` |
| S3 | `Nobody waiting for vitals. You're clear.` |
| S4 | `Queue empty. 4 patients still need vitals.` — tells the doctor *why* it's empty |
| S5 note | `No note yet.` (never a blank box) |
| S6 | Four tiles reading `0`, never blank, plus `Doors open 08:00` before the first arrival |

The rule: an empty state names the **next thing that will happen**, not just the absence.

### Offline (the important one)

The nurse's tablet loses wifi between the cuff reading and `Save vitals`.

- The entry is written to a local store **immediately** and the button flips to
  `Saved on this tablet — will send when wifi returns`. **The nurse is never blocked and
  never sees a spinner.**
- `SyncBadge` shows `pending 1`, then `pending 2`, and retries on a backoff. It is visible
  on S2 and S4.
- The doctor's S5 shows `taken 08:11 — syncing` versus `taken 08:11` for a synced entry, so
  the doctor knows the number is real but not yet clinic-wide.
- **Conflict rule:** if a second nurse saves vitals for the same visit, the server rejects
  the stale write and the tablet shows `N. Novak recorded vitals at 08:14 — Keep mine /
  Keep hers`. Last-write-wins silently is not acceptable for clinical data, and merging two
  blood pressures is meaningless.
- **S1 stays usable offline too**: the check-in list renders from cache with
  `last updated 08:41` and check-ins queue locally. The front desk is the one place where
  stopping work is not an option.
- S6 simply goes stale and shows the amber bar. A glance screen has no offline mode.

### Loading

Skeletons in the shape of the real rows, never a spinner on a full page. Any load over
400ms shows the skeleton; under 400ms shows nothing, to avoid a flash.

### Error

Per-screen degraded behaviour, never a full-page error:

| Screen | On failure |
|---|---|
| S1 | last-known list + `Couldn't refresh. Showing 08:41.` + check-in still works locally |
| S2 | save goes to the local store; copy = `Couldn't reach the server. Saved on this tablet — it will send by itself.` |
| S4 / S5 | cached queue + `Not updating` badge |
| S6 | amber strip + last-good numbers (a blank board is worse than a stale one) |

Copy rule: say what happened and what to do next. Never `Error 500`, never `Something went
wrong`, never an error code without a sentence.

### No permission

Role decides routes; a wrong route is a redirect with one sentence, not a 403 dead end.

> `The day view is for the clinic manager.  [ Go to my patients ]`

Shared-tablet edge case: if a nurse taps into a visit that was reassigned, they get
`Tom Nguyen is with Dr. Reyes now.` and a single `Back to my patients`.

### Over-limit

What "too much" means at this size, and what each screen does about it:

| Pressure | Threshold | Behaviour |
|---|---|---|
| S1 list | >40 rows in a day | group by hour with a collapsible header; never paginate — the desk needs to scroll, not page |
| S3 nurse queue | >8 waiting | split into `Waiting longest (5)` and `Just arrived (n)` |
| S4 doctor queue | >10 ready | same split, plus the header count turns amber |
| S6 doctor column | >6 in a column | `+4 more` — the board must never scroll |
| Vitals values | outside usual range | flag amber, **accept** (§4, S2) |
| Note length | >2000 chars | soft counter, no hard stop |

---

## 8. Permissions

A hardcoded 4 × 7 table in code. No role editor, no admin screen — there are seven people.

| Route | Front desk | Nurse | Doctor | Manager |
|---|---|---|---|---|
| `/desk` (S1) | full | check-in only | check-in only | check-in only |
| `/nurse`, `/nurse/:id` (S3, S2) | – | full | – | – |
| `/queue` (S4) | – | – | own patients | – |
| `/visit/:id` (S5) | – | vitals fields only | full | – |
| `/day` (S6 desk mode) | – | – | – | full |
| `/board` (S6 board mode) | read | read | read | read |

Two deliberate choices:

- **Nurses, doctors and the manager can check a patient in.** One front desk person is a
  single point of failure — at lunch, or in the bathroom, the queue stops. Check-in is one
  button and it is the least sensitive action in the system.
- **The front desk never sees vitals values or visit notes**, only the status chip. They
  need to know the patient is `READY`, not what their blood pressure was.
- **The wall board shows no patient names.** See D10.

---

## 9. Defaults I committed to

The brief said nothing about any of these. Each is a decision, not an omission — strike out
any line and the build changes in the way described.

| # | Area | Committed default | Affects |
|---|---|---|---|
| D1 | Type | One family (system stack: `-apple-system`, `Segoe UI`). Scale 13 / 15 / 18 / 24 / 34. Tabular figures for every number. | all |
| D2 | Colour | Neutral greys + one accent, desaturated teal `#0F6E6E`, for primary actions. Chip colours: Expected `#64748B`, Arrived `#B45309`, Ready `#1D4ED8`, With doctor = accent, Done `#15803D`, No-show/Cancelled grey + strikethrough. | all |
| D3 | Colour discipline | **Amber and red are reserved for time escalation.** Never decoration, never a second meaning. If amber can mean anything else, the front desk stops trusting it. | S1 S3 S4 |
| D4 | Ordering | S1 by appointment time; S3 and S4 by wait time descending. | S1 S3 S4 |
| D5 | Motion | ≤120ms, no easing flourishes, no page transitions. The only animation is the status chip and the sync badge. `prefers-reduced-motion` disables both. | all |
| D6 | Copy | Second person, present tense, verb-first buttons (`Check in`, `Save vitals`, `Start visit`). Never `Submit`, never `OK`, never `Error`. | all |
| D7 | Wait escalation | `<10 min` neutral, `10–20` amber, `>20` red. One threshold set, applied identically on S1, S3, S4. | S1 S3 S4 S6 |
| D8 | Units | Metric (°C, kg), BP in mmHg, 24-hour clock, clinic-local timezone. A clinic-wide setting, not a per-field toggle. | S2 S5 |
| D9 | Required fields | Only BP is required to reach `vitals_done`. | S2 |
| D10 | PHI on screens | Board mode is names-off and count-only. Desk mode (authenticated) shows names. | S6 |
| D11 | Front-desk visibility | Front desk sees status, not clinical values. | S1 |
| D12 | Auto-advance | Opening a Ready patient on S4 moves them to `with_doctor`; `Back to queue` undoes it. | S4 S5 |
| D13 | Session | Tablet locks to S0 after 10 min idle; desk sessions last the day. | S0 |
| D14 | Refresh | S6 polls every 15s; S1/S3/S4 poll every 10s while visible and pause when the tab is hidden, to spare tablet battery. | all |
| D15 | Sound | One short haptic on a successful vitals save. **No sound anywhere else** — there is a waiting room. | S2 |
| D16 | Scale | One clinic, one timezone, ~60 visits/day, ~15k/year. No multi-tenancy, no sharding, no pagination on S6. | all |
| D17 | Note format | Free text, autosaved. No templates, no structured coding. | S5 |
| D18 | Deletion | Visits are never deleted; `cancelled` and `no_show` are statuses. Corrections append to the timeline. | all |

---

## 10. Open questions, ranked by how much the answer changes the build

Each has the default I have assumed so that work can start today. Answer the Tier 1
questions and roughly 60% of this document is confirmed or rewritten.

### Tier 1 — the answer changes the shape of the system

**Q1. Is there an existing chart/EHR, or is this the record?**
*If a chart exists:* this system is a flow layer — it holds status, vitals and a short note,
and the note gets pasted or pushed into the chart. §4/S5 stands as written.
*If there is no chart:* this quietly becomes the legal medical record, and that pulls in
retention, backup, audit, printing, and probably a lawyer. It is a different project and
roughly triple the size.
*Assumed default:* a chart exists. This is the single highest-leverage question here.

**Q2. Does the manager's glance need patient names, and where does the screen live?**
A hallway or waiting-room screen must not show names (D10). A screen in the manager's
office can. The answer decides whether S6 is one mode or two, and whether it needs
authentication at all.
*Assumed default:* two modes; names only in the authenticated one.

**Q3. Are visits mostly scheduled appointments, or mostly walk-ins?**
The brief says "checks patients in when they arrive", which implies a schedule exists.
If walk-ins dominate, S1 should open on a search box rather than a time-ordered list, and
the whole left rail changes.
*Assumed default:* ~80% scheduled. This is a one-line change to S1 if wrong, but a
disorienting one to discover in week three.

**Q4. What identifies a patient at the desk — name plus date of birth, or an MRN / health
card number?**
Decides the search field, the row layout, and whether duplicate patients are a real risk.
*Assumed default:* name + DOB + MRN all searchable; MRN displayed.

**Q5. Who may correct a vitals entry after the doctor has already seen the patient?**
The nurse can fix her own entry from `Just done` (S3). Whether a doctor or a second nurse
can overwrite it afterwards is a policy question, not a UI one — but it decides whether
§7's conflict rule is enough.
*Assumed default:* the recording nurse can edit until the visit is `done`; after that,
edits are appended, not overwritten.

### Tier 2 — changes one screen

**Q6. Do the two nurses split by room or zone, or share one pool?**
A shared pool is what S3 assumes. Zoning means each nurse sees only her rooms, and the
worklist needs a filter.
*Assumed default:* shared pool, one queue.

**Q7. Does the manager's glance happen on a wall screen, a phone, or both?**
Decides whether S6 is optimised for 1920 or 390 first.
*Assumed default:* both, wall first.

**Q8. Does a doctor ever hand a patient back to a nurse mid-visit** (injection, ECG)?
If yes, the status enum grows a `with_nurse` state and S4 grows a second queue.
*Assumed default:* no, not in v1. This is the most likely thing to break the status model.

**Q9. Does the doctor want a notification when vitals land, or is polling the queue
enough?**
Polling is what S4 does now. A push notification means device tokens and a whole delivery
concern.
*Assumed default:* polling only.

**Q10. Does check-in print anything** (a slip, a wristband, a queue number)?
The brief doesn't say. It changes S1's confirmation step and adds a printer dependency.
*Assumed default:* nothing prints; the on-screen confirmation is the confirmation.

### Tier 3 — changes a detail

- **Q11.** Clinic hours and timezone — does "the day" ever cross midnight?
- **Q12.** Is the waiting area visible to the front desk screen, or does the desk need a
  privacy filter on S1?
- **Q13.** Do any patients need interpreter or accessibility flags surfaced at check-in?

---

## 11. Data model, routes, transitions

Small enough to state completely.

```
Patient      id, first_name, last_name, dob, mrn, phone
Appointment  id, patient_id, provider_id, scheduled_at, reason
Visit        id, patient_id, provider_id, appointment_id | walkin,
             room, status, checked_in_at, checked_in_by,
             started_at, finished_at
Vitals       visit_id, bp_sys, bp_dia, pulse, temp_c, rr, spo2,
             weight_kg, note, taken_at, taken_by
StatusEvent  visit_id, from_status, to_status, at, by     <- the S5 timeline
```

`status ∈ expected | arrived | vitals_done | with_doctor | done | no_show | cancelled`

| From | To | Who | Trigger |
|---|---|---|---|
| `expected` | `arrived` | front desk | `Check in` (S1) |
| `expected` | `no_show` | front desk | `Mark no-show` (S1) |
| `arrived` | `vitals_done` | nurse | `Save vitals` (S2) |
| `vitals_done` | `with_doctor` | doctor | open the card (S4) or `Start visit` |
| `with_doctor` | `vitals_done` | doctor | `Back to queue` (S5) |
| `with_doctor` | `done` | doctor | `Finish visit` (S5) |
| `expected`/`arrived`/`vitals_done` | `cancelled` | front desk | `Cancel today` (S1) |

Every transition writes a `StatusEvent`. Nothing else writes to that table. Editing saved
vitals does **not** change status — it updates the values and appends an event, which keeps
the timeline honest without adding states.

```
/                  -> redirect by role
/signin            S0
/desk              S1   front desk (+ check-in for others)
/nurse             S3   nurse
/nurse/:visitId    S2   nurse
/queue             S4   doctor
/visit/:visitId    S5   doctor
/day               S6   manager, desk mode
/board             S6   board mode, names off, no chrome
```

---

## 12. Build order

Four slices, each independently demoable to the clinic. Nothing is "phase 2 polish" that
makes slice 1 unusable.

**Slice 1 — walking skeleton (the whole loop, ugly).**
Status model + `StatusEvent`. S0 sign-in. S1 check-in from the row. S3 worklist. S2 vitals
form with the keypad. S4 queue with the inline vitals line. S5 read-only card + `Finish
visit`. Real data, one clinic, no offline, no manager screen.

**Slice 2 — the tablet survives the clinic.**
Local store and retry queue for S2 and S1. `SyncBadge` everywhere. Conflict rule.
Out-of-range flags. Wait timers with D7 escalation. `Just done` correction path.

**Slice 3 — the manager.**
S6 desk mode and board mode, fully derived from `StatusEvent`. Stale-data strip. Phone
layout.

**Slice 4 — the states nobody demos.**
All §7 empty and error copy. Skeleton loaders. The 10-minute tablet lock. Keyboard
navigation on S1 and S4. The >40-row and >10-ready behaviours.

**Acceptance criteria** — the bar for slice 1 being done:

1. A scheduled patient can be checked in with one interaction, no typing, no page change.
2. A nurse can record a BP-only vitals set in under 15 seconds with one hand.
3. A doctor can see, without opening anything, how many patients are ready and how long
   the longest has waited.
4. `Finish visit` is the only button a doctor must press per patient.
5. Every screen renders correctly at its minimum supported width with no horizontal scroll.
6. Killing the wifi mid-entry loses zero keystrokes and shows the nurse a truthful state.
7. Every status chip a user sees is the same component, with the same colour and the same
   words, on every screen.

---

## 13. Non-goals

Deliberately excluded, with the reason, because each of these is a thing a clinic system
accretes by default:

| Not building | Why |
|---|---|
| Billing, copays, insurance | Not in the brief. Different domain, different compliance. |
| Appointment scheduling / booking | This system **consumes** a schedule; it doesn't create one. If there's no scheduler today, that's Q3's bigger sibling. |
| Diagnosis codes, prescriptions, orders | The chart's job (Q1). |
| Patient portal, reminders, messaging | Not asked for by anyone in the brief. |
| Inventory, stock, equipment | Not asked for. |
| Analytics beyond today | "How the day is going" is present tense. Trends are a different product with a different owner. |
| Self-service check-in kiosk | The brief says *front desk checks patients in*. A kiosk removes the human the brief put there. |
| Bluetooth BP cuff / device integration | Real value, real hardware dependency, real support burden. Revisit after slice 4. |
| Native iOS / Android app | The tablets have a browser. |
| Role/permission admin UI | Seven people, four roles, one table (§8). |
| Dark mode | The clinic is not open at night. |
| Multi-clinic / multi-tenant | One clinic. |

---

## 14. Risks

1. **Scope creep into an EHR** (Q1). The moment someone asks "can it also hold the
   history", this stops being a two-month project. Mitigation: the §13 table is the
   contract, and Q1 gets answered before slice 1 starts.
2. **Tablet wifi.** The exam rooms are the worst coverage and the vitals entry is the most
   important write. Mitigation: offline is slice 2, not later — it is the feature that
   decides whether nurses trust the tablet.
3. **The doctor won't press buttons.** Mitigation: D12 (auto-advance on open) means the
   doctor's only mandatory interaction per patient is `Finish visit`.
4. **Two nurses, one patient.** The conflict path in §7 is the least-tested and most
   surprising screen in the product. It needs a deliberate test case in slice 2.
5. **The wall board drifts into a report.** Every request to add a metric to S6 is a
   request to stop it being glanceable. The four-tile limit is the design.
6. **Nobody answers Q1–Q5** and defaults get built. That is survivable — D1–D18 are all
   written down here — but Q1 in particular should not be defaulted.
