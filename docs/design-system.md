# 界面设计规范与动效 Token

本文定义工作台前端的视觉语言、页面排版规则与动效参数，供后续页面和组件实现共同遵守。方向参考 Apple 最新系统的 **Liquid Glass** 视觉语言（iOS 26 / macOS 26 起）：半透明玻璃导航层、克制的系统色、大圆角、清晰的信息层级，以及带弹簧感的短促动效。

只借鉴设计原则，不使用 Apple 的私有字体文件、Logo、图标或受版权保护的素材。界面文字保持中文，功能、路由与无障碍语义优先于装饰效果。

> 当前状态（2026-12-31，票 28 + 29 + 31 + 32 + 33 + 34）：已按 `apple-design-skill`（Apple HIG 整理 + Web 构建参考）复核并校准全部 Token、共享组件与全站圆角/焦点/标题样式，浅色/深色文字对比度全部 ≥ 4.5:1。`--color-brand` 对应 shadcn 的 `--accent` 悬停表面变量，避免与语义强调色命名冲突。票 29 新增数据大屏专用阴影/平台色/动效 Token、`.dashboard-card` 与 `CountUpNumber` 数字滚动（仅 `/data`）。票 31/32 将 Agent 改为全局「助手」浮层与设置中心左右布局，并增加默认会话。票 33 将主导航收敛为 内容 / 日历 / 数据 / 热点 + 设置，助手改为固定浮层抽屉（不再挤压主内容），新增全局「演示空间 / 我的数据」空间切换；字号基线统一为页面标题 28px、区块标题 18px、正文 14px、次要文字 12–13px（移除 11px 浅灰说明文字）；数据页平台翻转卡替换为可展开行表格；日历改为月/周主视图 + 日期抽屉；项目详情改为四步导航；文案统一为创作者语言（发布状态/发布结果、主稿、生成各平台版本、发布检查、演示模型），技术术语只在高级设置折叠区配白话解释。票 34 新增单一平台视觉源 `src/lib/shared/platform-theme.ts`（8 平台固定颜色/图标/简称 + 统一状态「圆点 + 文案」），全站平台色点/徽标/图表/表格/日历排期统一复用；内容页新增「当前项目」主卡与 3 个关键数字；数据页按序组织 KPI 三段变化、平台占比堆叠条、按平台堆叠趋势、规则结论、带 sparkline 的平台对比表与每期 × 平台矩阵，演示/真实布局一致且演示只保留顶部一条声明；删除演示「运营提示 / 演示建议」。

## 1. 核心原则

1. **内容清晰优先**：玻璃材质只用于导航、悬浮控件与浮层；正文、表单与列表卡片保持可读的实色或近实色表面。
2. **少即是多**：靠留白、圆角、层级和轻微阴影分组，减少分割线与重边框。
3. **层级来自材质**：画布 → 内容卡片 → 玻璃导航/浮层，最多三层；不为每个模块单独加特效。
4. **动效有物理感**：短促、可中断、以位移/缩放/透明度为主；不使用匀速长动画或夸张弹跳。
5. **渐进增强**：不支持毛玻璃或 View Transitions 的浏览器回退到纯色和普通跳转，功能不受影响。
6. **不牺牲可用性**：键盘焦点、对比度、触控区域和 `prefers-reduced-motion` 始终保留。

## 2. 视觉 Token

### 2.1 颜色

参照 `apple-design-skill` 的 Web tokens（`--label`、`--label-2`、`--separator`、`--bg-grouped`、`--accent`、`--accent-fill`、`--accent-text` 等）与 `color.md`，保留项目既有 `--color-*` 语义命名。浅色以 grouped 背景 `#f2f2f7` + 白色内容表面 + 纯黑主文字为主；深色用系统黑画布与 `#1c1c1e` 表面。主按钮背景使用 `--color-brand-fill`，蓝色文字使用 `--color-brand-ink`，状态文字按实际 tinted 底重新计算，全部文字组合 ≥ 4.5:1。

```css
:root {
  color-scheme: light;

  --color-canvas: #f2f2f7;
  --color-surface: #ffffff;
  --color-surface-muted: #f2f2f7;
  --color-surface-elevated: #f2f2f7;
  --color-ink: #000000;
  --color-ink-secondary: rgba(60, 60, 67, 0.73);
  --color-ink-tertiary: rgba(60, 60, 67, 0.3); /* 仅装饰，不用于文字 */
  --color-placeholder: rgba(60, 60, 67, 0.76);
  --color-separator: rgba(60, 60, 67, 0.29);

  --color-fill: rgba(120, 120, 128, 0.2);
  --color-fill-2: rgba(120, 120, 128, 0.12);
  --segment-track: rgba(118, 118, 128, 0.12);
  --segment-selected: #ffffff;

  /* 强调与状态：文字/图标用高对比版本 */
  --color-brand: #007aff;        /* 焦点环/图标 */
  --color-brand-fill: #0071ec;   /* 主按钮背景，白字 4.59:1 */
  --color-brand-ink: #0062ce;    /* 链接/品牌文字 */
  --color-brand-soft: rgba(0, 122, 255, 0.1);
  --color-success: #176b2d;
  --color-success-soft: rgba(52, 199, 89, 0.14);
  --color-warning: #964200;
  --color-warning-soft: rgba(255, 149, 0, 0.16);
  --color-danger: #c40013;
  --color-danger-soft: rgba(255, 59, 48, 0.12);
  --color-danger-fill: #de332a;

  /* 画布保持纯色（Apple grouped 背景），不做装饰性渐变 */
  --canvas-glow: none;
}

@media (prefers-color-scheme: dark) {
  :root {
    color-scheme: dark;

    --color-canvas: #000000;
    --color-surface: #1c1c1e;
    --color-surface-muted: #2c2c2e;
    --color-surface-elevated: #1c1c1e;
    --color-ink: #ffffff;
    --color-ink-secondary: rgba(235, 235, 245, 0.6);
    --color-ink-tertiary: rgba(235, 235, 245, 0.3);
    --color-placeholder: rgba(235, 235, 245, 0.6);
    --color-separator: rgba(84, 84, 88, 0.6);

    --color-fill: rgba(120, 120, 128, 0.36);
    --color-fill-2: rgba(120, 120, 128, 0.24);
    --segment-track: rgba(118, 118, 128, 0.24);
    --segment-selected: #636366;

    --color-brand: #0a84ff;
    --color-brand-fill: #0974df;   /* 白字 4.59:1 */
    --color-brand-ink: #64a8ff;    /* 在深灰/蓝色 tinted 底上均 ≥ 4.7:1 */
    --color-brand-soft: rgba(10, 132, 255, 0.16);
    --color-success: #30d158;
    --color-success-soft: rgba(48, 209, 88, 0.18);
    --color-warning: #ff9f0a;
    --color-warning-soft: rgba(255, 159, 10, 0.16);
    --color-danger: #ff857d;
    --color-danger-soft: rgba(255, 69, 58, 0.2);
    --color-danger-fill: #d83b31;

    --canvas-glow: none;
  }
}
```

对比度校验（WCAG 相对亮度，半透明色先按 `a × fg + (1 − a) × bg` 叠到底色；详见票 28 验收记录）：

| 文字 | 背景 | 浅色 | 深色 |
|---|---|---|---|
| 正文 `--color-ink` | surface / muted | 21.00 / 18.82 | 17.01 / 13.94 |
| 次要文字 `--color-ink-secondary` | surface / muted / glass(canvas) | 4.88 / 4.59 / 4.80 | 5.95 / 5.27 / 6.21 |
| 品牌文字 `--color-brand-ink` | surface / muted / brand-soft+muted | 5.77 / 5.17 / 4.58 | 6.96 / 5.70 / 4.76 |
| 占位文字 `--color-placeholder` | 输入框 fill-2+surface | 4.89 | 4.97 |
| 主按钮白字 | `--color-brand-fill` | 4.59 | 4.59 |
| 状态文字 success | surface / muted / success-soft+muted | 6.61 / 5.92 / 5.35 | 8.42 / 6.89 / 4.87 |
| 状态文字 warning | surface / muted / warning-soft+muted | 6.83 / 6.12 / 5.45 | 8.28 / 6.78 / 4.98 |
| 状态文字 danger | surface / muted / danger-soft+muted | 6.26 / 5.61 / 4.81 | 7.21 / 5.91 / 4.74 |
| 危险按钮白字 | `--color-danger-fill` | 4.55 | 4.58 |
| 分段选中文字 `--color-ink` | `--segment-selected` | 21.00 | 5.99 |

规则：

- 组件只引用语义 Token，不直接写具体色值；主按钮背景使用 `--color-brand-fill`，不使用 `--color-brand`（白字仅 4.02:1 / 3.65:1）。
- 状态不能只靠颜色表达，必须同时有文字或图标。
- 图表使用现有 `--chart-*`、`--color-brand` 与平台 token 色 `--platform-*`（按平台身份着色，颜色固定跟随平台而非排名），不使用高饱和多色渐变。
- 会降低文字对比度的透明度修饰（如 `text-muted-foreground/70|80|90`）不要用于文字；`--color-ink-tertiary` 仅用于箭头等装饰。
- 不提供应用内明暗切换开关，跟随系统 `prefers-color-scheme`；`prefers-contrast: more` 下次要文字与分隔线自动增强。

### 2.2 玻璃材质

参照 `hig/liquid-glass.md` 的两层模型与工程近似（Regular 玻璃约 20–40px blur、1.2–1.5× 饱和度、60–80% 填充；web 参考 24px blur / 180% saturate / 0.5px 边框 / 顶部 1px 高光）。玻璃只属于**功能层**：桌面侧栏、移动顶栏、移动底部标签栏、弹层/浮层。常驻的大面积侧栏与移动底栏使用更不透明的强玻璃，保证长文本可读。

```css
:root {
  --glass-bg: rgba(255, 255, 255, 0.55);
  --glass-bg-strong: rgba(255, 255, 255, 0.72);
  --glass-border: rgba(255, 255, 255, 0.6);
  --glass-highlight: rgba(255, 255, 255, 0.7);
  --glass-blur: 24px;
  --glass-saturate: 180%;
  --glass-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}

@media (prefers-color-scheme: dark) {
  :root {
    --glass-bg: rgba(30, 30, 32, 0.55);
    --glass-bg-strong: rgba(30, 30, 32, 0.62);
    --glass-border: rgba(255, 255, 255, 0.12);
    --glass-highlight: rgba(255, 255, 255, 0.12);
    --glass-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
  }
}
```

标准玻璃面样式：

```css
.glass-surface {
  background: var(--glass-bg);
  border: 0.5px solid var(--glass-border);
  box-shadow: var(--glass-shadow), inset 0 1px 0 var(--glass-highlight);
  -webkit-backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
  backdrop-filter: blur(var(--glass-blur)) saturate(var(--glass-saturate));
}
```

使用边界：

- **使用**：桌面侧栏、移动顶栏、移动底部标签栏、弹窗/抽屉、悬浮保存条与复制提示胶囊、Agent 侧栏。同屏常驻玻璃层不超过 2–3 块。
- **不使用**：正文卡片、表单卡片、`Alert`、长列表条目、日历事件块、图表容器；内容层不得使用 `backdrop-filter` / `backdrop-blur-*`。
- 滚动内容从固定玻璃栏下方经过时，使用 `--glass-bg-strong` 或附加底部淡出渐变，不在玻璃下再画一层不透明底色。
- 降级 1：不支持 `backdrop-filter` 时回退到不透明 `--color-surface-elevated`，边框改用 `--color-separator`（与 `prefers-reduced-transparency` 相同），不保留半透明底色。
- 降级 2：`prefers-reduced-transparency: reduce` 时所有玻璃面变为不透明 `--color-surface-elevated`、去掉模糊与高光，边框使用 `--color-separator`。
- 增强：`prefers-contrast: more` 时次要文字不透明度提升到 80%（浅色 `rgba(60,60,67,0.8)` / 深色 `rgba(235,235,245,0.8)`），浅色分隔线提升到 70%，深色分隔线使用 `rgba(235, 235, 245, 0.5)`。

### 2.3 圆角、阴影与描边

参照 `apple-design-skill` 的圆角建议：`10px / 14px / 22px / pill` 四档；全站收敛到这四个值（移动底部悬浮标签栏按 web 参考保留 28px 圆角）。阴影保持克制：卡片只做 1px 轻投影，不使用彩色发光或重阴影；焦点由 3px 系统蓝环表达。

```css
:root {
  --radius-xs: 10px;
  --radius-sm: 14px;
  --radius-md: 22px;
  --radius-lg: 22px;
  --radius-xl: 22px;
  --radius-pill: 9999px;

  --shadow-card: 0 1px 2px rgba(0, 0, 0, 0.04);
  --shadow-card-hover: 0 2px 6px rgba(0, 0, 0, 0.07);
  --shadow-dashboard-card: 0 1px 2px rgba(0, 0, 0, 0.04), 0 8px 24px rgba(0, 0, 0, 0.05);
  --shadow-dashboard-card-hover: 0 2px 4px rgba(0, 0, 0, 0.05), 0 18px 40px rgba(0, 0, 0, 0.11);
  --shadow-float: 0 12px 40px rgba(0, 0, 0, 0.14);
}
```

- 同心圆角：外层 22px 卡片内层用 14px 或 10px；外层 14px 控件内层用 10px。
- 卡片使用 22px 圆角 + `0.5–1px` 分隔线 + 轻阴影；输入框、按钮使用 14px 圆角；小标签/图标底块使用 10px 或 pill。
- 弹层/悬浮条才使用 `--shadow-float`，不叠加多重阴影。
- 描边使用 `--color-separator`（浅色 29% / 深色 60%），不再使用低对比度 14% 分隔线。

### 2.4 字体与字阶

```css
:root {
  --font-ui: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI",
    Roboto, "Helvetica Neue", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei",
    "Noto Sans CJK SC", sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
```

字体只使用系统字体栈，不加载外部字体（参照 `typography.md › Using system fonts`）。字阶对齐 `tokens.md` 的 Apple 默认尺寸，标题按页面层级使用 Title 1 / Large Title，正文保持工作台高密度阅读的 14–15px 并保证行高。

| 角色 | 字号 / 行高 | 字重 | 字距 | 用途 |
|---|---|---|---|---|
| 页面标题（Title 1） | 28px / 34px | 700 | -0.02em | `PageHeader` 与自定义页面 `h1`（各端统一 28px） |
| 区块标题（Title 3） | 18px / 24px | 700 | -0.01em | 卡片/区块 `h2` |
| 卡片标题（Headline） | 15–16px / 22px | 600 | -0.01em | `CardTitle`、侧栏模块标题 |
| 子标题（Subhead） | 14–15px / 22px | 600 | 0 | 表单分组、重要标签 |
| 正文（Body） | 14px / 22px | 400 | 0 | 页面说明、表单内容 |
| 辅助（Footnote） | 13px / 20px | 400–500 | 0 | 次要说明、按钮小号 |
| 说明（Caption） | 12px / 16px | 400–500 | 0.01em | 时间、状态、提示（不再使用 11px 浅灰） |
| 等宽（Mono） | 13px / 20px | 400 | 0 | 标识符、错误码、JSON（仅高级设置/详情折叠） |

- 中文长正文行距不小于 1.6；长文阅读宽度不超过约 72 个中文字符。
- 一个视图内字重不超过 3 种（400 / 500–600 / 700），避免满屏粗体。
- 数字统计使用 `font-variant-numeric: tabular-nums`。
- 不使用 Ultralight / Thin / Light 等细字重于小字号文字。

### 2.5 间距、尺寸与布局

```css
:root {
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 24px;
  --space-6: 32px;
  --space-7: 48px;

  --shell-sidebar: 232px;
  --shell-topbar: 56px;
  --agent-sidebar: 380px;
  --control-height: 36px;
  --touch-target: 44px;
}
```

- 页面内边距：手机 16px，平板 24px，桌面 32px；区块间距 16–24px。
- 内容最大宽度：
  - 阅读/表单：`max-w-2xl`（约 672px）到 `max-w-3xl`（约 768px）。
  - 工作台/平台版本/发布包：`max-w-4xl`（约 896px）。
  - 仪表盘/日历：`max-w-6xl`（约 1152px）。
  - xray：`max-w-[1400px]`，主从布局。
- 断点：手机 390px、`sm` 640px、`lg` 1024px、`xl` 1280px。
- 手机触控目标不小于 44px；长标题、文件名、URL 允许 `overflow-wrap: anywhere`，不产生横向滚动。
- 页面外层统一使用画布色与 `--canvas-glow`；内容区保留单列滚动，避免整页多滚动容器。

### 2.6 平台视觉标识与统一状态（票 34）

全站平台颜色、图标与简称只从 `src/lib/shared/platform-theme.ts` 读取（`getPlatformTheme` / `PLATFORM_THEME`，未知平台回退 `--color-brand`），组件不得再各自维护颜色表。颜色以 `globals.css` 的 `--platform-*` 变量输出，浅/深色各自适配：

| 平台 key | 名称 / 简称 | 图标（lucide） | 浅色 | 深色 |
|---|---|---|---|---|
| `xiaohongshu` | 小红书 / 小红书 | `Notebook` | `#ff2442` | 同 |
| `douyin` | 抖音 / 抖音 | `Music` | `#1d1d1f` | `#f5f5f7` |
| `bilibili` | 哔哩哔哩 / B站 | `Tv` | `#00aeec` | 同 |
| `shipinhao` | 视频号 / 视频号 | `Video` | `#fa9d3b` | 同 |
| `wechat` | 公众号 / 公众号 | `MessageCircle` | `#07c160` | 同 |
| `youtube` | YouTube / YouTube | `Play` | `#ff0000` | 同 |
| `x` | X / X | `AtSign` | `#111111` | `#f5f5f7` |
| `course` | 课程站 / 课程站 | `GraduationCap` | `#7c5cff` | 同 |

- 别名（`xhs`、`weixin`、`twitter`、`zsz`、`B站` 等）统一解析到上述 key；平台色只用于色点、图标、图表/占比条与缩略图占位，不承载状态含义，文字仍使用语义文字色（≥ 4.5:1）。
- 复用组件 `src/components/shared/platform-badge.tsx`：`PlatformDot`（纯色点，`role="img"` + 平台名 `aria-label`）、`PlatformBadge`（图标 + 简称 + `sr-only` 全名）、`StatusDot`（圆点 + 文案，紧凑场景可仅保留 `sr-only` 文案）。
- 统一状态 `STATUS_THEME`：已发布（`--color-success`）、待发布（`--color-warning`）、计划中（`--color-brand-ink`）、异常（`--color-danger`）；项目状态与发布结果（`receiptStatusToUnified`，未来排期→计划中、已过期未发布→待发布、部分发布→异常）全站按此映射，禁止另造第二套状态颜色。
- 缩略图 `ProjectThumbnail`（`src/components/shared/project-thumbnail.tsx`）：有封面素材（`listProjectCoverAssets`/`assetFileUrl`，只读）显示封面图，否则用标题首字 + 平台主色渐变占位；尺寸 `xs/sm/md/lg`，内容页主卡、项目列表、日历格子与抽屉共用同一组件。

## 3. 页面排版

### 3.1 全局壳（票 26 落地，票 31/32 更新）

- 桌面：左侧玻璃侧边栏（232px，浮动圆角 22px，不贴死窗口边缘），右侧主内容区；侧栏包含品牌区（仅中文「创作工作台」）、唯一主按钮「+ 新建内容」、四项主导航（内容 / 日历 / 数据 / 热点）、底部「设置」入口与「演示空间 / 我的数据」空间切换。导航行最小高度 44px、10px 圆角、图标与文字间距 12px，激活态 `--color-brand-ink` + `--color-fill-2`，带 `aria-current="page"`。
- 手机：顶部玻璃栏放品牌、空间切换与设置入口（44px 触控）；底部悬浮胶囊主导航固定四项（28px 圆角、4px 内边距/间距、标签 12px、每项 ≥44×44px）；主内容底部预留安全间距避免被导航遮挡。
- 全局助手（票 31/33）：右下悬浮「助手」按钮（桌面 `right 24px / bottom 24px`，手机底部导航上方）打开右侧固定浮层抽屉：桌面宽 420–440px、不改变主内容布局（不再预留 padding，不拖拽调宽），手机全屏；遮罩与 Esc 可关闭，焦点进入浮层。错误态显示「AI 助手暂不可用」+「重试」，「查看详情」折叠内才展示技术命令；空会话提供 2–3 个快捷指令胶囊。顶部为当前项目自动记忆「已记住」与项目/会话选择（含「默认会话」），中部为技能/MCP 选择、只读执行模式与消息/审批，底部仅保留输入框与发送按钮；每次打开默认新会话，关闭即卸载重置。`/agent` 仅重定向到 `/data`。
- 设置中心（票 31/33）：`/settings/*` 使用左侧菜单 + 右侧细节两栏布局（手机纵向排列），左栏分「常规」（平台账号、数据导入导出、AI 助手与模型/执行模式）与「高级」（MCP 数据源、技能提示词、记忆管理、开发者选项）两组，高级组可折叠；`/settings` 重定向到 `/settings/model`。右侧细节区使用平面 `SettingsSection`（标题 + 最多一行说明 + 列表/表单分区），不再使用卡片网格或 Card 外壳；会话/技能/记忆等高级项的技术术语放在折叠说明中。
- 空间模式（票 33）：侧栏底部提供「演示空间 / 我的数据」全局切换（cookie 持久化；开发默认演示，生产默认真实）。演示数据声明每页只在顶部保留一条，并带可点击的切换入口；演示页不再逐个卡片叠加「演示数据」徽标或底部重复免责声明；真实模式不渲染演示 KPI/画像/建议，演示模式不读取真实流量。
- 发布/数据/热点仍共用 `SectionTabs` Apple 分段样式（9px 槽、2px 内边距/间距、7px 分段、选中滑块 + `aria-current`），自动换行，不出现横向滚动；分段用伪元素扩展上下 7px / 左右 4px 命中区。
- 演示区仅开发模式展示；生产构建下替换为统一「待接入」占位（`PendingPanel`：虚线卡片 + 中性图标/徽标 + 待接入项列表），不展示模拟数值，也不与真实数据混淆。

### 3.2 页面模板

| 页面 | 排版 |
|---|---|
| 内容 | 顶部大标题 + 一行摘要 + 可关闭提醒条；「当前项目」主卡（左侧 `ProjectThumbnail lg`、标题链接、状态胶囊、平台色点/平台名、下次排期；右侧 3 个关键数字「本周发布 / 待发布 / 待处理提醒」，数字为主、标签为辅）；下方「全部内容」紧凑列表每项含缩略图 + 平台色点 + 下次排期 + 状态胶囊；唯一主按钮在侧栏；空状态给结果导向文案与可点击动作 |
| 日历 | 工具栏（月份导航、今天、月/周切换、＋排期）；月/周视图占主区域，格子保持紧凑，排期项 `ProjectThumbnail xs` + `PlatformDot` + 标题 + 平台名 + `StatusDot` + 时间；已有排期只读；点击日期或「＋排期」打开右侧抽屉（预填日期并可新建，当天排期复用缩略图与平台徽标）；手机同样以抽屉操作 |
| 项目详情 | 顶部标题 + 可点击状态胶囊 + 四步导航（主稿 / 平台版本 / 排期 / 发布结果），一次显示一步；发布结果只为已有平台版本的平台显示表单；排期列表与发布结果使用平台徽标与统一状态点；AI 检查默认折叠 |
| 平台版本 | 顶部玻璃分段平台切换（含平台徽标/色点）；宽屏编辑区 2/3 + 合规检查栏 1/3；下方共用素材区（横向缩略图卡片）；手机单列，保存条可粘在底部并保持玻璃胶囊样式 |
| 发布包 | 顶部标题与导出胶囊按钮组；宽屏左侧平台锚点、右侧平台卡片（平台徽标）；卡片内每个字段左内容右复制按钮；素材列表显示缩略图、顺序号与下载 |
| 数据 | 顶部标题 + 范围切换（近 7 天 / 近 30 天）+ 单条演示声明（仅演示模式）；有数据时按序：KPI 行（粉丝总量/粉丝净增、播放/阅读总量、互动率、发布数，每项带今日/近 7 天/近 30 天变化）→ 平台占比堆叠条与图例 → 按平台堆叠趋势（7/30 天切换、图例占比、悬停/键盘提示、数据表折叠）→ 数据结论（3–4 条规则结论，关键词加粗）→ 平台对比表（徽标、sparkline、占比条、行可展开画像）→ 内容表现（每期 × 平台矩阵 / 列表视图切换）；演示与真实共用同一组件结构，无数据时显示温和空状态；评论洞察/周报为同区次级标签；删除发布队列/提醒/运营提示/演示建议 |
| 热点 | 标题 + 模拟快照时间 + 三 tab（赛道热榜/平台新闻/选题研究带收藏数）；赛道热榜为筛选面板（平台/赛道/标签 chips、只看我的赛道开关、结果汇总/清空、搜索、分段排序）+ 列表行（排名 top3 强调、标题/趋势/匹配赛道、描述、分类/多平台/标签、sparkline 热度、收藏/选题角度/做成选题、展开两列角度卡）+ 底栏统计；平台新闻为分类计数 chips + 只看重点开关 + 新闻卡（分类/影响级别/演示来源/时间/标题/描述/影响框/重点/做成选题/查看原文提示）；选题研究顶部为收藏话题 2 列卡片网格与空态 |
| 连接器设置 | 离线只在顶部显示一条引导（启动方式放入折叠区）；四平台表格（平台、状态、上次同步、操作）；配对/令牌/批次等技术信息归入高级设置折叠说明 |
| 模型设置 | 平面分组表单：执行模式 + 模型接入 + 测试连接；Key 不回显 |
| 记忆与偏好 | 宽屏左设置 + 右记忆列表；技术字段（scope/kind/revision/置信度）仅在高级说明折叠中出现白话解释 |
| xray | 左侧运行列表 + 右侧步骤时间线；顶部成本/用量摘要；手机先列表、点入详情 |

### 3.3 组件样式

- **数据大屏卡片（票 29）**：数据大屏的内容卡片额外使用 `.dashboard-card`：底座阴影 `--shadow-dashboard-card`，指针设备 hover 时 `translateY(var(--motion-dashboard-lift))`（`-8px`）、阴影切换为 `--shadow-dashboard-card-hover`，由未分层 CSS `transition` 驱动（`transform`/`box-shadow`，`--motion-dashboard-duration: 260ms`，spring 缓动）；触控设备无位移，`prefers-reduced-motion: reduce` 下位移归零。全站普通卡片仍使用 `--motion-hover-lift: -2px`，不受影响。
- **数据大屏数字与平台色（票 29）**：统计数字使用 `CountUpNumber`——首次进入视口（底部提前 120px）从 0 增长到目标值，时长 2000ms、ease-out quart、只触发一次；SSR/无 JS/减少动态效果直接显示目标值；逐帧宽度由 `::after[data-target]` 预留，屏幕阅读器读取最终值。平台色仅用于装饰与数据区分：`--platform-xiaohongshu #ff2442`、`--platform-wechat #07c160`、`--platform-douyin #1d1d1f`（深色 `#f5f5f7`）、`--platform-shipinhao #fa9d3b`；文字仍使用语义文字色，平台色不承载状态含义。演示数据标识、真实/演示分区与生产待接入占位不变。
- **数据大屏合并趋势大组件（票 30）**：粉丝总量与粉丝增长趋势、播放/阅读总量与播放/阅读趋势分别合并为两个大卡片，桌面双列、手机单列；大号 `CountUpNumber` 总量在左，周期变化徽标在右，下方为可悬停/方向键查看的折线图与数据表；「互动率」「发布内容」降为次级 KPI 卡片。
- **数据大屏平台 3D 翻转卡片（票 30，票 34 已被可展开行平台对比表替换，仅存档）**：原 `.flip-card` 卡片实现已不在页面渲染；平台对比表现由 `PlatformCompareTable` 承担，行展开显示画像，不再使用翻转交互。
- **数据页可视化（票 34）**：全部使用现有 React + 手写 SVG，不引入新图表库；数据只来自既有真实流量记录或 `demo-data.ts` 确定性演示 fixture，演示与真实共用组件模型（`demo-model.ts` / `real-model.ts` / `analytics.ts`）。
  - **KPI 行**：4 张卡（粉丝、播放/阅读、互动率、发布数），`CountUpNumber` 大数字 + 今日/近 7 天/近 30 天变化；正变化 `--color-success`、负变化 `--color-danger`、零值中性，变化值带正负号（`%`/`pp`/计数）。真实数据无粉丝总量时标签如实显示「粉丝净增」。
  - **平台占比堆叠条**：横向彩色分段（平台 token 色，段间 2px 表面间隙）+ 图例名称与百分比；`role="img"` 提供完整文字摘要。
  - **按平台堆叠趋势**：`stacked-trend-chart.tsx` 手写 SVG 堆叠面积图，7/30 天切换、图例显示各平台占比、指针悬停与左右方向键/Escape 提示、`<details>` 数据表；仅一条纵轴。
  - **数据结论**：`analytics.ts` 纯函数规则从真实/演示数据生成 3–4 条句子（涨粉最多平台、播放占比、互动率最高/最低、播放环比，不足时补充发布数/互动总数），关键词用 `<strong>` 加粗；数据不足显示温和空状态「数据还不够生成结论…」，不编造。
  - **平台对比表**：真实表格（容器内 `overflow-x-auto`，390px 不撑破页面），行内平台徽标、sparkline、占比条，点击行/Enter 展开 `platform-profile-*`；演示显示年龄/城市分布，真实无画像时如实显示「暂无粉丝画像数据」。
  - **内容表现矩阵**：每行一期、每列一平台，格子显示播放/阅读数字与相对占比细条，末列合计与互动率；支持矩阵视图 / 列表视图切换（`aria-pressed`）。
  - **缩略图与状态**：`ProjectThumbnail` 与 `PlatformDot` / `PlatformBadge` / `StatusDot` 全站复用；状态颜色仅来自 `STATUS_THEME`。
  - **演示/真实边界**：演示模式仅开发/测试可用，顶部只保留一条 `<DemoModeNotice />`；演示数据不进入真实流量记录，真实模式不渲染任何演示 KPI/画像/结论。

### 3.4 组件样式（全站）

- **按钮**（参照 `buttons.md` / `web-build.md`）：14px 圆角（小号 10px），semibold；主按钮使用 `--color-brand-fill` 实色背景 + 白字，无彩色外发光，一屏主按钮保持 1–2 个；次要按钮用浅色描边或 `--color-fill-2`；危险按钮用红色文字/浅红底，不整块高饱和红。按下缩放 0.97，触控设备最小命中高度 44px。
- **分段控件**（`SectionTabs`、时间范围筛选）：槽 `--segment-track`（9px 圆角、2px padding/gap），分段 7px 圆角、13px/medium、最小 32px 高；选中段使用 `--segment-selected` 白色/深灰滑块 + 轻投影 + 主文字色，未选段使用次要文字色；用伪元素扩展命中区到 44px。
- **输入框**（`Input` / `Textarea`）：至少 44px 高、14px 圆角、`--color-fill-2` 浅填充、无重边框；placeholder 使用 `--color-placeholder`（不可用 `/80` 透明度）；聚焦显示 2px `--color-brand` 外轮廓；错误状态红色边框/轮廓并保留文字说明。
- **卡片**（`Card` 及页面自定义卡片）：22px 圆角、16px 内边距、实色 `--color-surface` + 细 `--color-separator` 边框 + 轻阴影；卡片内不再嵌套多层带阴影卡片；卡片属于内容层，不使用玻璃。
- **弹窗/抽屉/浮层**：顶部/四角 22px 圆角；手机底部抽屉带拖拽指示条与安全区内边距；仅这类浮动层可使用玻璃与 `--shadow-float`。
- **Alert 与提示反馈**：内容层不使用 `backdrop-blur`；Alert 14px 圆角实色底；复制/上传等轻量结果用短暂胶囊或按钮旁文字反馈，不打断当前操作。
- **徽标**：演示数据、待接入、状态标签用 pill；颜色必须配合图标或文字，不单独依赖颜色。
- **空状态与待接入占位**：标题 + 一句原因/口径 + 明确下一步；虚线边框 22px 圆角，不使用模拟数据冒充真实内容。
- **焦点与触控**：全局 `:focus-visible` 统一 3px `--color-brand`、外偏 2px（输入控件 2px），覆盖工具类 `outline-none`；不隐藏键盘焦点。

### 3.5 设置中心（票 38）

- 布局：设置页统一 `h1 设置`（28/30px），下方为桌面 `186px` 左侧导航 + 右侧白卡片（`border`、圆角 5px、`padding 24px 26px`）；移动端导航在页面上方横向滚动（`overflow-x-auto`），内容卡片全宽，390px 无横向溢出。
- 导航：六项常规入口（AI 助手 / 平台与同步 / MCP 服务 / 技能 / 数据与导入 / 开发者选项）与底部次要入口「记忆管理」；当前项 `aria-current="page"` + 浅灰底加粗，未选中为弱化文字。
- 页头与分区：`SettingsHeader` 使用 `h2 19px`（可带右侧操作按钮），`SettingsSection` 使用 `h3 13.5px` + 顶部分隔线；说明文字 12.5px 弱化色，危险操作使用浅红底 + 红描边按钮。
- 控件：分段选择 `.seg3`（同步方式、执行模式）与导出/同步范围 chips 使用 `aria-pressed` 与边框/底色表达选中；开关使用 `role="switch"` + `aria-checked`（MCP/技能/助手偏好/自动备份）；时间点 chips 带可访问名称「移除 HH:MM」。
- 列表卡片：MCP 与技能使用 `mcp-card`/`skill-card` 风格（`border`、圆角 5px、`padding 14px 16px`、卡间距 10px）：标题行 + 类型/数量标签 + 状态点 + 开关；描述与等宽命令条；底部元信息与操作按钮；高级信息（工具授权、版本历史）折叠在 `<details>` 中。
- 弹窗：统一 `SettingsModal`（遮罩 + 居中、宽度 560px / 420px、最大高度 88vh 可滚动、Escape 与遮罩关闭、`aria-modal`）；MCP/技能添加编辑与删除确认、清空全部数据均在弹窗内完成；清空弹窗必须输入确认文本才启用确认按钮。
- 开发者选项：状态列表采用键值行（左弱化标签、右加粗值），诊断信息只展示脱敏 JSON（版本、连接器/助手状态、同步方式、空间模式与逻辑数据路径），不展示密钥与绝对路径。

## 4. 动效 Token

### 4.1 CSS 变量

```css
:root {
  /* 时长 */
  --motion-duration-instant: 120ms;
  --motion-duration-fast: 180ms;
  --motion-duration-base: 240ms;
  --motion-duration-slow: 320ms;
  --motion-duration-sheet: 420ms;
  --motion-duration-toast: 2500ms;

  /* 缓动 */
  --motion-ease-standard: cubic-bezier(0.4, 0, 0.2, 1);
  --motion-ease-out: cubic-bezier(0.16, 1, 0.3, 1);
  --motion-ease-spring: cubic-bezier(0.22, 1, 0.36, 1);
  --motion-ease-sheet: cubic-bezier(0.32, 0.72, 0, 1);
  --motion-ease-in: cubic-bezier(0.4, 0, 1, 1);

  /* 弹簧物理参数（供 Web Animations / 后续需要时使用） */
  --motion-spring-stiffness: 320;
  --motion-spring-damping: 30;
  --motion-spring-mass: 1;

  /* 交互幅度 */
  --motion-press-scale: 0.97;
  --motion-hover-lift: -2px;
  --motion-dashboard-lift: -8px;
  --motion-dashboard-duration: 260ms;
  --motion-sheet-offset: 100%;
  --motion-toast-offset: 8px;
  --motion-stagger: 40ms;

  /* 滚动/毛玻璃过渡 */
  --motion-glass-blur-from: 0px;
  --motion-glass-blur-to: var(--glass-blur);
}

@media (prefers-reduced-motion: reduce) {
  :root {
    --motion-duration-instant: 1ms;
    --motion-duration-fast: 1ms;
    --motion-duration-base: 1ms;
    --motion-duration-slow: 1ms;
    --motion-duration-sheet: 1ms;
    --motion-press-scale: 1;
    --motion-hover-lift: 0px;
    --motion-sheet-offset: 0%;
    --motion-toast-offset: 0px;
    --motion-stagger: 0ms;
  }
}
```

实现约定：

- 优先使用 CSS `transition` / `@keyframes` 与 Web Animations API，不引入 Framer Motion 等重型动画库。
- 只动画 `transform`、`opacity`、背景与阴影；不改 `width/height/top/left` 引发重排。需要尺寸变化（分段滑块）使用固定槽位 + `transform`。
- 玻璃模糊值不在滚动中逐帧变化，滚动时只做透明度/背景色/阴影的平滑过渡。
- `prefers-reduced-motion: reduce` 下取消位移、缩放和循环动画，仅保留不超过 120ms 的透明度变化；骨架屏改为静态占位。

### 4.2 交互动效清单

| 场景 | 触发 | 变化 | 时长 / 曲线 | 减少动态效果 |
|---|---|---|---|---|
| 按钮按压 | `:active` | `scale(var(--motion-press-scale))` | 120ms / standard；松开 180ms / spring | 无缩放，可保留轻微透明度变化 |
| 卡片/列表项悬停 | hover（仅指针设备） | `translateY(var(--motion-hover-lift))` + 阴影加深 | 180ms / spring | 仅改变阴影或边框 |
| 平台分段切换 | 选择平台 | 选中滑块位移，文字颜色过渡 | 240ms / spring | 直接切换，无滑动 |
| 桌面弹窗 | 打开/关闭 | 遮罩淡入；面板 `opacity 0→1`、`scale 0.96→1` | 面板 240ms / spring；遮罩 180ms / standard | 仅透明度 |
| 手机底部抽屉 | 打开/关闭 | `translateY(var(--motion-sheet-offset))` + 遮罩淡入 | 420ms / sheet；关闭 280ms / standard | 仅透明度或直接显示 |
| 复制/上传提示胶囊 | 出现/消失 | `translateY(var(--motion-toast-offset))` + 淡入 + 轻微缩放 | 220ms / spring；2.5s 后 180ms 淡出 | 仅透明度，可缩短显示时间 |
| 素材排序 | 上移/下移 | 列表项位置用 FLIP 位移动画（先记录旧位置，再 `translate` 回 0） | 240ms / spring | 直接重排 |
| 素材删除 | 确认删除 | 当前项 180ms 收拢/淡出，随后列表重排 240ms | 180–240ms / standard | 立即移除 |
| 图片上传 | 提交中 → 完成 | 上传位骨架/进度占位；完成后缩略图 `opacity 0→1` | 180ms / standard；骨架循环 1.4s | 静态占位，无闪烁 |
| 复制成功反馈 | 点击复制 | 按钮旁状态文字或胶囊淡入；成功后不改变布局尺寸 | 180ms / standard | 仅文字切换 |
| 页面/卡片跳转 | 路由变化 | 支持 View Transitions 时淡入 + 轻微缩放（0.99→1）；可选项目卡片共享元素 | 240ms / standard | 普通跳转 |
| 滚动玻璃顶栏 | 页面滚动 | 顶栏阴影和玻璃强度平滑增强 | 180ms / standard | 直接切换 |
| 加载态 | 数据加载 | 骨架屏使用低对比微光扫过 | 1.4s linear 循环，仅加载期间 | 静态灰色占位 |

### 4.3 列表与路由动效实现提示

- 素材排序优先使用 View Transitions API 的 `view-transition-name`（按素材 id 命名）或小型 FLIP 工具；浏览器不支持时立即更新列表，不做降级跳动。
- 路由过渡只在支持的浏览器启用，不阻塞导航；表单提交、错误提示与下载链接不使用过渡动画。
- 同一时刻只允许一个主要浮层动画；关闭动画期间阻止重复打开造成叠加。
- 动画期间组件保持可交互或显式禁用按钮，避免重复提交。

## 5. 无障碍与兼容

- 文本与背景对比度满足 WCAG AA（所有文字 4.5:1，比 Apple 对大字/粗体的 3:1 更严格）；浅色与深色模式都要校验，半透明文字/底色先叠底再计算；`prefers-contrast: more` 下次要文字与分隔线进一步增强。
- 键盘焦点保持清晰可见：3px 系统蓝（`--color-brand`）外偏 2px；输入控件 2px；不使用 `outline: none` 且无替代。
- 所有图标按钮有 `aria-label`，状态变化使用 `role="status"` 或 `aria-live="polite"`。
- 抽屉/弹窗支持 `Esc` 关闭与焦点陷阱；打开时焦点进入浮层，关闭后回到触发按钮。
- 手机触控目标不小于 44×44px（分段控件通过伪元素扩展命中区，按钮在 `pointer: coarse` 下最小 44px），相邻操作间距足够，不用纯悬停作为唯一发现方式。
- 跟随系统设置：`prefers-color-scheme` 决定明暗（CSS 原生媒体查询，不依赖 JS 或 `.dark` 类，也不提供应用内切换开关）；`prefers-reduced-motion` 取消位移/缩放与循环动画；`prefers-reduced-transparency` 关闭模糊回退实色；`prefers-contrast: more` 增强对比。
- 视口重点验证 390px、768px、1024px、1440px；任何页面不出现横向滚动。
- 目标浏览器以当前系统 Edge/Chrome 为主；`backdrop-filter` 与 View Transitions 都按渐进增强处理；不加载外部字体、图标字体或图片，图标使用现有 `lucide-react`。

## 6. 代码落位

- CSS Token、工具类（`.glass-surface`）与 Tailwind 主题映射放在 `src/app/globals.css`；颜色、圆角、阴影、动效不在组件里硬编码。
- 共享基础组件放 `src/components/ui/`：先复用现有 `Button`、`Card`、`Input`、`Textarea`、`Label`、`Alert`；只有实际页面需要时才新增分段控件、底部抽屉、提示胶囊等组件。
- 页面组件继续按领域放 `src/components/content/`、`src/components/publish/`、`src/components/dashboard/`、`src/components/agent/`、`src/components/settings/` 等目录。
- Server Component 默认渲染、Client Component 只承担交互；样式升级不改变数据获取、Server Action、路由和校验逻辑。
- 保持现有可访问名称、标签文字与关键文案稳定，避免升级样式破坏 E2E 定位；动效升级后仍须通过手机无横向滚动检查。
- 不新增 UI 框架或动画依赖；优先用 Tailwind CSS 4、CSS 原生能力与现有 shadcn/base-ui 组件。

## 7. 落地顺序

1. 先实现 Token 与通用样式（`globals.css` + 基础组件），作为后续页面的统一样式来源。
2. 将票 04 的工作台、项目详情、平台版本与发布包升级为基线示例。
3. 票 05–09 的新页面（合规检查、日历、连接器设置、仪表盘、发布辅助）直接按本文模板实现，并在引入多个一级页面时补全局壳。
4. 票 10 起的模型设置、Agent 侧边栏、记忆管理、xray 沿用同一套材质与动效规则。
