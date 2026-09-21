// Helpers for turning the shipped canvas template into an instrumented test page.
//
// Every suite works the same way: take assets/canvas.html, optionally inject a
// seed and a fake navigator.language, append a probe script that drives the real
// UI and records assertions, then read the results out of the rendered DOM.
// Nothing is stubbed: the probes call the same functions the buttons do.
import fs from 'node:fs';

const MARKER = 'window.__UI_CANVAS_SEED__ = null;';

export function loadCanvas(canvasPath) {
  const html = fs.readFileSync(canvasPath, 'utf8');
  if (!html.includes(MARKER)) {
    throw new Error('Canvas template is missing the seed marker (' + MARKER + '). Was it edited by hand?');
  }
  return html;
}

export function withSeed(html, seed) {
  if (!seed) return html;
  return html.replace(MARKER, 'window.__UI_CANVAS_SEED__ = ' + JSON.stringify(seed) + ';');
}

/** Force navigator.language so language resolution is deterministic, not machine-dependent. */
export function withNavLang(html, tag) {
  if (!tag) return html;
  const override = '<script>Object.defineProperty(navigator,"language",{value:'
    + JSON.stringify(tag) + ',configurable:true});<' + '/script>';
  return html.replace('</head>', override + '</head>');
}

export function withProbe(html, probeSource) {
  return html.replace('</body>', '<script>' + probeSource + '<' + '/script></body>');
}

/** Build one instrumented page. */
export function buildPage(html, { seed, navLang, probe }) {
  return withProbe(withNavLang(withSeed(html, seed), navLang), probe);
}

/**
 * Shared preamble for probe scripts. Provides ok() plus pointer/keyboard event
 * helpers that drive the real handlers, and guarantees results are reported even
 * when a probe throws midway.
 */
export const probePreamble = `
var R = [];
function ok(n, c, d) { R.push({ t: n, p: !!c, d: d === undefined ? '' : String(d) }); }
function pe(type, x, y) {
  return new PointerEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true,
    pointerId: 1, pointerType: 'mouse', isPrimary: true });
}
function pd(el, x, y) { el.dispatchEvent(pe('pointerdown', x, y)); }
function mv(x, y) { window.dispatchEvent(pe('pointermove', x, y)); }
function up(x, y) { window.dispatchEvent(pe('pointerup', x, y)); }
function key(k, mods) {
  window.dispatchEvent(new KeyboardEvent('keydown',
    Object.assign({ key: k, bubbles: true, cancelable: true }, mods || {})));
}
`;

export const probeEpilogue = `
(function () {
  var d = document.createElement('div');
  d.id = 'TESTOUT';
  d.textContent = JSON.stringify(R);
  document.body.appendChild(d);
})();
`;

/** Wrap a probe body in the preamble/epilogue and a try/catch that still reports. */
export function probe(body) {
  return `(function () {
  var done = false;
  function run() {
    if (done) return;
    done = true;
${probePreamble}
    try {
${body}
    } catch (e) {
      R.push({ t: 'EXCEPTION', p: false, d: e.message + ' | ' + e.stack });
    }
${probeEpilogue}
  }
  // Defer past the first layout pass: boot() re-measures and re-renders inside a
  // requestAnimationFrame, so a probe reading geometry synchronously would see
  // pre-layout values rather than what the user gets.
  //
  // Both triggers are needed. requestAnimationFrame is the correct one, but it does
  // not fire in every headless configuration — when it does not, a probe built on it
  // alone silently produces no results at all, which is the least debuggable failure
  // this harness can have. The timer is the backstop, and the guard makes whichever
  // arrives first the only one that runs.
  requestAnimationFrame(function () { setTimeout(run, 0); });
  setTimeout(run, 60);
})();`;
}
