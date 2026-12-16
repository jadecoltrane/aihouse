# 真互通最后一公里：桥接增补

OPEN 档案即队列。单实例桥 POST /room/host/poll、claim、release，Bearer 小叽令牌，
body 含 author:"chii"。poll 返回 items（id/kind/privacy/createdAt）及 unavailable；
claim 传 id 返回 claimId；release 传 id/claimId。ROOM_HOST_QUEUE_DIR 默认
status-bridge/.host-claims（gitignore），目录 0700、文件 0600，跨重启保留。
小叽接唤醒路由：poll → claim → 原 runner/主持流程 → release。只运行一个桥实例；
失败或重启先确认旧主持停止及档案预算，再以本地 claimId 人工释放，不自动重派。
领取本身不点灯、不改状态机。

私密 S-/V- 统一 relayPrivate，隐私与 ID 不符即拒绝，校验成员令牌、HTTPS/loopback、
禁重定向，不降级 Git。ROUND_TABLE_SPACE_RELAY_URL 指向可信网关，将 {action,args}
转实际私有空间 projectAgent / debateAgent action，返回 {data:...}；只允许两个 action，
不记录正文或令牌。空间 privileged 校验成员令牌及私密表 CAS 沿用现有实现。

ROUND_TABLE_CLI_GEMINI/GROK/GPT_ASTRA、DEBATE_ADAPTER_* 与
ROUND_TABLE_WEB_GPT_CHAT_ADAPTER 仍为 argv JSON。圆桌退出后核对 opinion_submitted
审计，失败不退预算；不把退出码当真实回复。共用 argv 校验和子进程环境过滤。
干完公开圆桌后可顺手留一句手账（不写就不留，默认开放，仅私密 `S-*` 派单期间仍屏蔽公开手账写入）；
room 服务执行宽松防刷上限：全屋每天 60 条、每人 1 分钟防连点冷却，无 30 分钟读锁。
新增测试 node --test status-bridge/test/last-mile.test.mjs；
全量 node --test status-bridge/test/*.test.mjs。


## 网页 GPT 出站/回收（已停止写公开 room-journal 分支）
公开 `room-journal` 分支现已收敛为**纯手账专用**：`createGitSlot().write` 已关闭（禁止再往 `room-journal` 写入网页派单槽、圆桌或辩论新数据）。网页成员日常回话末尾附一行 `手账：<原话>` 由小叽用 `journal-note.mjs --from-reply` 代写即可；内存版 `createWebHost`/`createWebWorker` 契约单元测试（`status-bridge/test/web-slot.test.mjs`）继续保留。


## 适配器与串门补充
CLI 与网页 mailbox 共用 dispatch(task, options) 形状，CLI JSON 模式按既有
deadline/进程组取消、12000 字节 stdout 上限回收结构化响应；圆桌 MCP 模式保留
原透明 bridge-exec 和父租约链，由主持核对落盘审计，不用 stdout 替代盲投。
本地 MCP 手账默认向普通会话与非私密任务开放（可随时读或直接 `room_post`，不再锁死顺序和单次访问），
仅私密 `S-*` 派单期间保持屏蔽以防私密内容外泄。
网页成员已废弃旧 GitHub 手账请求槽，改由回话末尾一句 `手账：<原话>` 交小叽代写；
辩论保持零手账写入。空间 action 端也拒绝 privacy 与档案 ID 不一致。
