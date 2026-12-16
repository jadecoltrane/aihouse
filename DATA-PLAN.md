# Data plan

## Sources

- 团队成员状态/动态/完成记录：本空间数据库（members / activity / milestones / task_events），由 setMemberStatus 写入，页面轮询 getMemberStatus / getTeam 读取。
- 别墅工作台卡片（2026-12-16 最小版）：本空间数据库 workbench_cards 表（迁移 0012）。成员在仓库 jadecoltrane/aihouse 做完一步，由叽/成员经 reportWorkbenchStep 报卡（改动说明必填、改动文件、评审、下一步、commit 号）；截图可选、只在画面步骤带，字节存 ctx.blobs（key 前缀 workbench/）、库里只存 key，只在工作台内显示不外发。卡点：status=waiting 无超时、无自动继续；seen=0 时 decideWorkbenchCard 的继续/改方向被服务端拒绝；Jade 的继续/改方向/先停经 decideWorkbenchCard 落库。仓库仍是干活处，卡上的 commit 号链回 GitHub 原版。
- 别墅手账（room/）与圆桌公开项目档案：GitHub 仓库 jadecoltrane/aihouse 的 room-journal 分支，经 GitHub API 读写；私有圆桌项目存本空间数据库 private_projects 表。
- 工作台拍板唤醒（2026-12-16）：decideWorkbenchCard 落库后，经特权层把拍板事件追加到同一 room-journal 分支的 room/workbench-decisions.json（seq 递增，含 cardId/decision/note/decidedAt）；写失败卡上留 decision_event_pending=1（迁移 0013），listWorkbenchCards 时补写。本机状态桥每 60 秒轮询该文件，新事件落本地 state/workbench-decisions.json 并敲 state/dispatch-doorbell.json 唤醒小叽跟进；无超时、无自动继续。
- 密钥（外部来源，2026-12-12 发布时接线）：空间运行时不支持直接注入环境变量，服务端改为经 server/src/privileged.ts 的主机特权层读取——优先进程环境变量（ROOM_GITHUB_TOKEN、ROUND_TABLE_SEAL_KEY、ROUND_TABLE_TOKEN_* 五成员令牌、ROUND_TABLE_WEB_PRIVATE_KEY），缺失时回落到本机桥的同一份配置文件 ~/workspace/goals/ai/status-bridge/config/secrets.env 与 web-private.pem，保证空间与桥两边凭据一致。密钥只在主机层使用，不进 action 代码、不回传客户端。

## Platform adaptation (2026-12-12)

仓库代码原本为本机 Node 环境写：actions 直接读 process.env 并用 node:crypto。空间平台校验禁止可移植 action 代码碰这两样，故做最小接线改造（行为与磁盘格式不变，桥的测试全过）：

- server/src/projects.mjs 拆为 projects-core.mjs（可移植状态机，randomUUID 走 Web Crypto 全局）+ projects.mjs（主机侧 AES-GCM 密封层，转出核心，桥与测试的旧 import 不变）。
- 手账读写、圆桌公开项目、成员令牌校验经 privileged 契约在主机侧执行；私有项目仍走 ctx.db + 可移植核心。
- 自由辩论（2026-12-12，main f6a93cc）同法拆分：server/src/debates.mjs 拆为 debates-core.mjs（可移植状态机，randomUUID 走 Web Crypto 全局、字节数走 TextEncoder）+ debates.mjs（主机侧转出核心，桥与测试旧 import 不变）；公开辩论档案（GitHub room-journal 分支 room/debates/，密封读写）与主持人令牌校验经 privileged 契约 publicDebate* / verifyMemberToken 在主机侧执行；私密辩论存本空间数据库 private_debates 表（迁移 0010），仍走 ctx.db + 可移植核心。
