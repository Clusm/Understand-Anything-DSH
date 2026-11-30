/**
 * build-skills.mjs — regenerate the DSH plugin's `skills/` and `agents/` from
 * the pristine upstream directories and inject the DSH preamble.
 *
 * Upstream files are never modified: this script copies them into the plugin and
 * adapts the copies, so a future `git merge` of upstream never conflicts with
 * the port.
 *
 * Usage: node scripts/build-skills.mjs
 */

import {
  cpSync,
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = dirname(here);
const engineRoot = dirname(pkgRoot);
const upstreamPlugin = join(engineRoot, 'understand-anything-plugin');

/** Marks an already-adapted SKILL.md so re-running is idempotent. */
const MARKER = 'DSH runtime (DeepSeek Harness)';

const preamblePath = join(pkgRoot, 'templates', 'DSH-PREAMBLE.md');
if (!existsSync(preamblePath)) {
  console.error(`build-skills: missing ${preamblePath}`);
  process.exit(1);
}
const preamble = readFileSync(preamblePath, 'utf8').trim();

for (const dir of ['skills', 'agents']) {
  const from = join(upstreamPlugin, dir);
  const to = join(pkgRoot, dir);
  if (!existsSync(from)) {
    console.error(`build-skills: missing upstream ${from}`);
    process.exit(1);
  }
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
}

const skillsDir = join(pkgRoot, 'skills');
const skillNames = readdirSync(skillsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

let injected = 0;
let skipped = 0;

for (const name of skillNames) {
  const file = join(skillsDir, name, 'SKILL.md');
  if (!existsSync(file)) continue;

  const raw = readFileSync(file, 'utf8');
  if (raw.includes(MARKER)) {
    skipped += 1;
    continue;
  }

  const frontmatter = raw.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n/);
  if (!frontmatter) {
    console.warn(`build-skills: no YAML frontmatter, left untouched: ${name}`);
    continue;
  }

  const head = raw.slice(0, frontmatter[0].length);
  const body = raw.slice(frontmatter[0].length);
  writeFileSync(file, `${head}\n${preamble}\n${body}`, 'utf8');
  injected += 1;
}

const agentCount = readdirSync(join(pkgRoot, 'agents')).filter((f) => f.endsWith('.md')).length;

console.log(
  `build-skills: ${skillNames.length} skill(s), ${agentCount} agent prompt(s); ` +
    `preamble injected into ${injected}, already present in ${skipped}`,
);
