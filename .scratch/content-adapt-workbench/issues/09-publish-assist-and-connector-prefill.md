# 09: 发布辅助 A（跳转/复制引导/核对）与 B（连接器发布预填 + 回执识别）

**What to build:** 不依赖 Agent、模型或 Worker 的发布辅助。发布辅助 A（兜底）：4 平台「去发布」跳转官方创作后台（配置化，失效回退主页）+ 按字段顺序复制引导 + 发布前核对清单。发布辅助 B（主体验）：复用票 07 的本地创作浏览器连接器，从平台版本打开对应官方发布页，自动填充标题、正文、标签、简介、封面文案，并上传图片/视频（平台与页面支持的字段）；**绝不点击发布/提交**，由用户检查后亲手发布；用户点击「检测发布结果」或再次打开作品列表时，连接器识别唯一命中的成功页或作品列表记录并自动回写回执与链接，失败回退辅助 A。

**Blocked by:** 08 首页仪表盘、连接器流量同步与确定性周报（CSV 兜底）

**Status:** 已完成

## 验收标准

- [x] 平台发布入口配置（每平台：创作后台 URL、官方发布页 URL、回退主页 URL、字段顺序、复制引导文案、核对项、可预填字段与需手动字段），配置集中且可更新；项目页发布包/发布辅助区展示
- [x] 发布辅助 A：每个平台版本有「去发布」按钮（新窗口打开配置 URL，配置缺失/非法时回退平台主页）；按字段顺序逐一复制的引导（标题/正文/标签/简介/封面文案/图片清单），每项可复制并有已复制勾选；发布前核对清单（字段完整性、图片已上传、已核对），勾选状态按项目持久化且可重置；不依赖连接器
- [x] 发布辅助 B（预填）：每个平台版本有「打开发布页并预填」；工作台通过票 07 的连接器接口发送当前版本快照与素材清单；预填前复用票 05 的平台规格/合规规则做前置校验（硬上限、必填标签、平台禁止的链接/微信号等，不重复实现规则），存在硬错误时阻止预填并给出中文原因、回退辅助 A；预填前确认连接器已完成票 07 的统一风险确认（未确认按失败回退 A）并检查登录态，未登录则提示重新登录并停止；连接器在可见浏览器中打开该平台官方发布页，按适配器填充标题、正文、标签、简介、封面文案，并在支持时通过文件选择器上传图片/视频；页面不存在的字段不强行填，只能手动完成的项（如位置、合集、原创声明等，按平台配置）在工作台明确列出
- [x] 预填过程与结果：预填/上传期间工作台显示「预填中，请在连接器浏览器查看进度」的请求级进行中状态（不要求分阶段进度通道），连接器浏览器内操作不影响工作台页面；完成后返回每个字段的状态（已填 / 跳过 / 失败）；页面保持打开供用户检查，展示「已预填，请检查并手动发布」提示；失败时给出中文原因（未登录、选择器缺失/页面改版、素材不存在、平台不支持）并回退发布辅助 A
- [x] 适配器能力与上传依赖：每个平台适配器声明可预填字段、字段长度/格式校验、必填与需手动项、操作顺序与等待条件；公共逻辑（导航、等待、字段校验、上传等待、错误分类、结果汇总）放 `connector/adapters/common/`，平台差异留在 `connector/adapters/<platform>/` 与平台配置中
- [x] 发布页选择器配置化与适配器版本：发布页 URL、允许域名、字段/上传/封面定位器、字段白名单与需手动项、操作顺序、页面结构标记与等待条件来自 `connector/adapters/<platform>/adapter.config.json`（与票 07 共用 schema 与配置加载）；配置缺失/非法或页面结构标记不匹配时明确报错并回退 A，不猜测字段位置；预填响应包含 `adapterVersion` 与 `verifiedAt`，工作台展示本次预填使用的适配器版本与最后验证日期
- [x] 素材上传：图片/视频通过文件输入（Playwright `setInputFiles` 或等价文件选择器接口）直接传本地素材路径，不把大文件读入 JS 内存；上传后等待平台上传完成/可交互再设置依赖字段（例如小红书、视频号等需等视频传完再设置封面）；上传超时或失败返回明确中文原因，已填字段状态如实保留
- [x] 重复预填与保守处理：同一平台版本重复点击「打开发布页并预填」时，先确认页面状态或重新打开干净的官方发布页，不重复追加正文/标签、不重复上传同一素材；页面已有非本次预填内容或状态不明时停止并提示用户，不盲目覆盖或追加
- [x] 绝不提交：连接器预填适配器不点击发布/提交/确认按钮、不触发回车提交、不调用平台发布接口；不修改账号设置、不点赞/评论/关注/私信；测试需验证这一点
- [x] 回执自动识别：用户发布后，点击「检测发布结果」或再次打开作品列表时，连接器读取成功页/作品列表，按链接或「标题 + 发布时间窗口」匹配对应作品；唯一命中时通过带令牌接口更新 `publish_receipts`（已发布、发布时间、链接，标注来源 `connector`）；未命中或有多个候选时不自动写入，提示用户手动确认；回执可手动修改/回退，重复检测不产生重复记录
- [x] 降级与安全停止：连接器未运行 / 未配对 / 需重新登录 / 页面改版 / 遇到验证码或风控提示时，明确报错并停止，不自动重试、不绕过；其他平台不受影响
- [x] 风险告知：复用票 07 首次启动连接器前的统一风险确认（提示覆盖只读同步与发布页预填：本地浏览器自动化、第三方方式可能被平台判定风险；最终由用户亲手发布；不承诺不封号），未确认时连接器拒绝预填并回退辅助 A；产品文案不使用「自动发布/一键分发」
- [x] 解耦约束：发布辅助组件、预填/回执接口不 import `src/lib/agent`、`src/lib/ai`、pi 包；不把 Playwright 引入 Next；不要求 Worker 或模型环境变量即可运行；不创建 Agent 运行
- [x] 测试：
  - 四个平台的预填适配器用保存的发布页 HTML/JSON 夹具（或 Playwright 本地夹具页）测试：只填目标字段、不触碰其他字段、绝不触发提交/发布/回车提交；选择器缺失报错；素材上传调用受控
  - 预填前置校验与登录检查：硬错误阻止预填并回退 A；未完成风险确认阻止预填并回退 A；未登录/风控提示停止并给出中文原因
  - 上传与依赖顺序：上传走文件输入接口且不读取大文件到内存（夹具/受控上传）；等待上传完成后才设置封面等依赖字段；上传超时/失败返回中文错误且不虚报字段成功
  - 重复预填：重复点击不重复追加正文/标签、不重复上传素材；页面已有陌生内容时停止并提示
  - 配置化与版本：发布页选择器从 `adapter.config.json` 读取（改配置即可切换夹具目标，证明未硬编码）；配置缺失/非法或页面结构标记不匹配时明确报错并回退 A；预填响应返回 `adapterVersion`/`verifiedAt` 并在界面展示
  - 连接器预填/回执接口契约测试：未配对/撤销令牌拒绝、只接受 4 平台白名单与配置中的官方 URL、素材路径限定在 `data/uploads/`、回执匹配唯一命中才写、歧义不写、重复检测幂等
  - 发布辅助 A 的 Playwright E2E（无模型/无 Worker）：打开去发布（检查 URL/回退）、复制字段、勾选核对清单、刷新后状态仍在
  - 假连接器驱动 E2E：点「打开发布页并预填」→ 展示逐字段结果与提示；失败回退复制引导；「检测发布结果」自动写回执与手动回执兜底
- [x] 说明文档：连接器预填/回执识别的使用流程、各平台可自动与需手动字段、回退方式；页面结构上线前需实测核对
- [x] `typecheck`、`lint`、`build`、Vitest、Playwright 通过

## 技术说明

- 辅助 A 放 `src/lib/publish/assist.ts` 与 `src/components/publish/`；预填编排放 `src/lib/publish/prefill.ts`（经 `src/lib/connector/` 调用连接器）；连接器侧的预填与回执识别适配器放 `connector/adapters/<platform>/`，公共导航/等待/校验/上传等待/错误分类/配置 schema 逻辑放 `connector/adapters/common/`，共用票 07 的浏览器、配对、平台配置与 `adapter.config.json`。
- 发布页配置与流程代码分离：URL、允许域名、字段/上传/封面选择器、字段白名单、需手动项、页面结构标记与等待条件放 `adapter.config.json`；预填适配器代码只写流程。选择器变化优先只改配置；流程/交互变化改代码并递增 `adapterVersion`；`verifiedAt` 只在真实页面核对通过后手工更新，改夹具或配置不刷新它。预填响应携带 `adapterVersion`/`verifiedAt`，页面/接口展示以便排查。
- 更新维护流程写入说明文档：平台改版 → 更新夹具或配置 → 需要时改适配器代码 → 递增 `adapterVersion` → 跑夹具/契约测试 → 本机真实页面冒烟 → 冒烟通过后手工更新 `verifiedAt`。
- 预填请求只包含校验后的版本字段与 `data/uploads/` 内的素材引用；连接器校验路径与平台白名单，只打开配置中的官方域名 URL，不执行任意脚本或用户提供的 URL。平台字段校验规则来自票 05 的规则配置，连接器只接收已校验的负载并做白名单/长度二次校验。
- 预填适配器采用字段白名单：只允许 `fill` 指定输入框/编辑器与 `setInputFiles` 上传素材；不包含提交按钮定位器与回车提交；测试 spy 点击与键盘事件。素材上传直接用本地路径，不把视频/图片读入 JS 内存；平台适配器按依赖顺序等待上传完成后再设置封面等字段。
- 可借鉴麦田发布助手公开 README 中的预填前校验、文件输入直传本地路径、等待上传完成再补封面、平台状态卡/跳过项说明与保守失败策略；其插件仓库为 Apache-2.0 且源码停在旧版本，不复制代码、选择器或页面脚本。
- 回执匹配优先使用人工/自动得到的作品链接；没有链接时用标题 + 发布时间窗口，多个候选即视为歧义并交还用户确认。回执写入复用票 06 的领域服务，标注来源。
- 本票不采用浏览器扩展；若未来需要扩展作为第二客户端，复用同一连接器/同步接口，不另起一套配对与数据模型。
- 页面结构上线前需实测核对；不复制第三方项目代码或选择器实现（可参考公开 DOM 结构自行编写）。

## 实现决策（开发前先定）

- 工作台配置：`src/lib/publish/platform-config.ts` 集中定义 4 平台 `dashboardUrl / publishUrl / fallbackUrl / fieldOrder / copyGuides / checklist / prefillableFields / manualFields / requiredFields`。URL 为待实测核对配置，不改变 `verifiedAt: null`。
- 辅助 A：`src/lib/publish/assist.ts` 只做纯函数（构建复制项、核对项、URL 回退校验）；核对清单状态存新表 `publish_checklists`（`project_id + platform` 唯一，`checked_keys_json`，迁移 `0007`），Server Action 切换/重置并 revalidate 项目页。
- 发布页配置：扩展现有 `adapter.config.json` 的 `publish` 段并与票 07 共用 schema：
  `publish: { url, structureMarkers{urlPatterns,titleKeywords,anchorSelectors}, fields{title/body/tags/intro/coverText 各自 {selector,input,maxLength?,dependsOnUpload?}}, upload{inputSelector,kind,accept,waitForSelector?,timeoutMs?,required?}, fieldOrder, manualFields }`。
  字段白名单即 `publish.fields` 的键；未配置字段返回 `skipped`「平台不支持自动预填，请手动填写」。配置缺失/非法、URL 域名不在 `allowedHosts`、页面结构标记不匹配都报错回退 A。新增发布流程使 4 平台 `adapterVersion` 从 `1.0.0` 递增为 `1.1.0`，`verifiedAt` 保持 `null`。
- 预填负载（工作台 → 连接器 `POST /prefill`）：`{ platform, projectId, fields{title,body,tags,intro,coverText}, assets[{filename,mimeType,storagePath}] }`，仅含已保存版本快照与 `data/uploads/` 相对路径；连接器解析真实路径并校验位于上传根目录内（symlink/穿越拒绝）、文件存在、仅接受图片 MIME；连接器按配置做长度/标签数二次校验。请求需 `riskAccepted` 且已配对；工作台调用前先校验连接器运行/风险确认/配对与令牌有效。
- 预填流程（`connector/adapters/common/prefill.ts`）：打开配置发布页并校验结构/登录/风控 → 先填不依赖上传的文本字段 → 通过 `setInputFiles(本地路径)` 上传素材并等待 `waitForSelector` → 再填 `dependsOnUpload` 字段。每个字段先读当前值：空则 `fill`；与目标值一致则 `skipped`（支持重复点击/重新预填）；非空且不一致则立即停止并返回中文错误「页面已有非本次预填内容」，不覆盖、不追加。上传/覆盖判断以页面当前值为准，不额外注入页面脚本。代码只允许 `fill`/`setInputFiles`，不含提交按钮选择器、不发送回车键、不点击按钮；夹具内挂提交/点击/回车监听用于测试验证。失败保留已完成字段状态；页面保持打开。
- 预填结果（连接器 → 工作台）：`{ ok, platform, adapterVersion, verifiedAt, errorKind, errorMessage, message, fields[{key,label,status:"filled"|"skipped"|"failed",reason?}], manualFields, fallbackToAssistA }`。未配对/未风险确认在工作台编排层先拦截，不打开页面；未登录/验证码/页面改版/素材不存在/上传超时/冲突返回中文原因并回退 A。
- 前置校验（`src/lib/publish/prefill.ts` 复用票 05）：阻止预填的条件为规格硬上限超限、合规命中 `riskLevel=high` 或 `category=contact`、必填字段（选定标题、正文）为空；错误汇总为中文原因并回退 A。不修改票 05 规则实现。
- 回执识别：工作台点击「检测发布结果」→ 调用连接器 `POST /detect-receipt { projectId, platform, title, link?, windowStart, windowEnd }`；连接器读取作品列表（复用只读提取）后匹配：有链接先按归一化链接精确匹配，找不到再按归一化标题（折叠空白）+ `publishedAt` 落在窗口内匹配；`1` 条为唯一命中，`0` 未命中，`>1` 歧义。仅唯一命中时连接器带令牌调用工作台 `POST /api/connector/receipt`（Bearer、回环、仅 4 平台、`matched{title,link,publishedAt}`），工作台校验后调用 `upsertPublishReceipt({ status:"published", source:"connector", publishedAt, link })`，重复检测幂等覆盖同一 `project+platform` 行；未命中/歧义不写库，界面提示手动确认；回执表单可覆盖修正为 manual。匹配窗口：已有回执发布时间取 ±24h；否则取最近排期时间 -24h 至 +24h；无排期取当前 -30 天至 +24h。
- 界面：项目详情页在「发布回执」之前新增「发布辅助」区，按已初始化平台版本展示；客户端组件展示预填请求级 pending 文案、逐字段结果、需手动项、适配器版本/最后验证日期、回执自动检测结果，并在失败时保留/强调辅助 A 复制引导。辅助 A 永远可直接使用。
- 测试：扩展 `connector/adapters/common/adapter.test.ts` / 新增 prefill 夹具测试（4 平台发布页夹具、受控上传、超时夹具、陌生内容夹具、事件监听防提交）；扩展 `connector/runtime.test.ts` / `server.test.ts` 覆盖 `/prefill` `/detect-receipt` 拒绝未配对/非白名单/路径穿越；工作台 Vitest 覆盖前置校验、发布配置/回退、回执 API 幂等/歧义不写；扩展 `e2e/fake-connector.mjs` 与新增 `e2e/publish-assist.spec.ts` 覆盖辅助 A（复制、勾选、刷新持久化、重置）与假连接器预填/回执检测/失败回退。

## Comments
- 2026-12-27：开发前先更新文档：补充上述实现决策（工作台配置、`publish_checklists` 表、`publish` 配置段、预填/回执接口负载与匹配窗口、`adapterVersion` 递增至 1.1.0 且 `verifiedAt` 保持 null、测试范围）；按 `CLAUDE.md` 开发流程先文档后代码。
- 2026-12-26：路线调整，旧票 16 提前并去 Agent 化；票号先后由 07、08 顺延为 09。根据体验优先决策，原小红书 MV3 扩展改为复用票 07 本地创作浏览器连接器的四平台发布预填与回执自动识别；复制引导保留为兜底。
- 2026-12-26：参考麦田发布助手公开设计，补充预填前置校验、登录检查、适配器公共层/平台层、文件输入直传与上传依赖等待、重复预填保守处理；不复制其代码。
- 2026-12-26：补充发布页选择器配置化（共用 `adapter.config.json` 与 schema）、页面结构标记校验、预填响应/界面展示 `adapterVersion` 与 `verifiedAt`、平台改版维护流程。
- 2026-12-26：修订文档一致性：回执识别明确为用户触发（点击「检测发布结果」/重开作品列表）；进行中状态改为请求级提示；风险确认复用票 07 统一确认；`verifiedAt` 仅在真实页面核对通过后更新。
- 2026-12-27：票 09 实现完成并验证通过（未做真实平台页面核对，四平台 `verifiedAt` 保持 `null`）：
  - 工作台：`src/lib/publish/platform-config.ts`（4 平台发布入口/复制引导/核对项/可预填与需手动字段）、`src/lib/publish/assist.ts`（辅助 A 视图与 `publish_checklists` 读写）、`src/lib/publish/prefill.ts`（复用票 05 前置校验、连接器状态/令牌检查、预填编排与回执匹配窗口）、`src/lib/connector/{types,client,receipt}.ts`、`src/app/api/connector/receipt/route.ts`、`src/app/actions/publish.ts`、`src/components/publish/publish-assist-section.tsx`、项目详情页「发布辅助」卡片；新增表迁移 `drizzle/0007_volatile_purple_man.sql`。
  - 连接器：4 平台 `adapter.config.json` 新增 `publish` 段（`adapterVersion` 1.0.0 → 1.1.0），新增发布页 HTML 夹具与 `connector/adapters/common/{prefill,receipt-match}.ts`、配置 schema/公共页结构校验、运行时与本地 API `POST /prefill`、`POST /detect-receipt`、带令牌回写 client，扩展 `e2e/fake-connector.mjs`。
  - 安全边界：预填只做字段 `fill` 与文件输入 `setInputFiles`，无提交按钮选择器/回车/点击/发布接口调用（夹具监听验证点击/提交/回车/非 GET 请求均为 0）；素材路径限定在上传根目录内（默认 `data/uploads`，可用 `CONNECTOR_UPLOAD_DIR` 对齐工作台 `UPLOAD_DIR`），拒绝穿越/绝对路径/符号链接/缺失；未风险确认、未配对、令牌撤销均拒绝且不打开页面；回执仅在唯一命中时写入（歧义/未命中不写、重复检测幂等）。
  - 验证：`npm run typecheck`、`npm run lint`、`npm run build` 通过；`npx vitest run` 40 文件 209 测试通过；`npx playwright test` 17 测试通过（含新增 `e2e/publish-assist.spec.ts`，仅本机假连接器，不联网/不启动真实平台浏览器）。
  - 说明文档：更新 `docs/connector.md`（预填/回执使用流程、字段、回退、维护流程）、`docs/architecture.md`、`docs/status.md`、`README.md`。
  - 已知限制：真实平台发布页 URL、选择器与页面结构尚未在真实页面核对，`verifiedAt` 为 `null`（界面显示「未实测核对」）；实际使用前需按 `docs/connector.md` 维护流程在本机真实页面冒烟后更新配置与 `verifiedAt`。
