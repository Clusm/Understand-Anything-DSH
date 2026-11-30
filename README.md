<div align="center">

<img src="dsh-plugin/icon.svg" width="112" alt="Understand Anything — knowledge graph icon" />

# Understand Anything · DeepSeek Harness port

**Turn any codebase into an interactive knowledge graph you can explore, search and ask questions about.**

[![DSH plugin](https://img.shields.io/badge/DeepSeek%20Harness-plugin-4f46e5)](https://github.com/Clusm/Understand-Anything-DSH)
[![License: MIT](https://img.shields.io/badge/License-MIT-22c55e.svg)](LICENSE)
[![Fork of Egonex-AI](https://img.shields.io/badge/fork%20of-Egonex--AI%2FUnderstand--Anything-0ea5e9)](https://github.com/Egonex-AI/Understand-Anything)
[![Verified](https://img.shields.io/badge/verified-Windows%20%C2%B7%20Node%2024%20%C2%B7%20DSH%200.2.2--rc.5-f59e0b)](docs/DSH-FEASIBILITY.zh.md)

[English](README.md) · [简体中文](dsh-plugin/docs/DETAIL.zh.md) · [Detailed usage (中文)](docs/USAGE.zh.md) · [What changed](DSH-ADAPTATION.md)

</div>

---

> **This is a fork.** [Egonex-AI/Understand-Anything](https://github.com/Egonex-AI/Understand-Anything)
> is a Claude Code plugin. This fork adds **DeepSeek Harness** support as a
> self-contained `dsh-plugin/` package. Upstream files are byte-for-byte
> unmodified; the port injects a preamble into *generated* copies, so upstream
> merges never conflict. See [`NOTICE`](NOTICE) and [`DSH-ADAPTATION.md`](DSH-ADAPTATION.md).

<img src="assets/hero.png" alt="Understand Anything — from flat files to a navigable graph" width="880" />

---

## Why

You just joined a team. The codebase is 200,000 lines. Where do you start?

`understand` runs a multi-agent pipeline across your project — tree-sitter for
structure, an LLM for meaning — and writes `.ua/knowledge-graph.json`. A local
dashboard turns that graph into something you can pan, zoom, search and click
through, node by node, with plain-English summaries.

The point is not a graph that impresses you with how complex the codebase is. It
is a graph that quietly teaches you how the pieces fit together.

## Nine skills

| Skill | Use it when | Output |
|---|---|---|
| **`understand`** | first analysis, or an incremental refresh | `.ua/knowledge-graph.json` |
| **`understand-chat`** | "how does the payment flow work?" | answers grounded in graph nodes |
| **`understand-dashboard`** | you want the visuals | local dashboard + tokenised URL |
| **`understand-diff`** | before you commit | affected nodes, layers and flows |
| **`understand-explain`** | deep dive on one file or function | layered explanation + call graph |
| **`understand-onboard`** | onboarding, handover, docs | dependency-ordered learning path |
| **`understand-domain`** | the business view, not the code shape | domains / flows / steps graph |
| **`understand-knowledge`** | a Karpathy-style LLM wiki | entities, implicit links, clusters |
| **`understand-figma`** | a Figma file via the REST API | pages / components / tokens graph |

## Quick start

```bash
# 1. Build the local analysis engine once (~1 min, needs network)
node dsh-plugin/scripts/setup-engine.mjs

# 2. Register the bundle with a DSH profile (default: desktop)
node dsh-plugin/scripts/install-into-profile.mjs desktop

# 3. Most DSH builds hot-reload the skill catalog; otherwise restart DSH.
```

Then just ask:

```text
use the understand skill to analyze this project
```

<details>
<summary><b>Why not <code>dsh plugin add</code>?</b></summary>

`dsh plugin add` forwards to `pnpm add`, which re-resolves the profile's whole
dependency tree. On a profile carrying dozens of bundles, one registry hiccup
mid-resolve can leave `node_modules` inconsistent. `install-into-profile.mjs`
does exactly what the loader needs — a directory link plus a
`dsh.profile.bundles` entry — with no network, a `package.json` backup, and a
clean `--uninstall`.

</details>

### Verify the machine, not the plugin

```bash
node dsh-plugin/scripts/selftest.mjs
```

Two seconds, zero tokens. It builds a throwaway JS/TS/Python fixture, drives the
same three deterministic engine steps the skill runs, and asserts the parsers
recovered `a`, `Alpha`, `b`, `helper` and `Gamma`.

```text
ok   scan-project: 4 file(s), complexity small
ok   compute-batches: 1 batch(es)
ok   extract-structure: 4 analyzed, 4 ok, 0 failed
ok   symbols recovered across js/ts/python: a, Alpha, b, helper, Gamma
ok   python reachable (…/dependencies/python/python.exe) — graph merge steps will work
```

## Usage

Plain language is the interface. Flags are parsed out of your request — DSH does
not substitute `$ARGUMENTS` the way Claude Code does.

| Flag | Effect |
|---|---|
| `--language zh` | Chinese summaries, dashboard copy and tour narration |
| `--exclude "tests/*,docs/*"` | skip paths; gitignore syntax, `!` negation supported |
| `--full` | ignore the existing graph and rebuild from scratch |
| `--review` | full LLM graph review (slower, costlier) |
| a directory path | analyse one subtree — essential in monorepos |

```text
analyze src/frontend with understand, exclude tests and docs
ask understand-chat how authentication works
open the understand-dashboard
use understand-onboard to write a guide for a new teammate
```

> **Cost warning.** The first full run sends every file through an LLM. Start
> with a subdirectory or `--exclude`. Later runs are incremental by default and
> far cheaper.

## Where the data lives

```text
<project>/.ua/
├── knowledge-graph.json     # the graph — commit it to share with the team
├── config.json              # language, autoUpdate and friends
└── intermediate/            # scratch; never commit
```

Commit everything under `.ua/` except `intermediate/` and `diff-overlay.json`:

```gitignore
.ua/intermediate/
.ua/diff-overlay.json
```

Graphs above ~10 MB belong in git-lfs. Projects that already have a legacy
`.understand-anything/` directory keep using it — nothing is migrated.

## How the port works

Three problems had to be solved, each in exactly one place.

| Problem | Solution |
|---|---|
| DSH bundles node and Python but exposes **neither on PATH**; its Node build has **no npm/npx**; Windows' `python3` on PATH is a **Store stub** | `bin/` shims `node`, `python`, `python3`, `pnpm`, `npx`; `bin/npx` maps to `pnpm exec` for local binaries and `pnpm dlx` otherwise |
| `@understand-anything/core` is **not published to npm** and the skill scripts `require.resolve` it | `scripts/setup-engine.mjs` builds it once (`--node-linker=hoisted`; the default symlink layout crashes) |
| Claude-only extension points (`$ARGUMENTS`, `Task` agents, `${CLAUDE_PLUGIN_ROOT}`, hooks) | one injected preamble: the model parses flags, `agents/*.md` become `subagent` prompts, `ua-env.mjs` exports the root vars so upstream logic runs unmodified |

Because `bin/node` is a bash script, and cmd.exe cannot execute it, `ua-env.mjs`
also prepends the real `node.exe` directory — anything pnpm spawns through cmd
(lifecycle scripts, `node_modules/.bin/*.cmd`) needs a genuine `node.exe` by name.

## Compatibility

| | |
|---|---|
| DSH | 0.2.2-rc.5 verified (`@deepseek-ai/dsh-skill-filesystem`) |
| Node | ≥ 22 (24.21.0 verified) |
| Python | 3.x (3.12.14 verified) |
| tree-sitter | **WASM** — no MSVC, no node-gyp, no native build |
| Platforms | Windows verified; macOS/Linux degrade to plain PATH lookups |

## Repository layout

```text
├── understand-anything-plugin/   # UPSTREAM — unmodified, mergeable
├── dsh-plugin/                   # THE PORT
│   ├── package.json              #   dsh.bundle.patch + icon + compatibility
│   ├── cordis.patch.yml          #   isolated plugin group
│   ├── index.mjs, skills.mjs     #   cordis entry + isolated skill provider
│   ├── icon.svg, locale/         #   plugin-page presentation
│   ├── bin/                      #   node / python / python3 / pnpm / npx shims
│   ├── docs/DETAIL*.md           #   plugin detail page content
│   ├── scripts/                  #   setup, skill generation, profile install, selftest
│   ├── skills/                   #   GENERATED — do not edit by hand
│   └── agents/                   #   GENERATED — do not edit by hand
├── docs/USAGE.zh.md              # detailed usage guide (中文)
├── docs/DSH-FEASIBILITY.zh.md    # pre-implementation feasibility study
└── DSH-ADAPTATION.md             # what changed and why
```

## Development

```bash
cd dsh-plugin
node scripts/build-skills.mjs     # regenerate skills/ + agents/ from upstream
node test/apply.smoke.mjs         # 8 bundle-level checks
node scripts/selftest.mjs         # end-to-end engine check
node scripts/setup-engine.mjs     # (re)build @understand-anything/core
```

`skills/` and `agents/` are generated from `understand-anything-plugin/`, so
merging upstream is always safe — regenerate afterwards:

```bash
git fetch upstream && git merge upstream/main
node dsh-plugin/scripts/build-skills.mjs
```

## Known limitations

- **Hooks are not ported.** Upstream's post-commit auto-update relies on Claude
  Code's `PostToolUse`/`SessionStart` events. Re-run the skill instead; it is
  incremental.
- **The dashboard** needs network on first run (fetches the prebuilt viewer).
- Skills are verified on Windows; elsewhere the shims simply find the tools on
  PATH.

## Licence and provenance

MIT, same as upstream. Upstream copyright remains with Yuxiang Lin and Infinite
Universe, Inc. This fork's adapter is offered under the same terms. See
[`LICENSE`](LICENSE) and [`NOTICE`](NOTICE). The original upstream README is
preserved at [`READMEs/UPSTREAM-README.md`](READMEs/UPSTREAM-README.md).
