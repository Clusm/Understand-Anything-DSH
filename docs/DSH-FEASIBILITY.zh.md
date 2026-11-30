> **状态说明**：本文件是适配前的可行性评估（2026-11-30）。评估结论已全部落地，
> 实际实现见 [`dsh-plugin/`](../dsh-plugin/README.md) 与 [`DSH-ADAPTATION.md`](../DSH-ADAPTATION.md)。
> 保留原文以记录验证过程与踩坑，文中"建议/计划"部分视为历史。

---

# Understand-Anything → DeepSeek Harness 适配可行性评估

> 评估对象：`Egonex-AI/Understand-Anything` v2.9.8（MIT）
> 评估环境：本机 DSH `0.2.2-rc.5` / Node v24.21.0 / pnpm 10.6.2 / Windows
> 评估方式：拉取真实源码 + **实机跑通关键链路**（非纸面推断）

---

## 一、结论先行

**可行，但需要"外层改造 + 引擎复用"两段式适配。**

| 判断 | 说明 |
|---|---|
| 能不能装成 DSH 插件 | **能**。DSH 插件 = npm 包 + `cordis.patch.yml` + 可选 skill provider，机制清晰 |
| 核心算法能否复用 | **能，已实机验证**。确定性抽取链路（core + WASM tree-sitter）在本机跑通 |
| 是否零改动 | **否**。需要处理 4 个真实拦路虎（见第四节） |
| 值得做吗 | **值得**，但它不是"轻量插件"，而是"带本地引擎的重型技能套件" |
| 工作量 | **约 2–4 人日**做到可用；做到生产级（含 hooks/dashboard 集成）再 +1–2 人日 |

---

## 二、实机验证结果（关键证据）

不是看 README 猜的，以下都是本机真跑出来的：

| 验证项 | 结果 |
|---|---|
| 源码完整性 | 拉取成功，33 MB，9 skills / 12 agents / 13 个 `.mjs` / 5 个 `.py` |
| `packages/core` 能否构建 | ✅ `tsc` 成功，产出 `dist/` **4.1 MB** |
| core 能否被解析 | ✅ `require.resolve('@understand-anything/core')` 命中真实路径 |
| tree-sitter 是否为原生编译 | ✅ **不是**！用的是 `web-tree-sitter` **WASM**（36 个 `.wasm` 语法文件）→ 无需 MSVC / node-gyp |
| 端到端结构抽取 | ✅ 对 fixture 调用 `extract-structure.mjs`，正确解析出 `add()` 函数与 `PI`/`add` 两个 export |
| Claude 专有耦合量 | 很低：`CLAUDE_PLUGIN_ROOT` ×10、`$ARGUMENTS` ×14、`Bash tool` ×3；**`Task`/`subagent_type`/`TodoWrite`/`allowed-tools` 均为 0** |
| agents 文件可移植性 | ✅ 12 个 agent 的 frontmatter **只有 `name` + `description`**，正文是自包含提示词 → 可直接当 DSH `subagent` 的 prompt 用 |

**最关键的一条**：tree-sitter 走 WASM 意味着这个项目**没有原生编译依赖**，这在 Windows 上是最大的可行性障碍，而它不存在。

---

## 三、架构差异对照表

| 能力 | Claude Code 形态 | DSH 形态 | 适配难度 |
|---|---|---|---|
| 斜杠命令 `/understand` | `skills/<name>/SKILL.md` 自动注册为 slash command | skill，按名调用 | 🟢 低（本项目**没有 `commands/` 目录**，全部是 skills，反而好迁移） |
| 技能参数 `$ARGUMENTS` | 宿主自动替换 | DSH 不替换 | 🟡 中（改为"从用户请求文本解析参数"） |
| 子智能体 | `Task` + `agents/*.md` 定义 | `subagent` 工具，prompt 自带 | 🟢 低（正文即提示词，拼进去即可） |
| 钩子 | `hooks.json`（PostToolUse / SessionStart） | DSH 插件事件（cordis） | 🔴 高（事件模型不同，需重写或砍掉） |
| 插件根定位 | `${CLAUDE_PLUGIN_ROOT}` | 无此变量 | 🟢 低（技能本身有 `<SKILL_DIR>` 回退 + `~/.understand-anything-plugin` 候选） |
| Dashboard | 本地 vite 构建 / release viewer | 后台 job + URL | 🟡 中（优先用预构建 viewer，免 install） |
| 数据目录 | `<项目>/.ua/` | 同（但受 DSH 沙箱约束） | 🟡 中（见 4.4） |

---

## 四、四个真实拦路虎（附解法）

### 4.1 `node` / `python3` 不在 PATH 上

DSH **自带**运行时但没加进 PATH：

```
node  → C:\Users\22834\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\node\bin\node.exe  (v24.21.0)
pnpm  → .../dependencies/pnpm/bin/pnpm.mjs  (10.6.2)
python→ .../dependencies/python/python.exe  (3.12.14)
```

而技能里大量出现 `node "<SKILL_DIR>/x.mjs"` 与 `python3 ...`（5 个 `.py`）。

**解法**：提供 `bin/node`、`bin/python3` 两个 shim，技能前言统一 `export PATH="$UA_ROOT/bin:$PATH"`。本目录已附可直接用的 shim（见 `bin/`）。

**坑中坑**：`python3` 在 PATH 上确实存在，但那是微软商店占位符——
`python3 -c "print(1)"` 输出为空、静默失败。必须绕开它指向真 Python。

### 4.2 core 必须本地构建一次

`@understand-anything/core` **没有发布到 npm**（registry 返回 404），技能脚本靠 `require.resolve` 找它 → 必须先 `pnpm install && tsc`。

**解法**：引擎安装时构建一次（约 1 分钟），产物 `dist/` 4.1 MB 可长期复用。

### 4.3 子智能体调度要改写

`understand` / `understand-domain` / `understand-knowledge` 三个编排技能里写的是"dispatch a subagent using the `X` agent definition (at `agents/X.md`)"，且要求**最多 5 并发**。

**解法**：把"读 `agents/X.md` 全文 → 作为 prompt 传给 DSH `subagent` 工具"固化成规则；并发 5 在 DSH 侧无硬限制，但要自己控节奏（否则 token 爆炸）。

### 4.4 沙箱与写入边界

DSH 当前会话是 `workspace-write`，只能写 `E:\code\ScanCode V1.3.1`。管线会写 `<项目>/.ua/`。

**解法**：分析对象必须落在工作区内；否则每步都会触发沙箱拒绝。装到 `~/.dsh` / `~/.understand-anything` 也需要一次提权批准。

---

## 五、本机环境实测踩到的两个坑（会影响安装脚本）

1. **`git` / `curl` 的 TLS 全挂**：`schannel: AcquireCredentialsHandle failed (SEC_E_NO_CREDENTIALS)`，`curl` 走代理/直连/`socks5h` 全部 `exit 35`。
   → 但 **Node 的 `fetch` 正常**（`NODE_USE_ENV_PROXY=1` + `127.0.0.1:10808`）。
   **结论：安装器必须用 Node 下载，不能依赖 git clone。**

2. **pnpm 默认 symlink 模式会崩**：`ERR_PNPM_SYMLINK_FAILED Maximum call stack size exceeded`。
   → 换 `--node-linker=hoisted` 可绕过（伴随若干 `ECONNRESET` 重试和一个 `EPERM` 生命周期脚本报错，但 core 仍构建成功）。
   **结论：安装脚本要固定 hoisted + 重试。**

---

## 六、落地计划（建议按阶段）

### 阶段 1 — 引擎落地（约 0.5 人日）
- Node 下载 tarball 到 `~/.understand-anything/repo`（**不用 git**）
- `pnpm install --node-linker=hoisted` + 构建 `packages/core`
- 建立 `~/.understand-anything-plugin` 符号链接 → 让技能自带的根定位逻辑**零改动命中**

### 阶段 2 — DSH 技能包（约 1 人日）
- 打成 `dsh-plugin-understand-anything`：`package.json` + `cordis.patch.yml` + `index.mjs` + `skills.mjs`（本目录 `package-skeleton/` 已给可对照的骨架）
- 用 isolated skill provider 挂载，避免与 DSH 自带 skills 冲突
- 每个 `SKILL.md` 注入统一前言（本目录 `DSH-PREAMBLE.md`）：PATH shim、参数解析、subagent 用法

### 阶段 3 — 跑通 `/understand`（约 0.5–1 人日）
- 在小项目上验证 7 阶段管线
- 校准 token 消耗（**这是最大隐性成本**，上游自己也警告）

### 阶段 4 — 可选增强（1–2 人日）
- Dashboard：优先用 release 预构建 viewer（`npx <tgz>`），避免本地 vite 构建
- Hooks：把"提交后增量更新"重写为 DSH 插件事件（或先砍掉，手动 `/understand` 刷新）

---

## 七、风险清单

| 风险 | 等级 | 说明 |
|---|---|---|
| Token 消耗 | 🔴 高 | 首次全量分析要每个文件过 LLM。**你这个 ScanCode 项目规模不小，首次可能非常贵**。建议先 `--exclude` 缩小范围试跑 |
| 无法重启验证 | 🟡 中 | 装完必须重启 DSH 才能看到技能进入目录；我在当前会话内无法自证"已加载" |
| 上游漂移 | 🟡 中 | 适配层是补丁式的，上游大改要重新对齐；建议锁 v2.9.8 |
| 第三方代码 | 🟡 中 | MIT 协议没问题，但管线会读你整个代码库并写入 `.ua/`，敏感仓库建议先看清楚再跑 |
| Dashboard 构建 | 🟢 低 | 用预构建 viewer 可绕过 |

---

## 八、给你的建议

1. **先小后大**：先在一个几百文件的小目录上跑通，再上 ScanCode 全量。
2. **先阶段 1+2，不碰 hooks**：拿到 `/understand` + `/understand-chat` 就已经有 80% 价值。
3. 如果你只是想"看懂这个项目"，其实**不装这个插件也有更便宜的路**：DSH 自带的代码检索 + 我直接读代码，成本远低于多智能体全量图谱。这个插件真正的价值在**可视化 Dashboard 和可提交的图谱资产**（团队 onboarding、PR review）。

---

*本评估基于 2026-11-30 实机验证。*
