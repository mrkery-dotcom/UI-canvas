// Language suite: the canvas chrome ships in English and Chinese.
//
// Expectations are read out of the page's own LANGS table, so this suite never
// duplicates UI strings and cannot drift when copy changes. navigator.language is
// overridden per case so resolution is deterministic instead of machine-dependent.
import { buildPage, probe } from '../lib/canvas.mjs';

const mkSeed = (lang, id) => {
  const meta = { title: 'seeded', device: 'desktop', rowHeight: 32, gap: 6, userNotes: '' };
  if (lang) meta.lang = lang;
  return {
    version: 2, canvasId: id, meta,
    screens: [{
      id: 's1', name: 'S1', note: '', device: 'desktop',
      blocks: [{ id: 'b1', type: 'empty', label: 'E', x: 0, y: 0, w: 12, h: 6 }],
    }],
  };
};

const body = (want, navLang) => `
  var WANT = ${JSON.stringify(want)};
  var E = LANGS[WANT];
  ok('navigator.language override took effect', navigator.language === ${JSON.stringify(navLang)},
     navigator.language);
  ok('LANG resolved as expected', LANG === WANT, 'got=' + LANG + ' want=' + WANT);
  ok('T points at that language table', T === E);
  ok('html lang attribute', document.documentElement.lang === (WANT === 'zh' ? 'zh-CN' : 'en'),
     document.documentElement.lang);
  ok('document.title', document.title === E.title, document.title);
  ok('brand text', document.querySelector('.brand span').textContent === E.brand);
  ok('brand subtitle', document.querySelector('.brand small').textContent === E.brandSub);
  ok('export button label', document.querySelector('#exportBtn').textContent.trim() === E.exportBtn);
  ok('undo button label', document.querySelector('#undoBtn').textContent.trim() === E.undo);
  ok('add-screen button label', document.querySelector('#addScreen').textContent.trim() === E.addScreen);
  ok('screen name placeholder', document.querySelector('#screenName').placeholder === E.screenNamePlaceholder);
  ok('screen note placeholder', document.querySelector('#screenNote').placeholder === E.screenNotePlaceholder);
  ok('palette group heading', document.querySelector('#paletteItems .pgroup').textContent === E.group.structure,
     document.querySelector('#paletteItems .pgroup').textContent);
  ok('palette type name', document.querySelector('#paletteItems .pitem b').textContent === E.types.navbar);
  ok('palette size badge is language-independent',
     document.querySelector('#paletteItems .pitem span').textContent === '24×2');
  ok('Android device label', document.querySelector('#deviceSeg button[data-d="android"]').textContent === E.device.android);
  ok('iPhone device label', document.querySelector('#deviceSeg button[data-d="ios"]').textContent === E.device.ios);
  ok('device segment tooltip', document.querySelector('#deviceSeg button[data-d="ios"]').title === E.deviceTitle);
  var insp = document.querySelector('#inspector').textContent;
  ok('inspector heading', insp.indexOf(E.props) >= 0);
  ok('inspector empty-state text', insp.indexOf(E.noSelection) >= 0);
  ok('inspector page-notes label', insp.indexOf(E.pageNotesLabel) >= 0);
  ok('status bar overlap text', document.querySelector('#status').textContent.indexOf(E.statusNoOverlap) >= 0);
  var em = document.querySelector('.wf-empty');
  ok('empty-state marker follows the language', em && em.dataset.l === E.emptyMark, em ? em.dataset.l : 'missing');

  var ex = JSON.parse(exportJSON());
  ok('exported _note language', ex._note === E.exportNote, ex._note.slice(0, 28));
  ok('export schema keys are language-independent',
     JSON.stringify(Object.keys(ex).sort()) === JSON.stringify(['_note', 'canvasId', 'meta', 'screens', 'version']),
     Object.keys(ex).join(','));
  ok('export preserves the user label verbatim', ex.screens[0].blocks[0].label === screen().blocks[0].label,
     ex.screens[0].blocks[0].label);

  document.querySelector('#helpBtn').click();
  ok('help dialog title', document.querySelector('#dlgTitle').textContent === E.helpDialogTitle,
     document.querySelector('#dlgTitle').textContent);
  ok('help dialog button', document.querySelector('#helpOk').textContent === E.helpOk);
  document.querySelector('#dlgClose').click();

  var n0 = screen().blocks.length;
  addBlock('table');
  ok('a new block is named in the active language', screen().blocks[n0].label === E.types.table,
     screen().blocks[n0].label);

  document.querySelector('#importBtn').click();
  ok('import dialog title', document.querySelector('#dlgTitle').textContent === E.importTitle);
  ok('import dialog button', document.querySelector('#ioLoad').textContent === E.load);
  document.querySelector('#dlgClose').click();

  document.querySelector('#exportBtn').click();
  ok('export dialog title', document.querySelector('#dlgTitle').textContent === E.exportTitle);
  ok('export dialog copy button', document.querySelector('#ioCopy').textContent === E.copy);
  document.querySelector('#dlgClose').click();
`;

const CASES = [
  ['L1-no-lang-en-browser', mkSeed(null, 'n1'), 'en-US', 'en', null,
    'seed has no lang, English browser -> English'],
  ['L2-no-lang-query-zh', mkSeed(null, 'n2'), 'en-US', 'zh', '?lang=zh',
    'seed has no lang, ?lang=zh -> Chinese'],
  ['L3-seed-zh', mkSeed('zh', 'n3'), 'en-US', 'zh', null,
    'seed meta.lang=zh beats an English browser'],
  ['L4-query-beats-seed', mkSeed('en', 'n4'), 'en-US', 'zh', '?lang=zh',
    '?lang=zh outranks the seed'],
  ['L5-query-en-beats-seed-zh', mkSeed('zh', 'n5'), 'en-US', 'en', '?lang=en',
    '?lang=en outranks a Chinese seed'],
  ['L6-zh-browser', mkSeed(null, 'n6'), 'zh-CN', 'zh', null,
    'seed has no lang, Chinese browser -> Chinese'],
  ['L7-fallback-en', mkSeed(null, 'n7'), 'fr-FR', 'en', null,
    'a non-Chinese browser falls back to English'],
  ['L8-agree', mkSeed('zh', 'n8'), 'zh-CN', 'zh', null,
    'browser and seed agree'],
];

export default {
  name: 'language',
  description: 'language resolution order and that every string follows it',
  cases: ({ canvas }) => CASES.map(([id, seed, navLang, want, query, desc]) => ({
    id,
    desc,
    query: query || '',
    html: buildPage(canvas, { seed, navLang, probe: probe(body(want, navLang)) }),
  })),
};
