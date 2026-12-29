# 规则种子与维护说明（票 05）

规格检查与合规预检完全由数据库里的规则数据驱动：`platform_rule_profiles` 保存各平台字段的长度/数量限制，`compliance_rules` 保存词表、正则与发布提醒。检查服务不把具体字数或词表写死在代码里，也不调用模型或 Agent。

## 1. 首版种子数据

种子定义在 `src/lib/content/rules/seed.ts`，由 `src/lib/content/rules/service.ts` 的 `ensureRuleSeeds()` 幂等写入（`ON CONFLICT DO NOTHING`）。检查服务在读取规则前会自动调用，不需要单独执行脚本。

- **规格规则**（`PLATFORM_RULE_PROFILES_SEED`）：覆盖小红书、公众号、抖音、视频号，包含标题长度、正文/口播稿长度、标签数量、单个标签长度、简介长度、封面文案长度等检查项。
  - `updatedAt` 为 `2026-12-27`。已核对官方来源的 7 项限制设为 `level: "hard"`、`verified: true`；尚未找到公开字段限制说明的项保持 `level: "soft"`、`verified: false`、`source: "平台公开规则整理（待核实）"` 与 `note: "以平台发布页实际提示为准"`。
  - 阈值以官方页面/发布页校验为依据；官方页面或前端校验可能随时调整，以平台发布页实际提示为准。
- **合规规则**（`COMPLIANCE_RULES_SEED`）：包含广告法极限词、违禁/敏感词（`terms` 词表）、站外引流/联系方式（`regex` 正则）、AI 生成内容标识提醒与版权/水印提示（`reminder`，按平台适用）。
  - 已核对法条/规则依据的项填写具体来源与 `verified: true`；词表和正则本身是启发式整理，不是官方穷举清单。
  - 界面固定展示声明：**不是法律意见，也不承诺内容不会被处置**。

### 1.1 2026-12-27 联网核对结果

| 范围 | 核对来源（官方） | 结论 | 种子处理 |
| --- | --- | --- | --- |
| 小红书标题/正文/话题数 | 创作服务平台发布页 `https://creator.xiaohongshu.com/creator/rule` 加载的官方前端校验脚本（`project-publish-vue.04f21c8b.js`）：`标题最多输入20字哦~`、`正文最多支持1000字`、`最多支持添加10个话题`（部分活动场景最多 3 个） | 标题 20 字、正文 1000 字、默认话题 10 个已核对 | 三项 `verified: true`、`level: hard`；标签数量 `note` 注明活动场景可能更少；单个标签长度、简介、封面文案仍待核实（soft） |
| 公众号标题/正文/摘要 | 微信开放文档《新增草稿》`https://developers.weixin.qq.com/doc/service/api/draftbox/draftmanage/api_draft_add`（页面最后编辑 2026-11-02；字段说明：标题不超过 32 字、摘要不超过 120 字、正文少于 2 万字符且小于 1M；变更日志 2026-07-14 摘要 120 字对齐 mp 端） | 标题 32 字、正文严格 `< 20000`（阈值 19999）、摘要 120 字已核对 | 三项 `verified: true`、`level: hard`；标签数量、封面文案接口未公布，仍待核实（soft） |
| 视频号正文（描述）/标题 | 视频号助手 `https://channels.weixin.qq.com/help/rules` 加载的官方发布页脚本（`chunk-common.42df990e.js`）：描述上限 1000 字符（`描述超过1000字限制`）；图文标题上限 22 字符（`图文标题超过22字限制`） | 描述 1000 已核对；图文标题 22 有依据，但视频等入口是否一致尚未核对 | 正文 `verified: true`、`level: hard`；标题阈值改为 22 但保留 `verified: false`、`soft` 并注明「视频标题待核实」；其余字段仍待核实（soft） |
| 抖音字段限制 | 抖音规则中心 `https://www.douyin.com/rule/policy?activeId=self_decipline` 的《抖音社区自律公约》（自 2022-09-13 生效）；公开公约与规则学院未列出标题/正文字数、话题数量等字段上限 | 未找到官方字段字数上限说明 | 全部规格阈值保留 `verified: false`、`soft` 与「待核实」，以发布页实际提示为准 |
| 广告法极限词 | 中国政府网《中华人民共和国广告法》`https://www.gov.cn/guoqing/2021-10/29/content_5647620.htm` 第九条第三项（禁止使用「国家级」「最高级」「最佳」等用语） | 法条依据已核对；词表为常见绝对化用语整理，不是法条穷举 | 规则 `verified: true`，来源注明法条与「常见绝对化用语整理」 |
| 违禁/敏感词、站外引流 | 《广告法》第九条相关禁止性内容；抖音社区自律公约「恶意导流」条款（第三方平台水印/logo、联系方式等）；尚未逐平台核对完整规则 | 依据方向已确认，但词表/正则为启发式整理 | 保留 `verified: false`，来源注明依据与「待核实」 |
| AI 生成内容标识 | 国家网信办《人工智能生成合成内容标识办法》`https://www.cac.gov.cn/2025-03/14/c_1743654684782215.htm`（2025-03-14 发布，2025-09-01 施行）第十条：用户发布生成合成内容应主动声明并使用平台标识功能 | 法条依据已核对 | 规则 `verified: true`，更新建议与正式来源 |
| 版权/水印 | 中国政府网《中华人民共和国著作权法》`https://www.gov.cn/guoqing/2021-10/29/content_5647633.htm`；抖音社区自律公约（第三方水印/logo 导流） | 法律与平台依据已核对 | 规则 `verified: true`，更新来源 |

> 说明：已核对的 7 项平台规格限制（小红书标题/正文/话题数、公众号标题/正文/摘要、视频号描述）已设为 `level: "hard"`，超出时拦截保存；其余未核实项和合规提醒保持 `soft`。官方页面和前端脚本可能改版，`source` 中的核对日期仅表示本次联网核对时间。

## 2. 级别与未核实降级

`src/lib/content/rules/spec-check.ts` 是纯函数，输入平台版本字段与规则数组，输出每一项的当前值、限制、级别、状态、说明、来源与更新时间。

- 有效级别只在 `level === "hard"` **且** `verified === true` **且** `source` 非空时才是 `hard`；否则一律按 `soft` 处理。
- 超出限制时：`soft` 输出 `warning`（界面显示「软建议」「警告」），`hard` 输出 `exceeded`（界面显示「硬上限」「超限」）。
- 所有规格结果都带来源、更新时间与提示「以平台发布页实际提示为准」；仅 `verified === false` 的项显示「待核实」标记。

## 3. 硬上限行为

统一约定：**已核实的硬上限超出时拦截保存并给出原因**。

- `src/lib/content/rules/service.ts` 的 `saveVariantWithSpecCheck()` 在写入前计算规格结果；存在 `hard + exceeded` 时抛出 `ContentHardLimitError`，错误信息包含超限项、当前值与上限；平台版本表单以错误提示展示，不写入数据库。
- 软建议超限不拦截保存，只在检查面板提示。
- 当前种子中 7 项已核对官方限制为 `hard`，其余为 `soft`。测试同时覆盖真实种子硬上限拦截（如小红书标题超过 20 字被拦截）以及注入临时规则（`saveVariantWithSpecCheck(..., rulesOverride)` 与纯函数测试）的边界、相等放行和未核实降级。

## 4. 核实与更新规则

1. 以平台发布页/官方规则中心/官方法律法规原文核对阈值或词表；不要只在代码里改数字，也不要把非官方穷举的词表标成官方清单。
2. 更新对应规则行的 `source`、`updatedAt`，确认无误后再把 `verified` 设为 `true`；只有准备强制拦截时才把 `level` 设为 `hard`。若只核实了部分使用场景，保持 `verified: false` 并在 `note` 中写明已核实范围。
3. 修改 `seed.ts` 后：已有数据库不会被 `ON CONFLICT DO NOTHING` 覆盖，需要手动更新对应行（或删除数据库/重置后重新写入种子）。开发期可清空本地库后重新进入平台版本页触发种子写入。
4. 新增检查项或词表时保持数据形态：规格规则用 `field + metric + threshold + level`；合规规则用 `matchType: terms | regex | reminder`，`platforms` 为空数组表示全部平台，否则只对列出的平台生效。
5. 规则调整后运行 `npx vitest run src/lib/content/rules` 与 E2E，确认边界、无误报和面板展示仍符合预期。

## 5. 检查服务边界

- `src/lib/content/rules/` 只依赖内容领域、项目服务和 SQLite；不 import `src/lib/agent`、`src/lib/ai` 或 pi 相关包。
- 检查服务只接受已存在的项目与已初始化的平台版本；非法项目 ID、项目不存在、平台版本未初始化或平台不支持都会拒绝。
- 检查只读取已保存的平台版本；编辑表单保存后页面重新校验并更新结果，也可点击「重新检查」再次校验。检查不会自动改写文案，也不会创建 Agent 运行或要求审批。
- AI 合规辅助与「让 Agent 修改」入口已在票 15 接入（规则结果为先、AI 建议可选且失败降级），规则版检查仍独立可用。

## 6. 测试入口

- 纯函数：`npx vitest run src/lib/content/rules/spec-check.test.ts src/lib/content/rules/compliance-check.test.ts`
- 服务与种子（临时 SQLite）：`npx vitest run src/lib/content/rules/service.test.ts`
- 端到端（无模型、无 Worker）：`npx playwright test e2e/checks.spec.ts`
