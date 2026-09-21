#!/usr/bin/env node
// Test runner for ui-canvas.
//
//   node tests/run.mjs [--suite contract|interaction|persistence|language]
//                      [--browser /path/to/chrome] [--keep] [--quiet]
//
// Drives the real canvas in a headless Chromium browser. Nothing is mocked: the
// probes dispatch genuine pointer and keyboard events at the shipped handlers and
// read the resulting model back out.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findBrowser, runPage, extractResults } from './lib/browser.mjs';
import { loadCanvas } from './lib/canvas.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const CANVAS = path.join(ROOT, 'assets', 'canvas.html');
const ALL_SUITES = ['contract', 'language', 'interaction', 'persistence', 'pipeline'];

const argv = process.argv.slice(2);
const flag = (name) => argv.includes('--' + name);
const opt = (name) => {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : null;
};

const only = opt('suite');
const quiet = flag('quiet');
const keep = flag('keep');

const suites = only ? [only] : ALL_SUITES;
for (const s of suites) {
  if (!ALL_SUITES.includes(s)) {
    console.error('Unknown suite: ' + s + '\nAvailable: ' + ALL_SUITES.join(', '));
    process.exit(2);
  }
}

let browser;
try {
  browser = findBrowser(opt('browser'));
} catch (e) {
  console.error(e.message);
  process.exit(2);
}
if (!browser) {
  console.error('No Chromium-based browser found.\n'
    + 'Install Chrome/Chromium/Edge, or point at one explicitly:\n'
    + '  node tests/run.mjs --browser "/path/to/chrome"\n'
    + 'or set CHROME_PATH.');
  process.exit(2);
}

let canvas;
try {
  canvas = loadCanvas(CANVAS);
} catch (e) {
  console.error(e.message);
  process.exit(2);
}

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-canvas-tests-'));
if (!quiet) console.log('browser : ' + browser + '\ncanvas  : ' + CANVAS + '\ntmp     : ' + tmpRoot + '\n');

let totalPass = 0, totalCount = 0, failedCases = 0, crashed = 0;
const failures = [];

for (const name of suites) {
  const mod = await import('./suites/' + name + '.mjs');
  const suite = mod.default;
  const suiteDir = path.join(tmpRoot, name);
  fs.mkdirSync(suiteDir, { recursive: true });

  if (!quiet) console.log('── ' + suite.name + ' ── ' + suite.description);

  // ctx is handed to setup() and cases(). A suite may build its own fixture files
  // (for example by running scripts/make-canvas.mjs) and return paths from setup().
  const ctx = { canvas, root: ROOT, suiteDir, tmpRoot };
  const extra = suite.setup ? await suite.setup(ctx) : {};
  if (extra && typeof extra !== 'object') throw new Error(suite.name + ': setup() must return an object');

  const cases = suite.cases(Object.assign({}, ctx, extra));
  for (const c of cases) {
    // A case either carries html to write, or points at a file a setup step produced.
    const file = c.file || path.join(suiteDir, c.id + '.html');
    if (c.html) fs.writeFileSync(file, c.html, 'utf8');
    // Sequential cases in a suite can share a browser profile when the suite is
    // testing persistence across page loads; otherwise every case gets a clean one.
    const profileDir = suite.sharedProfile
      ? path.join(suiteDir, '__profile')
      : path.join(suiteDir, c.id + '.profile');

    const run = runPage(browser, file, {
      profileDir, query: c.query || '', windowSize: c.windowSize || '1500,1000',
    });
    const results = extractResults(run.dom);

    if (!results) {
      crashed++;
      console.log('  XX  ' + c.desc + '  — no results (page never reported). '
        + (run.timedOut ? 'timed out. ' : '') + 'stdout bytes: ' + run.dom.length);
      const firstErr = (run.stderr || '').split(/\r?\n/).filter(l => /ERROR|Uncaught|SyntaxError/.test(l))[0];
      if (firstErr) console.log('        ' + firstErr.trim().slice(0, 200));
      continue;
    }

    const passed = results.filter(r => r.p).length;
    totalPass += passed;
    totalCount += results.length;
    const bad = results.filter(r => !r.p);
    if (bad.length) {
      failedCases++;
      console.log('  XX  ' + c.desc + '  ' + passed + '/' + results.length);
      for (const b of bad) {
        console.log('        x ' + b.t + (b.d ? '  ->  ' + b.d : ''));
        failures.push(suite.name + ' / ' + c.desc + ' / ' + b.t);
      }
    } else if (!quiet) {
      console.log('  OK  ' + c.desc + '  ' + passed + '/' + results.length);
    }
  }
  if (!quiet) console.log('');
}

if (!keep) fs.rmSync(tmpRoot, { recursive: true, force: true });

console.log('════════════════════════════════════════');
console.log('  ' + totalPass + ' / ' + totalCount + ' assertions passed'
  + (failedCases ? '   (' + failedCases + ' case(s) with failures)' : '')
  + (crashed ? '   (' + crashed + ' case(s) never ran)' : ''));
console.log('════════════════════════════════════════');
process.exit(totalPass === totalCount && crashed === 0 && totalCount > 0 ? 0 : 1);
