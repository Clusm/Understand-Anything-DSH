# 理解一切 · Understand Anything（DSH 移植版）

把任意代码库、知识库或文档变成**可交互的知识图谱** —— 能点、能搜、能问。

这是 [Understand-Anything](https://github.com/Egonex-AI/Understand-Anything) 的
**DeepSeek Harness（DSH）移植版**：上游的九个技能通过一个隔离的 DSH skill provider
挂载，配了运行时 shim 和本地引擎构建脚本。

> 上游 `understand-anything-plugin/` 一个字节都没有改。所有 DSH 相关的东西都在
> 本包的 `skills/`（生成）与 `scripts/`（工具）里，未来 merge 上游不会冲突。

---

## 它解决什么问题

你刚进一个新团队，接手 20 万行代码。从哪儿看起？

`understand` 会用多智能体流水线扫你的项目，抽出每个文件、函数、类、依赖关系，生成
`.ua/knowledge-graph.json`，然后给你一个能缩放、能搜索、能点开的 Dashboard。

**目标不是画一张"看起来很复杂"的图，而是一张能安静教会你这个代码库怎么拼起来的图。**

---

## 九个技能

| 技能 | 触发场景 | 产出 |
|---|---|---|
| `understand` | 首次分析 / 增量更新 | `.ua/knowledge-graph.json` |
| `understand-chat` | 问"支付流程怎么走的" | 基于图谱的回答，带节点引用 |
| `understand-dashboard` | 想看可视化 | 本地 Dashboard，打印带 token 的 URL |
| `understand-diff` | 提交前评估影响面 | 受影响的节点/层/流程 |
| `understand-explain` | 深挖某个文件或函数 | 逐层解释 + 上下游关系 |
| `understand-onboard` | 新人入职 / 交接 | 按依赖顺序的学习路径 |
| `understand-domain` | 想看业务而非代码结构 | 业务域 / 流程 / 步骤 的水平图 |
| `understand-knowledge` | 分析 Karpathy 式 LLM wiki | 实体 + 隐式关系 + 话题聚类 |
| `understand-figma` | 分析 Figma 设计稿 | 页面/组件/组件集/实例/design token 图 |

---

## 怎么用（中文速查）

### 安装

```bash
# 1. 准备本地分析引擎（构建一次 @understand-anything/core，约 1 分钟）
node dsh-plugin/scripts/setup-engine.mjs

# 2. 注册到 DSH profile（默认 desktop；离线、可逆、写前备份）
node dsh-plugin/scripts/install-into-profile.mjs desktop

# 3. 多数构建会热更新技能目录；没看到就重启 DSH
```

### 自检（怀疑环境有问题时先跑这个）

```bash
node dsh-plugin/scripts/selftest.mjs
```

2 秒、零 token，会造一个 JS/TS/Python 临时工程，跑技能的三个确定性步骤，
断言解析出 `a, Alpha, b, helper, Gamma`。

### 开始分析

用自然语言即可，例如：

- 「用 understand 技能分析这个项目」
- 「用 understand 分析 `src/frontend`，排除测试文件」
- 「用 understand-chat 讲讲鉴权是怎么做的」
- 「用 understand-dashboard 把图打开」

常用参数（写在请求里即可，DSH 不做 `$ARGUMENTS` 替换）：

| 参数 | 作用 |
|---|---|
| `--language zh` | 生成中文摘要、Dashboard 文案、导览解说 |
| `--exclude "tests/*,docs/*"` | 排除路径，支持 gitignore 语法与 `!` 取反 |
| `--full` | 忽略已有图谱，强制全量重建 |
| `--review` | 用 LLM 做图谱完整性复核（更慢更贵） |
| 路径参数 | 只分析指定子目录，monorepo 必备 |

首次跑大项目**很贵**（每个文件都要过 LLM）。建议先挑一个子目录或加 `--exclude`。

---

## 数据都放在哪

```
<项目>/.ua/
├── knowledge-graph.json     # 主图谱，可以提交进 git 给团队共享
├── config.json              # 语言、autoUpdate 等偏好
└── intermediate/            # 中间产物，本地草稿，不要提交
```

（若项目已有旧的 `.understand-anything/` 目录，会继续用它，不做迁移。）

团队共享只需要提交 `.ua/` 下除 `intermediate/` 以外的内容：

```gitignore
.ua/intermediate/
.ua/diff-overlay.json
```

图谱超过 10 MB 时建议走 git-lfs。

---

## 和上游的差异

| | 上游（Claude Code） | 本移植版（DSH） |
|---|---|---|
| 安装 | `/plugin marketplace add` | `setup-engine.mjs` + `install-into-profile.mjs` |
| 调用 | `/understand` 斜杠命令 | 技能名 `understand`，或自然语言 |
| 参数 | `$ARGUMENTS` 由宿主替换 | 模型从你的请求里解析 |
| 子智能体 | `Task` + `agents/*.md` 定义 | `subagent` 工具，agent 文件正文当 prompt |
| 提交钩子 | `PostToolUse` 自动增量更新 | **未移植**，手动重跑（默认增量） |
| 运行时 | 假设 `node`/`pnpm` 在 PATH | `bin/` shim 解析 DSH 自带运行时 |

---

## 环境要求与已知限制

- DSH ≥ 0.2（用到 `@deepseek-ai/dsh-skill-filesystem`）
- Node ≥ 22、Python 3 —— **DSH 自带即可**，shim 会自己找
- tree-sitter 走 **WASM**，不需要 MSVC / node-gyp
- Dashboard 首次运行需要联网拉取预构建 viewer
- 提交钩子未移植：`--auto-update` 在 DSH 下不生效
- 技能在 Windows 上验证过；macOS/Linux 下 shim 会退化为直接找 PATH

更细的踩坑记录见 [`DSH-ADAPTATION.md`](../DSH-ADAPTATION.md)。

---

## 许可与来源

MIT，与上游一致。上游版权归 Yuxiang Lin 与 Infinite Universe, Inc. 所有。
本移植版沿用同一许可，来源记录见 [`NOTICE`](../NOTICE)。
