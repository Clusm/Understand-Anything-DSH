/**
 * selftest.mjs — deterministic end-to-end check of the local engine.
 *
 * Runs the same three steps the `understand` skill runs before any LLM work:
 *
 *   scan-project.mjs   → .ua/intermediate/scan-result.json
 *   compute-batches.mjs→ .ua/intermediate/batches.json
 *   extract-structure.mjs → .ua/intermediate/extract-out.json
 *
 * and asserts that the tree-sitter parsers actually recovered the symbols from a
 * fixture containing JavaScript, TypeScript and Python. This is the part of the
 * port most likely to break on a fresh machine, and it needs no model calls.
 *
 * Usage: node scripts/selftest.mjs [--keep]
 */

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = dirname(here);
const skillDir = join(pkgRoot, 'skills', 'understand');
const keep = process.argv.includes('--keep');

const failures = [];
const say = (line) => process.stdout.write(`${line}\n`);

function run(script, args, label) {
  const result = spawnSync(process.execPath, [join(skillDir, script), ...args], {
    encoding: 'utf8',
    env: process.env,
  });
  if (result.status !== 0) {
    const detail = `${result.stderr ?? ''}${result.stdout ?? ''}`.trim().split('\n').slice(-4).join('\n       ');
    failures.push(`${label}: exit ${result.status}\n       ${detail}`);
    return null;
  }
  return `${result.stdout ?? ''}${result.stderr ?? ''}`;
}

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content, 'utf8');
}

// ---------------------------------------------------------------- fixture ----
const fixture = mkdtempSync(join(tmpdir(), 'ua-selftest-'));
const dataDir = join(fixture, '.ua');
mkdirSync(join(dataDir, 'intermediate'), { recursive: true });

write(
  join(fixture, 'src', 'a.js'),
  'import { b } from "./b"\nexport function a(x){ return b(x) + 1 }\nexport class Alpha { run(){ return a(1) } }\n',
);
write(
  join(fixture, 'src', 'b.ts'),
  'export function b(y: number): number { return y * 2 }\nexport const C = { d: 1 }\n',
);
write(
  join(fixture, 'lib', 'c.py'),
  'def helper(v):\n    return v * 3\n\nclass Gamma:\n    def go(self):\n        return helper(2)\n',
);
write(join(fixture, 'index.js'), 'export const entry = () => "hi"\n');

say(`fixture: ${fixture}`);

// ------------------------------------------------------------- 1. scan ------
if (run('scan-project.mjs', [fixture, join(dataDir, 'intermediate', 'scan-result.json')], 'scan-project') !== null) {
  const scan = JSON.parse(readFileSync(join(dataDir, 'intermediate', 'scan-result.json'), 'utf8'));
  const count = Object.keys(scan.files ?? {}).length;
  say(`ok   scan-project: ${count} file(s), complexity ${scan.estimatedComplexity ?? '?'}`);
  if (count < 4) failures.push(`scan-project: expected >= 4 files, got ${count}`);
}

// ----------------------------------------------------------- 2. batches -----
if (run('compute-batches.mjs', [fixture], 'compute-batches') !== null) {
  const batches = JSON.parse(readFileSync(join(dataDir, 'intermediate', 'batches.json'), 'utf8'));
  const list = batches.batches ?? batches;
  say(`ok   compute-batches: ${list.length} batch(es)`);
  if (!Array.isArray(list) || list.length === 0) failures.push('compute-batches: produced no batches');
}

// ------------------------------------------------------ 3. extract files ----
const extractInput = join(dataDir, 'intermediate', 'extract-input.json');
const extractOutput = join(dataDir, 'intermediate', 'extract-out.json');
const batchList = JSON.parse(readFileSync(join(dataDir, 'intermediate', 'batches.json'), 'utf8'));
const files = (batchList.batches ?? batchList).flatMap((batch) =>
  (batch.files ?? []).map((file) => (typeof file === 'string' ? { path: file } : { path: file.path ?? file.file })),
);
writeFileSync(
  extractInput,
  JSON.stringify({ projectRoot: fixture, batchFiles: files, batchImportData: {} }),
  'utf8',
);

if (run('extract-structure.mjs', [extractInput, extractOutput], 'extract-structure') !== null) {
  const out = JSON.parse(readFileSync(extractOutput, 'utf8'));
  const structure = out.analysisOutcomes?.structure ?? {};
  say(`ok   extract-structure: ${out.filesAnalyzed} analyzed, ${structure.succeeded} ok, ${structure.failed} failed`);
  if ((structure.failed ?? 0) > 0) failures.push(`extract-structure: ${structure.failed} file(s) failed`);

  const names = new Set();
  for (const result of out.results ?? []) {
    for (const fn of result.functions ?? []) names.add(fn.name);
    for (const cls of result.classes ?? []) names.add(cls.name);
  }
  // One symbol per language proves the WASM grammars loaded.
  const expected = ['a', 'Alpha', 'b', 'helper', 'Gamma'];
  const missing = expected.filter((name) => !names.has(name));
  if (missing.length > 0) {
    failures.push(`extract-structure: missing symbols ${missing.join(', ')} (got ${[...names].join(', ') || 'none'})`);
  } else {
    say(`ok   symbols recovered across js/ts/python: ${expected.join(', ')}`);
  }
}

// ------------------------------------------------------------- 4. python ---
// Resolve a *real* interpreter. bin/python is a bash script, which node cannot
// spawn, and on Windows the `python3` on PATH is a Store stub that prints
// nothing — so probe candidates and keep the first that answers.
function findPython() {
  const candidates = [];
  if (process.env.UA_PYTHON) candidates.push(process.env.UA_PYTHON);

  // DSH_HOME already points at the .dsh directory; HOME still needs the suffix.
  const roots = [];
  if (process.env.DSH_HOME) roots.push(join(process.env.DSH_HOME, 'dsh-runtimes'));
  const home = process.env.HOME ?? process.env.USERPROFILE;
  if (home) roots.push(join(home, '.dsh', 'dsh-runtimes'));

  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const runtime of readdirSync(root)) {
      candidates.push(join(root, runtime, 'dependencies', 'python', 'python.exe'));
      candidates.push(join(root, runtime, 'dependencies', 'python', 'bin', 'python3'));
    }
  }
  candidates.push('python', 'python3');

  for (const candidate of candidates) {
    const probe = spawnSync(candidate, ['-c', 'print(1)'], { encoding: 'utf8' });
    if (probe.status === 0 && (probe.stdout ?? '').trim() === '1') return candidate;
  }
  return null;
}

const python = findPython();
say(
  python
    ? `ok   python reachable (${python}) — graph merge steps will work`
    : 'warn no working python found — graph merge steps will fail (set UA_PYTHON)',
);

if (!keep) rmSync(fixture, { recursive: true, force: true });

if (failures.length === 0) {
  say('\nselftest passed — the engine can scan, batch and parse code on this machine');
  process.exitCode = 0;
} else {
  say(`\nselftest FAILED (${failures.length})`);
  for (const failure of failures) say(`  - ${failure}`);
  process.exitCode = 1;
}
