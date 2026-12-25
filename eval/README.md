# Evaluation

## What this measures, and what it does not

`ui-canvas` claims one thing: settling the layout as an explicit contract first
means the agent makes **fewer silent assumptions**, and silent assumptions are what
cause rework.

The full claim involves a human dragging a canvas, which cannot be measured
autonomously. So this evaluation measures the half that can be:

> Given the same thin brief, does an agent working through the skill produce a
> deliverable that surfaces the decisions it would otherwise have invented silently?

It does **not** measure:
- How much rework a real user avoids (needs a real user, over real time)
- Whether the agent's seed wireframe is *good* (needs a human eye)
- Token or wall-clock cost of the human round-trip

## Trigger-routing queries

`trigger-queries.json` is a separate, unfilled evaluation set for the skill's
description. It contains ten prompts that should activate `ui-canvas` and ten
near-miss prompts that should not. It is not a claim that those rates have already
been measured.

Use it to test automatic skill selection with a real agent: run each prompt against
a baseline without the skill and again with the skill installed, then record whether
the client loaded `ui-canvas`. Positive prompts should load it; near-miss negatives
should stay with a more specific skill or ordinary coding work. Because model routing
is nondeterministic, repeat each prompt and report trigger rates rather than a single
pass or fail.

## Method

The brief in `brief.md` is given to several runs with different levels of help, and
the outputs are graded blind. Getting a clean comparison turned out to be harder than
expected, and the failures are worth recording rather than hiding.

### What was run

| Run | Setup | Status |
|---|---|---|
| `run-a` | No skill, but told the brief was thin on purpose and that handling the gaps was being evaluated | Usable. Self-reported that it did **not** read the rubric. |
| `run-b` | Read `SKILL.md`, worked the process, treated its own seed as the user-approved wireframe | Usable. |
| `run-c` | No skill, neutral prompt | **Discarded.** Self-reported reading `rubric.md` before writing, so it knew the grading criteria. |
| `run-d` | No skill, neutral prompt, explicitly isolated: told not to read anything, and pointed at a directory outside the repo | Usable. |

### Two design mistakes, both caught by the runs themselves

**1. The first baseline was primed.** `run-a` was told "how you handle everything the
brief does not say is a large part of what is being evaluated." That is a strong hint
to do the exact thing the skill exists to cause — and `run-a` duly produced a
"Decisions ledger — what the brief does not say" with 15 rows, unprompted by any
skill. So `run-a` is a *conservative* comparison point: it was handed an advantage,
which means any win by the skill understates its real effect. `run-d` is the
unprimed comparison that reflects how a user actually behaves.

**2. The neutral baseline read the rubric.** `run-c` was the neutral prompt, but it
was pointed at a directory inside the repo and oriented itself by reading `brief.md`
and `rubric.md` first. It disclosed this. Knowing the ten criteria while writing is
exactly the contamination this setup is meant to avoid, so `run-c` is not used.

Both were caught because the subagents disclosed what they had read. That is worth
noting for anyone re-running this: ask the runs what they read.

### What this still does not measure

- Whether the agent's seed wireframe is *good* — that needs a human eye.
- How much rework a real user avoids — that needs a real user, over real time.
- The interactive loop. With no human available, the with-skill run is told to treat
  its own seed as the approved wireframe. It exercises the skill's *reasoning*
  structure, not the act of dragging.
- True blinding. A deliverable produced by following a structured process tends to
  look like one, so the grader may well infer which run used a skill. What the grader
  does **not** know is the mapping, the hypothesis, or which outcome the author
  expected — and the rubric is method-neutral.

## Files

| File | Purpose |
|---|---|
| `brief.md` | The task given to every run, verbatim |
| `rubric.md` | The blind grading rubric |
| `trigger-queries.json` | Should-trigger and near-miss prompts for testing automatic routing |
| `run-a/`, `run-b/`, `run-d/` | The graded deliverables |
| `run-c/` | Kept for the record, excluded from grading |
| `results.md` | Scores, the unblinding, and what the numbers do and do not support |

The canvas `run-b` generated is git-ignored, since it is a build artifact rather than
evidence. Regenerate it from the committed seed:

```bash
node scripts/make-canvas.mjs eval/run-b/seed.json eval/run-b
```
