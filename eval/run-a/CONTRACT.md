# Clinic Day-Flow System — UI Contract & Implementation Plan

**Status:** proposal for review · **Scope:** one small outpatient clinic (3 doctors, 2 nurses, 1 front desk) · **Author:** design/engineering · **Version:** 1.0

---

## 0. How to read this document

This is a contract: it fixes what we are building, what each screen does, what happens when things go wrong, and in what order we build it. Anything not fixed here is not yet decided.

Three markers are used throughout:

- **DECIDED** — we are committing to this. Changing it later costs rework.
- **ASSUMED** — the brief did not say, so we picked something reasonable. Cheap to change if the clinic disagrees.
- **ASK CLINIC** — genuinely cannot be decided without the clinic. Listed together in §16.

§1 restates the situation so this document stands alone. §2 is the most important section: it is where the gaps in the brief are turned into decisions. If you read only two sections, read §2 and §12.

---

## 1. The situation

A small outpatient clinic. Four roles, one shared day:

| Role | People | Job today |
|---|---|---|
| Front desk | 1 | Checks patients in when they arrive |
| Nurse | 2 | Records vitals before the doctor sees the patient |
| Doctor | 3 | Works through their queue of patients |
| Clinic manager | 1 | Wants to see how the day is going |

Devices are given, not chosen:

- **Front desk:** a desktop computer.
- **Nurses:** tablets they carry around the clinic.
- **Doctors:** a desktop in their own room, sometimes a laptop.
- **Manager:** "just wants to glance at something."

Nothing else is specified. There is no mention of an existing practice-management system, an appointment schedule, medical-record obligations, network reliability, or what "how the day is going" means numerically. §2 handles each of those.

**The one-line thesis of this system:** *the day's patient flow is a single state machine with a timestamped event log, and every one of the four roles is a differently-shaped window onto that one machine.* The manager's dashboard is not a feature we build; it is a **read-only projection of the event log that the other three roles generate as a side effect of doing their jobs.** Nobody enters data for the manager. That constraint is what makes this system worth building rather than a burden.

---

## 2. Decisions ledger — what the brief does not say

This is the core of the document. Each row is a gap in the brief, the call we made, and what it costs if the clinic disagrees.

| # | Gap in the brief | Decision | Rationale | Cost if wrong |
|---|---|---|---|---|
| 1 | Is there an appointment schedule, or walk-ins only? | **Both.** Every patient in a day is a *Visit* with an optional `scheduled_at`. Scheduled visits populate the day list the night before; walk-ins are created at the desk and join the same list. | "Checks patients in **when they arrive**" implies a list of expected people. But a clinic with no walk-ins is rare. Supporting both costs one nullable column. | Low. Walk-in-only clinics just never see a time column. |
| 2 | Who assigns exam rooms? | **Front desk at check-in**, with a room field they may leave blank and fill later. Nurses and doctors can also set it. | Nurses walk room to room; they need the room number on their round list. Front desk is the only role that knows a room is free at the moment of arrival. | Low. Room can be ignored entirely; the nurse list falls back to arrival order. |
| 3 | Is a patient assigned to a specific doctor? | **Yes**, at scheduling or at check-in for walk-ins. Doctors default to seeing only their own queue, with a one-tap "all patients" toggle for coverage. | Patients are almost always booked with a named doctor; walk-ins need an owner. The coverage toggle prevents the queue from becoming a wall. | Low. |
| 4 | What counts as "the doctor has seen them"? | **Two explicit events: start consult and end consult.** These are two buttons, not inferred from activity. | These two timestamps are the only reason a manager dashboard can exist at all. Inferring them from screen activity would be unreliable and, in a clinical setting, wrong. | Low, but only if the buttons stay. If doctors refuse to press them, the manager view dies. Mitigation in §6.7. |
| 5 | What if vitals are not done but the doctor wants to start? | **Allowed, with a logged reason.** The transition `checked_in → in_consult` is permitted and records `seen_without_vitals` on the visit. | Never let a workflow tool block patient care. The log entry is enough accountability. | None. |
| 6 | How do four roles stay in sync in real time? | **Server-authoritative state, pushed to clients over Server-Sent Events, with a 10-second polling fallback.** Writes go over ordinary HTTP. | SSE is one-way, needs no protocol upgrade dance, survives proxies, and reconnects itself. WebSockets buy bidirectional messaging we do not need. | Low. |
| 7 | What happens when the tablet's wifi drops mid-vitals? | **The nurse is never blocked.** Vitals drafts are written to the device on every keystroke; saves queue locally and replay on reconnect. Vitals are additive and are never rejected by the server. | Nurses walk through a whole building. Wifi *will* drop. An error dialog in a corridor is a lost measurement. | Low — but building this late is expensive, so it is in Phase 1, not Phase 4. |
| 8 | Two people editing the same patient at once? | **Field-level last-write-wins for data; compare-and-set for state transitions.** A transition that no longer applies is rejected with a plain-language message ("Dr. Reyes already started this patient"). | State transitions are the only place where a silent conflict causes real harm. Free-text and numeric fields are not worth locking. | Low. |
| 9 | What about clinically dangerous vitals? | **Three-band thresholds (normal / abnormal / critical), configurable by the doctors, versioned.** Critical values raise a blocking acknowledgement for the nurse and a flagged row on the assigned doctor's queue, and stay flagged until a doctor acknowledges. | A nurse typing a systolic of 190 should not be able to do so silently. The *numbers* are a clinical decision, not ours — see §16. | **High if skipped.** This is the safety feature. |
| 10 | Patient privacy on screens in public areas | **Strict per-surface PHI rules (§11).** The front desk screen is assumed visible to a waiting room; the manager board shows **no patient identifiers at all**. | A check-in monitor routinely faces a queue of strangers. A wall board in a corridor showing "Maria Alvarez — 41 min" is a privacy incident. | **High if skipped.** |
| 11 | Is this the legal medical record? | **No. This is a flow system, not the chart.** Notes recorded here are working notes and must be transcribed into whatever system holds the chart. | Deciding this now changes the compliance bar enormously (retention, tamper-evidence, signatures). See §16 for what changes if the clinic wants it to be the record. | Medium. Reversible, but the migration is real work. |
| 12 | Where does it run? | **On-premises, on the clinic LAN, not reachable from the internet.** | Small clinic, no IT staff, PHI, and a public URL is an unnecessary liability. Remote access, if ever needed, over VPN. | Low. Moving to a hosted deployment later is a packaging change plus a business-associate agreement. |
| 13 | What does the manager actually look at? | **A wall-mounted or desk-adjacent screen, read-only, no login interaction after setup, legible from 3 metres, auto-refreshing.** Plus the same content stacked on a phone. | "Just wants to glance" rules out a dashboard they have to drive. It must answer questions without being touched. | Low. |
| 14 | Language and literacy on the floor | **Assumed single-language, English, and staff-facing only** (no patient-facing text anywhere in the system). | Nothing in the brief suggests patient-facing output. Terminology is fixed in §14. | Low. |
| 15 | Does it integrate with an existing system? | **Assumed not.** The patient list is entered at the front desk or the day's schedule is pasted/imported as CSV. | No existing system was mentioned, and integration is the single largest unknown cost in this project. | **High.** If an EMR exists, an import path changes Phase 0 substantially. See §16. |

---

## 3. Scope boundaries

**In scope:** the day's patient flow — arrival, check-in, room assignment, vitals capture, queue visibility, consult start/end, hand-offs between roles, exceptions, and the manager's live view of all of it.

**Explicitly out of scope for v1**, and why:

| Not building | Why |
|---|---|
| Scheduling / booking engine | The clinic already books patients somehow. This system consumes a schedule, it does not create one. |
| Billing, claims, coding | Different domain, different users, different compliance. |
| Prescribing / e-ordering | Legally and clinically heavy; belongs in the chart system. |
| Full clinical documentation (history, exam, assessment, plan) | That is the medical record. See decision 11. |
| Patient-facing messaging, reminders, portal | No role in the brief is a patient. |
| Multi-day analytics, dashboards, trend reporting | The manager asked about **today**. Historical reporting is Phase 5+ and gated on real usage data. |
| Multi-clinic / multi-site | One clinic, six users. |
| Native mobile apps | Tablet + desktop + wall screen is exactly what a responsive web app is for. |

---

## 4. The spine: one state machine, one event log

### 4.1 Visit states

A **Visit** is one patient's passage through one day. Every visit is in exactly one state.

| State | Label on screen | Set by |
|---|---|---|
| `expected` | Arriving | System (from the schedule) or front desk (walk-in created) |
| `checked_in` | Checked in | Front desk |
| `with_nurse` | Vitals | Nurse (opening the vitals form) |
| `ready` | Ready for doctor | Nurse (saving vitals) |
| `in_consult` | With doctor | Doctor |
| `closed` | Done | Doctor |
| `no_show` | No-show | Front desk |
| `left_unseen` | Left before seen | Front desk or nurse |
| `cancelled` | Cancelled | Front desk |

### 4.2 Permitted transitions

| From | To | Who | Guard |
|---|---|---|---|
| `expected` | `checked_in` | Front desk | — |
| `expected` | `no_show` | Front desk | after `scheduled_at` |
| `expected` / `checked_in` | `cancelled` | Front desk | — |
| `checked_in` | `with_nurse` | Nurse | — |
| `with_nurse` | `ready` | Nurse | vitals saved (at least BP + HR + temp + SpO2) |
| `with_nurse` | `checked_in` | Nurse | abandon — reverses, logged |
| `checked_in` | `in_consult` | Doctor | **reason required** — records `seen_without_vitals` |
| `ready` | `in_consult` | Assigned doctor, or any doctor in coverage mode | — |
| `in_consult` | `closed` | Doctor | — |
| `checked_in` / `with_nurse` / `ready` | `left_unseen` | Front desk, nurse | reason required |
| `closed` | `ready` | Doctor or front desk | **reopen**, reason required, logged |

The last row matters: a doctor who closes the wrong patient must be able to undo it. Every reversal is a *new* event pointing at the one it reverses — nothing is ever deleted, because the manager's numbers and the audit trail both read from this log.

### 4.3 The log is the product

Every transition writes one immutable row: `at`, `visit_id`, `actor_staff_id`, `device_id`, `from_state`, `to_state`, `reason`, `reverses_event_id`. Plus vitals saves, room changes, and reassignments.

From that single log, everything the manager wants is a query:

```
door_to_doctor   = consult_started_at − checked_in_at
wait_for_nurse   = vitals_started_at − checked_in_at
wait_for_doctor  = consult_started_at − vitals_saved_at
consult_length   = consult_ended_at  − consult_started_at
longest_wait_now = now − checked_in_at   (for the oldest non-terminal visit)
```

**No metric in this system is ever entered by a human.** That is the load-bearing decision of the whole design.

---

## 5. Roles, devices, and what each surface must survive

The brief gives us the hardware. It does not say what that hardware *implies*. This is what it implies.

| Role | Device | Posture | Input | What the surface must survive |
|---|---|---|---|---|
| Front desk | Desktop, ≥1440px | Seated, but interrupted every 90 seconds | Keyboard-first, mouse second | Constant interruption — state must be recoverable, and any action undoable in one keystroke |
| Nurse | 10" tablet, landscape | **Standing, walking, one hand, possibly gloved** | Touch only | Motion, glare from windows, one-thumb reach, wifi that drops between rooms |
| Doctor (room) | Desktop, ≥1280px | Seated | Mouse + keyboard | Needs the full picture in under 5 seconds |
| Doctor (laptop) | 13", 1024–1280px | Seated, occasionally mobile | Trackpad | Same tasks, less width — collapses to a different layout, not a shrunken one |
| Manager | Wall TV 1080p+, or phone | Standing, 3 m away, not touching anything | None | Distance legibility, and **a frozen screen must be visibly frozen** |

### 5.1 Layout breakpoints (DECIDED)

Three layouts, not five:

- **`wide`** — ≥1280px. Front desk, doctor's room desktop, wall board.
- **`medium`** — 900–1279px. Tablet landscape, doctor's laptop. Master/detail collapses to a navigable stack or a rail.
- **`narrow`** — <900px. Tablet portrait, manager's phone. Single column, one task at a time.

Each role has a **fixed home layout at its own breakpoint.** The doctor's laptop layout is not a degraded afterthought; it is a designed `medium` layout. See §6.

---

## 6. Screen inventory and wireframes

Ten screens across four roles — nine in daily use, one settings surface. Wireframes are structural: they fix regions, content, and available actions — not pixel styling.

### 6.1 F1 — Front Desk Day Board *(primary, desktop, `wide`)*

The front desk lives here. This screen answers "who is arriving, who is here, and what do I do next."

```
┌───────────────────────────────────────────────────────────────────────────────────────┐
│ CLINIC DAY   Tue 14 May   ● LIVE 9:42a        Front desk: Priya ▾        [ + Walk-in ]│
├───────────────────────────────────────────────────────────────────────────────────────┤
│ ⚠ 2 need attention    Alvarez, M. — here 24 min, no vitals          ▸ open            │
├──────────────────────────────┬────────────────────────────────────────────────────────┤
│ SEARCH  [ / ]                │  Alvarez, Maria                                        │
│                              │  DOB 1961-03-04 · MRN 88213 · F                        │
│ ▾ ARRIVING (next 60 min)  3  │  9:30 appt · Dr. Osei · Room —                         │
│   Chen          9:30        │  CHECKED IN — 12 min                                   │
│   Novak         9:45        │                                                        │
│   Patel        10:00        │  [ CHECK IN ]   [ Assign room ▾ ]   [ No-show ]        │
│                              │  ──────────────────────────────────────────────────    │
│ ▾ HERE NOW  6                │  Timeline                                              │
│   ● Alvarez    CHECKED IN 12m│   9:18  checked in        Priya                       │
│   ● Okafor     WITH NURSE  5m│   9:30  appointment time                              │
│   ● Silva      READY       3m│                                                        │
│   ● Mbeki      IN CONSULT 18m│                                                        │
│   ● Novak      CHECKED IN  1m│                                                        │
│   ● Chen       WITH NURSE  4m│                                                        │
│                              │                                                        │
│ ▾ DONE TODAY  11             │                                                        │
│   ✓ Haddad     9:02 → 9:41   │                                                        │
├──────────────────────────────┴────────────────────────────────────────────────────────┤
│ 12 seen · 6 in clinic · median door→doctor 34m · 1 no-show      [ Z ] undo last action │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

**Keyboard contract (DECIDED).** This is the front desk's speed budget. The mouse is optional.

| Key | Action |
|---|---|
| `/` | Focus search |
| `↑` `↓` | Move selection in the day list |
| `Enter` | Check in the selected patient |
| `R` | Open room assignment |
| `N` | Mark no-show |
| `W` | New walk-in |
| `Z` | **Undo the last action** |
| `Esc` | Clear selection / close panel |

**Target: check-in in three keystrokes after typing a name.** Search matches on name, MRN, DOB, or phone.

**The attention strip** is the one piece of intelligence on this screen. It surfaces visits where a state has been occupied too long (defaults: checked in >20 min with no vitals; ready >15 min with no consult). It is a **count and a link, never a modal.**

### 6.2 F2 — Walk-in / register *(modal over F1)*

Name, DOB, sex, phone, assigned doctor, reason for visit, room (optional). If a near-match exists on name+DOB, it blocks with "Did you mean the Maria Alvarez who was here 6 May?" — **duplicate patient records are the most common data-quality failure in a clinic day** and the cheapest place to stop them is here.

### 6.3 F3 — "Where is my family member?" *(drawer over F1)*

A front desk answers this question dozens of times a day. One search field, and the result is a **plain-language line**: *"Maria has been checked in and is waiting to be seen. She's next for the doctor."* No clinical detail, no vitals. This is staff-facing and read aloud at a counter, so it must be phrased as something a person can say out loud.

### 6.4 N1 — Nurse Round *(tablet, `medium` , primary)*

The nurse's whole job is "who do I go to next." The screen is a prioritized list, not a schedule grid.

```
┌────────────────────────────────────────────────┐
│ NURSE — Sam ▾          ● LIVE         [ Lock ] │
├────────────────────────────────────────────────┤
│ NEEDS VITALS NOW                            3  │
│ ┌────────────────────────────────────────────┐ │
│ │ Alvarez, Maria      DOB 1961-03-04   Rm 3  │ │
│ │ here 24 min                    ⚠ overdue   │ │
│ │                        [  START VITALS  ]  │ │
│ ├────────────────────────────────────────────┤ │
│ │ Chen, Wei           DOB 1978-11-20   Rm 1  │ │
│ │ here 9 min                     [  START  ] │ │
│ ├────────────────────────────────────────────┤ │
│ │ Novak, Ana          DOB 1969-06-02   Rm —  │ │
│ │ here 1 min · no room yet       [  START  ] │ │
│ └────────────────────────────────────────────┘ │
│ WAITING FOR A ROOM                          1  │
│   Patel, Ravi   DOB 1985-01-09   (front desk)  │
│ DONE BY ME TODAY                           11  │
└────────────────────────────────────────────────┘
```

**Touch contract:** every primary target ≥56×56 px (larger than the 44px convention, because of gloves, motion, and one-handed use). One card = one action. The whole card is the target, not just the button.

### 6.5 N2 — Vitals entry *(tablet, `medium`, primary)*

The highest-frequency data entry in the building. Optimised for a nurse standing in a doorway.

```
┌──────────────────────────────────────────────────────────────┐
│ ‹ Round    Alvarez, Maria · DOB 1961-03-04 · MRN 88213 · F   │
│            Room 3 · Dr. Osei · here 24 min                   │
├──────────────────────────────────────────────────────────────┤
│   BP     [ 138 ] / [ 88 ]  mmHg        ● elevated            │
│   HR     [  78 ]  bpm                                        │
│   Temp   [ 37.1 ]  °C                                        │
│   SpO2   [  97 ]  %   on  [ room air ▾ ]                     │
│   RR     [  16 ]  /min                                       │
│   Weight [  72 ]  kg                                         │
│   Pain   [   3 ]  /10   at  [ ▾ ]                            │
├──────────────────────────────────────────────────────────────┤
│ Note for the doctor  [                                    ]  │
│ [ ⚑ Flag — doctor should see this patient first ]            │
├──────────────────────────────────────────────────────────────┤
│  [        SAVE & NEXT PATIENT        ]                       │
│  saved 2s ago · on device ✓                    ● LIVE        │
└──────────────────────────────────────────────────────────────┘
```

**Decisions in this screen:**

- **The patient identity block is always visible and always contains DOB.** Recording vitals against the wrong patient is the worst error this system can produce, and a name alone is not an identifier — two "John Smith" in one day is ordinary. Name + DOB + MRN is the floor.
- **A custom numeric keypad, not the OS keyboard.** Predictable target size, no autocorrect, no layout surprises, and it occupies the bottom half of a tablet where a thumb can reach it.
- **Band chips appear live as numbers are typed** (`● elevated`), so the nurse sees the interpretation before saving, not after.
- **`SAVE & NEXT PATIENT` is a single action** that writes vitals, transitions the visit to `ready`, and returns to the round list. One tap, not three screens.
- **The sync state is always on screen** and is never a modal. See §9.

### 6.6 D1 — Doctor's Queue & Patient *(desktop, `wide`)*

```
┌────────────────────────────────────────────────────────────────────────────────┐
│ Dr. Osei · Room 2        ● LIVE 9:42a            [ My patients ▾ ]             │
├──────────────────────┬─────────────────────────────────────────────────────────┤
│ MY QUEUE         5   │  Silva, Ana   1972-08-19 · MRN 40122 · F                │
│                      │  Rm 4 · here 41 min · appt 9:00        ⚠ 41m late        │
│ ▾ READY          3   │                                                         │
│   ● Silva   wait 41m │  REASON    Follow-up, hypertension                      │
│     Rm 4        ⚠    │                                                         │
│   ● Mbeki   wait  6m │  VITALS    9:36 by Sam                                  │
│   ● Novak   wait  2m │   BP 158/94 ▲   HR 88   SpO2 97%   T 36.8   RR 18       │
│ ▾ IN CONSULT     1   │   ⚠ above this patient's usual range                    │
│   ● Alvarez   18m    │                                                         │
│ ▾ NOT READY      1   │  NURSE NOTE   "dizzy on standing this morning"          │
│   ○ Chen   no vitals │                                                         │
│                      │  [ START CONSULT ]              [ Reassign ▾ ]          │
│ ──────────────────   │                                                         │
│ TODAY  11 done       │  ── PREVIOUS VISITS ──────────────────────────────────  │
│ median 12m/consult   │   Apr 2   BP 142/88   "meds ok"                         │
│                      │   Feb 6   BP 138/86   "increase dose"                   │
└──────────────────────┴─────────────────────────────────────────────────────────┘
```

**Decisions in this screen:**

- **The queue is sorted by waiting time, not by appointment time.** The patient who has waited longest is the one at the top. Doctors may pick out of order; the list does not enforce anything.
- **The queue row shows wait duration, always.** Not appointment time. The doctor's real question is "who has been waiting too long."
- **"Not ready" patients are visible but visually subordinate.** A doctor must be able to see that someone exists but has no vitals yet, and must be able to start anyway (decision 5).
- **Previous-visit vitals are shown for comparison.** A BP of 158/94 means something different against a baseline of 130/80 than against 160/95. If the clinic has no historical data, this region is simply empty in Phase 2 and fills over time.
- **`START CONSULT` and `END CONSULT` are the only two buttons that write management data.** They are one tap, adjacent to the patient's name, and never behind a menu.

**Doctor on a laptop (`medium`):** the queue collapses to a horizontal strip of patient chips across the top; the patient detail takes the full width below. Same components, same actions, different arrangement — not a scaled-down desktop.

### 6.7 Coverage view *(doctor, `wide` / `medium`)*

The `My patients ▾` toggle shows all patients with their assigned doctor. Used when a doctor is at lunch, called away, or when someone needs to pick up slack. It is read-mostly, with one action: **claim** an unclaimed or reassigned patient.

Reassignment is also a front-desk action: `Reassign ▾` on any patient, with a reason, and the receiving doctor's queue updates within 2 seconds with a subtle "moved to you" marker. A silent reassignment is how patients get lost.

### 6.8 M1 — Manager Board *(wall screen, `wide`, read-only)*

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                  CLINIC NOW          Tue 14 May          9:42a              │
│                                                            ● updated 4s ago │
│                                                                             │
│     IN CLINIC         WAITING          READY         SEEN TODAY             │
│         6                3                3               11                │
│                                                                             │
│   LONGEST WAIT     MEDIAN DOOR→DOCTOR    ON TIME       NO-SHOWS             │
│     41 min             34 min             71%             1                 │
│                                                                             │
│   WHO'S BEHIND                                                              │
│   Dr. Osei     ████████████    5 waiting · longest 41m                      │
│   Dr. Reyes    ███             2 waiting · longest 12m                      │
│   Dr. Okafor   █               1 waiting · longest  4m                      │
│                                                                             │
│   PROJECTED LAST PATIENT SEEN    11:55a   (today's median consult: 12m)     │
└─────────────────────────────────────────────────────────────────────────────┘
```

**Decisions in this screen:**

- **No patient identifiers, ever.** Doctor names are shown because they are staff, not patients. This is the difference between a board that can hang in a corridor and one that cannot.
- **"Longest wait" is bigger than any average.** Averages hide the person who has been forgotten. The single most actionable number in the clinic is the worst current case.
- **"On time" is against a clinic-configurable threshold** (default 15 minutes past appointment time), because "on time" is a policy, not a fact.
- **Projected finish uses today's median consult length**, falling back to a trailing 30-day median before the day has produced enough consults. Sample size is shown parenthetically so the number is never falsely precise.
- **Staleness is displayed.** If the last successful update is older than 20 seconds, `● updated 4s ago` turns amber and reads `⚠ not updating — 3 min`. **A wall display that silently freezes is worse than no wall display**, because people trust it.
- **Read-only means read-only.** No hover states, no clickable anything. It is installed as a kiosk-mode PWA bound to a device token and needs no login interaction after setup.

### 6.9 M2 — Manager on a phone *(narrow)*

The same six numbers, stacked, one per row, in the same order. No charts, no filters, no drill-down. If the manager wants detail, they walk to the clinic — that is a deliberate boundary that keeps this surface from growing into a reporting product.

### 6.10 A1 — Settings *(desktop, `wide`, role-gated, reached by URL not by navigation)*

Not a daily surface. But four things in this system are **policy rather than code**, and something must own them or they become hardcoded numbers nobody can change.

| Setting | Who can change it | What it drives |
|---|---|---|
| Vitals bands — normal / abnormal / critical, per measurement | Doctor | The live band chips in N2 (§6.5) and the flag in D1 (§6.6). **Versioned**: every change stores who and when, and the currently active version is displayed. A silently disabled alarm is a safety failure. |
| Attention thresholds — checked in > N min, ready > N min | Manager | The front desk attention strip (§6.1) and the amber wait colour (§7) |
| "On time" window | Manager | The manager board's on-time rate (§6.8) |
| Rooms, staff, PINs, device binding | Manager | Roster, and which tablet and which wall screen belong to the clinic |

Default band values ship marked **`UNREVIEWED`** and the settings screen says so in plain language until a doctor signs them off (§16, question 1). This is the only place in the product where an unreviewed default is allowed to exist, and it is labelled.

**Deliberately absent: any setting that changes the state machine.** Adding or removing a visit state is a code change with a data migration, not a checkbox. A configurable clinical workflow is how a tool like this becomes unauditable, and every metric in §12 assumes the state set in §4.1 is fixed.

---

## 7. Component contract

A handful of components repeat across all surfaces. Their behaviour is fixed here so it does not drift per screen.

**Status chip.** One per state. Always **label + colour**, never colour alone — a meaningful fraction of staff will be colour-blind, and the clinic's lighting is not controlled. Colour semantics are reserved: **red is only ever a clinical or operational alarm** (critical vital, patient waiting past a hard threshold). Red is never used for styling, branding, or emphasis.

**Patient identity block.** Appears on every screen that touches a patient. Always contains name + DOB + MRN. Never name alone. This is a safety control, not a layout preference.

**Wait counter.** Relative duration (`24 min`), server-derived, re-rendered client-side every 30 seconds. Amber past 20 minutes, red past 40 (both clinic-configurable). Never a wall-clock time — nobody does arithmetic at a glance.

**Queue/round row.** The whole row is the target. Minimum 56px tall on touch surfaces. Contains: identity, wait, location, and one primary action.

**Live indicator.** Three states, always visible in the header: `● LIVE`, `◌ RECONNECTING`, `✕ OFFLINE — saving on device`. Never a toast. Network state is a persistent property of the environment in a building with roaming tablets, not an event.

**Undo affordance.** After any state change, a 10-second "Undo" appears in the header. Undo writes a reversing event. This exists because every role in this clinic is interrupted constantly and a mis-tap must never require a phone call.

**Alert banner.** Used for critical vitals and for the front desk attention strip. Informational alerts are dismissible; **critical clinical alerts are not dismissible — they are acknowledgeable.** There is a difference, and the system must respect it.

### 7.1 Notification and interruption policy

There is no paging system in this clinic and **we are not adding one.** A buzzer that fires in every exam room is a worse clinic, not a better system. So the question "how does the doctor find out a patient is ready?" needs an explicit, boring answer:

- **The doctor's queue is the notification.** It is the only screen a doctor needs open, and it updates live. A doctor who looks up sees the current truth. This is sufficient for the normal case and it is what the clinic does today with a paper list.
- **One exception: a critical vitals flag.** If the doctor has the app open, the flag appears as a persistent strip on the queue within 5 s and the browser tab title is prefixed with `⚠` so it is visible from another window. If the app is closed, the flag does **not** chase them — the escalation path is the nurse's existing one (knock on the door, or tell the front desk), which the system supports by making the same flag visible on **every** role's screen, including the front desk's attention strip.
- **No sound, by default.** An audible alarm on a desktop in an exam room is heard by the patient sitting next to it. If the clinic later wants an audible alert it is a configurable opt-in per device, never the default.
- **A flag never expires on its own.** It clears only on a doctor's acknowledgement, which is logged with who and when. An unacknowledged flag at the end of the day appears in the day summary.

### 7.2 Visual system — verified tokens

The palette is small because it is load-bearing: three of the four roles read it standing up, in daylight, at a distance, or while walking. **Every contrast value below was computed, not estimated.**

| Token | Value | Verified contrast | Use |
|---|---|---|---|
| `ink` | `#14181C` | 17.8:1 on white | Primary text |
| `ink-muted` | `#4A5560` | 7.6:1 on white | Secondary text, timestamps |
| `line` | `#D4D9DE` | decorative only | Dividers, card borders |
| `accent` | `#17548F` | 7.8:1 on white; white on it 7.8:1 | Actions and links only — never decoration |
| `surface` | `#FFFFFF` / `#F5F6F7` page | ink on page 16.5:1 | Cards on page background |
| state `normal` | `#255632` on `#E8F2EA` | 7.5:1 | Checked in, vitals, ready, done |
| state `attention` | `#6E4800` on `#FDF3E0` | 7.4:1 | Approaching a threshold |
| state `alarm` | `#8B1E18` on `#FBE9E8` | 7.8:1 (white on `#8B1E18`: 9.1:1) | **Reserved** — critical vital, past a hard threshold |

All of these clear 7:1, the floor chosen in §13 for nurse tablets and the wall board. The alarm red is the only saturated colour in the product and is reserved by contract (§7).

**Type.** System font stack, no webfont — the clinic's tablets load over a local network, and a font that fails to load is a layout that shifts under a nurse's thumb. One scale: 12 / 14 / 16 / 20 / 24 / 32, plus a wall scale of 32 / 56 / 120+. Vitals values and wait counters use **tabular figures**, so digits do not jitter sideways as values update live.

**Shape.** 4px spacing base, 6px radius, 1px borders. No shadows on data-dense surfaces — at tablet distance they read as noise and add nothing. One elevation level, reserved for modals.

**Motion.** Exactly two animations exist: a row entering a queue list, and the undo affordance expiring. Both ≤150 ms. Because nothing else animates, `prefers-reduced-motion` has almost nothing to disable — which is the point, not an omission.

---

## 8. Real-time and consistency contract

**DECIDED:**

| Property | Value |
|---|---|
| Transport | SSE stream, server → client. Writes over HTTP. |
| Propagation target | State change visible on all connected clients within **2 s (p95)** |
| Wall board refresh | ≤ 5 s |
| Fallback | If SSE fails twice, poll every 10 s; header shows `◌ RECONNECTING` |
| Write conflicts (data) | Field-level last-write-wins |
| Write conflicts (state) | Compare-and-set on the current state; stale transitions rejected with a plain-language message |
| Authority | Server timestamps every event. Client clocks are never trusted. |

The reason for the state/data split: two nurses overwriting each other's weight entry is an annoyance. Two devices both believing they started the same consult is a data integrity failure that corrupts every metric downstream. So the transition is guarded and the data field is not.

**Server time is the only time.** A tablet with a wrong clock must not be able to produce a negative wait duration on the manager board.

---

## 9. Offline and degraded-mode contract

The nurse tablet is the only surface that genuinely roams, so it carries the full offline burden. The other surfaces degrade gracefully.

**Nurse tablet (must work offline):**

1. Every vitals field is written to local device storage as it is typed (debounced 500 ms). A tablet that dies mid-entry loses nothing.
2. `SAVE & NEXT PATIENT` while offline: the visit transitions locally, the entry queues, the round list updates immediately. The footer reads `Saved on device — 1 waiting to sync`.
3. On reconnect, queued saves replay **in order**. Vitals are additive, so they are **accepted even if the visit has already moved on** (for example, the doctor already started the consult), with a `recorded after consult start` note attached. Rejecting late vitals would destroy a real measurement.
4. If a state transition replayed from the queue no longer applies, it is dropped and surfaced in a **sync log** the nurse can open — never a blocking dialog in a corridor.
5. The queue list shows last-known state while offline, clearly marked as such. It never pretends to be live.

**Front desk and doctor desktops:** wired, so offline is rare. Behaviour: reads continue from the last snapshot, writes are blocked with a clear banner (*not* queued — a check-in that silently queues and lands twenty minutes later is worse than a visible failure). Exception: `START CONSULT` / `END CONSULT` and check-in queue locally and replay, because losing those timestamps corrupts the day's numbers.

**Wall board:** on stale data it shows the amber staleness badge (§6.8). It never blanks — the last known state with an honest timestamp is more useful than a spinner.

**Paper fallback and printing.** This clinic ran on paper last week and will run on paper again during any prolonged outage, so the outage plan is a designed output rather than an afterthought. Exactly two printed artifacts are in scope, and they are the entire print surface:

1. **The day roster** (F1 → Print): name, time, doctor, room, status. Printed at the start of the day and on demand. **This is the clinic's outage plan** — if the system is unreachable, the desk works from the last printed roster and the day is reconciled into the system afterwards, with the front desk back-filling check-in times from the paper sheet.
2. **Nothing else.** No patient summaries, no vitals printouts, no consult notes.

The reason for the hard limit: every additional printed artifact is PHI on a loose piece of paper inside a building with a public waiting room, and each one needs its own disposal story. Two artifacts can have a shredder next to the printer. Ten cannot.

---

## 10. Safety and error contract

This is a clinical environment. The failure modes are different from a normal business app.

| Failure | Handling |
|---|---|
| **Wrong patient selected** | Identity block with DOB on every patient-touching screen. Starting a consult shows the identity block in the confirmation. Vitals are attributed to a visit, not to "the current patient." |
| **Duplicate patient record** | Near-match check on name + DOB at registration, with a blocking "Did you mean…" (§6.2). |
| **Critical vital entered** | Nurse sees a blocking acknowledgement at save time; the assigned doctor's queue row is flagged within 5 s; the flag persists until a doctor acknowledges it. Acknowledging is logged with who and when. |
| **Doctor starts a patient with no vitals** | Allowed; requires a reason; the visit carries `seen_without_vitals` and it appears in the day summary. Never block care. |
| **Patient leaves before being seen** | `left_unseen` requires a reason and is counted and reported. This number is often the most honest quality signal a clinic has. |
| **Mis-tap on a state change** | Undo in the header for 10 seconds; reversal is a logged event; `closed` visits can be reopened with a reason. |
| **Nurse abandons a vitals form** | Save button plus explicit `Discard`, and draft survives a crash. Drafts are per-visit and per-nurse. |
| **Two people act on the same visit** | Compare-and-set; second actor gets "Dr. Reyes already started this patient" and the UI refreshes to truth. |
| **Patient with no assigned doctor** | Permitted. The visit appears in an `UNASSIGNED` bucket on the front desk screen and in every doctor's coverage view. It cannot silently disappear. |
| **Stale wall board** | Visible staleness badge (§6.8). |
| **Tablet runs out of battery mid-entry** | Draft persists; on next launch the tablet returns to the in-progress visit. |

**The rule underneath all of these: the system may refuse to *record* something, but it must never refuse to *let a clinician work*.** Every hard block in this design exists to prevent a wrong-patient or wrong-value error; everything else degrades to a warning.

---

## 11. Privacy — PHI rules per surface

PHI = anything that identifies a patient, including a name combined with time and location.

| Surface | Names | Clinical detail | Rule |
|---|---|---|---|
| Front desk desktop | Yes | Minimal (status only) | **Assume the screen is visible to the waiting room.** No vitals, no reason-for-visit on the day board. Detail panel is fine — it faces the staff side. |
| Nurse tablet | Yes | Yes | Assume a tablet is visible to *other patients* while carried. Patient context collapses to a minimal header when the device is set down (auto-lock at 5 min idle). |
| Doctor desktop | Yes | Yes | Room is private. Auto-lock at 15 min idle. |
| Doctor laptop | Yes | Yes | Travels. Auto-lock at 5 min idle. Full-disk encryption required on the device. |
| Manager wall board | **No** | **No** | Aggregate counts, durations, percentages, and doctor names only. |
| Manager phone | **No** | **No** | Same as wall board. |

Additional decisions:

- **LAN-only hosting**, no public exposure (§2, decision 12).
- **Audit log**: who viewed which patient, and when, is recorded. Not because we expect abuse, but because "who looked at my record" is a question that must be answerable.
- **Session handling**: shared tablets use a shift-bound session. The header shows the signed-in nurse with a one-tap switch (avatar → PIN), so a shared device never produces unattributable vitals. Auto-lock never destroys an in-progress form.
- **No screenshots or exports in v1.** The only export is the manager's aggregate CSV.
- **A1 Settings holds no patient data**, so it carries no PHI row of its own, but it is desktop-only and inherits the front-desk rule: it is never opened on a tablet carried through a waiting room, because the staff roster and PIN administration are the two things an onlooker should not photograph.

The specific regulatory hook (HIPAA, GDPR, or a national equivalent) is **ASK CLINIC**. Every decision in this section is defensible under any of them; the retention and breach-notification obligations differ and are not ours to assume.

---

## 12. Metrics definitions

"How the day is going" is meaningless until each number has a formula. These are the definitions, and they are frozen so that the wall board, the day summary, and any future report agree.

| Metric | Definition | Notes |
|---|---|---|
| In clinic now | Count of visits in `checked_in`, `with_nurse`, `ready`, `in_consult` | The room-occupancy proxy |
| Waiting | Count in `checked_in` + `with_nurse` | Not yet with a doctor |
| Ready | Count in `ready` | Vitals done, doctor has not started |
| Seen today | Count in `closed` | |
| **Longest wait** | `now − checked_in_at` for the oldest non-terminal visit | The headline number. Worst case beats average. |
| Median door→doctor | median(`consult_started_at − checked_in_at`) over today's closed + in-consult visits | The number patients actually experience |
| Median door→vitals | median(`vitals_started_at − checked_in_at`) | Isolates the nursing bottleneck |
| Median vitals→doctor | median(`consult_started_at − vitals_saved_at`) | Isolates the doctor bottleneck |
| Median consult length | median(`consult_ended_at − consult_started_at`) | Drives the projection |
| On-time rate | consults started within threshold of `scheduled_at`, ÷ scheduled consults seen | Threshold default 15 min, clinic-configurable |
| No-shows / Left unseen | Counts of those states | Left-unseen is the quality signal |
| Projected last patient | `now + (remaining unseen × median consult length) + (current queue drain)` | Sample size shown; trailing 30-day median as fallback |

**Deliberately absent:** any per-doctor performance ranking, any patient-level history, any comparison between days. The manager asked how *today* is going. Adding a leaderboard changes staff behaviour in ways nobody asked for, and there is no version of this screen where that is an improvement.

**Deliberately absent from the wall:** averages without their worst case next to them. An average wait of 12 minutes with one patient at 55 minutes is a failing clinic, and the average alone would hide it.

---

## 13. Accessibility and environmental usability

Every item here traces to a specific physical condition in this clinic, not to a checklist.

- **Touch targets ≥56px** on nurse surfaces (gloves, motion, one-handed use). ≥44px everywhere else.
- **Contrast ≥7:1 for body text on nurse tablets and the wall board** — both are used in daylight and near windows. No light-grey-on-white.
- **Never colour alone.** Every state carries a text label.
- **Colour-blind-safe palette.** Status is distinguishable under deuteranopia and protanopia; verified, not assumed.
- **Wall board type: headline numbers ≥120px, labels ≥32px**, verified legible at 3 metres before sign-off.
- **Wall board has no scrolling and no content that can overflow.** If a number does not fit, the layout is wrong.
- **Keyboard operability on all desktop surfaces**, with visible focus. The front desk is a keyboard job.
- **Screen reader support** for the doctor and front-desk surfaces. The nurse tablet form has proper labels and error association; it is not optimised for screen readers, because no current staff member uses one — but it is built accessibly so that it can be.
- **Reduced motion respected.** Transitions on a queue list are subtle anyway; nothing in this system animates in a way that matters.
- **Timeouts never destroy work.** Auto-lock locks the screen; it does not clear the form.

---

## 14. Terminology

Fixed vocabulary, used identically in the UI, the code, and this document. Vocabulary drift between the clinic's words and the screen's words is how staff lose trust in a tool.

| Term | Meaning | Never call it |
|---|---|---|
| **Visit** | One patient's passage through one day | Encounter, session, case |
| **Day Board** | The front desk's primary screen (F1) | Dashboard, home |
| **Round** | The nurse's list of patients needing vitals (N1) | Worklist, task list |
| **Vitals** | The measurements a nurse records | Observations, obs |
| **Ready** | Vitals complete, waiting for a doctor | Triaged, prepped |
| **Consult** | The doctor's time with the patient | Appointment (that is the booking), exam |
| **Queue** | A doctor's patients, ordered by wait | List, backlog |
| **Board** | The manager's wall display (M1) | Dashboard, report |
| **Flag** | A nurse's request that a doctor see a patient sooner | Alert, page, escalate |

"Appointment" means the booked time. "Consult" means the actual encounter. They are different things and the manager's on-time metric depends on keeping them apart.

---

## 15. Implementation plan

### 15.1 Architecture

```
   Front desk        Nurse tablet        Doctor desktop/laptop      Wall / phone
    (Chrome)          (PWA, offline)        (Chrome)                  (kiosk PWA)
        │                  │                    │                        │
        └──────────────────┴────────┬───────────┴────────────────────────┘
                                    │  HTTPS on clinic LAN
                                    │  writes: REST · live: SSE
                        ┌───────────▼────────────┐
                        │   Single app service   │
                        │  auth · state machine  │
                        │  event log · projections│
                        └───────────┬────────────┘
                                    │
                        ┌───────────▼────────────┐
                        │  PostgreSQL (single box)│
                        │  nightly encrypted backup│
                        └────────────────────────┘
```

**DECIDED stack:** one responsive web application. React + TypeScript + Vite, installable as a PWA on the tablets and the wall screen. A single Node service exposing REST for writes and an SSE stream for live updates. PostgreSQL on one machine on the clinic LAN.

**Why one app and not three:** six users, four roles, one shared state machine. Three codebases would triple the cost of every change to the state machine, and the state machine is the part that will change most in the first month.

**Why a single on-prem box:** no IT staff, PHI, and no need for scale. If the clinic truly has no machine to spare, SQLite in WAL mode will comfortably serve six concurrent users — but PostgreSQL is the default because backups and concurrent writes are far less of a footgun.

**Why SSE over WebSockets:** the live channel is one-directional. SSE reconnects on its own, needs no special proxy configuration, and cannot be broken by a half-open connection the way a WebSocket can.

### 15.2 Data model (sketch)

```
staff(id, name, role, pin_hash, active)
patient(id, name, dob, sex, mrn, phone, created_at)
appointment(id, patient_id, doctor_id, scheduled_at, reason)
visit(id, patient_id, appointment_id?, assigned_doctor_id?, room_id?,
      state, checked_in_at, vitals_started_at, vitals_saved_at,
      consult_started_at, consult_ended_at, disposition, seen_without_vitals)
flow_event(id, visit_id, at, actor_staff_id, device_id, kind,
           from_state, to_state, reason, reverses_event_id)     -- append-only
vitals(id, visit_id, recorded_by, recorded_at, client_recorded_at,
       bp_sys, bp_dia, hr, temp_c, spo2, o2_source, rr, weight_kg,
       pain, pain_location, note, flags[], band)
alert(id, visit_id, vitals_id, severity, raised_at, acknowledged_by?, acknowledged_at?)
device(id, kind, label, bound_token?, last_seen_at)
```

`client_recorded_at` is stored alongside the server timestamp so an offline vitals entry keeps its true measurement time.

### 15.3 Phases

Each phase ends with something the clinic can actually use. Nothing is a two-month big bang.

| Phase | Duration | Delivers | Why this order |
|---|---|---|---|
| **0 — Spine** | 1.5 weeks | Data model, event log, auth, device sessions, **F1 Day Board + check-in + walk-in + room assignment**, **A1 Settings** (rooms, staff, devices), day roster print | The front desk is the entry point for every other role. Until check-in exists, nothing else has data. This phase alone replaces a paper arrival list — including the printed one. |
| **1 — Nursing** | 2 weeks | **N1 Round + N2 Vitals**, vitals band config in **A1**, flagging and acknowledgement, **offline drafts and sync queue** | Offline is built here, not later, because it changes the data flow. Retrofitting it is a rewrite of the vitals surface. |
| **2 — Doctors** | 1.5 weeks | **D1 Queue + patient view, D2 consult start/end, coverage view, reassignment, previous-visit vitals** | These are the timestamps the manager board needs. Until consults have start and end events, the manager view has no numerator. |
| **3 — Manager** | 3 days | **M1 Wall board + M2 phone**, projections, staleness indicator | Cheap, because it is a read-only projection over an event log that already exists. This is the payoff of the §4.3 decision. |
| **4 — Hardening** | 1.5 weeks | Conflict UX, alert acknowledgement flow, accessibility pass (contrast and 3 m legibility verified on the real wall), audit log, backup and restore drill, auto-lock, kiosk provisioning | Safety and privacy work is verified against the real devices in the real rooms, not in a browser. |
| **5 — Pilot** | 1 week | Parallel run: front desk on the system, everything else on paper, for 3 days. Then nurses. Then doctors. | A clinic cannot switch all four roles on the same morning. Staged rollout means any failure has a paper fallback. |

**Total: roughly 7–8 weeks for one full-stack developer**, including the pilot. Phases 0–2 carry almost all the risk; Phase 3 is deliberately small.

**The rollback story is per-phase:** if nursing never adopts Phase 1, the clinic still has a working day board and check-in. There is no phase whose failure invalidates an earlier one.

### 15.4 What we will prove before building each phase

| Before | Prove |
|---|---|
| Phase 1 | A nurse can complete one patient's vitals on a real tablet, standing, in under 45 seconds. Timed with a stopwatch, in a real room. |
| Phase 2 | A doctor can identify their next patient within 2 seconds of looking at the screen. Tested with a screenshot, shown cold. |
| Phase 3 | Every wall-board number is legible at 3 metres on the actual wall. Walked back until it fails, and the failure point recorded. |
| Phase 5 | Check-in takes ≤3 keystrokes for a patient already in the day list. Counted. |

### 15.5 Definition of done

A surface is done when all of the following hold:

1. Every state in §4.1 is reachable and every transition in §4.2 is implemented, guarded, and logged.
2. Every failure row in §10 has a designed, built, and manually tested behaviour.
3. The surface's primary task meets its time budget (§15.4).
4. It works at its role's breakpoint (§5.1) and does not break at the neighbouring one.
5. It has been used by one real staff member for one real shift.
6. Its PHI exposure matches its row in §11.

---

## 16. Open questions for the clinic

These genuinely cannot be decided from here. Each has a safe default already implemented, so the system can be built and piloted while they are answered.

| # | Question | Default in force until answered | Impact if answered differently |
|---|---|---|---|
| 1 | **What are the clinical thresholds for abnormal and critical vitals?** | Standard adult ranges, marked `UNREVIEWED` in the config screen until a doctor signs off | Safety-critical. Must be signed off by a clinician before the pilot, not after. |
| 2 | Is there an existing practice-management or EMR system? | None; patients are entered at the desk or imported from CSV | **Largest unknown cost in the project.** An integration could add weeks and would reshape Phase 0. |
| 3 | Is this the legal medical record, or a flow tool? | Flow tool. Notes must be transcribed into the chart. | If it is the record: retention policy, tamper-evidence, amendment history, and possibly a hosting agreement. Retrofitting is expensive. |
| 4 | Which regulatory regime applies? | Design is defensible under HIPAA, GDPR, and similar; no specific retention schedule assumed | Affects retention, breach process, and whether on-prem hosting is required or merely preferred. |
| 5 | Are the exam rooms numbered, and who knows a room is free? | Front desk assigns at check-in; may be left blank | If rooms are assigned by nurses instead, F1 loses a field and N1 gains one. Small. |
| 6 | How long is a typical consult, and is it stable? | 12 minutes, computed from the day's own data | Only affects the projection's fallback window. |
| 7 | What is the clinic's definition of "on time"? | 15 minutes past appointment time | Changes one config value and one label. |
| 8 | Does the manager want history, or only today? | Today only | History is a new surface and a Phase 6+, not a tweak. |
| 9 | Do staff share logins today? | No. Shift-bound sessions with per-nurse PIN attribution. | If the clinic insists on shared logins, the audit trail and vitals attribution both weaken materially. Worth pushing back on. |
| 10 | What should happen during a total network outage? | Tablets continue offline; desktops go read-only with a banner | If the clinic needs full offline operation on desktops too, that is a significant Phase 4 addition. |
| 11 | Are patients called by name in the waiting room? | Assumed yes for the nurse's round, but no patient-facing display is built | If a calling display is wanted, that is a new surface and a new privacy analysis. |

---

## 17. Summary of commitments

1. **One state machine, one event log.** Four roles are four windows onto it. No role maintains a parallel record.
2. **The manager's view is free.** It is a projection of events the other three roles already produce. Nobody enters data twice.
3. **Two timestamps — consult start and end — carry the entire management view.** They get their own buttons and they never hide behind a menu.
4. **The nurse never gets blocked by the network.** Drafts are local, saves queue, vitals are additive and never rejected.
5. **Wrong-patient error is the primary safety threat**, and the defence is an identity block with DOB on every patient-touching screen.
6. **Critical vitals are acknowledgeable, not dismissible.**
7. **No patient identifiers on the manager board, ever.**
8. **Worst case beats average** on every surface where a human is being waited on.
9. **A wall display that freezes visibly is better than one that freezes silently.**
10. **Each phase ships something usable on its own**, and no phase's failure invalidates an earlier one.
