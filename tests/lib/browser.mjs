// Locate a Chromium-based browser and drive it headlessly.
//
// stdout/stderr are redirected straight to file descriptors instead of using
// pipes. Pipes are the default for child_process and are blocked in some
// sandboxed environments (EPERM on named pipes); file redirection also avoids
// maxBuffer limits on large DOM dumps.
import fs from 'node:fs';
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

/**
 * Load a page headlessly and return its serialized DOM.
 * `url` is a plain filesystem path; an optional query string is appended.
 */
export function runPage(browser, filePath, opts = {}) {
  const {
    profileDir, query = '', virtualTimeMs = 5000, windowSize = '1500,1000', timeoutMs = 60000,
  } = opts;
  fs.mkdirSync(profileDir, { recursive: true });

  const outFile = path.join(profileDir, '__stdout.html');
  const errFile = path.join(profileDir, '__stderr.txt');
  const fdOut = fs.openSync(outFile, 'w');
  const fdErr = fs.openSync(errFile, 'w');

  const args = [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--user-data-dir=' + profileDir,
    '--virtual-time-budget=' + virtualTimeMs,
    '--window-size=' + windowSize,
    '--dump-dom',
    pathToFileURL(filePath).href + query,
  ];

  let status = null, timedOut = false;
  try {
    const res = spawnSync(browser, args, { stdio: ['ignore', fdOut, fdErr], timeout: timeoutMs });
    status = res.status;
    timedOut = res.error && res.error.code === 'ETIMEDOUT';
  } finally {
    fs.closeSync(fdOut);
    fs.closeSync(fdErr);
  }

  return {
    status,
    timedOut,
    dom: fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8') : '',
    stderr: fs.existsSync(errFile) ? fs.readFileSync(errFile, 'utf8') : '',
  };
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
