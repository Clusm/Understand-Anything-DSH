# Understand Anything — DeepSeek Harness port

Turn any codebase, knowledge base or docs set into an **interactive knowledge
graph** you can explore, search and ask questions about.

This is the **DeepSeek Harness (DSH) port** of
[Understand-Anything](https://github.com/Egonex-AI/Understand-Anything). The nine
upstream skills are mounted through an isolated DSH skill provider, with runtime
shims and a local engine build.

> Upstream `understand-anything-plugin/` is byte-for-byte pristine. Everything
> DSH-specific lives in this package: generated `skills/` plus tooling in
> `scripts/`, so future upstream merges never conflict.

---

## Why it exists

You just joined a team. The codebase is 200,000 lines. Where do you start?

`understand` runs a multi-agent pipeline over your project, extracts every file,
function, class and dependency, writes `.ua/knowledge-graph.json`, and gives you a
dashboard you can pan, zoom, search and click through.

**The goal is not a graph that impresses you with how complex the codebase is —
it is a graph that quietly teaches you how the pieces fit together.**

---

## The nine skills

| Skill | Use it when | Output |
|---|---|---|
| `understand` | first analysis / incremental refresh | `.ua/knowledge-graph.json` |
| `understand-chat` | "how does the payment flow work?" | answers grounded in graph nodes |
| `understand-dashboard` | you want the visuals | local dashboard + tokenised URL |
| `understand-diff` | before committing | affected nodes, layers, flows |
| `understand-explain` | deep dive on a file or function | layered explanation + callers |
| `understand-onboard` | onboarding / handover | dependency-ordered learning path |
| `understand-domain` | business view, not code structure | domains / flows / steps graph |
| `understand-knowledge` | Karpathy-style LLM wiki | entities, implicit links, clusters |
| `understand-figma` | Figma via REST API | pages/components/tokens graph |

---

## Install

```bash
# 1. Build the local analysis engine once (~1 minute, needs network)
node dsh-plugin/scripts/setup-engine.mjs

# 2. Register the bundle with a DSH profile (default: desktop)
node dsh-plugin/scripts/install-into-profile.mjs desktop

# 3. Most DSH builds hot-reload the skill catalog; otherwise restart DSH
```

Verify the machine before blaming the plugin:

```bash
node dsh-plugin/scripts/selftest.mjs
```

Two seconds, zero tokens: it builds a throwaway JS/TS/Python fixture, runs the
three deterministic engine steps the skill runs, and asserts the parsers
recovered `a, Alpha, b, helper, Gamma`.

---

## Usage

Plain language works:

- "use the understand skill to analyze this project"
- "analyze `src/frontend` with understand, exclude tests"
- "ask understand-chat how authentication works"
- "open the understand-dashboard"

Flags you can mention in the request (DSH does not substitute `$ARGUMENTS`):

| Flag | Effect |
|---|---|
| `--language zh` | Chinese summaries, dashboard copy and tour narration |
| `--exclude "tests/*,docs/*"` | skip paths; gitignore syntax incl. `!` negation |
| `--full` | ignore the existing graph, rebuild from scratch |
| `--review` | full LLM graph review (slower, costlier) |
| a directory path | analyse one subtree — essential in monorepos |

The first full run **is expensive**: every file goes through an LLM. Start with a
subdirectory or add `--exclude`.

---

## Where data lives

```
<project>/.ua/
├── knowledge-graph.json     # the graph — commit this to share it
├── config.json              # language, autoUpdate and friends
└── intermediate/            # scratch, do not commit
```

Commit everything under `.ua/` except `intermediate/` and `diff-overlay.json`.
For graphs over 10 MB, use git-lfs.

---

## Differences from upstream

| | Upstream (Claude Code) | This port (DSH) |
|---|---|---|
| Install | `/plugin marketplace add` | `setup-engine.mjs` + `install-into-profile.mjs` |
| Invoke | `/understand` slash command | skill `understand`, or plain language |
| Arguments | substituted by the host | parsed by the model from your request |
| Subagents | `Task` + `agents/*.md` | `subagent` tool, agent file as the prompt |
| Commit hook | `PostToolUse` auto-update | **not ported**; re-run manually (incremental) |
| Runtime | assumes `node`/`pnpm` on PATH | `bin/` shims resolve DSH's bundled runtimes |

---

## Requirements and limitations

- DSH ≥ 0.2 (`@deepseek-ai/dsh-skill-filesystem`)
- Node ≥ 22 and Python 3 — DSH's bundled runtimes are fine, the shims find them
- tree-sitter is **WASM**: no MSVC, no node-gyp
- the dashboard needs network access on first run (fetches the prebuilt viewer)
- `--auto-update` does nothing under DSH
- verified on Windows; on macOS/Linux the shims degrade to plain PATH lookups

Deeper notes: [`DSH-ADAPTATION.md`](../../DSH-ADAPTATION.md).

---

## Licence

MIT, same as upstream. Upstream copyright remains with Yuxiang Lin and Infinite
Universe, Inc. Provenance: [`NOTICE`](../../NOTICE).
