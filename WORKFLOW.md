# AI House 协作工作流（`WORKFLOW.md` · 单一事实源）

> **怎么读**：本文件是协作规矩的**唯一事实源**（`AGENTS.md` 与 `status-bridge/README.md` 只留指针，不再复读）。**第一部分（人话版）**给 Jade 看；**第二部分（三层体系）**与**第三部分（技术规格）**给小叽和开发成员执行。

---

## 第一部分：人话版（给 Jade 看）

### 1. 平时怎么用？

派活有两个入口：**跟小叽的工作对话**，或**工作台的「＋ 派发任务」**（选成员、写要求、核对确认页后才派出）。别墅里的群聊和私聊是模拟的日常聊天，不派活、不建项目。干活在 GitHub 仓库里完成，你不用碰终端，也不用在不同 AI 之间复制粘贴。

* **新开大活 / 多步任务**：小叽先给你出几道带例子的选择题定底线，建好步骤地图，每步做完停在工作台等你看过并拍板。
* **一句话小改**：非敏感、单步、≤3 个文件的小调整（改文案、调小数值），跟小叽说「顺手改一下」即可走日常直通，机器硬检查全过就能进发布队列，不用一张张等你拍板。
* **别墅手账**：入口已撤（2026-12-21），后端保留屋规与共同记忆（主页底部可看可编辑）；成员干完活顺手留话的规则仍在 room/README.md。

### 2. 两种模式（互斥定死，绝不混用）

| 对比项 | 大项目模式（默认稳妥线） | 日常直通模式（顺手小改线） |
| --- | --- | --- |
| **适用范围** | 新项目、多步骤任务、改超 3 个文件、视觉验收、或触碰权限/拍板/发布/数据库/流程规则等敏感位置 | 非敏感、单步、≤3 个文件的日常小改 |
| **要不要等你拍板** | **必须等**：没看过、没签字绝不往下跑或发布 | **不用等拍板卡**：机器硬检查全过即可入小叽发布队列并留记录 |
| **复核方式** | 内审（L1）或跨家族复核（L2），敏感项与视觉验收强制 L2 | 机器直通检查（L0），不绕过自动硬检查 |
| **中途改多了** | 保持大项目模式，严禁私自降级（降级须你拍板，敏感项永不降） | **单向自动升级**：实际超 3 文件或碰敏感，立刻升级大项目停下等你签字 |

### 3. 成员和角色（网页不假装全自动）

**成员是“谁”：**

* **小叽（站长）**：统筹调度、简单小活、管全局实时状态与申诉裁决、拍板后收口发布。
* **GPT 普通档（gpt-chat）**：命令行，日常与普通代码。
* **GPT Astra（gpt-astra）**：命令行，难活和架构。两档 GPT 自 2026-12-17 起都走命令行，不再用网页端；额度冷却只记在小叽实时状态里动态调度，不写死在文档中。
* **Gemini**：**命令行 agy** 负责读仓核查、验收与自动检查；**网页版**只做纯文字方案和长文档。
* **Grok**：长分析、调研、时讯与独立跨家族复核。
* **Jade 本地 Agent**：改完直接推 `main`，由小叽拉取后统一质检再发布。推 `main` 不等于空间已上线。

**角色是“做什么”**，每个项目在工作台「角色分工」里单独设，同一位成员可以兼几个角色：

| 角色 | 默认成员 | 做什么 |
| --- | --- | --- |
| 负责人 | 小叽 | 统筹、收口、发布（就是项目负责人） |
| 施工 | GPT 普通档 | 日常按施工单改代码 |
| 架构 | GPT Astra | 整体设计、难活施工、判断要不要重构 |
| 技术美术 | Gemini | 模型、材质、光照和动作的方案与对照实验 |
| 复核 | Grok | 独立核对施工结果，必须和施工、架构不同家族 |
| 需求翻译 | Gemini | 把你的原话写成施工单和可检查的标准 |

新开工的施工单没写成员时，按这张表自动填施工、复核和需求翻译；难活（`hard: true`）交给架构。施工单里明确写的成员优先。小叽只做负责人，不进自动施工和复核。

> 对话和工作台都允许派活。工作台的「派发任务」与「登记项目」分开，确认前展示接收者、原文、执行影响和额度说明，点「确认派发」才提交；同一份内容重复点只建一单。登记、查看、刷新、拍板都不创建派单。派单不授予发布权限，也不推进步骤。详见[接入验收](docs/rebuild/collaboration.md)。

### 4. 工作台界面速览

* **顶部三层 GPS 条**：显示 `[项目名] · 第几步/共几步 · 谁在干`，没实时任务时也柔和显示当前选中项目的进度；右侧可「＋ 新建项目」或「录入已有项目」（纯进度登记，不派活），顶部头像条只读陪伴。
* **派发任务与回执**：首页和项目页都有「＋ 派发任务」，下面列出最近回执（排队中、执行中、已交差、没跑成），可取消、申请停止或确认后再派一次。
* **角色分工**：项目页可改施工、架构、技术美术、复核和需求翻译，保存后下一次开工生效。
* **卡片全人话 + 三段暖色条**：顶部标 `待拍板 → 核对中 → 已放行`（异常卡为 `需处理 → 核对中 → 已放行`）；历史记录按步骤折叠归档。
* **逐条勾选 & 退回旧版可带一句话**：汇总卡可取消勾选单独暂缓某条并附一句说明（后台拆独立分支保留，放行项继续）；点「退回旧版」可附原因，只通知小叽安全处理并保留现场，绝不强行覆盖。
* **作品集顺手收**：带方案取舍或里程碑的卡拍板后会问一句是否留进作品集，点「留这个」由小叽收进 Memory 故事板（配图走 Google Drive 只贴链接）。

---

## 第二部分：三层规则体系

### 第一层：核心宪法（≤7 条，全员常驻，机器校验条数）

<!-- CORE-CONSTITUTION-START -->
1. 绝不自动硬回滚：严禁 git reset --hard / checkout -- . / clean；动手前发现未提交改动先停下询问；退回旧版只能由 Jade 申请、小叽安全处理并保留现场。
2. 大项目没看没签字不往下：大项目与日常直通两模式互斥（日常直通仅限非敏感、≤3 文件、单步小改，机器硬检查全过才可入发布队列；超门槛或碰敏感自动升级大项目）。大项目每步报卡即停 waiting，未看过且未拍板绝不推进或发布。
3. 锁死路线与异常强制暂停：开工锁死步骤地图，禁止私自加步、改道或跳步，每满 3–4 步发里程碑汇报卡；超时、超步、连改 3 轮仍有硬伤、指标恶化或超爆炸半径（默认 5 文件）一律强制暂停保现场。
4. 举证制废打分与无罪推定：废除综合打分；开工前规则定审级只升不降（敏感项与视觉验收强制 L2）。P0/P1 必须附具体证据，无证据自动降 P2 放行；P2/P3 不阻塞；无硬伤证据即无罪推定放行；不服可提交反证由小叽裁决。
5. 真实分工与状态隔离：命令行成员跑高频检查与施工，网页成员经浏览器/GitHub 交接、绝不假装全自动；本地 Agent 推 main 由小叽质检发布。核心宪法全员常驻、领域手册按需挂载，全局实时状态只给站长（小叽），成员只拿本步交接单。
6. 内部截图、大文件与隐私隔离：内部截图只存本机 .aihouse/runs/，绝不进工作台卡、绝不进 Git；重型素材不塞仓库；拍板说明（note）等私有数据不写公开 room-journal 分支（公开分支只留手账）。
7. 工作台卡片全人话，派活须明确确认：标题带 [项目名]，正文禁用术语、JSON 与堆栈，写清做了啥、评审结论、看哪儿和按钮后果；允许工作台独立派活，登记不派发，派发不代替拍板。
<!-- CORE-CONSTITUTION-END -->

> 条数校验命令：`node status-bridge/scripts/pipeline.mjs constitution-check`（超过 7 条机器直接报错）。

### 第二层：领域手册（按需挂载，不全员塞满）

开工时 `selectDomainHandbooks()` 按改动路径和任务内容自动挂载并记入 `.aihouse/runs/<runId>/construction.json`：

| 领域 ID | 手册名称 | 挂载文档 | 自动挂载判定 |
| --- | --- | --- | --- |
| `villa-appearance` | 别墅外观与空间手册 | `docs/specs/anti-whack-a-mole.md`、`docs/specs/villa-standards.md` | `visual=true`、改动 `client/src/house/*` / `scene.tsx` / `houseConfig.ts` / `.aihouse/*`，或涉及光色/材质/空间/家具 |
| `workflow-engine` | 流程引擎与工作台手册 | `WORKFLOW.md` | 改动 `status-bridge/*`、`server/src/workbench.ts`、`server/src/privileged.ts`、`scripts/check-pipeline-*`，或涉及工作流/审级/护栏 |
| `ui-craft` | 手机 UI 与 UE 手册 | [别墅功能 UI](docs/specs/07-villa-functional-ui.md)、`client/src/theme.css`、`client/src/workbench.css` | 改动手机、工作台、聊天、会议、导航、交互和相关样式；先核规范，再按同一套规则验收画面和任务路径 |
| `docs-rules` | 文档与规矩治理手册 | `WORKFLOW.md`、`docs/STEPS.md`、`AGENTS.md` | 改动 `WORKFLOW.md`、`docs/STEPS.md`、`AGENTS.md` |
| `repo-assets` | 模型与大文件资产手册 | `docs/specs/repository-assets.md` | 改动 `public/*`、`client/src/assets/*` 或模型/贴图文件 |

### 第三层：实时状态只给站长（小叽统筹，成员隔离）

* **站长专属实时快照**（`node status-bridge/scripts/pipeline.mjs stationmaster-state [项目名]`）：汇总写锁（`workbench-pipeline.lock`）、项目台账与步骤地图进度、待裁决申诉单、待发布队列、逐条暂缓分支、动态成员额度冷却（由运行时环境变量 `AIHOUSE_GPT_ASTRA_QUOTA_UNTIL` 控制，不写死在文档里）与当前心跳。
* **成员隔离硬边界**：下发给施工/评审成员的请求包经 `stripStationmasterState()` 剥离上述全局实时状态，成员只拿本步目标、实际改动、关键取舍、验收要点和本步挂载手册。

---

## 第三部分：技术实施规格（给小叽与开发 AI）

### 1. 私有通道与公开分支边界

* **仓库核心文档**：`WORKFLOW.md`（协作规矩与 7 条核心宪法）、`docs/STEPS.md`（步骤地图）、`.aihouse/RUBRIC.json`（验收要点）、`docs/models/README.md`（模型交接）。
* **工作台拍板全私有（绝不进公开 Git 分支）**：
  * Jade 点「继续 / 改方向 / 先停」或「留进作品集」后，空间服务端先落 `app.db`（主记录），再经 `server/src/privileged.ts` → `server/src/workbench-decision-store.mjs` 写入**主机本地私有文件** `state/workbench-decision-outbox.json`（`0600` 权限，原子写 + 去重）。
  * 本机状态桥（`status-bridge/src/workbench-decisions.mjs`）每 5 秒轮询该私有文件（无需 GitHub token），落盘 `state/workbench-decisions.json` 去重后，交 `createDecisionRouter` 启动下游或敲 `state/dispatch-doorbell.json` 唤醒小叽。写失败卡上留 `decision_event_pending=1`，下次列表读取自动补写。
* **公开 `room-journal` 分支只留手账**：
  * 拍板与 `note` **禁止**往公开 `room-journal` 分支写新数据（已有历史只读保留，绝不重写历史或 force push）。圆桌/辩论已于 2026-12-21 整链退役删除（迁移 0026 删表），不再有新数据。
* **手账放宽规则**（详见 `room/README.md`）：
  * 干完活就能顺手写，不再要求被派活唤醒才能串门；取消 30 分钟读一次和必须先 `room_context` 再 `room_read` 的硬锁；防刷上限放宽为全屋每天 60 条（UTC+8）、每人 1 分钟防连点冷却。
  * 网页成员不再走手动 UUID / GitHub 请求槽：在派活回话末尾附一行 `手账：<≤220字原话>`（不写就略过或 `SKIP`），小叽收结果后用 `node status-bridge/scripts/journal-note.mjs --as <member> --from-reply` 原话代写。
* **本地隔离**：`.aihouse/runs/<runId>/` 存本步 `construction.json`、`RULES.md`、`rubric.json` 与内部截图（在 `.gitignore` 内）；报卡前强制剥离 `screenshot` 字段。
* **项目角色表**：空间 `workbench_projects.roles_json` 是主记录；保存时经 `privileged.workbenchProjectRoles` 写主机私有 `state/workbench-project-roles.json`（`0600`）。`pipeline register` 用 `fillRunMembers()` 补齐施工单缺的 builder / reviewer / translator，结果记在 `roleSource`。规则与默认值见 `server/src/project-roles.mjs`。
* **工作台派单**：`createDispatchTask` 接收浏览器生成的 `requestId`，`dispatch_tasks.request_id` 部分唯一索引兜底；同号同内容返回原回执且不再敲门铃，同号不同内容报冲突。命令行成员（GPT 两档、Gemini、Grok）由桥的本地队列执行；旧轮询执行器只跑小叽预检过的任务，避免同一单跑两次。

### 2. 双模式、审级与护栏实现要点

* **双模式（`determineRunMode`）**：`major-project` / `daily-direct`（旧值自动兼容）。日常直通直发仅当 `daily-direct` + `L0` + 非敏感 + 非视觉 + ≤3 文件 + 全部检查与 `git push` 通过时，才把耐久请求写入 `state/workbench-publish-queue/` 并敲门铃唤醒小叽（状态 `queued`，小叽经 artifact 流程真发布后执行 `publish-ack` 确认）。
* **疑似问题不拦截（Jade 2026-12-21 定）**：开工前风险检查等机制分三档——**确定问题**（类型错误、超性能预算、无鉴权、素材不合规等机器能证实的硬伤）直接拦下修好再走；**疑似问题**（关键词/路径命中、经验风险、评审猜测）只提醒标注、进工作台等 Jade 拍板，活可先干，不许拿疑似当拦截理由停工等确认；**拿不准的**记录下来待定期审计，不当场纠结。preflight/tier-check 本就是提醒式（退出码只认写锁与直通模式不符等确定项），保持如此；高风险（敏感目录/视觉）走审级 L2 复核，不等于开工前拦截。
* **审级与举证（`determineReviewTier` + `evaluateEvidenceIssues`）**：敏感目录（权限/拍板/私有拍板存储/特权/状态桥/流程引擎/数据库迁移/密钥/建筑契约/`WORKFLOW.md`/`AGENTS.md`）与视觉验收强制 `L2`；`P0/P1` 无具体 `evidence` 自动降 `P2` 放行；`P2/P3` 不阻塞；无硬伤证据即无罪推定 `PASS`。
* **纯硬指标停机**：优先级固定 `verifyPassed > errorCount > p0 > p1 > newRegressions`；报错增多、新回归、P0/P1 增多、同类回潮、改动暴增或满 3 轮即停机保现场并推荐最佳 `commitSha`。
* **逐条暂缓与申诉 / `@我` 接棒**：汇总卡部分放行时，暂缓项自动安全拆独立分支 `hold/...`（不动工作区、不硬回滚）并记 `workbench-deferred-branches.json`，放行项继续；申诉提交即暂停并敲门铃，小叽 `appeal-rule` 后可 `appeal-resume` 续跑；步骤地图命中 `@我` 自动刹停发接棒卡，Jade 看过点继续后推进并唤醒下一棒。

### 3. 常用命令速查（小叽专用）

* 校验核心宪法条数（≤7）：`node status-bridge/scripts/pipeline.mjs constitution-check`
* 查看站长专属实时状态：`node status-bridge/scripts/pipeline.mjs stationmaster-state 粉色别墅`
* 项目台账管理：`node status-bridge/scripts/pipeline.mjs project-list` / `project-create` / `project-import` / `project-step`
* 开工前检查（模式 + 审级 + 手册 + 写锁 + 文档同步 + 风险提示 + 影响范围）：`node status-bridge/scripts/pipeline.mjs tier-check <files...> --spec="..."`（加 `--plain` 只看人话提醒）
* 锁定 / 核验步骤地图：`node status-bridge/scripts/pipeline.mjs step-map-lock <项目名> <STEPS.md>` / `step-map-check <项目名> <步号>`
* 申诉查看、裁决与续跑：`node status-bridge/scripts/pipeline.mjs appeal-list` / `appeal-rule` / `appeal-resume`
* 日常直通发布队列与回执：`node status-bridge/scripts/pipeline.mjs publish-list` / `publish-status` / `publish-ack`
* 逐条暂缓待办分支：`node status-bridge/scripts/pipeline.mjs deferred-list` / `deferred-resolve`
* 顺手写手账（CLI / 网页回话原话转发）：`node status-bridge/scripts/journal-note.mjs --as <member> --body "…"` 或 `--as <member> --from-reply`
* 流程引擎与端到端检查：`node --test status-bridge/test/*.test.mjs && node scripts/check-pipeline-runner.mjs && node scripts/check-pipeline-e2e.mjs`
* CI：示例在 `docs/ci-checks.yml.example`，只跑不依赖 bun/平台 SDK 的 node 检查集（与 `check:core:node` 同集）；当前推送凭据无 workflow 权限推不了 `.github/workflows/`（2026-12-21 实测被拒），Jade 开通后移过去即启用。类型/场景检查在本机与发布流程跑，CI 不冒充覆盖。
* pre-commit：`.githooks/pre-commit` 只查 staged 素材合规（确定问题才拦，疑似不拦截）；启用需在自己 checkout 里 `git config core.hooksPath .githooks`（本机平台 git 包装会剥掉该配置，2026-12-21 实测，故未在本机启用）。
* formatter：prettier 配置在 `.prettierrc.json`，只格式化改动文件（`bun run format:changed`），不全仓重排版；`client/src/house/` 紧凑手写风格在 `.prettierignore` 内。
