# 5–10 分钟现场演示脚本

> 目标：在不联网、不依赖真实模型/真实平台的情况下也能完整演示；真实连接器与真实模型作为**可选手动环节**，失败时诚实说明并降级。全部命令基于仓库 2026-12-30 状态。演示前先读 [`claims-evidence.md`](claims-evidence.md) 的边界口径。

## 0. 演示前准备（不计入 10 分钟）

```bash
# 1. 依赖与本地数据库
npm install
cp .env.example .env          # 可选；默认即 fake 模型、本机 SQLite
npm run db:migrate

# 2. 如需现场跑 Docker 段，提前构建（避免占用演示时间）
docker compose build

# 3. 预演一次评测，确认可运行；正式演示时清空 .tmp 再重跑
npm run eval
```

- 推荐使用**独立演示数据库**，避免污染日常数据（Git Bash / macOS / Linux 终端）：

```bash
DATABASE_PATH=./data/demo.db UPLOAD_DIR=./data/demo-uploads npm run db:migrate
```

- 终端准备：终端 A 运行 Web；终端 B 运行 Worker（先不启动，等非 Agent 段演示完再启）；如演示 Docker 段再准备终端 C。演示结束清理 `data/demo*`（或保留以便回看）。

## 1. 时间分配（约 8 分钟）

| 时间 | 环节 | 目的 |
| --- | --- | --- |
| 0:00–1:45 | 非 Agent 独立路径（无 Worker） | 证明不需要模型 Key/Worker 就能完成核心工作 |
| 1:45–4:30 | Agent：流式对话 + 人工审批 + 拒绝/Explore + `/xray` | 展示 durable runtime、HITL、事件与可观测 |
| 4:30–6:00 | 连接器：预填绝不提交、只读同步与降级（真实本机可选 / 假连接器 E2E） | 展示安全边界与降级设计 |
| 6:00–7:15 | 评测 `npm run eval` 与 E2E 断言 | 展示确定性验证方式 |
| 7:15–8:30 | Docker Compose 一键部署（可选；无 Docker 可跳过） | 展示交付与健康检查/优雅停机 |

## 2. 非 Agent 独立路径（0:00–1:45）

1. **终端 A**（启用独立演示库，空库启动）：

   ```bash
   DATABASE_PATH=./data/demo.db UPLOAD_DIR=./data/demo-uploads npm run dev
   ```

   预期输出：Next.js 就绪，访问 `http://127.0.0.1:3000`（默认仅监听回环）。**终端 B 的 Worker 此时不要启动**。

2. 打开 `/workspace`，新建项目（例如「早起的三件事」），进入项目页：
   - 可见主内容区与右侧「Agent 助手」；Agent 区域因未启动 Worker 显示中文降级提示，但主内容区与平台版本、发布辅助等不受影响。
   - 在平台版本区补齐/保存 4 平台版本（小红书、公众号、抖音、视频号；标题候选 3 个、正文、标签、简介、封面文案），运行规格检查与合规检查：展示硬上限拦截/软建议、规则命中来源。
   - 打开发布辅助：按字段复制、勾选核对清单并刷新页面确认持久化；点击「去发布」打开官方后台（不需要真发布）。此时连接器未启动，A 路径完整可用。

3. 切到 `/settings/data`：导入一份小流量 CSV（或使用已有示例/演示数据；CSV ≤1MB），回到 `/data` 与 `/reports`：
   - 数据来源显示 CSV；确定性周报基于本地流量汇总生成并可导出 Markdown。
   - 说明：开发模式下的数据大屏演示块会明确标注「演示数据」；生产构建显示「待接入」，两者不混淆。

> 讲解要点：这一段是 ADR 0004 的「非 Agent 优先」——Web → 领域服务 → SQLite；没有模型 Key、没有 Worker、没有真实平台访问。

## 3. Agent：流式对话、审批、拒绝、Explore 与 `/xray`（1:45–4:30）

1. **终端 B** 启动 Worker（用内置确定性脚本演示审批，不调用真实模型）：

   ```bash
   DATABASE_PATH=./data/demo.db UPLOAD_DIR=./data/demo-uploads \
   FAKE_MODEL_SCRIPT=e2e-writing WORKER_POLL_MS=200 npm run worker
   ```

   预期输出含 JSON 日志 `{"event":"worker_started",...}`（Worker 启动后写入心跳，侧边栏降级提示消失；如仍显示「重新检测」可点一次）。

2. 回到项目页右侧「Agent 助手」，权限模式保持 `Ask`，输入并发送：

   ```text
   请写一篇关于早起的母稿
   ```

   预期：
   - 侧边栏流式显示助手文本与工具步骤；出现审批卡片（工具 `save_master_draft`，状态「待处理」，含标题「早起的三件事」与正文预览）；
   - **此时母稿尚未修改**（审批前不执行写工具）。点「批准」→ 卡片变「已完成」，主内容区标题变为「早起的三件事」、正文为「第一，早睡。/ 第二，少看手机。/ 第三，固定起床时间。」，回复「已保存为母稿，主内容区已更新。」。

3. 继续输入：

   ```text
   请把母稿修订一版
   ```

   出现第二个待处理审批（「早起的三件事（修订版）」）；点「拒绝」→ 卡片「已拒绝」、回复「已取消保存，母稿保持不变。你可以继续告诉我需要调整的地方。」，主内容区仍是原稿（拒绝作为工具错误结果回传给 Agent，运行继续完成而不是卡死）。

4. 切权限模式为 `Explore`，输入：

   ```text
   请再修订一次母稿
   ```

   预期：**不生成审批卡片**，工具步骤显示权限拦截原因（含「Explore 只读模式不允许执行 write 风险级别的工具」），助手回复「当前为 Explore 只读模式，不能保存母稿；母稿未修改。请切换到 Ask 或 Auto 模式后重试。」，母稿不变。

5. 刷新页面：对话、审批卡片状态与母稿仍在（来自 SQLite 运行账本与事件，不靠前端内存）。

6. 打开 `/xray` → 点最近一条运行进入 `/xray/[runId]`：
   - 时间线按事件序号展示用户消息、助手消息、模型调用（准入等待/提供方耗时）、工具开始/结束、审批请求/批准/拒绝、运行状态变化；
   - PromptPlan 快照：系统规则摘要、项目摘要、工具及风险级别、显式偏好/记忆（如有）、最近消息；工具参数/结果超长折叠；成本显示「未定价」而不是 `0`（未配置单价时）；
   - 说明：Worker 每 10s 心跳、租约 30s；`usage_ledger` 记录 token 与耗时拆分。

> 讲解要点：`beforeToolCall` 拦截 → 不可变审批快照 → 运行 `waiting_approval` → 批准后 Worker 只按快照执行一次 → trace/usage 可查。可在 `/settings/memory` 顺手展示显式偏好（revision CAS）与记忆条目（如已创建）。

## 4. 连接器：只填不发与降级（4:30–6:00）

### 方案 A（推荐现场、无需真实账号）：假连接器 + 夹具 E2E

```bash
npx playwright test e2e/connector.spec.ts e2e/publish-assist.spec.ts e2e/data-comments.spec.ts
```

- 预期：三个 spec 全部通过（Windows 默认系统 Edge；Linux 需先 `npx playwright install chromium`）。
- 可展示的断言点（打开对应文件或看测试名）：
  - `e2e/connector.spec.ts`：设置页生成配对码 → 假连接器配对 → 同步写入数据 → 登录过期中文提示持久化 → 撤销令牌后失效；
  - `e2e/publish-assist.spec.ts`：A 路径复制/核对清单持久化；连接器预填成功/失败回退 A；检测回执只有唯一命中才写入；
  - `e2e/data-comments.spec.ts`：配对后只读同步评论 → 规则洞察 → 转灵感 → 筛选/删除/清空；
  - 夹具单测 `connector/adapters/common/prefill.test.ts` 断言预填计数器 `clicks: 0, submits: 0, formSubmits: 0, enterKeys: 0`（只 `fill` + `setInputFiles`，绝不提交）。
- 强调：`adapterVersion: 1.1.0`、`verifiedAt: null`，页面显示「未实测核对」；自动化不访问真实平台。

### 方案 B（可选、需本机图形界面与真实账号；未核对通过则停止并回退 A）

1. 本机启动的 Web（不是默认 bridge 网络的容器）保持运行；另开终端：

   ```bash
   npm run connector
   ```

   首次会打印风险告知并等待输入；只有输入「确认」或传 `--accept-risk` 才写入 `data/connector/state.json`，未确认时不会启动本地 API 或打开平台页面。**不要演示自动登录/自动发布**。

2. 在 `/settings/connections` 点生成配对码（10 分钟一次性，只存哈希）→ 在连接器终端输入配对码 → 点某平台「打开登录」→ 在可见系统 Edge/Chrome 中**用户手动扫码/登录** → 回到设置页点「立即同步」。

   预期：成功批次写入 `traffic_records` 与 `connector_sync_batches`；若未登录/验证码/页面改版，显示中文错误并保守失败，不写空数据、不清旧数据；`verifiedAt: null` 仍是「未实测核对」。

3. 项目页发布辅助点「打开发布页并预填」：在可见浏览器中看到标题/正文/标签/简介/封面文案被逐字段填入、素材上传完成；**浏览器没有点击发布，页面停留供用户检查**。若页面已有陌生内容/选择器缺失/上传超时，会明确报错并回退 A。用户可亲手点发布（演示者不要替用户点）后点「检测发布结果」，唯一命中才回写回执；歧义/未命中只提示不写库。
4. 若现场网络/页面与初始配置不匹配：**直接停止**，说明真实页面核对暂停（`verifiedAt: null`），回退方案 A 或 A 路径手动复制，不现场改选择器硬演。

## 5. 评测与 E2E 断言（6:00–7:15）

```bash
# 清掉旧报告后重跑；预期打印：
# 评测完成：10/10 通过（失败 0，通过率 100.0%），报告：.../.tmp/eval-report.json、.../.tmp/eval-report.md
npm run eval

# 查看摘要（实际字段：total/passed/failed/passRate/avgSteps/promptTokens/completionTokens/costMicros/unpricedCalls/durationMs）
node -e "const r=require('./.tmp/eval-report.json'); console.log(r.summary)"
```

预期（2026-12-30 本机样本，确定性字段稳定、耗时会随机器波动）：10/10、`passRate: 1`、`avgSteps: 1.8`、`promptTokens: 86274`、`completionTokens: 275`、`unpricedCalls: 18`、`costMicros: null`。强调：这是**离线假模型**的工程行为验证（真实走 `createAgentRun` + `runWorkerOnce` + 临时 SQLite + 断言），不是真实模型质量/延迟评测。

可选再跑一小段 Agent 侧 E2E 证明断言（约数十秒）：

```bash
npx playwright test e2e/agent-sidebar.spec.ts
```

预期：全部通过——覆盖 Ask 审批保存、拒绝不落库、刷新保留、跨刷新处理待审批、Explore 只读拦截与 390px 无横向滚动。全部 E2E（35 个）在 2026-12-30 用时 2.5m，可另找时间跑 `npx playwright test`。

## 6. Docker Compose 一键部署（7:15–8:30，可选）

```bash
# 终端 C（提前 docker compose build 过）
docker compose up --build -d web worker
curl -i http://127.0.0.1:3000/api/health
# 预期：HTTP/1.1 200 OK；cache-control: no-store；正文 {"status":"ok","database":"ok"}

docker compose ps
# 预期：web 为 healthy，worker 运行中（默认 fake 模型；若 .env 配了不完整的 openai-compatible，worker 退出码 1 并给出中文缺失变量提示，Web 照常工作）

docker compose run --rm backup
# 预期：在 /data/backups/ 生成 workbench-<UTC>.db（可 docker compose exec web ls -l /data/backups）

docker compose stop worker
# 预期：worker 日志出现 {"event":"worker_stopping","reason":"SIGTERM"}，随后优雅停止；此时刷新 Web 非 Agent 页面仍可用，侧边栏显示 Worker 不可用降级提示
```

- 可口头说明（也可点开容器看）：`docker compose exec web id` → `uid=1001(nextjs)`；宿主端口只映射到 `127.0.0.1:3000`；Web/Worker 入口均先跑迁移锁再启动，容器日志有「数据库迁移完成」。
- 清理：`docker compose down`（若用演示临时卷且确认不要数据：`docker compose down -v --remove-orphans`）。**注意 `-v` 删除命名卷内数据库与素材。**

## 7. 真实模型冒烟（可选，未在本环境运行，需用户提供 Key）

1. 在 `.env` 设置（不要把 Key 提交到 Git）：

   ```dotenv
   MODEL_PROVIDER=openai-compatible
   OPENAI_BASE_URL=https://你的兼容端点/v1
   OPENAI_API_KEY=你的Key
   MODEL_NAME=你的模型名
   ```

2. 先在不含 Worker 的终端 A 刷新 `/settings/model`：显示提供方/模型名/Base URL 与「API Key 已配置」（不回显 Key），点「测试连接」验证。
3. **终端 B** 重启 Worker（`npm run worker`，Worker 会 `process.loadEnvFile()` 读取 `.env`）：应输出 `worker_started`；若配置缺失则输出中文错误并以非零退出。
4. 在项目页侧边栏发送写作请求，观察流式文本/工具调用/审批；是否能稳定触发 `save_master_draft` 取决于真实模型的工具调用能力，**不保证脚本化行为**，现场协商好预期；失败则按错误提示排查，不要伪造成功。
5. 说明：真实模型冒烟不算自动化门禁；`npm run eval` 仍是离线确定性回归，不衡量真实模型质量；LLM Judge 需显式 `EVAL_JUDGE=1` 才调用，失败不影响确定性退出码。

## 8. 收尾与常见问题

- **端口占用**：Web 默认 3000、连接器 17890；先停占用进程或设 `WORKBENCH_PORT`/`CONNECTOR_PORT`（Compose 通过根目录 `.env` 插值）。
- **界面按钮与预期不完全一致**：以仓库当前 UI 文案为准；本脚本的断言以 E2E 实际选择器/结果为准（`e2e/agent-sidebar.spec.ts`、`e2e/publish-assist.spec.ts` 等）。
- **演示后清理**：停 Worker/Web/连接器；删 `data/demo.db*`、`data/demo-uploads/`、`.tmp/eval-report.*`、`test-results/`、`playwright-report/`；Compose 用 `docker compose down`。
- **不要做的事**：不在现场演示自动发布/自动提交；不登录非本人账号；不在没有真实页面核对时宣称连接器已适配真实平台；不把离线假模型评测数字说成真实模型能力。
