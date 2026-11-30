/**
 * ua-env.mjs — print bash `export` lines for the ported skills to eval.
 *
 * The ported SKILL.md files carry a bootstrap snippet:
 *
 *   eval "$(node "$UA_ROOT/scripts/ua-env.mjs")"
 *
 * so this script is the single place that knows where the engine lives and how
 * the upstream (Claude-shaped) root detection should be satisfied.
 *
 * It also puts the *real* node directory on PATH. That matters on Windows: our
 * bin/node is a bash script, which cmd.exe cannot execute, so anything that
 * spawns through cmd (pnpm lifecycle scripts, node_modules/.bin/*.cmd) still
 * needs a genuine node.exe reachable by name.
 *
 * Prints nothing but exports; safe to eval. Never writes anything.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)); // <pkg>/scripts
const pkgRoot = dirname(here);
const engineFile = join(pkgRoot, '.engine.json');

/** POSIX-safe single-quote for bash. */
const q = (value) => `'${String(value).replaceAll("'", `'\\''`)}'`;

const lines = [`export UA_ROOT=${q(pkgRoot)}`];

/**
 * Find a real node executable: explicit override, then DSH's bundled runtimes,
 * then the node running this script.
 */
function resolveNode() {
  const isExe = (path) => {
    try {
      return statSync(path).isFile();
    } catch {
      return false;
    }
  };

  if (process.env.UA_NODE && isExe(process.env.UA_NODE)) return process.env.UA_NODE;

  // DSH_HOME already points at the .dsh directory; HOME still needs the suffix.
  const runtimesRoots = [];
  if (process.env.DSH_HOME) runtimesRoots.push(join(process.env.DSH_HOME, 'dsh-runtimes'));
  const home = process.env.HOME ?? process.env.USERPROFILE;
  if (home) runtimesRoots.push(join(home, '.dsh', 'dsh-runtimes'));

  for (const root of runtimesRoots) {
    if (!existsSync(root)) continue;
    for (const runtime of readdirSync(root)) {
      for (const candidate of [
        join(root, runtime, 'dependencies', 'node', 'bin', 'node.exe'),
        join(root, runtime, 'dependencies', 'node', 'bin', 'node'),
      ]) {
        if (isExe(candidate)) return candidate;
      }
    }
  }

  return process.execPath;
}

const nodeExe = resolveNode();
if (nodeExe) {
  lines.push(`export UA_NODE=${q(nodeExe)}`);
  // Prepended so cmd.exe-spawned children resolve a real node.exe.
  lines.push(`export PATH=${q(dirname(nodeExe))}:"$PATH"`);
}

let engine = null;
if (existsSync(engineFile)) {
  try {
    engine = JSON.parse(readFileSync(engineFile, 'utf8'));
  } catch (error) {
    lines.push(`# ua-env: unreadable ${engineFile}: ${String(error?.message ?? error)}`);
  }
}

if (engine?.pluginRoot && existsSync(engine.pluginRoot)) {
  // Upstream skills look for a directory that has both package.json and
  // pnpm-workspace.yaml; providing it here means zero edits to that logic.
  lines.push(`export UA_PLUGIN_ROOT=${q(engine.pluginRoot)}`);
  lines.push(`export CLAUDE_PLUGIN_ROOT=${q(engine.pluginRoot)}`);
} else {
  lines.push('# ua-env: engine not set up yet — run: node "$UA_ROOT/scripts/setup-engine.mjs"');
}

const nodePaths = [];
if (engine?.engineRoot) nodePaths.push(join(engine.engineRoot, 'node_modules'));
if (engine?.pluginRoot) nodePaths.push(join(engine.pluginRoot, 'node_modules'));
if (nodePaths.length > 0) {
  lines.push(`export NODE_PATH=${q(nodePaths.join(delimiter))}`);
}

process.stdout.write(`${lines.join('\n')}\n`);
