// Interaction suite: the gestures a user actually performs. Every assertion goes
// through the shipped event handlers via synthetic pointer/keyboard events, so a
// regression in snapping, clamping, or undo is caught here rather than by hand.
import { buildPage, probe } from '../lib/canvas.mjs';

const SEED = {
  version: 2, canvasId: 'interact1',
  meta: { title: 'Interaction fixture', device: 'desktop', lang: 'en', rowHeight: 32, gap: 6, userNotes: '' },
  screens: [{
    id: 's1', name: 'Fixture', note: '', device: 'desktop',
    blocks: [
      { id: 'b1', type: 'navbar', label: 'Nav', x: 0, y: 0, w: 24, h: 2 },
      { id: 'b2', type: 'sidebar', label: 'Rail', x: 0, y: 2, w: 4, h: 8 },
      { id: 'b3', type: 'table', label: 'Table', x: 4, y: 2, w: 12, h: 8 },
      { id: 'b4', type: 'kpi', label: 'Metric', x: 16, y: 2, w: 8, h: 3 },
    ],
  }],
};

const SEED_JSON = JSON.stringify(JSON.stringify(SEED));

const body = `
  var SEED = ${SEED_JSON};
  var ROW_H = 32, GAP = 6;
  function reset() { model = normalize(SEED); cur = 0; selId = null; history = []; render(); layout(); }
  function el(id) { return frame.querySelector('.blk[data-id="' + id + '"]'); }
  function blk(id) { return screen().blocks.filter(function (b) { return b.id === id; })[0]; }
  function SC() { return M.colW + GAP; }
  function SR() { return ROW_H + GAP; }
  function noOverflow() {
    var fr = frame.getBoundingClientRect(), bad = 0;
    Array.prototype.forEach.call(frame.querySelectorAll('.blk'), function (e) {
      var r = e.getBoundingClientRect();
      if (r.right > fr.right + 1 || r.bottom > fr.bottom + 1) bad++;
    });
    return bad;
  }

  /* ---- drag to move ---- */
  reset();
  var b = blk('b2'), x0 = b.x, y0 = b.y, e = el('b2'), r = e.getBoundingClientRect();
  var sx = r.left + 22, sy = r.top + 9;
  pd(e, sx, sy); mv(sx + SC(), sy + SR()); up(sx + SC(), sy + SR());
  ok('drag right 1 fine cell updates x', b.x === x0 + 1, b.x + ' vs ' + (x0 + 1));
  ok('drag down 1 cell updates y', b.y === y0 + 1, b.y + ' vs ' + (y0 + 1));

  /* ---- undo restores a drag ---- */
  ok('drag pushed one undo snapshot', history.length === 1, history.length);
  undo();
  ok('undo restores position', blk('b2').x === x0 && blk('b2').y === y0,
     blk('b2').x + ',' + blk('b2').y);

  /* ---- left edge clamp ---- */
  reset(); b = blk('b2'); e = el('b2'); r = e.getBoundingClientRect();
  pd(e, r.left + 22, r.top + 9); mv(r.left + 22 - 9999, r.top + 9); up(r.left + 22 - 9999, r.top + 9);
  ok('dragging far left clamps x to 0', b.x === 0, b.x);
  ok('dragging far left leaves y alone', b.y === 2, b.y);

  /* ---- top edge clamp ---- */
  reset(); b = blk('b3'); e = el('b3'); r = e.getBoundingClientRect();
  pd(e, r.left + 20, r.top + 40); mv(r.left + 20, r.top + 40 - 9999); up(r.left + 20, r.top + 40 - 9999);
  ok('dragging far up clamps y to 0', b.y === 0, b.y);

  /* ---- right edge clamp ---- */
  reset(); b = blk('b4'); var w0 = b.w; e = el('b4'); r = e.getBoundingClientRect();
  pd(e, r.left + 20, r.top + 9); mv(r.left + 20 + 9999, r.top + 9); up(r.left + 20 + 9999, r.top + 9);
  ok('dragging far right clamps x to cols - w', b.x === cols() - w0, b.x + ' want ' + (cols() - w0));
  ok('dragging far right does not resize', b.w === w0, b.w);

  /* ---- corner resize ---- */
  reset(); b = blk('b3'); var bw = b.w, bh = b.h; e = el('b3');
  var hd = e.querySelector('.rz-se'), hr = hd.getBoundingClientRect();
  var hx = hr.left + 2, hy = hr.top + 2;
  pd(hd, hx, hy); mv(hx + SC() * 2, hy + SR() * 2); up(hx + SC() * 2, hy + SR() * 2);
  ok('corner resize grows width by 2', b.w === bw + 2, b.w + ' vs ' + (bw + 2));
  ok('corner resize grows height by 2', b.h === bh + 2, b.h + ' vs ' + (bh + 2));
  ok('corner resize leaves x alone', b.x === 4, b.x);

  /* ---- resize floor ---- */
  reset(); b = blk('b3'); e = el('b3');
  hd = e.querySelector('.rz-se'); hr = hd.getBoundingClientRect(); hx = hr.left + 2; hy = hr.top + 2;
  pd(hd, hx, hy); mv(hx - 9999, hy - 9999); up(hx - 9999, hy - 9999);
  ok('resize floors width at 1 fine cell', b.w === 1, b.w);
  ok('resize floors height at 1', b.h === 1, b.h);

  /* ---- edge handle is one-axis only ---- */
  reset(); b = blk('b3'); bw = b.w; bh = b.h; e = el('b3');
  hd = e.querySelector('.rz-e'); hr = hd.getBoundingClientRect(); hx = hr.left + 2; hy = hr.top + 10;
  pd(hd, hx, hy); mv(hx + SC(), hy + SR() * 3); up(hx + SC(), hy + SR() * 3);
  ok('east handle grows width by 1', b.w === bw + 1, b.w);
  ok('east handle ignores vertical drag', b.h === bh, b.h);

  /* ---- drag from the palette onto a target cell ---- */
  reset(); var n0 = screen().blocks.length;
  var item = document.querySelector('.pitem[data-type="chart"]');
  var ir = item.getBoundingClientRect(), fr = frame.getBoundingClientRect();
  var ix = ir.left + 30, iy = ir.top + 8;
  pd(item, ix, iy);
  var tx = fr.left + 4.5 * SC(), ty = fr.top + 6.5 * SR();
  mv(tx, ty); up(tx, ty);
  ok('palette drag adds one block', screen().blocks.length === n0 + 1, screen().blocks.length);
  var nb = screen().blocks[screen().blocks.length - 1];
  ok('palette drag lands on target column', nb.x === 4, nb.x);
  ok('palette drag lands on target row', nb.y === 6, nb.y);
  ok('palette drag uses the right type', nb.type === 'chart', nb.type);

  /* ---- click the palette (no movement) adds to a free slot ---- */
  reset(); n0 = screen().blocks.length;
  item = document.querySelector('.pitem[data-type="list"]');
  ir = item.getBoundingClientRect(); ix = ir.left + 30; iy = ir.top + 8;
  pd(item, ix, iy); up(ix, iy);
  ok('palette click adds one block', screen().blocks.length === n0 + 1, screen().blocks.length);
  var lb = screen().blocks[screen().blocks.length - 1];
  ok('palette click avoids overlapping', !screen().blocks.some(function (o) { return o !== lb && overlaps(o, lb); }),
     JSON.stringify({ x: lb.x, y: lb.y, w: lb.w, h: lb.h }));

  /* ---- dropping outside the canvas adds nothing ---- */
  reset(); n0 = screen().blocks.length;
  item = document.querySelector('.pitem[data-type="map"]');
  ir = item.getBoundingClientRect(); ix = ir.left + 30; iy = ir.top + 8;
  var fr2 = frame.getBoundingClientRect();
  var ox = fr2.right + 60, oy = fr2.top + 80;
  pd(item, ix, iy); mv(ox, oy); up(ox, oy);
  ok('release point really is outside the canvas', ox > fr2.right, ox + ' vs ' + fr2.right);
  ok('dropping outside adds nothing', screen().blocks.length === n0, screen().blocks.length);
  ok('drop highlight is cleared afterwards', !frame.classList.contains('drop'), frame.className);

  /* ---- keyboard nudge ---- */
  reset(); selId = 'b2'; renderFrame();
  b = blk('b2'); x0 = b.x;
  key('ArrowRight');
  ok('arrow key nudges one fine cell', b.x === x0 + 1, b.x);
  key('ArrowRight', { shiftKey: true });
  ok('shift+arrow jumps one major column', b.x === x0 + 3, b.x);

  /* ---- delete ---- */
  reset(); selId = 'b4'; renderFrame(); n0 = screen().blocks.length;
  key('Delete');
  ok('Delete removes the selected block', screen().blocks.length === n0 - 1, screen().blocks.length);
  ok('Delete clears the selection', selId === null, selId);

  /* ---- shortcuts must not fire while typing ---- */
  reset(); selId = 'b2'; renderFrame(); b = blk('b2'); x0 = b.x;
  var inp = document.querySelector('#screenName'); inp.focus();
  key('ArrowRight');
  ok('arrow keys are ignored while an input has focus', b.x === x0, b.x);
  inp.blur();

  /* ---- switching device affects only the current screen ---- */
  reset();
  document.querySelector('#deviceSeg button[data-d="android"]').click();
  ok('switching to Android leaves no block past 8 fine columns',
     screen().blocks.filter(function (x) { return x.x + x.w > 8; }).length === 0);
  ok('switching device updates this screen', screenDevice() === 'android', screenDevice());
  ok('Android renders the phone shell and camera treatment',
     deviceShell.classList.contains('kind-phone') && deviceShell.classList.contains('device-android') &&
     deviceShell.classList.contains('platform-android') &&
     getComputedStyle(document.querySelector('.phoneBar')).display === 'flex');
  ok('switching device does not rewrite meta.device', model.meta.device === 'desktop', model.meta.device);
  var androidCoords = JSON.stringify(screen().blocks.map(function (x) { return [x.x, x.w]; }));
  document.querySelector('#deviceSeg button[data-d="ios"]').click();
  ok('Android and iPhone are distinct devices', screenDevice() === 'ios', screenDevice());
  ok('iPhone renders its own platform treatment',
     deviceShell.classList.contains('device-ios') && deviceShell.classList.contains('kind-phone') &&
     deviceShell.classList.contains('platform-ios') &&
     getComputedStyle(document.querySelector('.phoneBottom')).display === 'block');
  ok('switching between same-width phone platforms keeps fine coordinates',
     JSON.stringify(screen().blocks.map(function (x) { return [x.x, x.w]; })) === androidCoords);
  document.querySelector('#deviceSeg button[data-d="desktop"]').click();
  ok('switching back restores the screen device', screenDevice() === 'desktop', screenDevice());

  /* ---- canvas width follows the per-screen device ---- */
  reset();
  var wD = frame.getBoundingClientRect().width;
  document.querySelector('#deviceSeg button[data-d="android"]').click();
  var wA = frame.getBoundingClientRect().width;
  ok('Android canvas is narrower than desktop', wA < wD, wD.toFixed(0) + ' -> ' + wA.toFixed(0));
  ok('Android canvas is about 360px wide', Math.abs(wA - 360) < 3, wA.toFixed(1));
  ok('no block overflows after switching to Android', noOverflow() === 0, noOverflow());
  document.querySelector('#deviceSeg button[data-d="ios"]').click();
  var wI = frame.getBoundingClientRect().width;
  ok('iPhone canvas is wider than Android', wI > wA + 20, wA.toFixed(1) + ' -> ' + wI.toFixed(1));
  ok('iPhone canvas is about 390px wide', Math.abs(wI - 390) < 3, wI.toFixed(1));
  ok('no block overflows after switching to iPhone', noOverflow() === 0, noOverflow());
  document.querySelector('#deviceSeg button[data-d="tablet"]').click();
  var wT = frame.getBoundingClientRect().width;
  ok('tablet canvas is about 834px wide', Math.abs(wT - 834) < 3, wT.toFixed(1));
  ok('no block overflows on tablet', noOverflow() === 0, noOverflow());
  document.querySelector('#deviceSeg button[data-d="desktop"]').click();
  ok('no block overflows back on desktop', noOverflow() === 0, noOverflow());

  /* ---- multi-screen: width follows the screen's own device ---- */
  document.querySelector('#addScreen').click();
  document.querySelector('#deviceSeg button[data-d="ios"]').click();
  var w2 = frame.getBoundingClientRect().width;
  document.querySelectorAll('#tabs .tab')[0].click();
  var w1 = frame.getBoundingClientRect().width;
  ok('switching screens re-sizes the canvas to that screen device', w1 > w2 + 100,
     w1.toFixed(0) + ' vs ' + w2.toFixed(0));
  ok('no block overflows after switching screens', noOverflow() === 0, noOverflow());

  /* ---- per-screen device survives a JSON round-trip ---- */
  reset();
  document.querySelector('#addScreen').click();
  document.querySelector('#deviceSeg button[data-d="ios"]').click();
  var ex = JSON.parse(exportJSON());
  ok('export carries a device per screen',
     ex.screens[0].device === 'desktop' && ex.screens[1].device === 'ios',
     ex.screens.map(function (s) { return s.device; }).join(','));
  ok('export carries fine and major cols per screen',
     ex.screens[0].cols === 24 && ex.screens[0].majorCols === 12 &&
     ex.screens[1].cols === 8 && ex.screens[1].majorCols === 4,
     ex.screens.map(function (s) { return s.cols + '/' + s.majorCols; }).join(','));
  ok('meta.device mirrors the first screen only', ex.meta.device === 'desktop', ex.meta.device);
  var rt = normalize(exportJSON());
  ok('round-trip keeps per-screen devices',
     rt.screens[0].device === 'desktop' && rt.screens[1].device === 'ios',
     rt.screens.map(function (s) { return s.device; }).join(','));
  var legacy = normalize({ meta: { device: 'tablet' },
    screens: [{ name: 'legacy', blocks: [{ type: 'navbar', x: 9, y: 0, w: 12, h: 2 }] }] });
  ok('legacy data falls back to meta.device', legacy.screens[0].device === 'tablet',
     legacy.screens[0].device);
  ok('legacy tablet data migrates then clamps to 16 fine columns',
     DEVICES[legacy.screens[0].device].cols === 16 && legacy.screens[0].blocks[0].w === 16 &&
     legacy.screens[0].blocks[0].x === 0,
     JSON.stringify(legacy.screens[0].blocks[0]));

  /* ---- overlap detection ---- */
  reset();
  var t3 = blk('b3'); t3.x = 0; t3.y = 2;
  ok('overlapping blocks are detected', overlapIds().size === 2, overlapIds().size);
  render();
  ok('overlapping blocks get the overlap class',
     frame.querySelectorAll('.blk.overlap').length === 2, frame.querySelectorAll('.blk.overlap').length);

  /* ---- clicking empty space deselects ---- */
  reset(); selId = 'b2'; renderFrame();
  frame.dispatchEvent(pe('pointerdown', frame.getBoundingClientRect().left - 50, 5));
  ok('clicking empty space clears the selection', selId === null, selId);

  /* ---- per-block delete button ---- */
  reset(); n0 = screen().blocks.length;
  var del = el('b4').querySelector('.del'), dr = del.getBoundingClientRect();
  pd(del, dr.left + 2, dr.top + 2);
  ok('the block delete button removes the block', screen().blocks.length === n0 - 1, screen().blocks.length);
`;

export default {
  name: 'interaction',
  description: 'drag, resize, snapping, clamping, undo, keyboard, per-screen device',
  cases: ({ canvas }) => [
    {
      id: 'gestures',
      desc: 'all pointer and keyboard gestures against the shipped handlers',
      html: buildPage(canvas, { seed: SEED, navLang: 'en-US', probe: probe(body) }),
    },
  ],
};
