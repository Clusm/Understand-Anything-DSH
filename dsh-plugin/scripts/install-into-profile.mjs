/**
 * install-into-profile.mjs — register the DSH plugin into a profile without
 * touching pnpm.
 *
 * Why not `dsh plugin add`: that forwards to `pnpm add`, which re-resolves the
 * whole profile's dependency tree. The profile here carries 34 bundles; a
 * registry hiccup mid-resolve can leave node_modules inconsistent. A directory
 * symlink plus a `dsh.profile.bundles` entry is what the loader actually needs,
 * is fully reversible, and needs no network.
 *
 * Usage: node scripts/install-into-profile.mjs [profile] [--uninstall]
 *        (default profile: desktop)
 */

import {
  existsSync,
  lstatSync,
  readFileSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
  copyFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG_NAME = 'dsh-plugin-understand-anything';

const here = dirname(fileURLToPath(import.meta.url));
const pkgRoot = dirname(here);

const args = process.argv.slice(2);
const uninstall = args.includes('--uninstall');
const profile = args.find((a) => !a.startsWith('--')) ?? 'desktop';

const profileDir = join(homedir(), '.dsh', 'profiles', profile);
const profileJson = join(profileDir, 'package.json');
const linkPath = join(profileDir, 'node_modules', PKG_NAME);

if (!existsSync(profileJson)) {
  console.error(`[install] no such profile: ${profileDir}`);
  process.exit(1);
}

const raw = readFileSync(profileJson, 'utf8');
const pkg = JSON.parse(raw);
pkg.dsh ??= {};
pkg.dsh.profile ??= {};
pkg.dsh.profile.bundles ??= [];
pkg.dependencies ??= {};

if (uninstall) {
  if (lstatSync(linkPath, { throwIfNoEntry: false })) unlinkSync(linkPath);
  delete pkg.dependencies[PKG_NAME];
  pkg.dsh.profile.bundles = pkg.dsh.profile.bundles.filter((b) => b !== PKG_NAME);
  writeFileSync(profileJson, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
  console.log(`[install] unregistered ${PKG_NAME} from profile "${profile}"`);
  process.exit(0);
}

// 1. Directory junction/symlink so plain node resolution finds the bundle.
const existing = lstatSync(linkPath, { throwIfNoEntry: false });
if (existing) unlinkSync(linkPath);
symlinkSync(pkgRoot, linkPath, 'junction');
console.log(`[install] linked ${linkPath}`);

// 2. Dependency entry (file:) so the profile stays self-describing and a later
//    `pnpm install` relinks rather than prunes it.
pkg.dependencies[PKG_NAME] = `file:${pkgRoot.replaceAll('\\', '/')}`;

// 3. Bundle registration; appended last so it overlays after the existing stack.
if (!pkg.dsh.profile.bundles.includes(PKG_NAME)) {
  pkg.dsh.profile.bundles.push(PKG_NAME);
}

copyFileSync(profileJson, `${profileJson}.bak-dsh-ua-install`);
writeFileSync(profileJson, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');

// 4. Prove the file is still valid JSON and the entry is present.
const check = JSON.parse(readFileSync(profileJson, 'utf8'));
const registered = check.dsh.profile.bundles.includes(PKG_NAME);
console.log(`[install] bundles now: ${check.dsh.profile.bundles.length} (${PKG_NAME}: ${registered})`);
console.log(`[install] restart DSH to load the plugin (profile: ${profile})`);
