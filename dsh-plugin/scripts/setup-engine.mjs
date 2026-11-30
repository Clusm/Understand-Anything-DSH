/**
 * setup-engine.mjs — one-time preparation of the local analysis engine.
 *
 * The ported skills shell out to Node scripts that `require.resolve(
 * '@understand-anything/core')`. That package is NOT published to npm, so the
 * core has to be built from this repo once. Everything here is idempotent: if
 * the build output already exists it does nothing.
 *
 * Notes learned the hard way on Windows:
 *  - DSH bundles node/pnpm but does not put them on PATH, so pnpm is located via
 *    the DSH runtimes directory.
 *  - pnpm's default symlinked node_modules dies with "Maximum call stack size
 *    exceeded" here, so we install with --node-linker=hoisted.
 *  - the npm registry connection can reset mid-install, so we retry.
 *
 * Usage: node scripts/setup-engine.mjs [--force]
 */

import { spawnSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  readdirSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = dirname(here);
const engineRoot = dirname(pkgRoot);
const upstreamPlugin = join(engineRoot, 'understand-anything-plugin');
const coreIndex = join(upstreamPlugin, 'packages', 'core', 'dist', 'index.js');
const force = process.argv.includes('--force');

const say = (message) => process.stdout.write(`[setup-engine] ${message}\n`);

function findPnpm() {
  if (process.env.UA_PNPM && existsSync(process.env.UA_PNPM)) return process.env.UA_PNPM;

  const runtimes = join(homedir(), '.dsh', 'dsh-runtimes');
  if (existsSync(runtimes)) {
    for (const runtime of readdirSync(runtimes)) {
      const candidate = join(runtimes, runtime, 'dependencies', 'pnpm', 'bin', 'pnpm.mjs');
      if (existsSync(candidate)) return candidate;
    }
  }

  const probe = spawnSync('pnpm', ['--version'], { encoding: 'utf8', shell: true });
  if (probe.status === 0) return 'pnpm';
  return null;
}

function runPnpm(pnpm, args, label) {
  // pnpm.mjs is a script: run it through the current node. A bare `pnpm`
  // resolved from PATH has to be spawned on its own.
  const isScript = pnpm.endsWith('.mjs') || pnpm.endsWith('.js');
  const command = isScript ? process.execPath : pnpm;
  const argv = isScript ? [pnpm, ...args] : args;

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    say(`${label} (attempt ${attempt}/2): ${args.join(' ')}`);
    const result = spawnSync(command, argv, { cwd: engineRoot, stdio: 'inherit' });
    if (result.status === 0) return true;
    say(`${label} failed with status ${result.status}`);
  }
  return false;
}

if (!existsSync(upstreamPlugin)) {
  console.error(`[setup-engine] cannot find ${upstreamPlugin}`);
  process.exit(1);
}

const alreadyBuilt = existsSync(coreIndex) && !force;

if (alreadyBuilt) {
  say(`core already built: ${coreIndex}`);
} else {
  const pnpm = findPnpm();
  if (!pnpm) {
    console.error(
      '[setup-engine] no pnpm found. Set UA_PNPM to a pnpm entry point and re-run.',
    );
    process.exit(1);
  }
  say(`using pnpm: ${pnpm}`);

  // --ignore-scripts: the workspace root's `prepare` script shells out to a bare
  // `pnpm`, which is not on PATH in DSH and makes the install exit non-zero even
  // when the dependency tree is fine. We build the one package we need explicitly
  // two lines below, so skipping lifecycle scripts loses nothing.
  const installed = runPnpm(
    pnpm,
    ['install', '--node-linker=hoisted', '--ignore-scripts'],
    'install',
  );
  if (!installed) {
    say('install did not report success; trying to build anyway');
  }

  const built = runPnpm(pnpm, ['--filter', '@understand-anything/core', 'build'], 'build core');
  if (!built || !existsSync(coreIndex)) {
    console.error(`[setup-engine] core build failed; ${coreIndex} is missing`);
    process.exit(1);
  }
  say(`core built: ${coreIndex}`);
}

// The upstream skills resolve their plugin root by probing a list of candidate
// paths, one of which is ~/.understand-anything-plugin. Providing that link
// means their own logic works unmodified.
const linkPath = join(homedir(), '.understand-anything-plugin');
try {
  if (existsSync(linkPath) || lstatOrNull(linkPath)) {
    unlinkSync(linkPath);
  }
  symlinkSync(upstreamPlugin, linkPath, 'junction');
  say(`linked ${linkPath} -> ${upstreamPlugin}`);
} catch (error) {
  say(`could not create ${linkPath} (${error?.message ?? error}); UA_PLUGIN_ROOT will be used instead`);
}

const engineFile = join(pkgRoot, '.engine.json');
writeFileSync(
  engineFile,
  `${JSON.stringify(
    {
      engineRoot,
      pluginRoot: upstreamPlugin,
      coreDist: coreIndex,
      setupAt: new Date().toISOString(),
    },
    null,
    2,
  )}\n`,
  'utf8',
);
say(`wrote ${engineFile}`);
say('done');

function lstatOrNull(path) {
  try {
    return lstatSync(path);
  } catch {
    return null;
  }
}
