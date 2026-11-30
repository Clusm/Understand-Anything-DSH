<!--
  Injected by scripts/build-skills.mjs immediately after each SKILL.md
  frontmatter. Keep this short: it is repeated in all nine skills.
-->
## DSH runtime (DeepSeek Harness)

This skill was written for Claude Code. In DSH, apply these three substitutions.

1. **Bootstrap every new shell** before any other command:

   ```bash
   export UA_ROOT="$(cd "<SKILL_DIR>/../.." && pwd -P)"
   export PATH="$UA_ROOT/bin:$PATH"
   eval "$(node "$UA_ROOT/scripts/ua-env.mjs")"
   ```

   `<SKILL_DIR>` is the base directory DSH reports when this skill loads.
   `bin/` shims `node`, `python`, `python3`, `pnpm` and `npx` to DSH's bundled
   runtimes — DSH exposes none of them on PATH, its Node build ships no npm/npx,
   and on Windows the `python3` that *is* on PATH is an unusable Store stub.
   `ua-env.mjs` then exports `UA_NODE`, `UA_PLUGIN_ROOT`, `CLAUDE_PLUGIN_ROOT`
   and `NODE_PATH`, and prepends the real node directory so cmd.exe-spawned
   children (pnpm lifecycle scripts, `node_modules/.bin/*.cmd`) still work. That
   keeps this skill's own plugin-root detection and its
   `@understand-anything/core` imports running unchanged.
   If `UA_PLUGIN_ROOT` is empty, run `node "$UA_ROOT/scripts/setup-engine.mjs"` first.

2. **`$ARGUMENTS` is not substituted.** Parse the flags documented below out of
   the user's request text yourself.

3. **Subagents.** Where this skill says *dispatch a subagent using the `X` agent
   definition (at `agents/X.md`)*, use DSH's `subagent` tool: read
   `$UA_ROOT/agents/X.md` in full and pass its body as the opening of the
   prompt, followed by the context blocks this skill specifies. Keep the stated
   concurrency limit (≤5) — DSH does not enforce it. `Bash`/`Read`/`Write` tool
   references mean: run a shell command / read a file / write a file.
