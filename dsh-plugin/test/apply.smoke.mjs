/**
 * apply.smoke.mjs — no-framework smoke test for the DSH bundle.
 *
 * Verifies the three things that can break a profile at boot:
 *   1. the entry module loads and exports the cordis contract
 *   2. the skill provider is asked to mount this plugin's own skills/ dir
 *   3. a missing/broken provider degrades to a warning instead of throwing
 *
 * Run: node test/apply.smoke.mjs
 */

import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { apply, inject, name as bundleName, VERSION } from '../index.mjs';
import { buildSkillsConfig, mountUnderstandSkills, SKILLS_DIR } from '../skills.mjs';

let failures = 0;

async function check(label, fn) {
  try {
    await fn();
    console.log(`ok   ${label}`);
  } catch (error) {
    failures += 1;
    console.error(`FAIL ${label}\n     ${error?.message ?? error}`);
  }
}

function makeCtx() {
  const calls = { provide: [], plugin: [], warnings: [] };
  return {
    calls,
    provide: (key, value) => calls.provide.push({ key, value }),
    plugin: (mod, config) => calls.plugin.push({ mod, config }),
    logger: {
      info: () => {},
      warn: (message) => calls.warnings.push(message),
    },
  };
}

await check('exports the cordis entry contract', () => {
  assert.equal(typeof bundleName, 'string');
  assert.equal(typeof apply, 'function');
  assert.ok(Array.isArray(inject));
  assert.match(VERSION, /^\d+\.\d+\.\d+$/);
});

await check('skills dir holds 9 adapted skill bundles', () => {
  assert.ok(existsSync(SKILLS_DIR), `missing ${SKILLS_DIR}`);
  const skills = readdirSync(SKILLS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  assert.equal(skills.length, 9, `expected 9 skills, found ${skills.length}`);
  for (const skill of skills) {
    assert.ok(existsSync(join(SKILLS_DIR, skill, 'SKILL.md')), `${skill}: missing SKILL.md`);
  }
});

await check('provider config is isolated and points at our skills', () => {
  const config = buildSkillsConfig();
  assert.equal(config.providerName, 'understand-anything');
  assert.equal(config.includeDefaultRoots, false);
  assert.deepEqual(config.customSkillDirs, [SKILLS_DIR]);
});

await check('missing provider degrades to a warning', async () => {
  const ctx = makeCtx();
  await mountUnderstandSkills(ctx, async () => {
    throw new Error('not installed');
  });
  assert.equal(ctx.calls.plugin.length, 0);
  assert.equal(ctx.calls.warnings.length, 1);
  assert.match(ctx.calls.warnings[0], /skills not mounted/);
});

await check('throwing ctx.plugin is caught, not propagated', async () => {
  const ctx = makeCtx();
  ctx.plugin = () => {
    throw new Error('host rejected the provider');
  };
  await mountUnderstandSkills(ctx, async () => ({ name: 'fake' }));
  assert.equal(ctx.calls.warnings.length, 1);
  assert.match(ctx.calls.warnings[0], /skill mount failed/);
});

await check('working provider mounts our config', async () => {
  const ctx = makeCtx();
  const fakeProvider = { name: 'fake-skill-filesystem' };
  await mountUnderstandSkills(ctx, async () => fakeProvider);
  assert.equal(ctx.calls.plugin.length, 1);
  assert.equal(ctx.calls.plugin[0].mod, fakeProvider);
  assert.equal(ctx.calls.plugin[0].config.providerName, 'understand-anything');
});

await check('apply() provides the service and does not throw', () => {
  const ctx = makeCtx();
  apply(ctx, {});
  assert.equal(ctx.calls.provide.length, 1);
  assert.equal(ctx.calls.provide[0].key, 'understandAnything');
  assert.equal(ctx.calls.provide[0].value.version, VERSION);
});

await check('apply({enabled:false}) mounts nothing', () => {
  const ctx = makeCtx();
  apply(ctx, { enabled: false });
  assert.equal(ctx.calls.plugin.length, 0);
});

console.log(
  failures === 0
    ? `\nall checks passed — ${bundleName}@${VERSION}`
    : `\n${failures} check(s) failed`,
);
process.exitCode = failures === 0 ? 0 : 1;
