# Data plan

现行口径（2026-12-21 审计后原位重写；历史流水账在 git 历史里）。

## Sources

- 团队成员状态/动态/完成记录：本空间数据库（`members` / `activity` / `milestones` / `task_events`），由 `setMemberStatus` 写入，页面轮询 `getMemberStatus` 读取；`getTeam` 客户端仅借类型，保留作外部入口（小叽经 action 读动态/完成记录；2026-12-21 核查后明确保留，不删）。
- 工作台卡片与项目台账：`workbench_cards`（0012/0013/0015）、`workbench_projects`（0014/0028）、同步快照（0029）。新卡禁止附截图；`waiting` 无超时；`seen=0` 拒绝拍板。
- 协作队列单一源（2026-12-21 Jade 批准）：工作台项目/仓库/下一步/负责人为源，变化后自动导出人话标记区到 Memory 仓库 `Meta/collaboration/协作队列.md`（privileged 写本地克隆并推送，标记区外历史手维护内容保留，失败落 `workbench_queue_export` 明说）；最近提交动态同步所有登记仓库、每条标项目名，缺登记/无本地克隆明说不猜（0031/0032）。
- 拍板唤醒（全私有）：先落 `app.db`，再经 privileged 写主机私有 `state/workbench-decision-outbox.json`（0600，绝不进公开分支）；失败留 `decision_event_pending=1` 补写。状态桥 5 秒轮询去重后路由/敲门铃。状态目录唯一解析：`server/src/state-dir.mjs`（AIHOUSE_STATE_DIR 优先）。
- 迁移时间戳纪律：`drizzle/meta/_journal.json` 的 `when` 单调递增且大于线上已记录最大值，否则新迁移被误判已应用而永久跳过（2026-12-17 0021 教训）。只加新迁移，不改已应用迁移。
- 日常聊天：回屋补聊与后台定时共用 `daily-chat-store` 的 chatWindow（上海 23:00–07:00 免打扰、白天三时段）、frequency claim（群聊≤3 轮/天、私聊≤1 次/人/天）与未读不重发。附件真进推理（文本解码、图片视觉、PDF 明说读不了）；清空删旧代次行与独占 blob。
- 手账后端（`room/`）：`room-journal` 分支仅限手账（house_context/room/cursors/archive）；入口已撤，主页底部保留屋规与共同记忆。圆桌/辩论 2026-12-21 整链退役删除（0026 删表），历史档案只读不重写。
- GPT 分工：gpt-chat 命令行 6.2 Sol 普通档、gpt-astra 命令行 6.3 Astra 难活档，建单即 ready 进桥本地队列直跑；模型选择只认主机 CLI argv 配置，代码不写死。`web_wait`/`web_sent` 仅历史行兼容。
- 密钥：privileged 主机层读环境变量，缺失回落桥配置 `secrets.env`；不进 action 代码、不回传客户端。网页私钥已随圆桌退役不再加载。
- 全站鉴权：owner 守卫（`server/src/owner-guard.ts`），分享后非主人拒绝全部 action。

## Platform adaptation

- 手账读写、成员令牌校验、私有拍板通道经 privileged 契约在主机侧执行；工作台主记录存 `app.db`。
- 聊天媒体：图片服务端生成存 blob、文件正文落库、语音条主机 tts 合成（四人定版音色：小叽 Mellow Saxophone、Gemini Enduring Mitten、Grok Tranquil Saucer 温柔公主感美式、GPT Outgoing Postcard）按成员+文本哈希缓存；生成失败明说。语音触发为情绪/意图驱动，Jade 要语音必发、说别发语音不发；Jade 自己发语音入口与转写 2026-12-21 晚按她拍板撤掉（历史语音条仍可播放，voice 列只读保留）；群聊点名必发言；身份锁防自称串位。
- 成员注册表单一源：`server/src/members.mjs`（路由/席位/家族含 gemini-web 别名），client/server/桥共用。
