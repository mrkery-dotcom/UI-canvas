// Pipeline suite: the seam between scripts/make-canvas.mjs and the canvas itself.
//
// Every other suite injects a seed with its own helper, which means the script that
// the skill actually tells the agent to run was never exercised. This suite runs the
// real CLI, loads the file it produced, and checks the canvas agrees with the seed.
//
// It also covers the failure behaviour of the CLI, because a script that fails
// quietly on a bad seed hands the user an empty canvas and no explanation.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { probe } from '../lib/canvas.mjs';

const FIXTURE = {
  version: 1,
  // deliberately no canvasId: exercises the content-fingerprint path
  meta: { title: 'Pipeline fixture', device: 'desktop', lang: 'en', cols: 24, majorCols: 12,
          rowHeight: 32, gap: 6, userNotes: '' },
  screens: [
    {
      id: 's1', name: 'Desk', note: '', device: 'desktop',
      blocks: [
        { id: 'b1', type: 'navbar', label: 'Nav', x: 0, y: 0, w: 12, h: 2 },
        // x + w = 14 on a legacy 12-major-column screen: migrate, then pull it back in
        { id: 'b2', type: 'table', label: 'Overflowing', x: 4, y: 2, w: 10, h: 6 },
      ],
    },
    {
      id: 's2', name: 'Field', note: '', device: 'mobile',
      blocks: [{ id: 'b3', type: 'kpi', label: 'Count', x: 0, y: 0, w: 4, h: 2 }],
    },
  ],
};

const BAD_SEED = { version: 1 };   // no screens array

/** Run the CLI with stdio redirected to files (pipes are blocked in some sandboxes). */
function runCli(scriptPath, args, cwd) {
  const outFile = path.join(cwd, '__cli-out.txt');
  const errFile = path.join(cwd, '__cli-err.txt');
  const fdOut = fs.openSync(outFile, 'w');
  const fdErr = fs.openSync(errFile, 'w');
  let status = null;
  try {
    const res = spawnSync(process.execPath, [scriptPath, ...args],
      { cwd, stdio: ['ignore', fdOut, fdErr], timeout: 30000 });
    status = res.status;
  } finally {
    fs.closeSync(fdOut);
    fs.closeSync(fdErr);
  }
  return {
    status,
    stdout: fs.readFileSync(outFile, 'utf8'),
    stderr: fs.readFileSync(errFile, 'utf8'),
  };
}

const loadedBody = `
  ok('two screens loaded from the generated file', model.screens.length === 2, model.screens.length);
  ok('screen 1 device', screenDevice(model.screens[0]) === 'desktop', screenDevice(model.screens[0]));
  ok('legacy mobile migrates to Android', screenDevice(model.screens[1]) === 'android', screenDevice(model.screens[1]));
  ok('screen 2 has 8 fine columns', DEVICES[screenDevice(model.screens[1])].cols === 8);
  ok('screen 2 has 4 major columns', DEVICES[screenDevice(model.screens[1])].majorCols === 4);

  var over = model.screens[0].blocks[1];
  ok('the CLI pulled the overflowing block back inside the grid', over.x + over.w <= 24,
     'x=' + over.x + ' w=' + over.w);
  ok('the CLI kept the migrated block width it could', over.w === 20, over.w);
  ok('unaffected blocks are untouched', model.screens[0].blocks[0].w === 24, model.screens[0].blocks[0].w);

  ok('a seed without an id gets a stable fingerprint', /^c[0-9a-z]+$/.test(model.canvasId), model.canvasId);
  ok('labels survived the CLI', model.screens[0].blocks[1].label === 'Overflowing',
     model.screens[0].blocks[1].label);

  ok('canvas renders the seeded blocks', frame.querySelectorAll('.blk').length === 2,
     frame.querySelectorAll('.blk').length);
  ok('canvas chrome is English', document.querySelector('#exportBtn').textContent.trim() === 'Export JSON',
     document.querySelector('#exportBtn').textContent);
  ok('export round-trips the clamped coordinates',
     (function () { var e = JSON.parse(exportJSON());
       return e.screens[0].blocks[1].x === over.x && e.screens[0].blocks[1].w === over.w; })());
`;

export default {
  name: 'pipeline',
  description: 'make-canvas.mjs output drives the canvas; the CLI fails loudly on bad input',
  setup: ({ root, suiteDir }) => {
    const script = path.join(root, 'scripts', 'make-canvas.mjs');
    const seedPath = path.join(suiteDir, 'fixture.json');
    fs.writeFileSync(seedPath, JSON.stringify(FIXTURE, null, 2), 'utf8');

    const good = runCli(script, [seedPath, suiteDir, '--name', 'generated.html'], suiteDir);

    const badPath = path.join(suiteDir, 'bad.json');
    fs.writeFileSync(badPath, JSON.stringify(BAD_SEED), 'utf8');
    const bad = runCli(script, [badPath, suiteDir], suiteDir);

    const noArgs = runCli(script, [], suiteDir);

    return {
      generatedFile: path.join(suiteDir, 'generated.html'),
      good, bad, noArgs,
    };
  },
  cases: ({ generatedFile, good, bad, noArgs, suiteDir }) => {
    const cases = [
      {
        id: 'cli-exit-code',
        desc: 'the CLI exits 0 and reports what it produced',
        // Pure assertion about CLI behaviour, driven through a page so it shows up
        // in the same report. The probe never touches the canvas.
        html: '<!doctype html><html><body><script>'
          + probe(`
              ok('CLI exited 0', ${good.status} === 0, ${JSON.stringify(good.status)});
              ok('CLI reported the output path', ${JSON.stringify(good.stdout)}.indexOf('generated.html') >= 0,
                 ${JSON.stringify(good.stdout.slice(0, 90))});
              ok('CLI reported the screen count',
                 ${JSON.stringify(good.stdout)}.indexOf('2 screens') >= 0,
                 ${JSON.stringify(good.stdout.slice(0, 120))});
              ok('CLI listed both devices',
                 ${JSON.stringify(good.stdout)}.indexOf('desktop') >= 0 &&
                 ${JSON.stringify(good.stdout)}.indexOf('android') >= 0);
              ok('generated file exists and is substantial',
                 ${fs.existsSync(generatedFile)} && ${fs.statSync(generatedFile).size} > 20000,
                 ${fs.existsSync(generatedFile) ? fs.statSync(generatedFile).size : 0});
            `)
          + '<' + '/script></body></html>',
      },
      {
        id: 'cli-bad-seed',
        desc: 'a seed with no screens fails with a specific message and exit 1',
        html: '<!doctype html><html><body><script>'
          + probe(`
              ok('CLI rejected the bad seed', ${bad.status} === 1, ${JSON.stringify(bad.status)});
              ok('CLI explained what was wrong',
                 ${JSON.stringify(bad.stderr)}.indexOf('screens') >= 0,
                 ${JSON.stringify(bad.stderr.trim().slice(0, 120))});
              ok('CLI did not claim success', ${JSON.stringify(bad.stdout)}.indexOf('generated:') < 0,
                 ${JSON.stringify(bad.stdout.slice(0, 80))});
              ok('CLI with no arguments prints usage and exits 1', ${noArgs.status} === 1,
                 ${JSON.stringify(noArgs.status)});
              ok('usage mentions the seed argument',
                 ${JSON.stringify(noArgs.stderr)}.indexOf('seed.json') >= 0,
                 ${JSON.stringify(noArgs.stderr.trim().slice(0, 120))});
            `)
          + '<' + '/script></body></html>',
      },
      {
        id: 'generated-canvas',
        desc: 'the generated file loads with the seed intact and the grid clamped',
        file: generatedFile,
        html: null,
      },
    ];

    // The third case needs the probe appended to the CLI's own output, which the
    // runner cannot do for a `file` case, so build it here instead.
    const html = fs.readFileSync(generatedFile, 'utf8')
      .replace('</body>', '<script>' + probe(loadedBody) + '<' + '/script></body>');
    const instrumented = path.join(suiteDir, 'generated.instrumented.html');
    fs.writeFileSync(instrumented, html, 'utf8');
    cases[2] = { id: 'generated-canvas', desc: cases[2].desc, file: instrumented };

    return cases;
  },
};
