# Changelog

All notable changes to the **DSH port** are recorded here. This fork tracks
upstream `Understand-Anything` and adds a self-contained `dsh-plugin/` package;
upstream's own history lives in the repository's git log.

## [0.1.0] — 2026-11-30

First working DeepSeek Harness port. Verified end to end on Windows: DSH
0.2.2-rc.5, Node 24.21.0, Python 3.12.14.

### Added

- `dsh-plugin/` bundle: `package.json` (`dsh.bundle.patch`), `cordis.patch.yml`
  with an isolated plugin group, `index.mjs` entry and `skills.mjs` mounting an
  isolated `@deepseek-ai/dsh-skill-filesystem` provider.
- All nine upstream skills, generated into `skills/` with a DSH preamble
  injected after the frontmatter. Upstream files are never modified.
- `agents/*.md` shipped as subagent prompts, regenerated from upstream.
- `bin/` shims for `node`, `python`, `python3`, `pnpm` and `npx`, resolving DSH's
  bundled runtimes (and rejecting Windows' Store-stub `python3`).
- `scripts/ua-env.mjs`: single source of truth for `UA_ROOT`, `UA_NODE`,
  `UA_PLUGIN_ROOT`, `CLAUDE_PLUGIN_ROOT` and `NODE_PATH`.
- `scripts/setup-engine.mjs`: idempotent build of `@understand-anything/core`
  with `--node-linker=hoisted --ignore-scripts`, plus the
  `~/.understand-anything-plugin` compatibility link.
- `scripts/build-skills.mjs`: regenerate `skills/` + `agents/` from upstream.
- `scripts/install-into-profile.mjs`: register/unregister the bundle in a DSH
  profile without pnpm, with a `package.json` backup and `--uninstall`.
- `scripts/selftest.mjs`: end-to-end engine check (scan → batch → parse) over a
  JS/TS/Python fixture with no model calls.
- `test/apply.smoke.mjs`: eight bundle-level assertions covering the entry
  contract and three degradation paths.
- Plugin-page assets: `icon.svg`, `locale/{en,zh}.json`, `docs/DETAIL{,.zh}.md`.
- Documentation: professional README, `docs/USAGE.zh.md` (detailed Chinese
  guide incl. dashboard walkthrough), `docs/DSH-FEASIBILITY.zh.md`
  (pre-implementation feasibility study), `DSH-ADAPTATION.md`, `NOTICE`.

### Verified

- `packages/core` builds; `dist/` is 4.1 MB.
- tree-sitter is WASM — no native toolchain required.
- Multi-language extraction recovered `a`, `Alpha`, `b`, `helper`, `Gamma` from
  JavaScript, TypeScript and Python fixtures.
- All nine `understand-*` skills appeared in a running DSH session's skill
  catalog after registration, with no restart.

### Not ported

- `hooks/hooks.json` and its two scripts (Claude Code event model), so
  `--auto-update` is inert under DSH.
- `.cursor-plugin/` and `.copilot-plugin/` manifests (other platforms).

### Known issues

- The dashboard requires network access on first run (prebuilt viewer).
- `bin/node` is a bash script, so cmd.exe-spawned children need the real
  `node.exe` directory, which `ua-env.mjs` now prepends.
