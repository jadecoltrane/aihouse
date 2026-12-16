# Data plan

## Sources

- 团队成员状态/动态/完成记录：本空间数据库（`members` / `activity` / `milestones` / `task_events`），由 `setMemberStatus` 写入，页面轮询 `getMemberStatus` / `getTeam` 读取。
- 别墅工作台卡片与项目台账：本空间数据库 `workbench_cards`（迁移 0012/0013/0015）与 `workbench_projects`（迁移 0014）。新卡禁止附截图（内部检查截图只留本机 `.aihouse/runs/`）；`status=waiting` 无超时、无自动继续；`seen=0` 服务端拒绝拍板。
- 工作台拍板唤醒（全私有通道）：`decideWorkbenchCard` / `answerWorkbenchHarvest` 先落 `app.db` 主记录，再经 `server/src/privileged.ts` → `server/src/workbench-decision-store.mjs` 写入主机本地私有文件 `state/workbench-decision-outbox.json`（`0600` 权限，**绝不写入公开 GitHub `room-journal` 分支**）。写入失败卡上留 `decision_event_pending=1`，`listWorkbenchCards` 时自动补写。本机状态桥每 5 秒轮询该私有文件，落盘 `state/workbench-decisions.json` 去重后路由下游或敲 `state/dispatch-doorbell.json` 唤醒小叽。
- 别墅手账（`room/`）：GitHub 仓库 `jadecoltrane/aihouse` 的 `room-journal` 分支，经 GitHub API 读写；**该公开分支现仅限手账**（`house_context.json` / `room.json` / `cursors.json` / `archive/`），不再写入工作台拍板、圆桌、辩论或网页请求槽新数据（已有历史档案只读保留，不重写历史、不 force push）。
- 圆桌项目与自由辩论：新建项目与新建辩论统一存本空间数据库 `private_projects`（迁移 0008）与 `private_debates`（迁移 0010），走 `ctx.db` + 可移植核心状态机（`projects-core.mjs` / `debates-core.mjs`）。历史公开 `P-*` / `D-*` 档案经 `project-git.mjs` / `debate-git.mjs` 只读查看，写入已关闭。
- 密钥（外部来源）：空间运行时经 `server/src/privileged.ts` 的主机特权层读取——优先进程环境变量，缺失时回落本机桥配置 `~/workspace/goals/ai/status-bridge/config/secrets.env` 与 `web-private.pem`。密钥只在主机层使用，不进 action 代码、不回传客户端。

## Platform adaptation

- `server/src/projects.mjs` 拆为 `projects-core.mjs`（可移植状态机）+ `projects.mjs`（主机侧密封层）；`server/src/debates.mjs` 同法拆为 `debates-core.mjs` + `debates.mjs`。
- 手账读写、历史公开档案只读查询、成员令牌校验与私有本地拍板通道经 `privileged` 契约在主机侧执行；私有圆桌、私有辩论与工作台主记录存空间 `app.db`。
