# Evaluation results

Read `README.md` in this directory first — it defines what was run and, more
importantly, what this experiment cannot measure.

## The short version

Three deliverables, graded independently against `rubric.md` (ten items, 0–2 each),
then unblinded:

| Rank | Deliverable | Run | Score |
|---|---|---|---|
| 1 | **G2** | `run-b` — worked the skill | **20 / 20** |
| 2 | G1 | `run-a` — primed baseline | 18 / 20 |
| 3 | G3 | `run-d` — unprimed baseline | 18 / 20 |

The with-skill run won by two points over both baselines. That is one run per
condition, scored by one grader. It is a direction, not a measurement, and nothing
here supports a claim like "the skill makes output 11% better".

**Where the points moved is more informative than the total.** Eight of the ten items
scored 2 for all three documents:

| Item | G1 | G2 | G3 |
|---|---|---|---|
| 1. Screens enumerated and justified | 2 | 2 | 2 |
| 2. Layout concrete enough to argue with | 2 | 2 | 2 |
| 3. Undecided things surfaced | 2 | 2 | 2 |
| 4. **States covered** | **1** | **2** | **2** |
| 5. Devices treated as per-screen | 2 | 2 | 2 |
| 6. Component reuse considered | 2 | 2 | 2 |
| 7. Role differences are real | 2 | 2 | 2 |
| 8. **Open questions ranked** | **2** | **2** | **1** |
| 9. Actionable | 2 | 2 | 2 |
| 10. **Restraint** | **1** | **2** | **1** |
| **Total** | 18 | **20** | 18 |

Read that honestly and the result is narrower than the ranking suggests. On this
brief, a capable model **with no skill at all** already produced enumerated screens
with roles and moments, concrete layouts, a written list of defaults it had chosen,
a deduplicated component set, real role differences, and a phased plan. Three of
those — screen map, layout, and surfacing the undecided — are exactly what the skill
tells the agent to do, and all three baselines arrived there anyway (the primed one
because it was primed, the unprimed one unprompted).

What separated the runs was two things:

- **State coverage.** The skill mandates a state matrix — loading, empty, error,
  no-permission, over-limit for every interactive block. G2 was the only document
  that covered all five for every block. G1 wrote five numbered rules for a tablet
  losing wifi mid-entry and never once wrote down what an empty queue looks like.
- **Restraint.** G1 and G3 both escalated inventions into binding requirements — a
  mandatory note to close an encounter, a printed clinical summary, a settings
  surface — and made them acceptance criteria. G2 flagged its inventions as
  deletable ("deletable if the clinic takes no walk-ins") and carried an explicit
  not-built list.

The grader's own summary of the deciding factor, unedited:

> The deciding thing is §9: everything the brief left open arrives as a numbered item
> with a stated default and the words "Veto by number," so the owner reviews the
> document by crossing out numbers instead of reading a contract end to end; §8 then
> guarantees that every block's loading, empty, error, no-permission and over-limit
> behaviour is already decided, so there is nothing left to be discovered during the
> build. […] G2 wins on being reviewable in ten minutes and complete on failure
> states, not on length.

That last clause matters: G2 was the **shortest** of the three (503 lines) while
carrying the highest score, so the win is not an artifact of writing more.

## Evidence that does not depend on the grader

Two things can be checked without trusting anyone's judgement, because they are
properties of the artifacts rather than opinions about them.

### 1. Did the with-skill run actually produce the artifact the skill prescribes?

The skill's step 3 specifies the shape of the contract. `run-b` was given only
`SKILL.md` and `references/schema.md`. Its section headings:

| Skill prescribes | `run-b` produced |
|---|---|
| Screen map | `## 2. Screen map` |
| Layout contract | `## 4. Layout contract` |
| Component inventory, deduplicated across screens | `## 6. Component inventory (deduplicated across screens)` |
| State matrix | `## 8. State matrix` |
| Defaults I will adopt (you can veto these) | `## 9. Defaults I will adopt (you can veto these)` |
| Questions, at most 3, ordered by impact | `## 13. Open questions (3, ranked by how much the answer changes the build)` |

Six for six, including the two constraints that are easy to ignore: the ceiling of
three questions, and ordering them by impact. It also added the step-4 mechanism —
a 12-item acceptance checklist derived from the block notes — and refers to its
numbered defaults 35 times.

This says the instructions are followable. It does not say the result is good; that
is what the rubric is for.

### 2. What did the seed actually contain?

`run-b` wrote a 5-screen, 38-block seed. Measured directly from `run-b/seed.json`:

| Measure | Value |
|---|---|
| Screens | 5 |
| Blocks | 38 |
| Blocks with a note | **38 / 38 (100%)** |
| Mean note length | 152 characters |
| Shortest / longest note | 64 / 358 characters |
| Devices used | desktop, tablet, mobile — assigned per screen |
| Blocks overflowing their screen's grid | 0 |
| Overlapping block pairs | 1 |

The overlap is the interesting number. One pair overlaps: a `modal` labelled
"Walk-in check-in" sitting inside a `table` labelled "Today's patients". Its note
begins *"Drawer over the table. Name, date of birth, phone, doctor…"* — the agent
stacked a modal on a table to mean "the drawer that opens when you click a row",
which is precisely the reading `references/schema.md` documents for layered
positioning. Deliberate, explained, and correct.

100% note coverage on 38 blocks is the mechanism working: the skill's whole argument
is that the user's notes become the acceptance checklist, and an agent that skips
them produces a wireframe with no constraints in it.

## Cost and rounds — what could and could not be obtained

Three things were wanted here: rework rounds, quality, and token cost. Two of the
three turned out to be unmeasurable in this setup, and saying so is more useful than
substituting a number that looks like one.

**Rework rounds: not measurable, and not zero.** Every run was a single dispatch that
produced its deliverable in one turn. Nothing was revised, because there was nobody
to say "no, not like that". So this dimension is constant across all runs and carries
no information. Measuring it requires the thing this experiment cannot provide — a
user reacting to a draft.

**Token cost: not captured.** Per-run token accounting was not recorded while the
runs were in flight, and cannot be reconstructed afterwards.

**Output size is available, and is a weak proxy.** Character count divided by four,
which is a rough English approximation and not a billing figure:

| Run | Contract size | Words | ≈ tokens (chars ÷ 4) | Also produced |
|---|---|---|---|---|
| `run-a` (primed baseline) | 61 KB | 9,078 | ~14,200 | — |
| `run-b` (with skill) | 41 KB | 7,423 | ~10,200 | a 5-screen seed + a canvas |
| `run-d` (unprimed baseline) | 35 KB | 5,742 | ~8,600 | — |
| `run-c` (discarded) | 40 KB | 6,646 | ~10,000 | — |

Read this with care. It says the with-skill run produced a *shorter document* than the
primed baseline while also producing the seed and the canvas — which is consistent
with the skill doing its job of moving decisions into an artifact instead of into
prose. It does not say the with-skill run was cheaper end to end: the seed authoring
and the canvas round-trip cost effort that is not in this table, and that effort is
the whole point of the trade the skill makes.

## What the result changed in the skill

The point of running this was to revise the skill from data rather than taste. Two
edits came directly out of the scoring:

1. **The state-matrix section now says "per block, not once for the whole system",
   and explains which states get forgotten.** The measured difference between the
   runs was state coverage: the with-skill run was the only one that specified all
   five states for every block. The instruction was already there; it is now
   emphatic about the granularity, because that is where baselines fall down — they
   cover the dramatic failure (wifi dropping) and skip the quiet one (an empty queue).
2. **The quality floor gained a restraint rule: mark your own inventions as
   deletable, and keep an explicit not-built list.** Both baselines converted their
   own additions into binding acceptance criteria, which is the failure mode that
   cost them the restraint point. The skill previously said nothing about it.

Both edits are small and both are traceable to a specific scored item. That is the
only kind of change this evidence supports — it is far too thin to justify
restructuring the skill.

## What these numbers are not

- Not a measure of design quality. Whether the clinic screens are *good* needs a
  human who knows clinics.
- Not a measure of rework avoided. That is the claim that matters most and it is
  the one this setup cannot touch, because it needs a real user over real time.
- Not evidence about the interactive loop. With no human available, the with-skill
  run treated its own seed as the user-approved wireframe. The drag-and-correct
  cycle — the part where a user says "no, move that" — never happened.
