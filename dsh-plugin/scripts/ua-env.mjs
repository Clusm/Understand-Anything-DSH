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
 * Prints nothing but exports; safe to eval. Never writes anything.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)); // <pkg>/scripts
const pkgRoot = dirname(here);
const engineFile = join(pkgRoot, '.engine.json');

/** POSIX-safe single-quote for bash. */
const q = (value) => `'${String(value).replaceAll("'", `'\\''`)}'`;

const lines = [`export UA_ROOT=${q(pkgRoot)}`];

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
