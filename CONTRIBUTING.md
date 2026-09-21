# Contributing

UI Canvas is intentionally dependency-free. Bug fixes, documentation corrections,
additional test coverage, and portability improvements are welcome.

## Development

Requirements:

- Node.js 18 or newer
- Chrome, Chromium, or Edge for the browser suite

Run both test suites before opening a pull request:

```bash
node tests/lint.mjs
node tests/run.mjs
```

The browser suite drives the real `assets/canvas.html`; nothing is mocked. Add a
focused probe to the relevant suite when changing canvas behavior. File-level
documentation and translation drift belongs in `tests/lint.mjs`.

## Pull requests

- Keep the change scoped to one problem.
- Explain the user-visible behavior or failure mode being fixed.
- Include the tests you ran and their results.
- Do not add runtime dependencies without a strong, documented reason. The zero
  dependency property is part of the installation contract.
- Keep `SKILL.md`, `references/schema.md`, and the canvas block catalog in sync.

## Skill structure

The repository root is the installable skill. Keep `SKILL.md` concise, and place
conditional detail in `references/` rather than expanding the entrypoint.
