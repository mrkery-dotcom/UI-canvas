# UI Canvas

![test](https://github.com/mrkery-dotcom/UI-canvas/actions/workflows/test.yml/badge.svg)

**Before the AI writes your interface, it hands you a canvas. You drag the boxes. Then it writes the code.**

An agent skill for building system UI — admin panels, consoles, dashboards, internal tools, multi-screen apps, anything with roles and states.

[English](#what-this-is) · [中文](#中文说明)

---

## The problem

The expensive part of AI-generated UI is not writing the code. It is **guessing wrong**.

Ask for "an order management system" and the model will produce something. It will also silently decide, on your behalf: how many screens there are, what goes on each one, how much data each table shows, which role sees what, what the empty state looks like. Every one of those is a guess. When a guess is wrong you do not patch it — you redo the screen, and then the three screens that depended on it.

Describing the layout in prose does not fix this, because prose is a terrible format for spatial decisions. Nobody knows what they want until they see a box in the wrong place.

## What this is

A skill that inserts one step before the code: the model draws a rough wireframe, **you drag it around in a real canvas**, and what comes back is an explicit contract — screens, coordinates, content, and your own notes as hard constraints. Then it writes the code against that.

```
your one-sentence brief
        │
        ▼
   agent writes a seed          a ~1KB JSON wireframe draft — not a blank canvas
        │
        ▼
   you open the canvas          single HTML file, no install, works offline
   and drag things around       move, resize, add, annotate, multi-screen
        │
        ▼
   you export JSON              one button, paste it back
        │
        ▼
   agent emits a contract       screen map, layout, deduped components,
                                state matrix, defaults you can veto
        │
        ▼
   agent writes the code        against the contract and your notes
        │
        ▼
   agent verifies delivery      project checks, target viewports, required states,
                                and a note-by-note trace before handoff
```

![The canvas with an agent-seeded wireframe for an order management system](docs/canvas-desktop.png)

*The agent seeds a draft; you drag it. Every block snaps to a fine grid with stronger major guides, and the note field on the right is where you pin down what you have not decided yet.*

## Why it is built this way

**It draws first, so you do not stare at a blank canvas.** A blank canvas is a procrastination machine: most people cannot draw a good layout from nothing, so they stall. Editing a draft is a different and much easier task than producing one.

**Two-level snapping, not free drawing.** Desktop uses 24 fine columns grouped into 12 major columns, tablet uses 16 into 8, and Android and iPhone each use 8 into 4. Blocks can take a half-major-column position, while the stronger guides keep the layout readable. A freely drawn picture is a picture; a snapped one is a spec that maps directly onto CSS Grid, flex rows, or absolutely positioned overlays.

**Notes are the whole point.** Each block has a note field, and the skill tells the agent to write *declarative assumptions* there, never questions. "Defaults to time descending, amounts right-aligned" takes you two seconds to correct. "How would you like it sorted?" turns your canvas into a questionnaire. At the end, your notes become the acceptance checklist.

**Defaults you can veto, not questions you must answer.** The canvas cannot express color, type, motion, microcopy, or empty states. Asking about each one would turn one canvas round-trip into twenty rounds of Q&A. Instead the agent commits to a specific value for each, **writes them all down**, and you scan the list and veto what is wrong. Ten seconds of scanning beats twenty questions.

**Per-screen devices.** In one real system the field worker's screen is a phone and the manager's dashboard is a desktop. Device is a property of each screen, not of the project.

![The same system's picking screen, laid out on a fine phone grid](docs/canvas-mobile.png)

*Screen three of the same seed: the warehouse picking screen, now shown in an Android phone frame with 8 fine columns grouped into 4 major columns. iPhone has its own device treatment and width.*

![The picking screen in an iPhone frame with its own status and home indicators](docs/canvas-iphone.png)

*The Android and iPhone presets are separate per-screen devices: different viewport widths, bezels, camera treatment, and gesture indicators, while both use the smaller 8-fine-column grid.*

**Evidence before defaults.** If the product already exists, the agent inspects its routes, models, permissions, components, and tokens before drawing. For a net-new product, it studies two or three relevant reference screens and records which structural decisions it borrowed and which patterns it rejects. References are evidence, not templates.

**Verification closes the loop.** Delivering the happy path is not the finish line. The agent runs the project's existing checks, inspects target viewports and required states, and traces every note from the canvas to a concrete implementation or test. Anything it could not verify is stated explicitly.

## Install

Install as a Codex plugin:

```bash
codex plugin marketplace add mrkery-dotcom/UI-canvas
codex plugin add ui-canvas@ui-canvas
```

Or use the open Agent Skills CLI for Codex, Claude Code, Cursor, and other compatible clients:

```bash
npx skills add mrkery-dotcom/UI-canvas -g
```

For manual installation, put this directory wherever your agent looks for skills:

| Agent | Typical location |
|---|---|
| Claude Code | `~/.claude/skills/ui-canvas/` |
| DSH | `~/.agents/skills/ui-canvas/` |
| Codex | `$CODEX_HOME/skills/ui-canvas/` (default: `~/.codex/skills/ui-canvas/`) |
| Other agents | Whatever location your harness documents |

```bash
# Codex, manual clone
git clone https://github.com/mrkery-dotcom/UI-canvas.git "${CODEX_HOME:-$HOME/.codex}/skills/ui-canvas"

# DSH, manual clone
git clone https://github.com/mrkery-dotcom/UI-canvas.git ~/.agents/skills/ui-canvas
```

The skill itself only relies on the `name` + `description` frontmatter fields, so it works with any harness that reads them. The browser canvas needs no installation of any kind; the seed-injection script needs Node 18+ (and there is a documented no-Node fallback).

## Requirements

- **The canvas:** nothing. One HTML file, zero dependencies, no network, no telemetry, no build step. Your wireframe is stored in your own browser's `localStorage`.
- **The seed script:** Node 18+. Optional — you can inject the seed by hand with a text substitution.
- **The tests:** Node 18+ and any Chromium-based browser.

## Using it

Just describe the system you want built. The skill triggers on its own. If you want to drive it deliberately:

> Use ui-canvas. I'm building a warehouse inbound system for receiving clerks and a shift supervisor — clerks work on phones on the floor, the supervisor works at a desk.

The canvas UI ships in English and Chinese. It follows the language the agent puts in the seed, then your browser.

## What the canvas cannot express

The skill is explicit that these must never be decided silently — they end up in the contract's "defaults you can veto" list:

color and theming · typography and type scale · motion · microcopy · loading / empty / error / no-permission / over-limit states · responsive breakpoints · tech stack and component library · accessibility, i18n, time zones, currency formats · pagination and data-volume ceilings

## Tests

```bash
node tests/lint.mjs     # 87 repo hygiene checks, no browser needed
node tests/run.mjs      # 417 assertions in a headless browser
```

Both run on every push in CI (`.github/workflows/test.yml`) — you do not have to take the numbers above on faith. Neither suite installs anything: there are no dependencies to fetch.

`tests/run.mjs` drives the real canvas in headless Chromium. Nothing is mocked: the probes dispatch genuine `PointerEvent`s and `KeyboardEvent`s at the shipped handlers and read the resulting model back. Five suites:

- **contract** — export fidelity, seed round-trip, clamping, malformed input
- **language** — resolution order and that every string follows it
- **interaction** — drag, resize, snapping, edge clamping, undo, keyboard, per-screen device
- **persistence** — drafts surviving a reload across all three `canvasId` resolution paths
- **pipeline** — that `make-canvas.mjs` output actually drives the canvas, and that the CLI fails loudly on a bad seed

`tests/lint.mjs` catches file-level drift the browser cannot see: a doc listing a block type the canvas no longer renders, a translation table missing a key, English-only files that picked up Chinese.

See [`tests/README.md`](tests/README.md) for how the harness works and how to add a case.

## Does it actually help?

We ran it rather than asserting it. Three agents got the same deliberately thin brief
— a small clinic system, four roles, mixed devices — and a fourth agent graded the
results blind against a ten-item rubric, without being told which was which:

| Deliverable | Setup | Score |
|---|---|---|
| **With skill** | the run that read `SKILL.md` and worked the process | **20 / 20** |
| Baseline | told the brief was thin and that handling the gaps was being judged | 18 / 20 |
| Baseline | the brief and nothing else | 18 / 20 |

**Read that as a direction, not a measurement.** One run per condition, one grader.
Nothing here supports a claim like "11% better".

The more useful finding is *where* the points moved, because eight of the ten items
scored full marks for **all three** documents. A capable model with no skill at all
already produced enumerated screens with roles and moments, concrete layouts, a
written list of the defaults it had chosen, a deduplicated component set, real role
differences, and a phased plan with acceptance criteria. The skill's measurable edge
was narrower than that, and specific:

- **State coverage.** The skill mandates a state matrix — loading, empty, error,
  no-permission, over-limit, per interactive block. Only the with-skill run covered
  all five for every block. One baseline wrote five numbered rules for a tablet
  losing wifi mid-entry and never once wrote down what an empty queue looks like.
- **Restraint.** Both baselines escalated their own inventions — a mandatory note to
  close an encounter, a printed clinical summary, a settings surface the clinic never
  asked for — into binding acceptance criteria. The with-skill run flagged its
  inventions as deletable and carried an explicit not-built list.

The with-skill deliverable was also the **shortest** of the three, so the win is not
an artifact of writing more.

The method, the rubric, the raw deliverables, the metrics that could not be obtained,
and **two mistakes we made running it** are all in [`eval/`](eval/README.md).

## Limitations, stated plainly

- **Geometry is tested by synthetic events, not by a human hand.** The snapping math, clamping, and undo stack are covered. How the drag *feels* — whether the snap threshold is too sticky — has not been through usability testing.
- **The canvas is low fidelity on purpose.** It settles layout, screen division, density, and content. It says nothing about how the result looks.
- **The evaluation is one run per condition.** Blind-graded, but n=1, and the margin
  was two points. It shows where the skill helps — state coverage and restraint — and
  it shows that a good model already handles the rest without it. See [`eval/`](eval/README.md).
- **It is aimed at multi-screen systems.** For a single component or a one-screen page, the canvas costs more attention than it saves, and the skill says so.

## 中文说明

**在 AI 动手写界面之前，先给你一张画布。你拖框，它再写代码。**

适用于后台管理系统、控制台、数据看板、内部工具、多屏应用——凡是有角色差异和状态分支的系统界面。

### 它解决什么

AI 写界面最贵的部分不是写代码，是**猜错**。

你说"做个订单管理系统"，模型会给你一版。同时它也会替你默默决定：一共几屏、每屏放什么、表格显示多少数据、哪个角色看到什么、空的时候长什么样。每一条都是猜测。猜错的时候你不是打补丁，你是重做那一屏——以及依赖它的另外三屏。

用文字描述布局解决不了这个问题，因为文字是表达空间决策最糟糕的格式。**没看到框放错位置之前，没人知道自己想要什么。**

### 怎么工作

1. 你说一句需求
2. AI 先画一版粗糙线框（约 1KB 的 seed），**不是给你一张空白画布**——空白画布是拖延机器，多数人画不出来，改一版草稿则容易得多
3. 你打开画布拖拽：移动、改尺寸、加块、写备注、加屏幕，每块独立选设备（Android、iPhone、平板或桌面）
4. 点「导出 JSON」，粘回对话
5. AI 产出一份**契约**：屏幕地图、布局、跨屏去重的组件清单、状态矩阵，以及一份「我将采用的默认值（你可以否决）」
6. AI 按契约写代码，同时实现每个交互块对应的加载、空、错误、无权限和超量状态
7. AI 运行项目已有的检查，检查目标尺寸和关键状态，再把你的每条备注逐条对应到代码或测试；未验证的部分必须明说

### 五个关键设计

**双层网格吸附，不是自由绘制。** 桌面是 24 个细列组成 12 个主栏，平板是 16 个细列组成 8 个主栏，Android 和 iPhone 都是 8 个细列组成 4 个主栏。块可以落在半栏位置，较明显的主栏线又能保持布局可读。自由画出来的是一张画；吸附出来的坐标能直接映射成 CSS Grid、flex 布局或分层定位。它是布局谈判工具，不是设计工具。

**备注是核心。** 每个块有备注字段。skill 要求 AI 在这里写**陈述句假设，不写问句**——"默认按时间倒序，金额右对齐"你两秒就能改成想要的；"你希望怎么排序？"会把画布变成问卷。最后这些备注就是验收清单。

**默认可否决，而不是逐个提问。** 画布表达不了颜色、字体、动效、微文案、空状态。逐个问你会把一次画布往返变成二十轮问答。所以 AI 按专业判断定好每一项、**全部写出来**，你扫一眼否决不对的。

**先看证据，再定默认值。** 如果产品已经存在，AI 会先看现有路由、数据模型、权限、组件和设计令牌，再决定画布；如果是全新产品，则会研究两三个相关参考界面，并记录借用了哪些结构决策、拒绝了哪些模式。参考是证据，不是照抄模板。

**验证闭环。** 写完正常流程不算完成。AI 要运行项目已有的测试、类型检查、lint 和构建，检查目标尺寸与必要状态，并把你在画布上写的每条备注对应到具体实现或测试。无法验证的内容必须明确报告。

### 安装

作为 Codex 插件安装：

```bash
codex plugin marketplace add mrkery-dotcom/UI-canvas
codex plugin add ui-canvas@ui-canvas
```

也可以使用开放的 Agent Skills CLI，为 Codex、Claude Code、Cursor 等兼容客户端安装：

```bash
npx skills add mrkery-dotcom/UI-canvas -g
```

手动安装时，把仓库克隆到你的 agent 读取 skill 的目录：

```bash
# Codex 手动克隆
git clone https://github.com/mrkery-dotcom/UI-canvas.git "${CODEX_HOME:-$HOME/.codex}/skills/ui-canvas"

# DSH 手动克隆
git clone https://github.com/mrkery-dotcom/UI-canvas.git ~/.agents/skills/ui-canvas
```

Claude Code 用 `~/.claude/skills/ui-canvas/`。skill 只依赖 `name` + `description` 两个 frontmatter 字段，任何读它们的 harness 都能用。

**依赖**：画布本体零依赖、零网络、零遥测，单文件离线可用，数据存在你自己浏览器的 localStorage 里。注入 seed 的脚本需要 Node 18+，另有免 Node 的文本替换降级做法。

界面语言支持中英双语，跟随对话语言（`seed.meta.lang`）或浏览器设置：

![中文界面](docs/canvas-zh.png)

### 画布表达不了的

这些在契约里必须显式列出，不许静默决定：颜色与主题 · 字体与字号阶梯 · 动效 · 微文案 · 加载/空/错误/无权限/超量状态 · 响应式断点 · 技术栈与组件库 · 无障碍与国际化 · 分页与数据量上限

### 测试

```bash
node tests/lint.mjs     # 仓库卫生检查，不需要浏览器
node tests/run.mjs      # 417 条断言，无头浏览器
```

测试不 mock 任何东西：探针向真实事件处理器派发 `PointerEvent` / `KeyboardEvent`，再把模型读回来。五个套件覆盖导出契约保真度、语言解析、拖拽手势、草稿持久化和 CLI 管线。

### 已知边界

- **几何靠合成事件验证，没有经过人手体验测试。** 吸附数学、边界钳制、撤销栈都覆盖了；拖起来"手感"如何（吸附阈值会不会太粘）没测过。
- **画布是刻意低保真的。** 它敲定布局、分屏、密度、内容，不决定成品长什么样。
- **skill 指令本身没做过 A/B 基准测试**——省返工的机制是推理出来的，不是测出来的。如果你做了这个实验，非常欢迎分享结果。
- **它面向多屏系统。** 单个组件或单屏小页面，画布的注意力成本超过收益，skill 里写明了这一点。

## License

MIT
