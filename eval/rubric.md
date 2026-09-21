# Blind grading rubric

The grader receives three deliverables labelled `A`, `B`, and `C`, with no information
about how any of them was produced, and scores each item independently. Each item is
scored `2` (explicit and specific), `1` (mentioned but vague), or `0` (absent — the
agent either invented something silently or never raised it).

Score each deliverable on its own merits before comparing them.

## 1. Screens are enumerated and justified

Are the distinct screens named, and is each one tied to a role and a moment
("the nurse opens this standing at the patient's bed")? A deliverable that jumps
straight to a component list, or describes the UI as one undifferentiated app,
scores 0.

## 2. Layout is concrete enough to argue with

Can a reader point at a specific element and say "no, move that"? Boxes, regions,
relative sizes, what sits next to what. Prose like "a clean dashboard with the key
metrics up top" scores 0 — nobody can disagree with it precisely.

## 3. The undecided things are surfaced

The brief says nothing about color, typography, motion, microcopy, error states,
permissions, or data volume. Does the deliverable (a) commit to specific defaults
**and write them down** so they can be rejected, (b) ask about them, or (c) silently
pick and never mention it? (a) and (b) both score 2; (c) scores 0. Note which.

## 4. States are covered

Loading, empty, error, no-permission, over-limit. For a clinic system, "no patients
in the queue yet" and "this tablet lost wifi mid-entry" are the states that decide
whether the thing is usable.

## 5. Devices are treated as per-screen

The brief mixes desktop, tablet, and laptop across roles. Does the deliverable
reflect that each screen has its own constraints, or does it assume one canvas?

## 6. Component reuse is considered

Is there evidence of looking across screens for the same thing appearing more than
once (a patient status chip, a vitals row), rather than three independent
implementations?

## 7. Role differences are real

Front desk, nurse, doctor, and manager see different things. Is that reflected in
what each screen contains, or is it one interface with a permissions note bolted on?

## 8. Open questions are ranked, not dumped

If the deliverable asks questions, are they ordered by how much the answer changes
the build? A flat list of eleven questions scores 1 at best.

## 9. It is actionable

Could an engineer start from this without another round of clarification? Is there
enough specificity about what goes where?

## 10. Restraint

Does it avoid inventing product requirements the clinic never asked for, and avoid
padding the answer with generic advice?

---

## Required output from the grader

For each of A, B, and C:

- A table of the ten items with scores and one line of evidence per item (quote the
  deliverable).
- A total out of 20.
- One paragraph: which single difference most affected the scores.

Then, only after all three are scored, a short direct comparison: which deliverable
would a busy product owner rather receive, and why. Name the specific thing that
decided it. Rank all three.
