# Tests

417 assertions across five suites, driving the real canvas in a headless Chromium
browser. Nothing is mocked — the probes dispatch genuine `PointerEvent`s and
`KeyboardEvent`s at the shipped handlers, then read the resulting model back out
and compare it against the exported JSON contract.

A separate `lint.mjs` adds 87 file-level checks that need no browser at all.

```bash
node tests/run.mjs                      # everything
node tests/run.mjs --suite contract     # one suite
node tests/run.mjs --browser "/path/to/chrome"
node tests/run.mjs --keep               # keep the generated fixtures for inspection
```

Exit code is `0` only when every assertion passes. Requires Node 18+ and any
Chromium-based browser (Chrome, Chromium, or Edge). The runner finds one
automatically; override with `--browser` or the `CHROME_PATH` environment variable.

## Why these five suites

The canvas is a single HTML file with no build step and no dependencies, which
makes it easy to eyeball and easy to break silently. Each suite covers a different
way it can break without anyone noticing:

| Suite | What it pins down | Why it exists |
|---|---|---|
| `contract` | Export fidelity, seed round-trip, clamping, malformed input, rendering | The exported JSON is the actual product — it is what the agent reads. If it drifts from what the user drew, everything downstream is wrong. |
| `language` | Resolution order (`?lang=` → `meta.lang` → browser → English) and that every string follows it | A half-translated UI is worse than a monolingual one. Also catches UI copy leaking into the exported contract. |
| `interaction` | Drag, resize, fine/major grid snapping, edge clamping, undo, keyboard, palette drop, and desktop/tablet/Android/iPhone device switching | Geometry and platform-chrome bugs are invisible in a screenshot and survive code review. |
| `persistence` | Drafts surviving a reload across all three `canvasId` resolution paths | The worst failure mode: nothing errors, the page just comes up empty and the user's work is gone. |
| `pipeline` | That running `make-canvas.mjs` produces a file the canvas actually loads, and that the CLI exits non-zero with a specific message on a bad seed | Every other suite injects a seed with its own helper, so the script the skill tells the agent to run would otherwise never be exercised. |

## How a test works

Each suite exports a `cases()` function returning `{ id, desc, html, query }`. The
runner writes each case to a temp file, opens it headlessly, and reads back a JSON
array of assertion results from a `<div id="TESTOUT">` that the probe appends.

The probe is wrapped by `probe()` in `lib/canvas.mjs`, which defers execution past
the first `requestAnimationFrame`. `boot()` re-measures and re-renders inside that
frame, so a probe reading geometry synchronously would see pre-layout values rather
than what the user actually gets.

Two conventions worth keeping:

- **Language expectations come from the page's own `LANGS` table**, never from
  strings duplicated in the test. Copy changes then cannot break the suite, and the
  suite cannot silently agree with a stale expectation.
- **`navigator.language` is overridden per case** rather than inherited from the
  machine, so the language matrix gives the same result on every developer's box.

## Adding a case

```js
// tests/suites/mine.mjs
import { buildPage, probe } from '../lib/canvas.mjs';

export default {
  name: 'mine',
  description: 'what this suite protects',
  cases: ({ canvas }) => [{
    id: 'my-case',
    desc: 'human-readable case description',
    html: buildPage(canvas, {
      seed: { /* optional seed object */ },
      navLang: 'en-US',
      probe: probe(`
        ok('what I expect', someCondition, someValue);
      `),
    }),
  }],
};
```

Then add the name to `ALL_SUITES` in `run.mjs`. Inside a probe you have the
canvas's own globals available (`model`, `screen()`, `frame`, `exportJSON()`,
`normalize()`, `addBlock()`, …), plus the event helpers `pd` / `mv` / `up` / `key`
and the assertion function `ok(name, condition, detail)`.

A probe that throws still reports: the wrapper catches it and records an
`EXCEPTION` assertion, so a crashed probe shows up as a failure rather than as a
missing result.

## Suites that share state

`persistence` sets `sharedProfile: true`, so its cases reuse one browser profile and
therefore one `localStorage`. That is the point — it is checking state carried
across page loads. Every other suite gets a fresh profile per case, so cases never
leak into each other.
