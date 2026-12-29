# 28: 按 Apple Design Skill 统一全站视觉样式（保持现有布局）

**What to build:** 按 `apple-design-skill`（Apple HIG + Web 构建参考）对现有工作台做全站样式层校准：更新浅/深色语义 Token（Apple `label` / `label-2` / `separator` / `accent` / `accent-fill` / `accent-text` / `segment-*` / `glass-*`）、修复文字对比度、统一圆角与焦点环、把 `SectionTabs` 改为 Apple 分段控件样式、调整按钮/输入框/卡片/侧栏行/移动底栏/弹窗等共享组件外观，并补齐 `prefers-reduced-transparency` 与 `prefers-contrast: more`。**不改变整体大体布局**：保留四主菜单、232px 桌面侧栏、`lg` 断点、页面内容列宽与顺序、二级导航位置、全部路由、文案语义、业务逻辑与测试语义。

**Blocked by:** 无（依赖票 26/27 已落地的壳与演示区）

**Status:** 已完成

## 验收标准

- [x] 全站语义色 Token 对齐 Apple Web tokens，并按项目表面重新计算对比度：浅色/深色模式下正文、次要文字、状态文字（success/warning/danger）、品牌文字在各自卡片/画布/浅色 tinted 底上全部 ≥ 4.5:1；主按钮白字使用 `--color-brand-fill`（`#0071ec` / `#0974df`）达到 4.59:1。
- [x] 玻璃材质只用于功能层（桌面侧栏、移动顶栏、移动底部导航、浮层）；内容层卡片/Alert 不使用 `backdrop-filter`；`.glass-surface` 使用 24px blur / 180% saturate、0.5px 边框与顶部 1px 高光；`prefers-reduced-transparency: reduce` 回退为不透明 `--color-surface-elevated` 且无模糊；`prefers-contrast: more` 提高 `label-2` 与 `separator` 对比度；保留 `prefers-reduced-motion`。
- [x] 共享组件样式统一：按钮 14px 圆角、semibold、主按钮系统蓝实色且无彩色发光阴影；`SectionTabs` 采用 Apple 分段控件（9px 槽、2px 内边距/间距、7px 分段、选中滑块 `--segment-selected`、44px 触控命中区扩展）；输入框/文本域 44px 高、14px 圆角、`--color-fill-2` 底、`--color-placeholder`、聚焦 2px 强调色；卡片 22px 圆角、16px 内边距、轻阴影；侧栏行 ≥44px 高、10px 圆角；移动底栏 28px 圆角、4px 内边距/间距、11px 标签；移动设置按钮 44px。
- [x] 全站圆角收敛到 10 / 14 / 22 / pill 四档（底部悬浮标签栏 28px 例外），页面标题使用 Apple Title 1（28/34，桌面 Large Title 34/41），焦点环统一为 3px `--color-brand` + 2px offset（输入控件 2px），去掉降低文字透明度的 `/80`、`/90` 修饰。
- [x] 保持布局与行为不变：路由、导航项、侧栏宽度 232px、断点、内容顺序、testid、Server Actions/API/schema 与所有既有单元测试、E2E 断言不改；390px 手机宽度无横向滚动。
- [x] 文档同步：spec、`docs/design-system.md`、`docs/architecture.md`（如涉及）、`README.md`、`docs/status.md`、`docs/development-workflow.md`、`docs/handoff-prompt.md`；本票勾选验收、追加完成评论并更新 `Status:`。
- [x] 门禁：`npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`、`npx playwright test` 全部通过。

## 技术说明与边界

- **参考来源**：`dickwu/apple-design-skill` 的 `SKILL.md`（Improvement/Review 模式）、`references/tokens.md`（Web tokens / 类型阶 / 对比度 / 触控尺寸 / 圆角 / 动效）、`references/web-build.md`（组件规格与 Verify 清单）、`references/hig/liquid-glass.md`（两层模型、玻璃纪律、跨平台近似）、`references/hig/accessibility.md`（4.5:1、44×44 触控、减少动态效果）、`references/hig/{color,typography,layout,materials,dark-mode,motion,writing,sidebars,tab-bars,segmented-controls,buttons}.md`。只借鉴规范，不使用 Apple 私有字体、SF Symbols、Logo 或受版权保护素材；图标继续用项目已有 `lucide-react`。
- **保持布局不变**：侧栏宽度 232px、`lg` 断点、内容最大宽度、页面栅格与区块顺序、四主菜单、`SectionTabs` 位置、页面文案均不改；仅调整颜色、字体尺寸/字重、圆角、阴影、控件外观、焦点态、触控命中区与响应系统偏好。Apple 参考中的 260px 侧栏、900px 断点、720px 内容列属于 skill 建议，本次不采用，以避免破坏既有布局。
- **Token 方案**：保留项目现有 `--color-*` 语义命名，并补充 `--color-brand-fill`、`--color-placeholder`、`--color-ink-tertiary`、`--color-surface-elevated`、`--color-fill`、`--color-fill-2`、`--color-danger-fill`、`--segment-track`、`--segment-selected`、`--glass-highlight`。浅色画布改为 Apple grouped 背景 `#f2f2f7` 并移除装饰性径向渐变；深色沿用 `#000000`。文字色采用经计算的安全值：浅色 `ink=#000`、`ink-secondary=rgba(60,60,67,.73)`、`brand-ink=#0062ce`、`success=#176b2d`、`warning=#964200`、`danger=#c40013`；深色 `ink=#fff`、`ink-secondary=rgba(235,235,245,.6)`、`brand-ink=#64a8ff`、`success=#30d158`、`warning=#ff9f0a`、`danger=#ff857d`（因项目使用高饱和 tinted 底，状态/品牌文字在 skill 值基础上按对比度重算）。`--primary` 映射到 `--color-brand-fill`，`--ring` 映射到 `--color-brand`。
- **玻璃与内容层**：`.glass-surface` / `.glass-surface-strong` 使用 0.5px 边框 + 顶部 inset 高光 + 24px blur + 180% saturate；强玻璃用于常驻侧栏/移动底栏，按 HIG「侧栏更不透明以保证可读」取 0.72/0.62（skill 建议值，非 Apple 硬性数字）。内容层卡片保持实色或近实色，不使用 `backdrop-blur`（移除 `Alert` 的 `backdrop-blur-sm`）。`@supports not (backdrop-filter)` 与 `prefers-reduced-transparency: reduce` 都回退不透明表面；`prefers-contrast: more` 提升次要文字与分隔线。
- **组件范围**：`src/components/ui/{button,card,input,textarea,label,alert}.tsx`、`src/components/layout/{app-shell,section-tabs,page-header,demo-badge,pending-panel}.tsx`、`src/app/globals.css`，以及全站 `src/**/*.tsx` 中圆角/焦点环/文字透明度/自定义标题字阶的机械归一化；不改任何组件的数据获取、props 语义、条件渲染分支、testid 或 `aria-*`。
- **不改动**：业务逻辑、数据库 schema/迁移、Server Actions、Route Handler、Agent 工具/权限、连接器预填、公开链接解析、演示数据内容与生产待接入逻辑、依赖清单（不新增 UI/动画/字体依赖）。
- **验证方式**：用独立对比度计算脚本复核所有文字/背景组合并记录到文档；`npx vitest run` 确认共享组件渲染与业务测试不回归；`npx playwright test` 覆盖桌面与手机壳、演示区与主要页面；手动/构建冒烟验证 dev 与 production 模式。

## 实现决策（2026-12-30 开发前确定）

- **Token 先行**：先改 `src/app/globals.css`，所有组件只消费语义变量；对比度按 WCAG 相对亮度公式计算半透明色叠底后的值。
- **全局机械归一化**：对 `src/**/*.tsx` 做受限的类名替换——圆角 `6/8/10/11/12/13 → 10`、`14/15/16/18 → 14`、`20/22/24 → 22`，移动底部导航保留 `28`；移除 `role`-无关的 `focus-visible:ring-*` 类，统一由全局 `:focus-visible` 规则绘制 3px 外偏 2px 焦点环；输入控件在全局规则中覆盖为 2px；去掉 `text-muted-foreground/80|/90` 透明度修饰并在输入框使用 `--color-placeholder`；10 处自定义页面标题与 `PageHeader` 同步为 28/34（手机）与 34/41（桌面）。
- **共享组件改造**：`Button` 基础圆角从 pill 改为 14px，主按钮用 `--color-brand-fill` 白字并去彩色阴影；`SectionTabs` 改 Apple 分段控件（track `--segment-track`，选中 `--segment-selected` + `text-foreground`，未选 `text-muted-foreground`，选中态保留 `aria-current`）；`Input` 高度 `h-11`、背景 `--color-fill-2`、无边框或透明边框、placeholder 用 `--color-placeholder`；`Textarea` 同步；`Card` 22px 圆角、16px 内边距；`Alert` 14px 圆角、去 backdrop blur；`AppShell` 侧栏行 ≥44px 高、10px 圆角、图标与标签间距 12px、去掉图标底块、激活态 `brand-ink` + `fill-2`，移动设置按钮 44px，移动底栏 28px 圆角/4px 内边距/4px 间距/11px 标签；`PageHeader` 桌面标题 34/41、手机 28/34。
- **可访问性规则落位**：全局未分层 `:focus-visible` 保证覆盖 Tailwind `outline-none` 工具类；`@media (pointer: coarse)` 下为 `Button`/`buttonVariants` 添加 `touch-hit` 最小 44px 命中高度；`SectionTabs` 分段用伪元素扩展命中区；`prefers-reduced-transparency` 与 `prefers-contrast: more` 写在 `globals.css` 末尾。
- **测试计划**：先跑对比度脚本（开发期临时脚本，不提交）；再跑 `npm run typecheck`、`npm run lint`、`npx vitest run`、`npm run build`、`npx playwright test`；最后用 `npm run dev` 截图或 DOM 检查 390px/桌面与浅深色 token 生效，确认无横向滚动、玻璃层未进入内容卡片。

## Comments
- 2026-12-30：用户要求「整体大体布局不变，使用appledesignskill调整样式」。先定位并阅读 `apple-design-skill` 规范（tokens、web-build、liquid-glass、accessibility、typography、color、layout、materials、dark-mode、motion、writing、sidebars、tab-bars、segmented-controls、buttons、cross-platform、code-audit）。审计现状后发现：主按钮白字在 `#007aff` 上仅 4.02:1（深色 3.65:1），浅色 success `#248a3d` 在白底 4.40:1，深色 danger `#ff453a` 在 `#2c2c2e` 上 4.09:1，多个状态文字在 tinted 底上低于 4.5:1，placeholder 使用 `text-muted-foreground/80`，焦点环为 4px/25% 透明度，`Alert` 在内容层使用 `backdrop-blur-sm`，缺少 `prefers-reduced-transparency` / `prefers-contrast` 回退，圆角存在 6–28px 多种硬编码。记录实现决策与测试计划后开始实现，保持布局/路由/业务不改。
- 2026-12-30（完成）：样式层实现并验证。`src/app/globals.css` 重写浅/深色 Token（浅色画布 `#f2f2f7`、`--color-brand-fill #0071ec`、`brand-ink #0062ce`、`success #176b2d`、`warning #964200`、`danger #c40013`、`danger-fill #de332a`、`--color-placeholder`、`--segment-track/selected`、`--color-fill/2`、`--glass-*`；深色在 `@media (prefers-color-scheme: dark)` 下输出 `#000`/`#1c1c1e`/`#2c2c2e`、`brand-fill #0974df`、`brand-ink #64a8ff` 等），`@custom-variant dark` 改为系统媒体查询以匹配（项目此前无 `.dark` 类，深色实际从未生效）；`.glass-surface` 修正为 `-webkit-backdrop-filter` 在前、标准 `backdrop-filter` 在后（Lightning CSS 若反序会只保留前缀导致 Chromium 实际无模糊），实测 computed `blur(24px) saturate(1.8)`；顶层未分层 `:focus-visible` 3px 环外偏 2px（输入 2px）覆盖 Tailwind `outline-none`；`@media (pointer: coarse)` `.touch-hit` 与分段伪元素扩展命中区；`prefers-reduced-transparency: reduce` / 不支持 `backdrop-filter` 时回退不透明表面，`prefers-contrast: more` 提升 `ink-secondary`/`separator`/`brand-soft`。`Button`、`Card`、`Input`、`Textarea`、`Alert`、`SectionTabs`、`PageHeader`、`AppShell`、`DemoBadge`、`PendingPanel` 按 Apple Web 规格调整；日历时序视图、流量时间范围、平台切换、热榜/新闻筛选与全站 54 个 tsx 类名机械归一化（圆角 10/14/22、去旧 ring 与文字透明度、10px→11px、标题 28/34 与 34/41）。独立脚本复核 60 组浅/深色文字组合全部 ≥ 4.5:1（最小浅 4.55 / 深 4.58，主按钮白字 4.59/4.59，placeholder 4.89/4.97）；浏览器核对焦点环、tokens、玻璃、触控尺寸；1440px 浅/深色与 390px 手机截图目检 `/data`、`/hot`、`/settings`、`/workspace`、`/agent` 无横向滚动。未改布局/路由/schema/API/业务/测试断言。门禁：typecheck 通过、lint 通过、Vitest 75 文件 468 通过、build 通过、Playwright 27 通过。文档已同步（spec、design-system、architecture、README、status、development-workflow、handoff-prompt）。
