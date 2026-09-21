# CONTRACT.md — Clinic Day-Flow System

**A UI contract and implementation plan for a small outpatient clinic.**

This document is self-contained: it defines the users, the domain, every screen, the visual
system, the interaction rules, the build order, and the acceptance criteria. It is written to be
agreed on *before* any code is written, because the screens, layouts, and content described here
are the contract. If a decision below is changed during implementation, it is amended here first.

---

## 1. Context and problem

A single-site clinic with **three doctors, two nurses, and one front-desk person** runs its day on
a sequence of handoffs:

1. **Front desk** checks the patient in when they arrive.
2. **Nurses** record vitals before the doctor sees the patient.
3. **Doctors** work through their queue.
4. **The clinic manager** wants to see how the day is going.

Today that sequence is fragile. Each handoff is a place where a patient can be quietly lost, and
the only person who can see the whole day is the one who walks around asking. The system below
makes each handoff explicit and gives the manager a single glance.

### The one organizing idea

Everything is a property of **the encounter** — one patient's visit today. Check-in is a status.
Vitals are an attachment plus a status. The doctor's queue is a filtered view of one status.
"The day" is a count of statuses. No screen in this system is a form filed somewhere else; every
screen is a window onto the same object at a different point in its life. If a proposed feature
cannot be expressed as reading or advancing an encounter, it is out of scope for v1.

### Success, stated as observable outcomes

- The front desk can check in a scheduled patient in **under 20 seconds** without leaving the
  arrival board.
- A nurse can record a full vitals set in **under 60 seconds** on a tablet, one-handed, standing.
- A doctor can see, at a glance, exactly who is ready and what is abnormal about them, and can
  start the next encounter **with one keystroke**.
- The manager can answer "how is today going, and where is it stuck?" in **under 5 seconds**,
  without logging in to a report.
- No patient is ever in a state where nobody knows whose job they are.

### Explicitly out of scope for v1

Billing and claims; insurance eligibility; e-prescribing and drug-interaction checking;
lab/imaging order entry or result interfaces; a patient portal; messaging between staff;
changing the appointment schedule beyond adding a same-day walk-in; historical reporting and
trends beyond today; multi-site support. Each of these is a real need, and each would change the
navigation and the data model. They are named here so that "no" is a decision, not an oversight.

---

## 2. Users, devices, and posture

| Role | Count | Primary devices | Where they are | What they are doing | Session length |
|---|---|---|---|---|---|
| Front desk | 1 | Desktop, fixed (1280–1920 px), shared at the counter | Standing or seated at the counter, patient in front of them | Checking people in, registering walk-ins, answering the phone | Logged in all day |
| Nurse | 2 | Tablet (768–1199 px), carried, portrait and landscape | Hallway, exam rooms, moving | Calling patients back, recording vitals | Logged in all day, device moves |
| Doctor | 3 | Desktop in their own exam room; occasionally a laptop | Seated in the room, patient with them | Reading vitals, examining, writing notes, closing encounters | Logged in all day |
| Manager | 1 | Whatever is nearest — phone, tablet, or a desktop | Passing the front desk, in their office | A glance, several times a day | 10–40 seconds at a time |

### Device posture and the breakpoints

| Breakpoint | Range | Optimized for | Consequence for layout |
|---|---|---|---|
| `sm` | < 640 px | Manager on a phone | One column, one screen, no navigation chrome, everything above the fold |
| `md` | 768–1199 px | Nurse on a tablet; doctor on a laptop | Two panes maximum; single-pane for any form that captures data |
| `lg` | ≥ 1200 px | Front desk and doctor desktops | Multi-column boards; side panels instead of full-page navigation |

Layout is driven by **available width, not device sniffing**, so a doctor on a laptop gets the
same `md` layout the nurse gets, minus the touch sizing. Touch affordances (≥ 44 px targets)
apply at `md` and below; pointer-density (36 px) is permitted at `lg`.

### Non-negotiable posture rules

- **No screen is shared between roles.** Each role gets a purpose-built screen. A nurse never sees
  a doctor's note editor; a doctor never sees the registration form.
- **Every screen has exactly one primary action**, rendered as the single filled button on the
  screen. If two actions compete for that weight, the screen is wrong.
- **One-handed tablet:** every control a nurse needs while holding the tablet with one hand sits
  in the lower 60% of the viewport.
- **Glanceable means glanceable:** the manager's screen is readable from an arm's length away at
  reduced brightness. If it needs scrolling to answer the main question, it has failed.

---

## 3. Domain model

### Patient

`id`, `mrn` (clinic-local medical record number), `fullName`, `preferredName`, `dateOfBirth`,
`sexAtBirth`, `phone`, `allergies` (free text, flagged when non-empty), `notes`, `createdAt`.

Deliberately minimal. This system stores what is needed to identify a person, route them to the
right doctor, and avoid a clinical mistake — nothing more. `allergies` is the one clinical field
that follows the patient everywhere, because it is the field that prevents harm.

### Encounter — the atomic unit of the day

`id`, `patientId`, `doctorId` (nullable until assigned), `appointmentTime` (nullable for
walk-ins), `reasonForVisit` (short free text, written by front desk), `status`, `arrivedAt`,
`triagedAt`, `readyAt`, `examStartedAt`, `closedAt`, `createdBy`, `updatedAt`.

**Status is a lifecycle, and every status has exactly one role responsible for it.**

| Status | Meaning | Responsible role | Entered by |
|---|---|---|---|
| `SCHEDULED` | On today's list, patient not here | Front desk | Schedule / day rollover |
| `ARRIVED` | Checked in, waiting for vitals | Nurse | `checkIn` |
| `TRIAGED` | Vitals recorded | Doctor | `recordVitals` |
| `READY` | Vitals reviewed, waiting for the doctor | Doctor | `reviewVitals` |
| `IN_EXAM` | Doctor is seeing the patient | Doctor | `startEncounter` |
| `DONE` | Visit complete, notes saved | Doctor | `closeEncounter` |
| `CANCELLED` | Did not happen | Front desk | `cancel` (terminal) |

Allowed transitions: `SCHEDULED → ARRIVED → TRIAGED → READY → IN_EXAM → DONE`, plus
`SCHEDULED|ARRIVED → CANCELLED`, plus the correction path `TRIAGED|READY → ARRIVED` by a
doctor (described in §7, edge case 2). No other transition is legal; illegal transitions are
rejected in the data layer, not merely hidden in the UI.

### Vitals

`id`, `encounterId`, `recordedBy`, `recordedAt`, `systolic`, `diastolic`, `heartRate`,
`temperatureC`, `respiratoryRate`, `spo2`, `weightKg`, `heightCm`, `painScore` (0–10),
`note`, `version`, `supersedesId` (nullable), `outOfRangeAcknowledged` (boolean).

Vitals are **append-only**. A correction creates a new row that supersedes the previous one; the
old row stays visible in history with a strikethrough in the trend strip. Nothing clinical is
ever silently overwritten.

**Abnormal thresholds** — the single source of truth for every "abnormal" affordance in the UI:

| Measure | Low | High |
|---|---|---|
| Systolic | < 90 | > 140 |
| Diastolic | < 60 | > 90 |
| Heart rate | < 50 | > 100 |
| Temperature | < 35.5 °C | > 37.8 °C |
| Respiratory rate | < 10 | > 22 |
| SpO2 | < 94 % | — (no upper bound) |
| Pain score | — | ≥ 7 |

An abnormal reading is rendered with the alert color, an icon, **and** the label "High"/"Low".
Colour is never the only signal. Absent values render as `—`, never as `0`, and never as blank.

### Doctor

`id`, `fullName`, `roomLabel` (e.g. "Room 2"), `active` (boolean).

### AuditEvent

`id`, `at`, `actorId`, `actorRole`, `action`, `encounterId`, `patientId`, `sourceDeviceClass`,
`details`. Written for: every status transition, every vitals submission, every correction,
every patient identity edit, every note save, every reopen, and every clinical-record view.
The audit log is not user-facing in v1, but it exists from the first line of code — retrofitting
it later would leave the clinic with an untrustworthy history.

---

## 4. Visual system

**Direction: a clinical instrument, not a dashboard.** Flat surfaces separated by hairlines, no
gradients, no card shadows used as decoration, no rounded-everything. Numbers are large and
tabular. Hierarchy comes from type scale and whitespace, not from boxes. The screen should read
like a well-designed blood-pressure cuff: obvious at a glance, unembarrassing to look at all day.

### Colour tokens

| Token | Hex | Use |
|---|---|---|
| `--ink-900` | `#10201C` | Primary text |
| `--ink-600` | `#4C5B56` | Secondary text |
| `--ink-400` | `#8A968F` | Placeholders, disabled |
| `--line` | `#E3E5E0` | Hairlines, table rules, input borders |
| `--canvas` | `#FBFAF7` | Page background (warm off-white, never `#FFF`) |
| `--surface` | `#FFFFFF` | Cards, rows, panels |
| `--surface-sunken` | `#F3F2ED` | Table headers, inactive tabs, wells |
| `--accent` | `#0F5F55` | Primary buttons, active nav, focus |
| `--accent-weak` | `#E3EEEB` | Selected row, active tab background |
| `--status-scheduled` | `#5A6B7A` | `SCHEDULED` |
| `--status-arrived` | `#B26A00` | `ARRIVED` — amber: patient is here, work is waiting |
| `--status-triaged` | `#2F6BA8` | `TRIAGED` |
| `--status-ready` | `#0F5F55` | `READY` — teal, same family as accent: doctor's turn |
| `--status-in-exam` | `#6B4FA8` | `IN_EXAM` |
| `--status-done` | `#4C7A44` | `DONE` — green: nothing to do |
| `--alert` | `#C3453B` | Out-of-range vitals, overdue timers |
| `--alert-weak` | `#FBECEA` | Alert row tint |
| `--warn` | `#B26A00` | Waiting longer than target (non-clinical) |

Two colour families that must not be confused: **status colours** (where an encounter is in its
lifecycle) and **semantic colours** (`--alert`, `--warn` — something is wrong or late). A row can
carry both; when it does, the status chip keeps its own colour and the alert is expressed as a
left border and an icon, never by recolouring the chip.

### Status chip rendering

Every status appears as: a 6 px leading square in the status colour, the status name in 12 px
uppercase with 0.06em tracking, and a 1 px border in the status colour at 30 % opacity on the
status colour at 10 % opacity background. Chips are never colour-only and never abbreviated.

### Type and numbers

System font stack: `ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`; data
uses `ui-monospace, "SF Mono", "Cascadia Mono", Menlo, monospace` with
`font-variant-numeric: tabular-nums lining-nums` applied globally to any numeric cell so digits
never shift.

| Role | Size / line-height / weight | Usage |
|---|---|---|
| Metric | 64 / 1.0 / 700 | The six manager numbers, vitals values |
| Display | 32 / 1.1 / 650 | Patient name on the encounter screen |
| Title | 20 / 1.25 / 600 | Section headings, panel titles |
| Body | 15 / 1.5 / 400 | Default text |
| Label | 12 / 1.3 / 600, uppercase, 0.06em | Field labels, status chips, column headers |
| Data | 15 / 1.4 / 500, mono, tabular | MRNs, times, measurements |

**Density by screen:** front desk `lg` rows at 44 px; doctor `lg` rows at 40 px; nurse `md` form
tiles at 96 px tall with 24 px padding; manager `sm`/`lg` six metrics with nothing else competing.

### Spacing, elevation, motion

Spacing scale: 4, 8, 12, 16, 24, 32, 48, 64 px. Panel padding 24 px; row padding 12 px vertical.
Radii: 6 px on inputs and buttons, 10 px on panels, 999 px only on the presence dot. Elevation is
used only for things that float above the page (drawer, modal): one shadow token,
`0 8px 24px rgba(16,32,28,.12)`, plus a `rgba(16,32,28,.16)` scrim at 40 % opacity.

Motion: 120 ms for hover and focus, 180 ms for the check-in drawer and tab switches, 240 ms for
the vitals full-screen takeover. Easing `cubic-bezier(.2,.7,.3,1)`. The manager's numbers do not
animate on refresh — a soft 600 ms background flash (`--accent-weak`) marks a changed value
instead, so peripheral vision catches it without a moving target. All motion collapses to 0 ms
under `prefers-reduced-motion: reduce`.

---

## 5. Screen inventory

Eight screens, four roles. Each is specified here; no screen is left to be designed later.

### S1 · Front desk — Arrival board (`lg`, primary screen)

**Purpose:** the front desk's whole job, on one screen.

**Layout:** a 2-pane `lg` board. Left pane (60 %): **Today's list**, a dense table of every
encounter today — Time, Patient (name + MRN + age), Doctor, Reason (truncated), Status chip,
Wait (live, mm:ss, red past target). Right pane (40 %): a **waiting rail** of everyone currently
`ARRIVED` or `TRIAGED` in arrival order, so the human at the counter can answer "who's next?"
without reading the table. A sticky header carries the date, the search field, and two buttons:
**Register walk-in** (secondary) and **Check in** (primary, enabled only when a `SCHEDULED` row is
selected).

**Row actions:** click a row to select (keyboard: ↑/↓); `Enter` = **Check in**; `Esc` clears
selection; `/` focuses search; the check-in action is also available as a row-inline button on
hover/focus for mouse users.

**Leading indicator:** at the very top, a thin **attention strip** reading e.g. "2 patients
waiting over 20 min · 1 without vitals" — this is the same computation the manager's dashboard
uses, so the two never disagree.

**Check-in drawer (the primary flow):**

1. Row selected, drawer slides in from the right (360 px), block interaction with the table.
2. Drawer shows the patient's summary: name, MRN, DOB/age, phone, allergies flag, reason for
   visit (editable, single line), assigned doctor (editable), and a one-line
   "last visit: 3 Feb, Dr Okafor" context line.
3. Primary button: **Check in patient**. Secondary: **Cancel**.
4. On success the row's status changes to `ARRIVED` in place with a 300 ms tint, the drawer closes,
   the waiting rail gains the patient at the bottom, and a 4-second inline confirmation reads
   "Checked in — Priya Raman → waiting for vitals". No toast that requires dismissal.

**Register walk-in:** a modal with four required fields (name, DOB, phone, reason) plus doctor
assignment. Before submit, a duplicate check on name + DOB surfaces any near-match with a
"use this patient" action. On success the new encounter is created directly as `ARRIVED` and the
front desk is returned to the board.

**Explicitly absent:** no layout for editing clinical data, no bulk actions, no reports.

### S2 · Nurse — Vitals capture (full-screen takeover, `md`)

**Purpose:** record a vitals set in under a minute, standing, one-handed.

**Entry:** from the nurse's task queue (S3) or by selecting a patient from the tablet queue board.
The takeover replaces navigation entirely — no back button buried in a header; a persistent
**X (Discard)** and the patient's name are the only chrome.

**Layout, top to bottom:**

1. **Patient context bar** (sticky, 72 px): name, age/DOB, MRN, **allergy flag** (red pill with the
   text shown, not just an icon), reason for visit, and time since arrival.
2. **Measurement grid**: 6 tiles in a 2×3 grid on tablet portrait, 3×2 on landscape. Each tile
   contains: label, unit, a large numeric input with − / + steppers (44 px each side), and a
   quiet "last: 128/82 on 3 Feb" line when history exists. Tiles: Blood pressure (paired systolic
   / diastolic in one tile), Heart rate, Temperature, Respiratory rate, SpO2, Weight + height
   (paired). **Pain score** is a 0–10 segmented row beneath the grid, tap-to-select.
3. **Live range feedback:** the moment a value leaves its range, the tile border turns `--alert`,
   an icon plus "High"/"Low" appears, and a polite live region announces it once
   ("Diastolic high"). Nothing blocks input.
4. **Context note** (optional, single line) — e.g. "patient just walked up two flights".
5. **Sticky footer**, always in the lower 60 % of the viewport: **Save & send to doctor** (primary,
   full-width on `sm`, 320 px on `md`), plus **Cancel**.

**Behaviour:** all values are keyboard-numeric (numeric keypad on tablet), tab order follows
reading order, and the form never auto-advances between fields. If any value is out of range, the
save button stays enabled but the first save press expands a one-line confirm: "3 readings are out
of range — add a note or save anyway" with **Save anyway** / **Add note**. SpO2 alone is never a
hard stop; the nurse is the clinician.

**On success:** return to S3 with a 4-second confirmation and the patient's row struck through and
marked `TRIAGED`. If vitals already exist for this encounter, the takeover opens in **correction
mode**: title "Correct vitals", a banner explaining that the previous set is kept in history, and
the button reads **Save correction**.

### S3 · Nurse — Task queue (`md`)

**Purpose:** tell the nurse exactly what to do next, in order.

**Layout:** one column of large rows (min 72 px tall). Header: "Nurse — today" plus a presence
toggle ("Taking patients" / "Paused"). Rows, grouped with visible group headers:

1. **Needs vitals** (status `ARRIVED`), sorted by wait ascending; each row shows name, room/doctor,
   and a live wait timer that turns `--warn` past 10 min and `--alert` past 20 min.
2. **Just recorded by me** (last 30 min), so a nurse can spot and correct a mistake immediately.
3. **Waiting on doctor** (`TRIAGED`/`READY`) — read-only, so the nurse can answer "is she still
   waiting on me?"

Below the fold, a compact **roster** of today's patients with their current status, searchable by
name. Tapping any row opens S2. Empty state for group 1: "No one waiting for vitals" plus the
next scheduled arrival time — never a bare blank panel.

### S4 · Doctor — Encounter workspace (`lg` three-pane)

**Purpose:** see who is ready, and see everything known about the person in front of you, without
changing screens.

**Layout:**

- **Left pane (280 px) — My queue.** Two stacked groups: **Ready for me** (`READY`, sorted by
  ready time) and **With me / In progress** (`IN_EXAM`). Each row: name, age, reason (one line),
  wait or elapsed time, and an abnormal-vitals marker when the latest set has any out-of-range
  value. Unassigned `TRIAGED` encounters appear in a collapsed **Anyone** group for doctors who
  pick up overflow; the group header shows the count so the pool is never invisible.
- **Center pane (flex) — the encounter.** Header: patient name (Display), age/sex, MRN, allergy
  flag, reason, and the current status chip. Below it a compact **vitals panel**: each measure as
  label / value / unit, abnormal in `--alert` with High/Low, plus `recorded by X at 09:12` and a
  **trend strip** of the last three encounters for the same patient. Then the **note editor**:
  free text, three starter templates (Follow-up / Acute / Procedure) inserted as plain text at the
  cursor, a save-state indicator ("Saved 09:41" / "Unsaved changes"), and **autosave every 10 s**
  plus save on blur.
- **Right pane (320 px) — History.** Prior encounters for this patient, newest first: date, doctor,
  reason, that visit's vitals, and the note if one exists. Chosen over a modal because the doctor's
  most common question — "what happened last time?" — should cost zero clicks.

**Actions:** the single primary button depends on status — **Start encounter** (`READY`),
**Close encounter** (`IN_EXAM`), **Reopen** (`DONE`, with a confirm and an audit entry). A doctor
may also **Start** directly from `TRIAGED`, which implies "I have reviewed the vitals" and records
the transition. Keyboard: `J`/`K` move through the queue, `Enter` acts on the selected row (start
or close), `/` searches patients, `N` focuses the note, `Esc` closes the topmost overlay. A
two-key command palette (`Ctrl/Cmd-K`) offers "go to patient…" and "close encounter".

**Closing an encounter** requires a non-empty note. A confirm sheet shows what will be recorded
(patient, duration, note word count) and a single **Close encounter** button.

### S5 · Doctor — Laptop view (`md`)

Same semantics, different geometry: the queue and the encounter become two tabs (**My queue** /
**Encounter**) with the status chip always visible in the header; history collapses into a slide-over
panel triggered from the patient header. Nothing is removed — the doctor who starts at a desktop
and finishes on a laptop must not lose a capability.

### S6 · Manager — Day board (`lg` and `sm`)

**Purpose:** answer "how is today going, and where is it stuck?" in under five seconds. Read-only.

**Layout, in strict priority order:**

1. **Six numbers**, one row on `lg`, two rows of three on `sm`, each as a 64 px metric with a
   12 px uppercase label: *Expected today · Checked in · Waiting now · Vitals recorded · In exam ·
   Completed.* Only the numbers that matter: no deltas, no sparklines, no history.
2. **Attention strip** (full width, directly under the numbers, tinted `--alert-weak` only when
   non-empty): the longest current wait with the patient's name, the count waiting over 20 minutes,
   and the count checked in without vitals. Empty state: "No waits over 20 minutes" in `--ink-600`
   — a quiet, positive line, not a green success banner.
3. **Per-doctor queue snapshot:** three rows, one per doctor — name, room, how many are waiting for
   them, who they are currently seeing (name + elapsed), and patients completed today.
4. **Footer line:** "Updated 14:32:07 · refreshes every 30 s" and a manual refresh control.

**Behaviour:** auto-refresh every 30 seconds via a lightweight poll; changed numbers flash
`--accent-weak` for 600 ms; no layout shift between refreshes (fixed-width metric slots, tabular
numerals). No login-gated drill-down in v1 — a manager who wants detail asks the front desk. On
`sm`, all four blocks stack; the attention strip is sticky to the top so it survives scrolling.

### S7 · Sign-in (`sm`/`md`/`lg`)

Four large role buttons (**Front desk · Nurse · Doctor · Manager**) followed by a PIN field
(4–6 digits, numeric keypad). Doctors and nurses additionally pick their own name once per device,
which is remembered (`localStorage`) so a shared tablet does not demand a full sign-in every time
it is set down. Sessions last 12 hours with an idle warning at 11 h 45 m. Wrong PIN: shake, clear,
re-focus, and a 1-second lockout that doubles to a 30-second cap. No password reset flow in v1;
the manager resets PINs.

**Deliberately simple** because the alternative — individual accounts with passwords — would end
up as a sticky note on the counter, which is worse security than a short PIN and an audit trail.

### S8 · Not found / error

404 and 500 both render a calm page with the clinic name, one sentence of plain language, and a
single **Back to my screen** button that routes by the session's role. No stack traces, no error
codes shown to clinical staff.

---

## 6. Interaction contract

- **Feedback for every mutation.** Every action produces a state change visible within 300 ms:
  optimistic where safe (status transitions, since the server is authoritative), never optimistic
  for vitals values or notes.
- **Timers.** Wait timers derive from `arrivedAt` and tick every 10 s; they are rendered from the
  server's clock offset, not the device clock, so a tablet with a wrong time does not lie.
- **Keyboard.** Everything is reachable and operable by keyboard. Focus rings use
  `outline: 2px solid var(--accent); outline-offset: 2px` — never removed, never replaced by a
  shadow. Modals and the drawer trap focus, restore it to the invoking control on close, and close
  on `Esc`.
- **Touch.** Minimum target 44 × 44 px with 8 px minimum separation at `md` and below. All nurse
  inputs use `inputmode="decimal"`, `enterkeyhint`, and prevent double-tap zoom.
- **Destructive actions** (cancel encounter, reopen closed, supersede vitals) always confirm in a
  sheet that names the patient and states the consequence in one sentence.
- **Loading.** Skeletons that match final geometry for lists and tables; no spinners on the
  manager board (its poll returns in < 300 ms; if it does not, the previous values stay with a
  "reconnecting" marker rather than blanks).
- **Accessibility.** WCAG 2.1 AA: body text ≥ 4.5:1, large text ≥ 3:1, status never conveyed by
  colour alone, live regions for abnormal-vitals announcements and for status changes
  (`aria-live="polite"`), and a skip-to-content link on every screen.
- **Performance budget.** Manager board interactive in < 1.5 s on a cold load over clinic Wi-Fi;
  any interaction acknowledged in < 100 ms; every list virtualized only if it exceeds 200 rows
  (today's list will not, and virtualization would cost more than it saves).

---

## 7. Edge cases, failure modes, and data integrity

1. **Walk-in with no appointment.** Created as `ARRIVED` with `appointmentTime = null`; it appears
   in the arrival board's table with the time slot shown as "Walk-in", sorted by arrival.
2. **Vitals recorded for the wrong patient, or a mistake noticed after saving.** No deletion. The
   nurse opens S2 in correction mode; the new set supersedes the old, both appear in the trend
   strip, and the doctor sees "corrected at 09:31". A doctor may push `TRIAGED|READY` back to
   `ARRIVED` with a reason, which returns the encounter to the nurse's task queue.
3. **Two nurses open the same vitals form.** Last write wins on a per-field basis using
   `version`; the loser is told "Dr/Nurse set these values at 09:12 — showing the latest" with the
   conflicting values named. Never a silent merge.
4. **A patient's name is misspelled at registration.** Front desk can edit identity fields; the
   edit is audited and shown inline as "edited 10:04 by front desk" for the rest of the day.
5. **Doctor goes home with an encounter still `IN_EXAM`.** It stays visible on the manager board
   with elapsed time and turns `--alert` past 45 minutes; the doctor can close it from a laptop
   that evening, or the manager can reassign it to another doctor (audited).
6. **Tablet loses Wi-Fi mid-vitals.** The form state persists to `localStorage` on every change and
   the save button enters "Will retry" mode; on reconnect it submits with the original
   `recordedAt`. The nurse is told plainly: "Saved locally — will send when back online."
7. **Patient leaves without being seen.** `CANCELLED` from `SCHEDULED` or `ARRIVED`, with a reason
   chip (Left / Rescheduled / No-show). If vitals already exist, the encounter may not be
   cancelled; it is closed with a note instead, so the clinical record stays coherent.
8. **Duplicate patients.** Registration blocks on an exact name + DOB match and warns on a fuzzy
   match; the front desk can always override, and the override is audited.
9. **Nothing happening at 8 a.m.** Every list has a deliberate empty state naming the next expected
   event ("First patient expected 08:30 · Priya Raman, Dr Okafor").
10. **The manager's numbers and reality disagree.** They cannot: both the front desk attention strip
    and the manager board call the same aggregate endpoint with the same server clock. Any
    duplicate computation of "waiting too long" elsewhere is a bug.

---

## 8. Permissions

| Capability | Front desk | Nurse | Doctor | Manager |
|---|---|---|---|---|
| Create patient / encounter | ✅ | ➖ walk-ins only | ➖ | ❌ |
| Edit patient identity | ✅ | ❌ | ➖ with reason | ❌ |
| Check in / cancel | ✅ | ❌ | ❌ | ❌ |
| Record / correct vitals | ❌ | ✅ | ➖ view only | ❌ |
| View vitals | ➖ presence only | ✅ | ✅ | ➖ counts only |
| Review vitals, start/close encounter | ❌ | ❌ | ✅ own queue | ❌ |
| Reassign encounter's doctor | ❌ | ❌ | ❌ | ✅ audited |
| Read clinical notes | ❌ | ➖ own recorded note | ✅ | ❌ |
| View day aggregates | ➖ attention strip | ➖ task counts | ➖ own queue | ✅ |

`✅` allowed · `➖` partial, as described · `❌` denied. Every row marked `➖` or `✅` on clinical
data writes an audit event when it is *read*, not only when it is written. Permissions are enforced
server-side; the UI hides what a role cannot do, but hiding is a courtesy, not the control.

---

## 9. Implementation plan

**Stack assumption (adjustable, stated so the plan is concrete):** a single web application —
TypeScript, React, Vite, CSS custom properties for the tokens in §4 with no CSS framework, a
thin typed API layer over Postgres. Server-authoritative state, polling for the manager board and
the task queue (30 s and 15 s), no WebSocket layer in v1: with six concurrent users, polling is
simpler, cheaper, and easier to reason about than a socket, and the latency it costs is invisible
at this scale.

| # | Milestone | Contents | Done when |
|---|---|---|---|
| M0 | Foundations | Design tokens as CSS variables, type scale, layout shells for `sm`/`md`/`lg`, status chip component, role-based routing stub, sign-in (S7) | A static page renders every token and the chip in every status, at all three breakpoints |
| M1 | Front desk | Arrival board (S1), check-in drawer, walk-in registration, duplicate detection, audit events | Ten consecutive real check-ins performed at the counter without a workaround |
| M2 | Nurse | Task queue (S3), vitals takeover (S2), live range feedback, correction mode, local persistence | A nurse records a full set on a tablet in under 60 s, standing, one-handed |
| M3 | Doctor | Encounter workspace (S4), queue grouping, vitals panel with trend, note editor with autosave, close flow, laptop view (S5) | A doctor runs a full clinic session without paper and without asking anyone where a patient is |
| M4 | Manager | Day board (S6), aggregates endpoint, polling, attention strip, per-doctor snapshot | The manager's question is answered in under 5 s on a phone, twice a day for a week |
| M5 | Hardening | Permissions enforcement, audit coverage, a11y pass, empty/error states, print stylesheet for vitals and encounter summary, keyboard-map documentation | A11y audit passes AA; unplugging the tablet's Wi-Fi during vitals loses no data |
| M6 | Rollout | Two weeks of parallel running with paper as the fallback; one nurse and one doctor as on-site champions; a one-page laminated quick card per role | Staff use the system by choice on day 10, and the paper fallback is unused for three consecutive days |

**Ordering rationale.** M1, M2, and M3 follow the patient's path through the clinic, so each
milestone is independently useful to the person it serves. The manager board comes last because it
is a projection of data the first three produce — building it earlier would only visualize an
empty room. Nothing in M4 requires schema change, which is the test that the domain model in §3
was right.

**Definition of done for every screen:** tokens only (no raw hex or px outside the token file);
states covered (loading, empty, error, long-content, no-permission); keyboard operable; touch
targets correct at its breakpoint; abnormal and status states never colour-only; audit events
written; and a screenshot of the screen at each supported breakpoint committed alongside the code.

**Risks.** (a) *The nurses reject the tablet form* — mitigated by M2's explicit physical test
standing in a hallway, and by keeping the paper form available for a fortnight. (b) *Doctors
ignore the vitals panel and re-ask the patient* — mitigated by putting the trend strip and the
abnormal marker where the eye already lands and by giving the queue a one-key "next". (c) *The
manager's board becomes a scoreboard that blames staff* — mitigated by showing flow (who is
waiting for whom) rather than per-person productivity; the per-doctor snapshot deliberately shows
queues, not throughput rankings. (d) *Scope creep toward billing* — the out-of-scope list in §1 is
the answer.

---

## 10. Acceptance criteria

The system is complete when all of the following are demonstrably true:

1. A scheduled patient is checked in from the arrival board in under 20 seconds, with no page
   navigation.
2. A walk-in is registered, assigned, and visible in the nurse's task queue in under 60 seconds.
3. A nurse records all vitals on a tablet in under 60 seconds, and an out-of-range value is visible
   before saving and confirmed after saving.
4. Vitals saved on the tablet appear in the doctor's encounter workspace without a manual refresh
   within 15 seconds.
5. A doctor sees every patient waiting for them, in wait order, with abnormal-vitals markers, and
   starts the next encounter with one keystroke.
6. Closing an encounter requires a note; the encounter then appears as completed on the manager
   board and leaves the doctor's queue.
7. The manager's board answers "how is today going?" in under 5 seconds on a phone, and its
   numbers always agree with the front desk's attention strip.
8. No role can reach another role's screen or mutation by any route, deep link, or direct API call.
9. Every status transition and every clinical read and write appears in the audit log with actor,
   timestamp, and device class.
10. Disconnecting the tablet's network mid-vitals loses no entered data.

---

## 11. Open questions for the clinic (to be answered before M1)

These do not block the contract; each has a stated default so work can proceed without an answer,
and each is a one-line change if the answer differs.

1. **Wait-time targets.** Default: 10 min amber, 20 min red to vitals; 45 min red for an in-exam
   encounter.
2. **Who assigns the doctor** — front desk at check-in or doctor picks from a shared pool?
   Default: the front desk assigns when the appointment has a doctor; overflow goes to the pool.
3. **Do doctors review vitals as a distinct step?** Default: yes — `TRIAGED → READY` exists so
   "waiting for the doctor to look" is visible. If not, `READY` collapses into `TRIAGED`.
4. **Does the front desk need to see vitals?** Default: no — presence only ("vitals done").
5. **Are room numbers fixed per doctor?** Default: yes, a `roomLabel` on the doctor profile.
6. **Does the clinic need the audit log exportable?** Default: not in v1; the data is there when
   it is asked for.
