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
   `bin/node` and `bin/python3` shim DSH's bundled runtimes (on Windows the
   `python3` on PATH is an unusable Store stub). `ua-env.mjs` exports
   `UA_PLUGIN_ROOT` / `CLAUDE_PLUGIN_ROOT` / `NODE_PATH` so this skill's own
   plugin-root detection and its `@understand-anything/core` imports work
   unchanged. If `UA_PLUGIN_ROOT` is empty, run `node "$UA_ROOT/scripts/setup-engine.mjs"` first.

2. **`$ARGUMENTS` is not substituted.** Parse the flags documented below out of
   the user's request text yourself.

3. **Subagents.** Where this skill says *dispatch a subagent using the `X` agent
   definition (at `agents/X.md`)*, use DSH's `subagent` tool: read
   `$UA_ROOT/agents/X.md` in full and pass its body as the opening of the
   prompt, followed by the context blocks this skill specifies. Keep the stated
   concurrency limit (≤5) — DSH does not enforce it. `Bash`/`Read`/`Write` tool
   references mean: run a shell command / read a file / write a file.
