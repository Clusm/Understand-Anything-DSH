# dsh-plugin-understand-anything

DeepSeek Harness (DSH) port of [Understand-Anything](https://github.com/Egonex-AI/Understand-Anything) v2.9.8.

Turns a codebase into an interactive knowledge graph you can explore, search and ask questions about — mounted as a **DSH skill suite**, not as a Claude Code plugin.

> This package lives inside the fork. Upstream `understand-anything-plugin/` is
> left byte-for-byte pristine; everything DSH-specific is here in `dsh-plugin/`.

---

## What you get

Nine skills, visible in every DSH session's skill catalog:

| Skill | Purpose |
|---|---|
| `understand` | Analyze a project → `.ua/knowledge-graph.json` |
| `understand-chat` | Ask questions about the analysed codebase |
| `understand-dashboard` | Open the interactive graph dashboard |
| `understand-diff` | Impact analysis for your current changes |
| `understand-explain` | Deep-dive a single file or function |
| `understand-onboard` | Generate an onboarding guide |
| `understand-domain` | Extract business domains / flows / steps |
| `understand-knowledge` | Analyse a Karpathy-pattern LLM wiki |
| `understand-figma` | Figma-oriented understanding flow |

Plus the 12 upstream agent definitions, shipped as `agents/*.md` and used as
`subagent` prompts (see the DSH preamble injected into each skill).

## Requirements

- DSH ≥ 0.2 (uses `@deepseek-ai/dsh-skill-filesystem`)
- Node ≥ 22 (DSH's bundled runtime is fine — the shims find it)
- Python 3 (DSH's bundled Python is fine)

## Install

```bash
# 1. Prepare the local analysis engine (builds @understand-anything/core once).
#    Idempotent; ~1 minute; needs network for the first pnpm install.
node dsh-plugin/scripts/setup-engine.mjs

# 2. Register the bundle with a DSH profile
dsh plugin --profile web add file:./dsh-plugin

# 3. Restart DSH (profile changes apply at boot)
```

Then ask in plain language, e.g. *"use the understand skill to analyze this
project"*, or invoke the skill by name if your client supports it.

### Verify the engine

```bash
node dsh-plugin/scripts/setup-engine.mjs        # prints the resolved paths
node dsh-plugin/scripts/ua-env.mjs              # prints the exports the skills use
ls understand-anything-plugin/packages/core/dist/index.js
```

## How the adaptation works

Three problems had to be solved; each is handled in one place.

### 1. Runtime discovery — `bin/` + `scripts/ua-env.mjs`

DSH ships node and Python **but does not put them on PATH**, and on Windows the
`python3` that *is* on PATH is a Microsoft Store stub that silently prints
nothing. `bin/node` and `bin/python3` resolve the real interpreters; each skill
bootstraps with:

```bash
export UA_ROOT="$(cd "<SKILL_DIR>/../.." && pwd -P)"
export PATH="$UA_ROOT/bin:$PATH"
eval "$(node "$UA_ROOT/scripts/ua-env.mjs")"
```

`ua-env.mjs` exports `UA_PLUGIN_ROOT` / `CLAUDE_PLUGIN_ROOT`, which satisfies the
upstream skills' own plugin-root probing **without editing that logic**.

### 2. The core package is not on npm

`@understand-anything/core` returns 404 on the registry, and the skill scripts
`require.resolve` it. `scripts/setup-engine.mjs` therefore builds it locally:

- `pnpm install --node-linker=hoisted` — the default symlinked layout dies with
  `Maximum call stack size exceeded` on Windows
- `pnpm --filter @understand-anything/core build`
- retries, because the registry connection resets intermittently

Tree-sitter here is **WASM** (`web-tree-sitter`), so there is no native build
step and no MSVC requirement.

### 3. Claude-only extension points

| Upstream | In DSH |
|---|---|
| Slash commands `/understand` | skills, invoked by name or plain language |
| `$ARGUMENTS` substitution | the model parses flags out of the request |
| `Task` + `agents/*.md` definitions | `subagent` tool, agent file passed as the prompt |
| `hooks/hooks.json` (post-commit auto-update) | **not ported** — re-run `understand` manually |
| `${CLAUDE_PLUGIN_ROOT}` | `ua-env.mjs` exports it for compatibility |

## Known limitations

- **Hooks are not ported.** Upstream's `--auto-update` post-commit hook relies on
  Claude Code's `PostToolUse`/`SessionStart` events. In DSH, re-run the skill
  (it is incremental by default, so this is cheap).
- **The dashboard** needs Node and network access on first run (it fetches the
  prebuilt viewer release). It is not bundled here.
- **Token cost.** The first full analysis runs every file through an LLM. On a
  large repository this is expensive — that is upstream behaviour, not a port
  regression. Start with a subdirectory or `--exclude`.
- Skills are **Windows-verified**; the shims are POSIX `bash` and should work on
  macOS/Linux, where they will simply find `node`/`python3` on PATH.

## Uninstall

```bash
dsh plugin --profile web remove dsh-plugin-understand-anything
rm -rf understand-anything-plugin/node_modules understand-anything-plugin/packages/core/dist
```

## Licence

MIT, same as upstream. See the repository `LICENSE` and `NOTICE`.
