#!/usr/bin/env node
/**
 * make-canvas.mjs — inject a seed JSON into the canvas template to produce a ready-to-open ui-canvas.html
 *
 * Usage:
 *   node make-canvas.mjs <seed.json> [output dir] [--open] [--name <filename>]
 *
 * Why this script exists: the canvas template is 45KB. Making the model read the template into
 * context and rewrite it is both expensive and error-prone, while a seed is usually only 1KB.
 * So the template stays in assets and the model only produces the seed.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE = path.resolve(HERE, '..', 'assets', 'canvas.html');
const MARKER = 'window.__UI_CANVAS_SEED__ = null;';
const DEVS = { desktop: 12, tablet: 8, mobile: 4 };

/* ---------- args ---------- */
const argv = process.argv.slice(2);
const flags = new Set(argv.filter((a) => a.startsWith('--')));
const positional = argv.filter((a) => !a.startsWith('--'));
const nameIdx = argv.indexOf('--name');
const outName = nameIdx >= 0 && argv[nameIdx + 1] ? argv[nameIdx + 1] : 'ui-canvas.html';

if (!positional.length) {
  console.error('usage: node make-canvas.mjs <seed.json|-> [output dir] [--open] [--name <filename>]');
  console.error('  pass - as the seed to read it from stdin');
  process.exit(1);
}

const seedArg = positional[0];
const outDir = path.resolve(positional[1] || process.cwd());

/* ---------- read seed ---------- */
let raw;
try {
  raw = seedArg === '-' ? fs.readFileSync(0, 'utf8') : fs.readFileSync(path.resolve(seedArg), 'utf8');
} catch (e) {
  console.error('cannot read seed file: ' + seedArg + '\n' + e.message);
  process.exit(1);
}

let seed;
try {
  // Many tools on Windows (including PowerShell 5.1's Set-Content -Encoding UTF8) write a BOM,
  // and JSON.parse then reports a syntax error unrelated to the real problem, so strip it first.
  seed = JSON.parse(raw.replace(/^\uFEFF/, ''));
} catch (e) {
  console.error('seed is not valid JSON: ' + e.message);
  process.exit(1);
}

/* ---------- validate seed (fail early; never hand back an empty canvas) ---------- */
const problems = [];
if (!seed || typeof seed !== 'object' || Array.isArray(seed)) problems.push('seed must be an object');
if (!Array.isArray(seed.screens) || !seed.screens.length) problems.push('seed needs a non-empty screens array');
(seed.screens || []).forEach((s, i) => {
  if (!Array.isArray(s.blocks)) problems.push(`screens[${i}] needs a blocks array`);
});
if (problems.length) {
  console.error('seed validation failed:\n  - ' + problems.join('\n  - '));
  process.exit(1);
}

/* ---------- fill in defaults ---------- */
seed.version = seed.version || 1;
// every project's canvas needs its own ID, or separate projects share one localStorage draft
if (!seed.canvasId || seed.canvasId === 'draft') {
  seed.canvasId = 'c' + Math.random().toString(36).slice(2, 8);
}
seed.meta = Object.assign({ title: 'Untitled system', device: 'desktop', rowHeight: 32, gap: 6, userNotes: '' }, seed.meta || {});
if (!DEVS[seed.meta.device]) seed.meta.device = 'desktop';

const fallbackDev = seed.meta.device;
let clamped = 0;
seed.screens = seed.screens.map((s, i) => {
  // device is per screen: a shop-floor page runs on a phone, the admin dashboard on a desktop — mixing them in one system is normal.
  const dev = DEVS[s.device] ? s.device : fallbackDev;
  const c = DEVS[dev];
  return {
    id: s.id || 's' + (i + 1),
    name: s.name || 'Screen ' + (i + 1),
    note: s.note || '',
    device: dev,
    blocks: (s.blocks || []).map((b, j) => {
      const w = Math.max(1, Math.min(c, Number(b.w) || 4));
      let x = Math.max(0, Number(b.x) || 0);
      if (x + w > c) { x = Math.max(0, c - w); clamped++; }
      return {
        id: b.id || `b${i + 1}_${j + 1}`,
        type: b.type || 'section',
        label: b.label || '',
        note: b.note || '',
        x,
        y: Math.max(0, Number(b.y) || 0),
        w,
        h: Math.max(1, Number(b.h) || 4),
      };
    }),
  };
});
if (clamped) console.log(`heads up: ${clamped} block(s) ran past their screen's column count and were pulled back in.`);

/* ---------- inject into template ---------- */
let html;
try {
  html = fs.readFileSync(TEMPLATE, 'utf8');
} catch (e) {
  console.error('cannot read canvas template: ' + TEMPLATE + '\n' + e.message);
  process.exit(1);
}
if (!html.includes(MARKER)) {
  console.error('seed marker not found in the template, it may have been modified: ' + MARKER);
  process.exit(1);
}
html = html.replace(MARKER, 'window.__UI_CANVAS_SEED__ = ' + JSON.stringify(seed) + ';');

fs.mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, outName);
fs.writeFileSync(outPath, html, 'utf8');

const blocks = seed.screens.reduce((n, s) => n + s.blocks.length, 0);
const devList = [...new Set(seed.screens.map((s) => s.device))].join('+');
console.log('generated: ' + outPath);
console.log(`canvas ID ${seed.canvasId} · ${seed.screens.length} screens · ${blocks} blocks · devices ${devList}`);
if (seed.screens.length > 1 && devList.includes('+')) {
  console.log('(each screen can use a different device — switch one with Desktop/Tablet/Mobile at the top of the canvas)');
}

/* ---------- open ---------- */
if (flags.has('--open')) {
  const cmd = process.platform === 'win32' ? 'explorer'
            : process.platform === 'darwin' ? 'open' : 'xdg-open';
  // explorer only handles a file:/// URL reliably; a bare path gets treated as relative
  const target = process.platform === 'win32'
    ? 'file:///' + outPath.replace(/\\/g, '/')
    : outPath;
  execFile(cmd, [target], (err) => {
    if (err) console.error('could not open it automatically, open it manually: ' + outPath);
  });
  console.log('Opened in your browser. When you are done, click "Export JSON" in the top right, select all, copy, and paste it back into the chat.');
} else {
  console.log('open it: ' + outPath);
}
