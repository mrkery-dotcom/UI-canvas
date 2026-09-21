// Contract suite: does the exported JSON faithfully describe what the user drew,
// and does a seed round-trip through load -> export -> re-import unchanged?
// This is the artifact the agent actually consumes, so it gets the strictest checks.
import { buildPage, probe } from '../lib/canvas.mjs';

const SEED = {
  version: 1,
  canvasId: 'contract1',
  meta: { title: 'Contract fixture', device: 'desktop', lang: 'en', rowHeight: 32, gap: 6,
          userNotes: 'overall still undecided' },
  screens: [
    {
      id: 's1', name: 'Orders', note: 'ops lands here first thing in the morning',
      device: 'desktop',
      blocks: [
        { id: 'b1', type: 'navbar', label: 'Nav', note: '', x: 0, y: 0, w: 12, h: 2 },
        { id: 'b2', type: 'sidebar', label: 'Nav rail', note: 'still undecided', x: 0, y: 2, w: 2, h: 8 },
        { id: 'b3', type: 'table', label: 'Orders', note: 'time descending by default', x: 2, y: 2, w: 10, h: 8 },
        { id: 'b4', type: 'kpi', label: 'Today', note: '', x: 2, y: 10, w: 3, h: 3 },
      ],
    },
    {
      id: 's2', name: 'Order detail', note: '', device: 'desktop',
      blocks: [{ id: 'b5', type: 'heading', label: 'SO-1', note: '', x: 0, y: 0, w: 6, h: 1 }],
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
    ok('export meta.cols', o.meta.cols === 12, o.meta.cols);
    ok('export meta.device', o.meta.device === 'desktop', o.meta.device);
    ok('export meta.userNotes', o.meta.userNotes === 'overall still undecided', o.meta.userNotes);
    ok('export carries both screens', o.screens.length === 2, o.screens.length);
    ok('export keeps coordinates', o.screens[0].blocks[2].x === 2 && o.screens[0].blocks[2].y === 2 &&
       o.screens[0].blocks[2].w === 10 && o.screens[0].blocks[2].h === 8,
       JSON.stringify(o.screens[0].blocks[2]));
    ok('export keeps block notes', o.screens[0].blocks[2].note === 'time descending by default',
       o.screens[0].blocks[2].note);
    ok('export carries per-screen device', o.screens.every(function (s) { return s.device === 'desktop'; }),
       o.screens.map(function (s) { return s.device; }).join(','));
    ok('export carries per-screen cols', o.screens[0].cols === 12, o.screens[0].cols);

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
  ok('legacy mobile import clamps width to 4', mob && mob.screens[0].blocks[0].w === 4,
     mob && mob.screens[0].blocks[0].w);
  ok('legacy mobile import clamps x to 0', mob && mob.screens[0].blocks[0].x === 0,
     mob && mob.screens[0].blocks[0].x);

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
  ok('blocks stay inside the canvas',
     (function () { var fr = frame.getBoundingClientRect();
       return Array.prototype.every.call(frame.querySelectorAll('.blk'), function (e) {
         var r = e.getBoundingClientRect();
         return r.right <= fr.right + 1 && r.bottom <= fr.bottom + 1; }); })());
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
