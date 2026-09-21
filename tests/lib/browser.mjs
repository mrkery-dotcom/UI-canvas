// Locate a Chromium-based browser and drive it headlessly.
//
// stdout/stderr are redirected straight to file descriptors instead of using
// pipes. Pipes are the default for child_process and are blocked in some
// sandboxed environments (EPERM on named pipes); file redirection also avoids
// maxBuffer limits on large DOM dumps.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const WIN = [
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Chromium/Application/chrome.exe'),
];
const MAC = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
];
const NIX = [
  '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium', '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge', '/snap/bin/chromium',
];

function onPath(name) {
  const probe = spawnSync(process.platform === 'win32' ? 'where' : 'which', [name],
    { stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' });
  if (probe.status !== 0) return null;
  const first = String(probe.stdout || '').split(/\r?\n/).find(Boolean);
  return first && fs.existsSync(first.trim()) ? first.trim() : null;
}

export function findBrowser(explicit) {
  if (explicit) {
    if (!fs.existsSync(explicit)) throw new Error('No browser at --browser path: ' + explicit);
    return explicit;
  }
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const list = process.platform === 'win32' ? WIN : process.platform === 'darwin' ? MAC : NIX;
  for (const c of list) if (c && fs.existsSync(c)) return c;
  for (const n of ['google-chrome', 'chromium', 'chromium-browser', 'chrome', 'msedge']) {
    const p = onPath(n);
    if (p) return p;
  }
  return null;
}

const COMMON_ARGS = [
  '--disable-gpu',
  '--no-first-run',
  '--no-default-browser-check',
  // Containers ship a tiny /dev/shm and Chrome crashes when it runs out.
  '--disable-dev-shm-usage',
];

// Chrome's own sandbox needs unprivileged user namespaces. Ubuntu 23.10+ and several
// container runtimes restrict those by default, and then headless Chrome does not
// start at all — which is exactly the situation on modern CI runners. Disabling the
// sandbox is a genuine downgrade, so it stays opt-in: the workflow sets the variable,
// local runs keep the sandbox on.
function sandboxArgs() {
  return process.env.UI_CANVAS_NO_SANDBOX === '1' ? ['--no-sandbox'] : [];
}

// `--headless=new` is the modern flag; older builds only understand `--headless`.
const HEADLESS_VARIANTS = [['--headless=new'], ['--headless']];

/**
 * Decide once which headless flag actually works here, by rendering a page whose
 * only job is to exercise the deferred-script pattern the probes depend on: either
 * requestAnimationFrame or a timer appends a marker.
 *
 * Per-case fallback on "empty DOM" is not enough, because the interesting failure is
 * a page that renders fine but whose deferred script never runs — that produces a
 * full DOM and zero results. Better to find out once, before running every case.
 */
export function pickHeadless(browser, workDir) {
  fs.mkdirSync(workDir, { recursive: true });
  const probeFile = path.join(workDir, '__headless-probe.html');
  fs.writeFileSync(probeFile, '<!doctype html><html><body><script>'
    + 'var done=false;function run(){if(done)return;done=true;'
    + 'var d=document.createElement("div");d.id="RAF_AND_TIMER_OK";document.body.appendChild(d);}'
    + 'requestAnimationFrame(function(){setTimeout(run,0);});setTimeout(run,60);'
    + '<' + '/script></body></html>', 'utf8');

  const url = pathToFileURL(probeFile).href;
  const tried = [];
  for (const variant of HEADLESS_VARIANTS) {
    const r = spawnCaptured(browser, [
      ...variant, ...COMMON_ARGS, ...sandboxArgs(),
      '--user-data-dir=' + path.join(workDir, '__headless-probe'),
      '--virtual-time-budget=3000', '--dump-dom', url,
    ], workDir, 30000);
    if (r.dom.includes('RAF_AND_TIMER_OK')) {
      return { ok: true, variant: variant[0], tried };
    }
    tried.push(variant[0] + ' (dom ' + r.dom.length + ' bytes, status ' + r.status + ')');
  }
  return { ok: false, variant: HEADLESS_VARIANTS[0][0], tried };
}

function spawnCaptured(browser, args, dir, timeoutMs) {
  const outFile = path.join(dir, '__stdout.txt');
  const errFile = path.join(dir, '__stderr.txt');
  const fdOut = fs.openSync(outFile, 'w');
  const fdErr = fs.openSync(errFile, 'w');
  let status = null, timedOut = false, spawnError = null;
  try {
    const res = spawnSync(browser, args, { stdio: ['ignore', fdOut, fdErr], timeout: timeoutMs });
    status = res.status;
    timedOut = !!(res.error && res.error.code === 'ETIMEDOUT');
    spawnError = res.error ? res.error.message : null;
  } finally {
    fs.closeSync(fdOut);
    fs.closeSync(fdErr);
  }
  return {
    status,
    timedOut,
    spawnError,
    argLine: args.join(' '),
    dom: fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8') : '',
    stderr: fs.existsSync(errFile) ? fs.readFileSync(errFile, 'utf8') : '',
  };
}

/** Can this browser actually start? Distinguishes "not installed" from "will not run". */
export function probeBrowser(browser) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ui-canvas-probe-'));
  try {
    const r = spawnCaptured(browser, ['--version'], dir, 20000);
    const first = (r.dom || '').trim().split(/\r?\n/)[0] || '';
    // Edge on a non-English Windows writes its version string in the system code page,
    // which arrives here as mojibake. Keep it readable rather than printing noise.
    const clean = first.replace(/[^\x20-\x7E]+/g, ' ').replace(/\s+/g, ' ').trim();
    return {
      ok: !!first || r.status === 0,
      version: clean || '(version output not readable)',
      status: r.status,
      stderr: r.stderr.slice(0, 400),
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Load a page headlessly and return its serialized DOM.
 * `filePath` is a filesystem path; an optional query string is appended.
 */
export function runPage(browser, filePath, opts = {}) {
  const {
    profileDir, query = '', virtualTimeMs = 5000, windowSize = '1500,1000',
    timeoutMs = 60000, headless = HEADLESS_VARIANTS[0][0],
  } = opts;
  fs.mkdirSync(profileDir, { recursive: true });
  const url = pathToFileURL(filePath).href + query;

  return spawnCaptured(browser, [
    headless, ...COMMON_ARGS, ...sandboxArgs(),
    '--user-data-dir=' + profileDir,
    '--virtual-time-budget=' + virtualTimeMs,
    '--window-size=' + windowSize,
    '--dump-dom', url,
  ], profileDir, timeoutMs);
}

/** Pull the JSON result array the in-page probe appends to <div id="TESTOUT">. */
export function extractResults(dom) {
  const m = /<div id="TESTOUT">([\s\S]*?)<\/div>/.exec(dom);
  if (!m) return null;
  const decoded = m[1]
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');   // last: do not double-decode
  try {
    const parsed = JSON.parse(decoded);
    return Array.isArray(parsed) ? parsed : null;
  } catch (e) {
    return null;
  }
}
