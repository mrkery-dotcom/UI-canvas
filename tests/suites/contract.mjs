// Contract suite: does the exported JSON faithfully describe what the user drew,
// and does a seed round-trip through load -> export -> re-import unchanged?
// This is the artifact the agent actually consumes, so it gets the strictest checks.
import { buildPage, probe } from '../lib/canvas.mjs';

const SEED = {
  version: 2,
  canvasId: 'contract1',
  meta: { title: 'Contract fixture', device: 'desktop', lang: 'en', cols: 24, majorCols: 12, rowHeight: 32, gap: 6,
          userNotes: 'overall still undecided' },
  screens: [
    {
      id: 's1', name: 'Orders', note: 'ops lands here first thing in the morning',
      device: 'desktop',
      blocks: [
        { id: 'b1', type: 'navbar', label: 'Nav', note: '', x: 0, y: 0, w: 24, h: 2 },
        { id: 'b2', type: 'sidebar', label: 'Nav rail', note: 'still undecided', x: 0, y: 2, w: 4, h: 8 },
        { id: 'b3', type: 'table', label: 'Orders', note: 'time descending by default', x: 4, y: 2, w: 20, h: 8 },
        { id: 'b4', type: 'kpi', label: 'Today', note: '', x: 4, y: 10, w: 6, h: 3 },
      ],
    },
    {
      id: 's2', name: 'Order detail', note: '', device: 'desktop',
      blocks: [{ id: 'b5', type: 'heading', label: 'SO-1', note: '', x: 0, y: 0, w: 12, h: 1 }],
    },
  ],
};

const probeBody = `
  ok('seed loads two screens', model && model.screens.length === 2, model && model.screens.length);
  ok('canvasId comes from the seed', model.canvasId === 'contract1', model.canvasId);
  ok('screen 1 has four blocks', screen().blocks.length === 4, screen().blocks.length);
  ok('block note survives load', screen().blocks[1].note === 'still undecided', screen().blocks[1].note);
  ok('screen note survives load', screen().note === 'ops lands here first thing in the morning', screen().note);
  ok('screen 2 has one block', model.screens[1].blocks.length === 1, model.screens[1].blocks.length);

  var j = exportJSON(), o = null;
  try { o = JSON.parse(j); } catch (e) { ok('export is valid JSON', false, e.message); }
  if (o) {
    ok('export top-level keys', JSON.stringify(Object.keys(o).sort()) ===
       JSON.stringify(['_note', 'canvasId', 'meta', 'screens', 'version']), Object.keys(o).join(','));
    ok('export version is schema v2', o.version === 2, o.version);
    ok('export meta.cols', o.meta.cols === 24, o.meta.cols);
    ok('export meta.majorCols', o.meta.majorCols === 12, o.meta.majorCols);
    ok('export meta.device', o.meta.device === 'desktop', o.meta.device);
    ok('export meta.userNotes', o.meta.userNotes === 'overall still undecided', o.meta.userNotes);
    ok('export carries both screens', o.screens.length === 2, o.screens.length);
    ok('export keeps fine-grid coordinates', o.screens[0].blocks[2].x === 4 && o.screens[0].blocks[2].y === 2 &&
       o.screens[0].blocks[2].w === 20 && o.screens[0].blocks[2].h === 8,
       JSON.stringify(o.screens[0].blocks[2]));
    ok('export keeps block notes', o.screens[0].blocks[2].note === 'time descending by default',
       o.screens[0].blocks[2].note);
    ok('export carries per-screen device', o.screens.every(function (s) { return s.device === 'desktop'; }),
       o.screens.map(function (s) { return s.device; }).join(','));
    ok('export carries per-screen fine and major cols',
       o.screens[0].cols === 24 && o.screens[0].majorCols === 12,
       o.screens[0].cols + '/' + o.screens[0].majorCols);

    var n = normalize(j);
    ok('round-trip preserves screens', n && n.screens.length === o.screens.length &&
       n.screens.every(function (s, i) {
         var p = o.screens[i];
         return s.name === p.name && s.note === p.note && s.device === p.device &&
                JSON.stringify(s.blocks) === JSON.stringify(p.blocks);
       }));
  }

  ok('overlaps detects a clash', overlaps({x:0,y:0,w:2,h:2},{x:1,y:1,w:2,h:2}) === true);
  ok('overlaps ignores edge contact', overlaps({x:0,y:0,w:2,h:2},{x:2,y:0,w:2,h:2}) === false);
  ok('seeded screen has no overlaps', overlapIds().size === 0, overlapIds().size);

  var fs1 = freeSlot(2, 2);
  ok('freeSlot returns an unoccupied area',
     !screen().blocks.some(function (b) { return overlaps(b, {x:fs1.x,y:fs1.y,w:2,h:2}); }),
     JSON.stringify(fs1));

  var mob = normalize({ canvasId: 'm1', meta: { device: 'mobile' },
    screens: [{ name: 'a', blocks: [{ type: 'navbar', x: 9, y: 0, w: 12, h: 2 }] }] });
  ok('legacy mobile migrates to Android with 8 fine cols', mob &&
     DEVICES[mob.screens[0].device].cols === 8 && mob.screens[0].device === 'android',
     mob && (mob.screens[0].device + '/' + DEVICES[mob.screens[0].device].cols));
  ok('legacy mobile import clamps width to 8 fine cells', mob && mob.screens[0].blocks[0].w === 8,
     mob && mob.screens[0].blocks[0].w);
  ok('legacy mobile import clamps x to 0', mob && mob.screens[0].blocks[0].x === 0,
     mob && mob.screens[0].blocks[0].x);

  var oldDesk = normalize({ version: 1, meta: { device: 'desktop' }, screens: [{
    device: 'desktop', blocks: [{ type: 'table', x: 3, y: 2, w: 9, h: 4 }] }] });
  ok('v1 desktop coordinates scale from major to fine columns',
     oldDesk && oldDesk.version === 2 && oldDesk.screens[0].blocks[0].x === 6 &&
     oldDesk.screens[0].blocks[0].w === 18,
     oldDesk && JSON.stringify(oldDesk.screens[0].blocks[0]));
  var modernPhone = normalize({ version: 2, meta: { device: 'ios' }, screens: [{
    device: 'ios', blocks: [{ type: 'button', x: 3, y: 1, w: 5, h: 1 }] }] });
  ok('v2 phone coordinates stay in fine cells',
     modernPhone && modernPhone.screens[0].device === 'ios' &&
     modernPhone.screens[0].blocks[0].x === 3 && modernPhone.screens[0].blocks[0].w === 5,
     modernPhone && JSON.stringify(modernPhone.screens[0].blocks[0]));

  ok('normalize rejects {}', normalize({}) === null);
  ok('normalize rejects a bare string', normalize('nope') === null);
  ok('normalize rejects empty screens', normalize({ screens: [] }) === null);
  ok('unknown block type falls back to its key',
     (function () { var m = normalize({ screens: [{ blocks: [{ type: 'zzz', x: 0, y: 0 }] }] });
       return m.screens[0].blocks[0].label === 'zzz'; })());

  ok('DOM renders the seeded blocks', document.querySelectorAll('.blk').length === 4,
     document.querySelectorAll('.blk').length);
  ok('palette lists 19 block types', document.querySelectorAll('#paletteItems .pitem').length === 19,
     document.querySelectorAll('#paletteItems .pitem').length);
  ok('palette does not duplicate on re-render',
     (function () { render(); render(); render();
       return document.querySelectorAll('#paletteItems .pitem').length === 19; })(),
     document.querySelectorAll('#paletteItems .pitem').length);
  ok('tabs show both screens', document.querySelectorAll('#tabs .tab').length === 2,
     document.querySelectorAll('#tabs .tab').length);

  var cw = getComputedStyle(frame).getPropertyValue('--colW');
  ok('--colW is set in px', /[0-9.]+px/.test(cw), cw);
  ok('--colW is numerically sane', parseFloat(cw) > 20 && parseFloat(cw) < 400, cw);
  ok('--rows is set', parseFloat(getComputedStyle(frame).getPropertyValue('--rows')) >= 12,
     getComputedStyle(frame).getPropertyValue('--rows'));
  ok('first block has a real on-screen width',
     frame.querySelector('.blk').getBoundingClientRect().width > 20,
     frame.querySelector('.blk').getBoundingClientRect().width);
  var bounds = (function () { var fr = frame.getBoundingClientRect(), worst = null;
    Array.prototype.forEach.call(frame.querySelectorAll('.blk'), function (e) {
      var r = e.getBoundingClientRect(), over = Math.max(r.right - fr.right, r.bottom - fr.bottom);
      if (!worst || over > worst.over) worst = { id: e.dataset.id, over: over, right: r.right - fr.right, bottom: r.bottom - fr.bottom };
    });
    return { ok: worst.over <= 1, detail: JSON.stringify(worst) }; })();
  ok('blocks stay inside the canvas', bounds.ok, bounds.ok ? '' : bounds.detail);
`;

export default {
  name: 'contract',
  description: 'exported JSON fidelity, seed round-trip, clamping, rendering',
  cases: ({ canvas }) => [
    {
      id: 'seeded-roundtrip',
      desc: 'seeded two-screen canvas: load, export, re-import, render',
      html: buildPage(canvas, { seed: SEED, navLang: 'en-US', probe: probe(probeBody) }),
    },
  ],
};
