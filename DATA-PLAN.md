# Data plan

## Sources

- 团队成员状态/动态/完成记录：本空间数据库（`members` / `activity` / `milestones` / `task_events`），由 `setMemberStatus` 写入，页面轮询 `getMemberStatus` / `getTeam` 读取。
- 别墅工作台卡片与项目台账：本空间数据库 `workbench_cards`（迁移 0012/0013/0015）与 `workbench_projects`（迁移 0014）。新卡禁止附截图（内部检查截图只留本机 `.aihouse/runs/`）；`status=waiting` 无超时、无自动继续；`seen=0` 服务端拒绝拍板。
- 工作台拍板唤醒（全私有通道）：`decideWorkbenchCard` / `answerWorkbenchHarvest` 先落 `app.db` 主记录，再经 `server/src/privileged.ts` → `server/src/workbench-decision-store.mjs` 写入主机本地私有文件 `state/workbench-decision-outbox.json`（`0600` 权限，**绝不写入公开 GitHub `room-journal` 分支**）。写入失败卡上留 `decision_event_pending=1`，`listWorkbenchCards` 时自动补写。本机状态桥每 5 秒轮询该私有文件，落盘 `state/workbench-decisions.json` 去重后路由下游或敲 `state/dispatch-doorbell.json` 唤醒小叽。
- 迁移时间戳纪律：`drizzle/meta/_journal.json` 的 `when` 必须单调递增且大于线上 `__drizzle_migrations` 已记录的最大 `created_at`，否则 drizzle 会把新迁移误判为已应用而永久跳过。2026-12-17 修复：0020 实际应用时记录的 `created_at` 为 1797512145567，但 journal 里 0020/0021 的 `when` 被改写成更小的 1797470004000/1797470005000，导致 0021 从未在生产库执行（群聊查询缺 `reply_times_json`/`ready_at`/`daily_chat_inputs` 报错）；已把 journal 中 0020 的 `when` 改回 1797512145567、0021 改为 1797512146000，0021 随发布正常应用，7 条既有聊天轮次全部保留。
- 日常聊天自主闲聊有双入口、单逻辑：回屋补聊（打开/切回别墅时 `catchUpDailyChat`）与后台真定时（空间 cron 每小时调 `scheduledDailyChat`）共用 `daily-chat-store` 的 `chatWindow`（上海时间 23:00–07:00 免打扰、白天三时段）、`daily_chat_frequency` claim（群聊每天≤3 轮、私聊每人每天≤1 次，两入口共用不翻倍）与未读不重发规则；仅落库 kind 不同——定时生成落 `scheduled_group/scheduled_direct`（迁移 0020，真实生成时间、不标补聊），回屋补的落 `catchup_*`（标「回屋时补聊」）。未读数由 `dailyChatUnread` 按 `unread_count` 累积，两入口一致。
- 别墅手账（`room/`）：GitHub 仓库 `jadecoltrane/aihouse` 的 `room-journal` 分支，经 GitHub API 读写；**该公开分支现仅限手账**（`house_context.json` / `room.json` / `cursors.json` / `archive/`），不再写入工作台拍板、圆桌、辩论或网页请求槽新数据（已有历史档案只读保留，不重写历史、不 force push）。
- Galgame 预留（改版第 5 步，2026-12-17）：`client/src/galgame.ts` 只留五个轻接口——UI 显示模式枚举（villa/theater）、手势与拾取分层（tap/double-floor/double-outside/hold＋现有楼层/房间/槽位锚点）、四住户稳定 ID（chii/gemini/grok/gpt，底层 gpt-chat/gpt-astra 双通道不合并）与可选扩展位、昼夜×天气只读环境信号、与工作台/聊天/公开分支隔离的剧情扩展域（StoryDomain 空域）。无玩法、无剧本、无新表、无 action、无入口；双击房子外边回日常已由 `villaInteraction.routeVillaTap` 的 double-outside 路正式落地，不属于预留。
- GPT 分工（2026-12-17 Jade 定）：gpt-chat 不再走网页端人工转交（网页与 CLI 额度共用），语义改为命令行 6.2 Sol 高档·普通任务档——`dispatch-tasks.ts` 里与 gemini/grok/gpt-astra 一样建单即 ready、门铃带任务 JSON 进桥本地队列由执行器直跑；gpt-astra 为命令行 6.3 Astra 中档·难任务档。辩论 channel 中 gpt-chat 改 cli（`debates-core.mjs`），私密辩论脱敏话题要求只剩 Gemini 选 web 时触发。执行器模型选择只认主机配置的成员 CLI argv（`ROUND_TABLE_CLI_GPT_CHAT` / `ROUND_TABLE_CLI_GPT_ASTRA` / `DEBATE_ADAPTER_GPT_CHAT`），代码不写死模型名与参数；本机目前尚未配置 GPT_CHAT 的两个键，补配前 gpt-chat 任务会在执行器侧如实失败。`web_wait`/`web_sent` 状态、host handoff/request_stop 操作与桥的网页租约代码只为历史行保留兼容，新任务不再进入；gpt-chat/gpt-astra 标识与历史记录不动，展示层仍是四席一个 GPT。
- 圆桌项目与自由辩论：新建项目与新建辩论统一存本空间数据库 `private_projects`（迁移 0008）与 `private_debates`（迁移 0010），走 `ctx.db` + 可移植核心状态机（`projects-core.mjs` / `debates-core.mjs`）。历史公开 `P-*` / `D-*` 档案经 `project-git.mjs` / `debate-git.mjs` 只读查看，写入已关闭。
- 密钥（外部来源）：空间运行时经 `server/src/privileged.ts` 的主机特权层读取——优先进程环境变量，缺失时回落本机桥配置 `~/workspace/goals/ai/status-bridge/config/secrets.env` 与 `web-private.pem`。密钥只在主机层使用，不进 action 代码、不回传客户端。

## Platform adaptation

- `server/src/projects.mjs` 拆为 `projects-core.mjs`（可移植状态机）+ `projects.mjs`（主机侧密封层）；`server/src/debates.mjs` 同法拆为 `debates-core.mjs` + `debates.mjs`。
- 手账读写、历史公开档案只读查询、成员令牌校验与私有本地拍板通道经 `privileged` 契约在主机侧执行；私有圆桌、私有辩论与工作台主记录存空间 `app.db`。
