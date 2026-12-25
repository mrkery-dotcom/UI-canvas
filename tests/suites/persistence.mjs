// Persistence suite: does the user's work survive closing and reopening the file?
//
// This is the failure mode that costs the most and shows the least: nothing errors,
// the page just comes up empty. It covers all three canvasId resolution paths,
// because each one stores the draft under a different key.
//
// Cases run in order against a single shared browser profile, since the point is
// state carried from one page load to the next.
import { buildPage, probe } from '../lib/canvas.mjs';

const mkSeed = (title, extra) => Object.assign({
  version: 2,
  meta: { title, device: 'desktop', lang: 'en', rowHeight: 32, gap: 6, userNotes: '' },
  screens: [{
    id: 's1', name: 'S1', note: '', device: 'desktop',
    blocks: [
      { id: 'b1', type: 'navbar', label: 'Nav', x: 0, y: 0, w: 24, h: 2 },
      { id: 'b2', type: 'table', label: 'Orders', x: 0, y: 2, w: 16, h: 8 },
    ],
  }],
}, extra || {});

const seedExplicit = mkSeed('Explicit id', { canvasId: 'explicit1' });
const seedNoIdA = mkSeed('No id A');
const seedNoIdB = mkSeed('No id B');

const IMPORT_PAYLOAD = JSON.stringify({
  version: 2,
  meta: { title: 'Imported', device: 'desktop', lang: 'en', rowHeight: 32, gap: 6, userNotes: '' },
  screens: [{
    id: 's1', name: 'S1', note: '', device: 'desktop',
    blocks: [
      { id: 'b1', type: 'navbar', label: 'Nav', x: 0, y: 0, w: 24, h: 2 },
      { id: 'b2', type: 'table', label: 'Orders', x: 0, y: 2, w: 16, h: 8 },
    ],
  }],
});

const editProbe = (x, label) => `
  var b = screen().blocks[1];
  b.x = ${x}; b.w = 5; b.label = ${JSON.stringify(label)};
  render(); layout(); save();
  ok('edit applied to the model', b.x === ${x} && b.label === ${JSON.stringify(label)});
  ok('draft is writable', (function () {
    try { localStorage.setItem('__probe', '1'); var v = localStorage.getItem('__probe') === '1';
          localStorage.removeItem('__probe'); return v; } catch (e) { return false; } })());
  ok('canvasId is resolved before saving', !!model.canvasId, model.canvasId);
`;

const restoreProbe = (x, label) => `
  ok('canvasId resolved on reload', !!model.canvasId, model.canvasId);
  ok('block count restored', screen().blocks.length === 2, screen().blocks.length);
  ok('x restored from draft', screen().blocks[1].x === ${x}, 'x=' + screen().blocks[1].x);
  ok('label restored from draft', screen().blocks[1].label === ${JSON.stringify(label)},
     screen().blocks[1].label);
`;

const untouchedProbe = `
  ok('a different seed does not inherit the other draft',
     screen().blocks[1].x === 0 && screen().blocks[1].label === 'Orders',
     'x=' + screen().blocks[1].x + ' label=' + screen().blocks[1].label);
`;

export default {
  name: 'persistence',
  description: 'drafts survive reload across all three canvasId resolution paths',
  sharedProfile: true,
  cases: ({ canvas }) => [
    {
      id: '01-import-bare',
      desc: 'bare template, import JSON without a canvasId, then edit',
      html: buildPage(canvas, {
        navLang: 'en-US',
        probe: probe(`
          ok('bare template starts as the starter canvas', model.screens.length === 1, model.screens.length);
          document.querySelector('#importBtn').click();
          ok('import dialog opens', !document.querySelector('#overlay').hidden);
          ok('import dialog offers pasting', !!document.querySelector('#ioText'));
          ok('import dialog offers a file picker', !!document.querySelector('#ioFile'));
          document.querySelector('#ioText').value = ${JSON.stringify(IMPORT_PAYLOAD)};
          document.querySelector('#ioLoad').click();
          ok('import dialog closes', document.querySelector('#overlay').hidden === true);
          ok('import loaded both blocks', screen().blocks.length === 2, screen().blocks.length);
          ok('import without an id mints one', !!model.canvasId, model.canvasId);
          ok('import re-rendered the DOM', frame.querySelectorAll('.blk').length === 2,
             frame.querySelectorAll('.blk').length);
          var before = JSON.stringify(model.screens);
          document.querySelector('#importBtn').click();
          document.querySelector('#ioText').value = '{ not json';
          window.alert = function () {};
          document.querySelector('#ioLoad').click();
          ok('malformed JSON leaves the canvas untouched', JSON.stringify(model.screens) === before);
          document.querySelector('#dlgClose').click();
        ` + editProbe(5, 'Edited after import')),
      }),
    },
    {
      id: '02-import-reload',
      desc: 'reopen the bare template: the imported draft comes back',
      html: buildPage(canvas, { navLang: 'en-US', probe: probe(restoreProbe(5, 'Edited after import')) }),
    },
    {
      id: '03-explicit-id-edit',
      desc: 'seed with an explicit canvasId, then edit',
      html: buildPage(canvas, { seed: seedExplicit, navLang: 'en-US', probe: probe(editProbe(7, 'Edited with explicit id')) }),
    },
    {
      id: '04-explicit-id-reload',
      desc: 'reopen a seed with an explicit canvasId: the draft comes back',
      html: buildPage(canvas, { seed: seedExplicit, navLang: 'en-US', probe: probe(restoreProbe(7, 'Edited with explicit id')) }),
    },
    {
      id: '05-fingerprint-edit',
      desc: 'seed with no canvasId (text-substitution injection path), then edit',
      html: buildPage(canvas, { seed: seedNoIdA, navLang: 'en-US', probe: probe(editProbe(9, 'Edited via fingerprint')) }),
    },
    {
      id: '06-fingerprint-reload',
      desc: 'reopen that identical seed: the draft comes back under the same fingerprint',
      html: buildPage(canvas, { seed: seedNoIdA, navLang: 'en-US', probe: probe(restoreProbe(9, 'Edited via fingerprint')) }),
    },
    {
      id: '07-fingerprint-isolation',
      desc: 'a different seed without an id must not inherit the other draft',
      html: buildPage(canvas, { seed: seedNoIdB, navLang: 'en-US', probe: probe(untouchedProbe) }),
    },
  ],
};
