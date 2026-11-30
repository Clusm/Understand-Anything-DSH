# 详细使用说明

> 面向 DeepSeek Harness（DSH）用户的完整操作手册。
> 上游项目：[Understand-Anything](https://github.com/Egonex-AI/Understand-Anything)

## 目录

- [1. 安装](#1-安装)
- [2. 第一个项目](#2-第一个项目)
- [3. 九个技能详解](#3-九个技能详解)
- [4. 参数详解](#4-参数详解)
- [5. 数据目录与团队共享](#5-数据目录与团队共享)
- [6. Dashboard 界面详解](#6-dashboard-界面详解)
- [7. 成本控制](#7-成本控制)
- [8. 故障排查](#8-故障排查)
- [9. 升级、卸载与回滚](#9-升级卸载与回滚)
- [10. 与上游的对应关系](#10-与上游的对应关系)

---

## 1. 安装

### 1.1 环境前置

不需要自己装 Node 或 Python —— **DSH 自带运行时**，本插件用 `bin/` 下的 shim 去解析它们。
你只需要一个能跑的 DSH（≥ 0.2）。

确认插件目录结构完整：

```bash
cd <仓库>/dsh-plugin
ls        # 应看到 index.mjs skills.mjs bin/ scripts/ skills/ agents/ cordis.patch.yml
```

### 1.2 三步安装

```bash
# 第一步：构建本地分析引擎（构建 @understand-anything/core，约 1 分钟，需联网）
node dsh-plugin/scripts/setup-engine.mjs

# 第二步：注册到 DSH profile（默认 desktop）
node dsh-plugin/scripts/install-into-profile.mjs desktop

# 第三步：检查技能目录；没出现就重启 DSH
```

`setup-engine.mjs` 是**幂等**的：如果 `packages/core/dist/index.js` 已存在就什么都不做。
它会做三件事：

1. `pnpm install --node-linker=hoisted --ignore-scripts`
2. `pnpm --filter @understand-anything/core build`
3. 建立 `~/.understand-anything-plugin` 符号链接（让上游自带的根目录探测逻辑零改动命中）

`install-into-profile.mjs` 同样幂等，且**不碰 pnpm**：它建立目录链接、把包名追加进
`dsh.profile.bundles`，写之前备份 `package.json`。

### 1.3 安装后自检

```bash
node dsh-plugin/scripts/selftest.mjs
```

预期输出：

```text
ok   scan-project: 4 file(s), complexity small
ok   compute-batches: 1 batch(es)
ok   extract-structure: 4 analyzed, 4 ok, 0 failed
ok   symbols recovered across js/ts/python: a, Alpha, b, helper, Gamma
ok   python reachable (…\dependencies\python\python.exe) — graph merge steps will work
selftest passed — the engine can scan, batch and parse code on this machine
```

再跑包级检查：

```bash
node dsh-plugin/test/apply.smoke.mjs     # 8 项 bundle 级断言
```

### 1.4 确认技能已加载

在 DSH 会话里，技能目录应出现这九个：

```
understand  understand-chat  understand-dashboard  understand-diff  understand-domain
understand-explain  understand-figma  understand-knowledge  understand-onboard
```

多数 DSH 构建会**热更新**技能目录，无需重启；若没出现，重启 DSH 即可。

---

## 2. 第一个项目

### 2.1 挑一个"小"目标

首次分析的成本与文件数**成正比**。别一上来就全量。

```text
用 understand 分析 src/frontend 这个目录
```

或者排除掉不需要的部分：

```text
用 understand 分析这个项目，排除 tests 和 docs 和 assets
```

### 2.2 生成中文内容

```text
用 understand 分析 src 目录，语言用中文
```

对应 `--language zh`。该偏好会写入 `.ua/config.json`，之后增量更新沿用。

支持：`en`（默认）、`zh`、`zh-TW`、`ja`、`ko`、`ru`、`vi`。

### 2.3 看结果

```text
用 understand-dashboard 打开图谱
```

会启动本地服务并打印一个带 token 的 URL（形如 `http://127.0.0.1:5173/?token=…`）。
它只读本地磁盘，不联网、不上传。

### 2.4 之后每次改动

```text
用 understand 增量更新图谱
```

默认为增量：只重新分析改动的文件，成本远低于首次。

---

## 3. 九个技能详解

### 3.1 `understand` —— 分析与建图

**什么时候用**：首次进入项目；改了大量代码后刷新。

**它做什么**（7 个阶段）：

1. 解析项目根、数据目录、语言偏好
2. 扫描文件、识别语言与框架
3. 分批（小文件自动合并，减少 LLM 调用）
4. 并行分析文件（最多 5 个并发 worker），抽取函数/类/导入/调用
5. 归纳架构分层
6. 校验图谱完整性
7. 生成引导式导览（guided tour）

**产出**：`.ua/knowledge-graph.json` + `.ua/intermediate/` 中间产物。

**注意**：这是**唯一**会全量读你代码的技能，也是 token 大头。

---

### 3.2 `understand-chat` —— 对着图谱问问题

**什么时候用**：你不想读代码，只想搞懂某个机制。

```text
用 understand-chat 讲讲鉴权是怎么做的
用 understand-chat 支付流程涉及哪些文件
```

**前提**：项目里已有 `.ua/knowledge-graph.json`。

**特点**：回答基于图谱节点，会带引用；比纯文本检索更准，因为它知道调用关系。

---

### 3.3 `understand-dashboard` —— 可视化

**什么时候用**：需要"看一眼全貌"，或给同事演示。

```text
用 understand-dashboard 打开图谱
```

**前提**：图谱已生成。Dashboard 优先使用发布版预构建 viewer（首次需联网），
其次才回退到本地 `packages/dashboard` 开发服务器。

**界面细节见[第 6 节](#6-dashboard-界面详解)。**

---

### 3.4 `understand-diff` —— 改动影响面

**什么时候用**：提交前想知道"我这一改会波及什么"。

```text
用 understand-diff 看看我当前改动的影响面
```

**产出**：受影响的节点、所在图层、相关业务流程；适合给 PR 描述补一段"影响分析"。

---

### 3.5 `understand-explain` —— 单点深挖

**什么时候用**：盯上了一个文件或函数，想要逐层解释。

```text
用 understand-explain 解释 src/auth/login.ts
用 understand-explain 讲讲 resolveToken 这个函数
```

**产出**：它是干什么的、被谁调用、调用了谁、在整个系统里的位置。

---

### 3.6 `understand-onboard` —— 新人指南

**什么时候用**：交接、入职、写项目 README 的"从这里开始"。

```text
用 understand-onboard 给新人写一份上手指南
```

**产出**：按依赖顺序组织的学习路径 —— 先看什么、再看什么，为什么这个顺序。

---

### 3.7 `understand-domain` —— 业务视角

**什么时候用**：你想看的不再是"哪个文件"，而是"哪条业务流"。

```text
用 understand-domain 抽取业务域
```

**产出**：业务域（domains）、流程（flows）、步骤（steps）构成的横向图，
和结构图是两个视角。可以独立跑，也可以基于已有图谱派生。

---

### 3.8 `understand-knowledge` —— 分析 LLM wiki

**什么时候用**：你有一个 Karpathy 风格的 LLM wiki（`index.md` + wikilink 组织）。

```text
用 understand-knowledge 分析 docs/wiki 这个知识库
```

**产出**：实体、隐式关系、断言（claims）与话题聚类构成的力导向图。
解析分两段：确定性解析器抽 wikilink/分类，LLM 再发现隐式关联。

---

### 3.9 `understand-figma` —— Figma 设计稿

**什么时候用**：想把设计稿变成可导航的组件图谱。

```text
用 understand-figma 分析这个 Figma 文件 <链接或 file key>
```

**前提**：需要 Figma REST API 凭据。

**产出**：页面 / 屏幕 / 组件 / 组件集 / 实例 / design token 的图谱。

---

## 4. 参数详解

DSH **不做** `$ARGUMENTS` 替换 —— 参数由模型从你的自然语言请求里解析。
所以直接说人话即可，下面是它认识的语义：

| 参数 | 含义 | 说明 |
|---|---|---|
| `--full` | 忽略已有图谱，强制全量重建 | 默认是增量，别乱用 |
| `--language <lang>` | 生成内容的语言 | 影响节点摘要、Dashboard 文案、导览解说；会存进 `config.json` |
| `--exclude "<patterns>"` | 额外排除路径 | gitignore 语法，支持 `!` 取反；优先级高于内置默认与 `.understandignore` |
| `--review` | 用 LLM 做图谱完整性复核 | 默认是内联的确定性校验；`--review` 更慢更贵 |
| `--auto-update` / `--no-auto-update` | 写入 `autoUpdate` 偏好 | **在 DSH 下不生效**（钩子未移植） |
| 一个目录路径 | 只分析该子目录 | monorepo 必备 |

**请求示例**：

```text
用 understand 分析 src/frontend，排除 "tests/*,docs/*"，语言中文
用 understand --full 重建整个项目的图谱
```

内置默认会跳过 `node_modules`、`.git`、`dist`、构建产物等。

---

## 5. 数据目录与团队共享

### 5.1 目录结构

```text
<项目>/.ua/
├── knowledge-graph.json     # 主图谱
├── config.json              # 语言、autoUpdate 等偏好
├── diff-overlay.json        # 改动叠加层（本地）
└── intermediate/            # 中间产物（本地草稿）
```

若项目已存在旧的 `.understand-anything/` 目录，插件会**继续用它**，不做迁移。

### 5.2 什么该提交

图谱就是 JSON —— **提交一次，团队其他人直接省掉整条管线**。

```gitignore
.ua/intermediate/
.ua/diff-overlay.json
```

其余都提交。图谱超过 10 MB 建议走 git-lfs：

```bash
git lfs install
git lfs track ".ua/*.json"
git add .gitattributes .ua/
```

### 5.3 不装 Claude Code 也能看图

只要图谱已生成并提交，任何人都能本地打开（只需 Node ≥ 18，无 LLM、无 API key）：

```bash
npx https://github.com/Egonex-AI/Understand-Anything/releases/latest/download/understand-anything-viewer.tgz <项目路径>
```

> 本移植版的 `bin/npx` 会把这条命令转成 `pnpm dlx`。

---

## 6. Dashboard 界面详解

Dashboard 是这套东西的门面。它把 `knowledge-graph.json` 渲染成一个可交互的画布。

### 6.1 结构图视图（主视图）

- **节点** = 文件 / 函数 / 类；**连线** = 导入、调用、继承、包含关系
- 可**平移**、**缩放**、**点击**任意节点
- 选中节点后出现**详情面板**：纯英文/中文摘要、代码片段、上下游关系

### 6.2 图层图例（Layer visualization）

自动按架构层分组并着色，典型分层：

```
API → Service → Data → UI → Utility
```

图例告诉你颜色与层的对应关系。找"入口在哪"通常从 API 层开始。

### 6.3 搜索

两种：

- **模糊搜索** —— 按名字找（`login`、`PaymentService`）
- **语义搜索** —— 按意思找（"哪些部分在处理鉴权"）

结果会高亮并跳转到图上位置。

### 6.4 引导式导览（Guided tours）

自动生成的讲解路线，**按依赖顺序**排列 —— 这是它区别于普通图谱工具的核心：

> 先看底层工具，再看服务，最后看入口；而不是从 `index.ts` 开始晕。

适合第一次接触项目时按顺序点。

### 6.5 业务域视图（Domain view）

切到 domain 视角后，画布变成横向的业务流程图：域 → 流程 → 步骤。
代码结构图回答"代码怎么组织"，业务域图回答"业务怎么跑"。

前提：跑过 `understand-domain`。

### 6.6 改动影响视图（Diff impact）

展示当前改动波及的节点与流程，用于提交前自检。

### 6.7 角色自适应（Persona-adaptive UI）

同一个图，不同人看到的信息密度不同：

- **初级开发** —— 更多解释性文案
- **产品/PM** —— 更偏业务概念，弱化实现细节
- **资深/进阶** —— 更多结构与关系细节

### 6.8 语言概念卡（Language concepts）

覆盖 12 类编程模式（泛型、闭包、装饰器……），在出现的位置就地解释，
避免"语法我都懂但看不懂这里"的断裂感。

### 6.9 界面语言

Dashboard 的标签、按钮、tooltip 跟随 `--language` 设置：

```text
用 understand-dashboard 打开，语言中文
```

---

## 7. 成本控制

首次全量分析是**唯一**的贵点。按性价比排序的做法：

1. **只分析一个子目录** —— 收益最大的一步
2. **`--exclude` 掉测试、文档、资源、生成代码**
3. **先跑小目录验证流程**，再决定是否扩大范围
4. **别用 `--full`** —— 默认增量只处理改动文件
5. **`--review` 按需开** —— 默认的内联校验通常够用
6. **把图谱提交进仓库** —— 同事不必再跑一遍

粗略直觉：LLM 调用量 ≈ 代码文件数 ÷ 每批文件数 × 每个 worker 的提示词开销。
334 个代码文件的项目，全量首跑属于"明显能感觉到"的量级。

---

## 8. 故障排查

| 现象 | 原因 | 处理 |
|---|---|---|
| 技能目录里没有 `understand-*` | 未注册 / 未重启 | 重跑 `install-into-profile.mjs`；重启 DSH |
| `command not found: node` | DSH 不把运行时放进 PATH | 确认已 `eval "$(node scripts/ua-env.mjs)"`，或 `bin/` 在 PATH 最前 |
| `python` 静默无输出 | Windows 商店版占位符 | 用 `bin/python`；或设 `UA_PYTHON` 指向真实解释器 |
| `Cannot find module '@understand-anything/core'` | 引擎没构建 | `node scripts/setup-engine.mjs` |
| `ERR_PNPM_SYMLINK_FAILED` | pnpm 默认符号链接布局在该环境崩溃 | 必须 `--node-linker=hoisted`（`setup-engine.mjs` 已固定） |
| `ECONNRESET` / 安装中断 | 代理或 registry 抖动 | `setup-engine.mjs` 有重试；多跑一次 |
| Dashboard 打不开 | 图谱未生成 / 首次拉取 viewer 失败 | 先 `understand`；检查网络 |
| 写 `.ua/` 被拒 | DSH 沙箱限制写入工作区外 | 分析对象必须在工作区内 |
| 分析很慢且贵 | 目标太大 | 缩小目录、加 `--exclude` |
| 图谱节点缺失 | 某批文件解析失败 | 看 `.ua/intermediate/` 下的失败记录，重跑该子目录 |

出问题先跑这个，能快速区分"环境坏了"还是"插件坏了"：

```bash
node dsh-plugin/scripts/selftest.mjs
```

---

## 9. 升级、卸载与回滚

### 升级插件（合并上游）

```bash
git fetch upstream
git merge upstream/main
node dsh-plugin/scripts/build-skills.mjs     # 重新生成 skills/ 与 agents/
node dsh-plugin/scripts/setup-engine.mjs     # 依赖变了才需要
```

`skills/` 和 `agents/` 是生成产物，**不要手改** —— 它们会在下次生成时被覆盖。

### 卸载

```bash
node dsh-plugin/scripts/install-into-profile.mjs desktop --uninstall
```

再清理构建产物（可选）：

```bash
rm -rf understand-anything-plugin/node_modules \
       understand-anything-plugin/packages/core/dist
```

### 回滚

`install-into-profile.mjs` 每次写入前都会备份：

```
~/.dsh/profiles/desktop/package.json.bak-dsh-ua-install
```

直接用它覆盖回去即可。

---

## 10. 与上游的对应关系

| 上游（Claude Code） | 本移植版（DSH） |
|---|---|
| `/understand` 等斜杠命令 | 同名技能，用自然语言或技能名调用 |
| `$ARGUMENTS` 宿主替换 | 模型从请求里解析 |
| `Task` + `agents/*.md` | `subagent` 工具，agent 正文当 prompt |
| `hooks/hooks.json`（提交后自动更新） | **未移植** |
| `${CLAUDE_PLUGIN_ROOT}` | `ua-env.mjs` 导出，兼容原逻辑 |
| `install.sh` / `install.ps1` | `setup-engine.mjs` + `install-into-profile.mjs` |

上游原文保留在 [`READMEs/UPSTREAM-README.md`](../../READMEs/UPSTREAM-README.md)，
改动理由见 [`DSH-ADAPTATION.md`](../../DSH-ADAPTATION.md)。
