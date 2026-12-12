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
公开圆桌 CLI 可选 ROOM_DISPATCH_JOURNAL_VISIT=1，成功投票后在同一会话内提示
一次 room MCP 串门，不另启模型、无私密内容、保持辩论零手账约定。
原 room 服务执行每天 10 条、3h 冷却。
新增测试 node --test status-bridge/test/last-mile.test.mjs；
全量 node --test status-bridge/test/*.test.mjs。
