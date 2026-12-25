#!/usr/bin/env node
// Repository hygiene checks. No browser needed, no dependencies.
//
//   node tests/lint.mjs
//
// These catch the failure mode where the code is fine but the *files* have drifted
// apart: a doc that lists a block type the canvas no longer renders, a translation
// table that lost a key, Chinese left behind in a file that is supposed to be
// English-only. None of that shows up in the browser suite, and all of it is
// invisible until a user hits it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const results = [];
const check = (name, ok, detail) => results.push({ name, ok: !!ok, detail: detail === undefined ? '' : String(detail) });

const CJK = /[\u4e00-\u9fff\u3400-\u4dbf]/g;
const cjkCount = (s) => (s.match(CJK) || []).length;

/* ---------------------------------------------------------------- frontmatter */
// Minimal parser for the subset this skill uses: top-level `key: value` scalars,
// single- or double-quoted or plain. If the real `yaml` package happens to be
// resolvable we also do a strict parse, because a lint that only understands your
// own dialect can agree with a file no strict loader would accept.
function parseFrontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n/.exec(text);
  if (!m) return null;
  const data = {};
  let key = null, buf = [];
  for (const line of m[1].split(/\r?\n/)) {
    const km = !/^\s/.test(line) ? /^([A-Za-z0-9_-]+):[ \t]?(.*)$/.exec(line) : null;
    if (km) {
      if (key) data[key] = buf.join('\n');
      key = km[1]; buf = [km[2]];
    } else if (key) buf.push(line);
  }
  if (key) data[key] = buf.join('\n');
  for (const k of Object.keys(data)) {
    let v = data[k].trim();
    if (v.length > 1 && v[0] === "'" && v[v.length - 1] === "'") v = v.slice(1, -1).replace(/''/g, "'");
    else if (v.length > 1 && v[0] === '"' && v[v.length - 1] === '"') v = v.slice(1, -1).replace(/\\"/g, '"');
    data[k] = v;
  }
  return { data, body: text.slice(m[0].length), raw: m[1] };
}

const skill = read('SKILL.md');
const fm = parseFrontmatter(skill);
check('SKILL.md has frontmatter', !!fm);
if (fm) {
  const fmKeys = Object.keys(fm.data).sort();
  check('frontmatter declares required name + description',
    fmKeys.includes('name') && fmKeys.includes('description'), fmKeys.join(','));
  check('frontmatter uses only declared Agent Skills fields',
    fmKeys.every((k) => ['description', 'license', 'metadata', 'name'].includes(k)),
    fmKeys.join(','));
  check('name is ui-canvas', fm.data.name === 'ui-canvas', fm.data.name);
  const d = fm.data.description || '';
  check('description is one line', !/\n/.test(d));
  check('description under 1024 chars', d.length <= 1024, d.length + ' chars');
  check('description has English trigger phrasing', /build me a system|set up the frontend/i.test(d));
  check('description has Chinese trigger phrasing', cjkCount(d) > 0, cjkCount(d) + ' han chars');
  check('description carries a not-for clause', /\bSkip for\b|\bDo NOT use\b/.test(d));
  check('SKILL.md body is English-only', cjkCount(fm.body) === 0, cjkCount(fm.body) + ' han chars');

  // Optional strict cross-check.
  let strict = 'yaml package not resolvable — strict parse skipped';
  let strictOk = null;
  try {
    const mod = await import('yaml').catch(() => null);
    if (mod) {
      const parsed = (mod.parse || (mod.default && mod.default.parse))(fm.raw);
      strictOk = ['description', 'license', 'metadata', 'name'].every((k) => k in parsed)
        && parsed.name === 'ui-canvas' && typeof parsed.description === 'string'
        && parsed.license === 'MIT' && typeof parsed.metadata === 'object';
      strict = strictOk ? 'strict parse agrees' : 'strict parse disagrees: ' + Object.keys(parsed).join(',');
    }
  } catch (e) { strict = 'strict parse error: ' + e.message; strictOk = false; }
  if (strictOk !== null) check('frontmatter survives a strict YAML parse', strictOk, strict);
}

/* ------------------------------------------------------------- residual Chinese */
// Chinese is legitimate in the canvas language table, the Chinese trigger phrases
// in the skill description, and one realistic routing prompt in eval/trigger-queries.json.
// Everywhere else it means a translation was missed.
const ENGLISH_ONLY = [
  'references/schema.md',
  'scripts/make-canvas.mjs',
  'examples/seed-shop-admin.json',
  'tests/README.md',
  'tests/run.mjs',
  'tests/lib/browser.mjs',
  'tests/lib/canvas.mjs',
  'tests/suites/contract.mjs',
  'tests/suites/interaction.mjs',
  'tests/suites/persistence.mjs',
  'tests/suites/language.mjs',
];
for (const f of ENGLISH_ONLY) {
  if (!fs.existsSync(path.join(ROOT, f))) { check(f + ' exists', false, 'missing'); continue; }
  const n = cjkCount(read(f));
  check(f + ' is English-only', n === 0, n + ' han chars');
}

/* ---------------------------------------------------------------------- README */
// The README is deliberately bilingual, so it is checked for having both halves
// rather than for being monolingual. This file is the one non-README source that
// legitimately contains Chinese: it has to name the Chinese heading to verify it.
const lintCjk = (read('tests/lint.mjs').match(CJK) || []).join('');
// This file has to spell out the README's two Chinese anchors in order to verify
// them. Longest token first, or stripping 中文 would shred 中文说明.
let lintRest = lintCjk;
for (const token of ['中文说明', '中文']) lintRest = lintRest.split(token).join('');
check('lint.mjs contains Chinese only for the README anchors',
  lintCjk.length > 0 && lintRest === '', lintRest ? 'unexpected: ' + lintRest : lintCjk);

const readme = read('README.md');
check('README.md has an English body', /^## The problem$/m.test(readme));
check('README.md has a Chinese section', /^## 中文说明$/m.test(readme));
check('README.md links the two languages', /\[中文\]\(#中文说明\)/.test(readme));
check('README.md documents the browser suite', /node tests\/run\.mjs/.test(readme));
check('README.md documents the lint suite', /node tests\/lint\.mjs/.test(readme));
check('README.md links tests/README.md', /tests\/README\.md/.test(readme));
check('README documents the Agent Skills installer',
  /npx skills add mrkery-dotcom\/UI-canvas/.test(readme));
check('README documents the Codex plugin marketplace',
  /codex plugin marketplace add mrkery-dotcom\/UI-canvas/.test(readme));
check('README.md names the license', /^## License$/m.test(readme) && /MIT/.test(readme));
check('README.md states limitations', /^## Limitations/m.test(readme));
// The README reports a real benchmark now, so the rule is no longer "do not claim to
// have measured anything" but "if you report a measurement, report its limits".
// Prose checks run on whitespace-flattened text: these sentences wrap.
const flat = (s) => s.replace(/\s+/g, ' ');
const readmeFlat = flat(readme);
check('README reports the evaluation without overselling it',
  /direction, not a measurement/i.test(readmeFlat) && /one run per condition/i.test(readmeFlat));
check('README links the raw evaluation', /eval\/README\.md/.test(readme));

// Broken image links are the classic README rot, and GitHub will happily render a
// missing image as nothing at all.
const referenced = [...readme.matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)].map(m => m[1]);
const missingImages = referenced.filter(p => !/^https?:/.test(p) && !fs.existsSync(path.join(ROOT, p)));
check('every README image reference resolves', missingImages.length === 0,
  missingImages.join(',') || referenced.length + ' image(s)');
check('README actually shows the canvas', referenced.length >= 2, referenced.length + ' image(s)');
const onDisk = fs.existsSync(path.join(ROOT, 'docs'))
  ? fs.readdirSync(path.join(ROOT, 'docs')).filter(f => /\.(png|jpg|gif|svg)$/i.test(f))
  : [];
const orphanImages = onDisk.filter(f => !referenced.some(r => r.endsWith(f)));
check('no orphan images in docs/', orphanImages.length === 0, orphanImages.join(',') || 'none');

/* ------------------------------------------------------------------- JSON files */
for (const f of [
  'examples/seed-shop-admin.json',
  'package.json',
  '.codex-plugin/plugin.json',
  '.agents/plugins/marketplace.json',
  'eval/trigger-queries.json',
]) {
  let ok = true, detail = 'parses';
  try { JSON.parse(read(f)); } catch (e) { ok = false; detail = e.message; }
  check(f + ' is valid JSON', ok, detail);
}

/* ---------------------------------------------------------------- package.json */
// Zero dependencies is a selling point, and one `npm i` sneaking in would quietly
// destroy it. The suite needs nothing installed, so this is worth pinning down.
const pkg = JSON.parse(read('package.json'));
const skillVersion = (fm && (fm.data.metadata || '').match(/^\s*version:\s*["']?([^"'\r\n]+)/m) || [])[1];
check('package version matches SKILL metadata',
  String(skillVersion || '').trim() === pkg.version, skillVersion || 'missing');
check('package.json declares no dependencies',
  Object.keys(pkg.dependencies || {}).length === 0, JSON.stringify(pkg.dependencies || {}));
check('package.json declares no devDependencies',
  Object.keys(pkg.devDependencies || {}).length === 0, JSON.stringify(pkg.devDependencies || {}));
check('npm test runs both suites',
  /lint\.mjs/.test(pkg.scripts.test) && /run\.mjs/.test(pkg.scripts.test), pkg.scripts.test);

/* -------------------------------------------------------------- distribution */
const codexPlugin = JSON.parse(read('.codex-plugin/plugin.json'));
check('Codex plugin manifest points at the root skill',
  codexPlugin.name === 'ui-canvas' && codexPlugin.version === pkg.version
    && codexPlugin.skills === './' && fs.existsSync(path.join(ROOT, 'SKILL.md')));
check('distribution metadata uses the canonical repository',
  [readme, codexPlugin.homepage, codexPlugin.repository]
    .every((s) => !String(s).includes('mrkery-dotcom/mrkery'))
    && codexPlugin.repository === 'https://github.com/mrkery-dotcom/UI-canvas');
const marketplace = JSON.parse(read('.agents/plugins/marketplace.json'));
const listedPlugin = (marketplace.plugins || []).find((p) => p.name === 'ui-canvas');
check('Codex marketplace exposes ui-canvas',
  marketplace.name === 'ui-canvas' && !!listedPlugin
    && listedPlugin.version === pkg.version && listedPlugin.source?.path === './');
const openaiYaml = read('agents/openai.yaml');
check('agents/openai.yaml matches the skill interface',
  /display_name: "UI Canvas"/.test(openaiYaml)
    && /default_prompt: ".*\$ui-canvas.*"/.test(openaiYaml)
    && /allow_implicit_invocation: true/.test(openaiYaml));
const triggerQueries = JSON.parse(read('eval/trigger-queries.json'));
const shouldTrigger = triggerQueries.filter((q) => q.should_trigger === true);
const shouldNotTrigger = triggerQueries.filter((q) => q.should_trigger === false);
check('trigger-routing set has balanced, explicit labels',
  shouldTrigger.length === 10 && shouldNotTrigger.length === 10
    && triggerQueries.every((q) => typeof q.query === 'string' && q.query.trim().length > 0),
  shouldTrigger.length + ' positive / ' + shouldNotTrigger.length + ' negative');

/* ------------------------------------------------------------------------- CI */
// A test suite nobody else can run is a claim, not evidence. The workflow is what
// turns "all assertions pass" into something a reader can check for themselves.
const ciPath = '.github/workflows/test.yml';
check('CI workflow exists', fs.existsSync(path.join(ROOT, ciPath)), ciPath);
if (fs.existsSync(path.join(ROOT, ciPath))) {
  const ci = read(ciPath);
  // Strip comment lines first: the workflow explains *why* there is no install step
  // and that explanation contains the words "npm ci".
  const ciCode = ci.split(/\r?\n/).filter((l) => !/^\s*#/.test(l)).join('\n');
  check('CI runs the lint suite', /node tests\/lint\.mjs/.test(ciCode));
  check('CI runs the browser suite', /node tests\/run\.mjs/.test(ciCode));
  check('CI needs no install step', !/\bnpm (ci|install)\b/.test(ciCode));
}

/* ------------------------------------------------------------------- suite docs */
// Adding a suite and forgetting to document it is the easy mistake; this catches it
// from both directions, including a suite listed in the docs that no longer exists.
// Deliberately outside the CI block above: if the workflow goes missing these must
// still run, not silently disappear along with it.
const runSrc = read('tests/run.mjs');
const suiteLiteral = (runSrc.match(/const ALL_SUITES = \[([^\]]+)\]/) || [])[1] || '';
const suites = suiteLiteral.split(',').map((s) => s.trim().replace(/['"]/g, '')).filter(Boolean);
check('run.mjs lists suites', suites.length > 0, suites.join(','));
const readmeSrc = read('README.md');
const testsReadmeSrc = read('tests/README.md');
check('README documents every suite',
  suites.every((s) => readmeSrc.includes(s)),
  suites.filter((s) => !readmeSrc.includes(s)).join(',') || suites.length + ' suites');
check('tests/README documents every suite',
  suites.every((s) => testsReadmeSrc.includes(s)),
  suites.filter((s) => !testsReadmeSrc.includes(s)).join(',') || suites.length + ' suites');
const suiteFiles = fs.readdirSync(path.join(ROOT, 'tests/suites')).map((f) => f.replace(/\.mjs$/, ''));
check('every suite file is registered in run.mjs',
  suiteFiles.every((f) => suites.includes(f)),
  suiteFiles.filter((f) => !suites.includes(f)).join(',') || 'none missing');

/* ------------------------------------------------------------ unwritten results */
// A results file that still contains its placeholder is worse than no results file:
// it reads like a finding.
const resultsSrc = read('eval/results.md');
const resultsFlat = flat(resultsSrc);
check('eval/results.md has no unfilled placeholder',
  !/<!--\s*[A-Z_]+\s*-->/.test(resultsSrc),
  (resultsSrc.match(/<!--\s*[A-Z_]+\s*-->/g) || []).join(',') || 'none');
check('eval/results.md records the unblinding',
  /run-b/.test(resultsSrc) && /run-a/.test(resultsSrc) && /run-d/.test(resultsSrc));
check('eval/results.md states the sample size',
  /one run per condition|n=1|single grader/i.test(resultsFlat));

/* ------------------------------------------------------------- markdown sanity */
// An odd number of ``` fences silently renders the rest of the file as one code
// block, and a dead #anchor link looks like a broken promise. Neither is visible
// until someone reads the page on GitHub.
const mdFiles = ['README.md', 'SKILL.md', 'tests/README.md', 'eval/README.md', 'eval/results.md',
  'references/schema.md'];
for (const f of mdFiles) {
  const src = read(f);
  const fences = (src.match(/^```/gm) || []).length;
  check(f + ' has balanced code fences', fences % 2 === 0, fences + ' fences');

  // GitHub's heading slug: lowercase, drop punctuation, spaces to hyphens, letters kept.
  const slugs = new Set(
    [...src.matchAll(/^#{1,6}\s+(.+?)\s*$/gm)].map((m) => m[1].trim().toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s+/g, '-')));
  const links = [...src.matchAll(/\]\(#([^)]+)\)/g)].map((m) => decodeURIComponent(m[1]));
  const dead = links.filter((l) => !slugs.has(l));
  check(f + ' has no dead internal links', dead.length === 0, dead.join(',') || links.length + ' link(s)');
}

/* --------------------------------------------------------------------- canvas */
const canvas = read('assets/canvas.html');
check('canvas keeps the seed marker', canvas.includes('window.__UI_CANVAS_SEED__ = null;'));
check('canvas declares exactly two languages',
  /const LANGS = \{\s*\n\s*en: \{/.test(canvas) && /,\s*\n\s*zh: \{/.test(canvas));

function block(html, startMarker, endMarker) {
  const a = html.indexOf(startMarker);
  if (a < 0) return null;
  const b = endMarker ? html.indexOf(endMarker, a) : html.length;
  return html.slice(a, b < 0 ? html.length : b);
}

// block types actually implemented
const typesBlock = block(canvas, 'const TYPES = {', 'const typeName');
const canvasTypes = typesBlock
  ? [...typesBlock.matchAll(/^\s{2}([a-z]+):\s*\{\s*group:/gm)].map(m => m[1])
  : [];
check('canvas defines block types', canvasTypes.length > 0, canvasTypes.length + ' types');

// every declared type must have a renderer, or it draws an empty box
const innerBlock = block(canvas, 'function inner(type)', 'function overlaps');
const missingRenderers = canvasTypes.filter(t => !new RegExp("case '" + t + "':").test(innerBlock || ''));
check('every block type has a renderer', missingRenderers.length === 0, missingRenderers.join(',') || 'all present');

// language tables must list the same types
// Extract object literals by brace matching rather than by line shape: the type
// entries are packed several per line, so a line-anchored regex silently sees only
// the first one on each line.
function objLiteral(src, marker) {
  const i = src.indexOf(marker);
  if (i < 0) return null;
  const start = src.indexOf('{', i);
  if (start < 0) return null;
  let depth = 0;
  for (let k = start; k < src.length; k++) {
    if (src[k] === '{') depth++;
    else if (src[k] === '}') { depth--; if (depth === 0) return src.slice(start, k + 1); }
  }
  return null;
}
const langs = objLiteral(canvas, 'const LANGS = {');
const enObj = langs ? objLiteral(langs, 'en: {') : null;
const zhObj = langs ? objLiteral(langs, 'zh: {') : null;
const typeKeys = (src) => (src ? [...src.matchAll(/([a-z]+):\s*'/g)].map(m => m[1]) : []);
const langTypesEn = enObj ? typeKeys(objLiteral(enObj, 'types: {')) : [];
const langTypesZh = zhObj ? typeKeys(objLiteral(zhObj, 'types: {')) : [];
check('English table names every block type',
  canvasTypes.every(t => langTypesEn.includes(t)),
  canvasTypes.filter(t => !langTypesEn.includes(t)).join(',') || 'all present');
check('Chinese table names every block type',
  canvasTypes.every(t => langTypesZh.includes(t)),
  canvasTypes.filter(t => !langTypesZh.includes(t)).join(',') || 'all present');
check('both language tables list the same number of types',
  langTypesEn.length === langTypesZh.length,
  langTypesEn.length + ' en / ' + langTypesZh.length + ' zh');

/* ------------------------------------------------- documentation matches the code */
const schema = read('references/schema.md');
const catalog = block(schema, '## block type catalog', '## Rules for writing a seed') || '';
const docTypes = [...catalog.matchAll(/^\|\s*`([a-z]+)`\s*\|/gm)].map(m => m[1]);
check('schema.md documents every block type',
  canvasTypes.every(t => docTypes.includes(t)),
  canvasTypes.filter(t => !docTypes.includes(t)).join(',') || 'all present');
check('schema.md documents no block type the canvas lacks',
  docTypes.every(t => canvasTypes.includes(t)),
  docTypes.filter(t => !canvasTypes.includes(t)).join(',') || 'none extra');
check('schema.md documents the lang key', /\blang\b/.test(schema) && /meta\.lang/.test(schema));
check('schema.md documents per-screen device', /per-screen/.test(schema));
const devicesObj = objLiteral(canvas, 'const DEVICES = {') || '';
check('canvas defines desktop, tablet, Android, and iPhone devices',
  ['desktop', 'tablet', 'android', 'ios'].every((d) => new RegExp('\\b' + d + ':').test(devicesObj)));
check('schema.md documents fine and major grids for Android and iPhone',
  ['majorCols', 'android', 'ios', '8 fine'].every((term) => schema.includes(term)));

/* ------------------------------------------------------------------------ report */
const bad = results.filter(r => !r.ok);
for (const r of results) console.log((r.ok ? '  OK  ' : '  XX  ') + r.name + (r.detail ? '  [' + r.detail + ']' : ''));
console.log('');
console.log('  ' + (results.length - bad.length) + ' / ' + results.length + ' lint checks passed');
process.exit(bad.length ? 1 : 0);
