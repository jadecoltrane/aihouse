# Status Bridge — AI 小团队真实工作状态桥（Step 1 MVP）

把四个成员真实的工作（CLI、子线程、Cron、空间派活）自动变成空间里的“工作中／空闲”状态。
Jade 的问题：“你现在正在工作中，但我看不到你正在工作的状态。”

方案来源：`workspace/goals/ai/hidden_files/gemini-status-sync-20261209.md`（CLI Gemini，gemini-4-neon-xhigh）。
本目录只做 Step 1：主机端 Status Bridge＋CLI 透明包装。**不改空间前端一行代码**，不碰 Step 2（SSE）和 Step 3（活世界演出）。

## 架构

```text
[采集层：极薄、异步、200ms 超时不阻塞干活]
├── bridge-exec（包 agy / codex / grok / cron）──┐
├── POST /event（子线程钩子／父 agent 直接发）───┼──► POST http://127.0.0.1:18790/event
├── 空间派活回调（source: "space"）──────────────┤
└── 兜底进程扫描（reconciler，每 30s 扫 /proc）──┘
│
▼
[Status Bridge（Node.js，常驻，零外部依赖）]
├── router.js：成员路由 P0 显式 → P1 CLI／模型 → P2 角色／cron → P3 域名 → P4 默认 chii
├── aggregator.js：租约表（引用计数、父子委派、退出防抖 30s、turn 租约 3s 提升）
├── summarizer.js：120 字文案四级降级（L1 标题 → L2 提示词首句 → L3 工具模板 → L4 进程兜底），0 token
├── reconciler.js：5 秒 PID 探活、TTL 180s 过期回收、停滞 10m 告警／30m 强制回收、主会话 lease 自动续期（见下）
└── publisher.js：Diff 发布（变化或 60s 心跳）→ outbox
│
▼
[发布：outbox + 中继]
state/publish-queue.jsonl（逐行 JSON，seq 递增）→ 中继调 setmemberstatus
```

## 关键判定（按 Gemini 方案）

- **真实来源**：活动租约（Lease）为主信号＋进程／日志活跃度校验＋进程扫描兜底。不只看工具调用（大模型思考 60 秒没调用会误灭），不只看 CLI 进程（抓不到小叽自己读文件改文档）。
- **内部 4 态**：ACTIVE／WAITING_USER／STALLED／IDLE，再投影到 working／idle。等下游返回时发起者降为 DELEGATED，只亮实际干活的下游；等人类确认保持亮灯、文案加；无输出空挂超 10 分钟判 STALLED，文案加并写 `state/alerts.jsonl`，超 30 分钟强制回收。
- **归属铁律**：按“实际算力与职能执行者”归属，不按发起者。三段接力：小叽派活阶段亮 chii，执行阶段亮 gemini（小叽租约自动进 DELEGATED，没别的活就回 idle），验收阶段 gemini 灭、chii 重新亮。**Jade 2026-12-09 已定：Claude 跑 agy 归 gemini**（文案标注用 Claude 跑）。
- **120 字文案**：绝不调 LLM。L1 显式标题 → L2 提示词首句 → L3 工具语义模板 → L4 进程兜底；脱敏＋多任务标记（+N 项并行）＋≤120 字截断。
- **防僵尸三层联防**：5 秒 PID 探活、租约 TTL 180s＋60s 续期、服务端惰性过期（Step 2 做；Step 1 的 Bridge 侧 180s 无心跳即回收，最多 3 分钟自动灭灯）。
- **并发**：引用计数，仅当某成员名下活跃租约数为 0 才翻 idle；并行时主文案按 STALLED／WAITING_USER > space > subagent/cli > turn 选举，末尾拼（+N 项并行）。
- **防闪烁**：显式派活／CLI／子线程 0 秒亮灯；零碎只读工具（turn 租约）需持续 ≥3 秒或 10 秒内连续 ≥2 次实质操作才亮；退出防抖 30 秒（期间显示「刚完成：xxx」）。
- **蓝绿灯（2026-12-10 Jade 定的；判定 2026-12-10 晚改成“亲手出活”口径；2026-12-11 修了三个高危漏洞后窗口已拆）**：成员状态点分两种亮法。`activity=self`（绿灯）= 成员自己正在亲手出活；`activity=delegated`（蓝灯）= 自己没出活、只有派出去的子线程在跑（主会话在等）。两个都有时优先绿灯。判定在 `aggregator.memberState` 里做（通用逻辑，不只给 chii 写死）：“亲手出活”= 有 session 的租约看 session jsonl 在保活窗口内是否新鲜，无 session 的租约（CLI 进程）活着即本人在跑；jsonl 不新鲜但名下有活跃委派子租约 → 蓝灯；刚完成 30 秒防抖仍是绿灯。**窗口已拆（2026-12-11）**：无委派时保活窗口 240 秒（`main_agent_keepalive_window_seconds`，防慢思考误灭要长）；有活跃委派时绿转蓝静默阈值 75 秒（`delegated_silence_threshold_seconds`，要短才能快见蓝灯）。旧的 600 秒一参两用是蓝灯几乎见不到的根因。**蓝灯只算自己人（2026-12-11 漏洞 3）**：只有 chii 自己名下的匿名通用子线程（source=subagent、memberId=chii、带 parentId）才让 chii 亮蓝灯并计入「工作中 N」；派给 gemini／codex／grok 的 CLI 子租约（parent 指着 chii）算力归属对方，chii 不亮蓝灯、不计入。`activity` 跟着 `status` 一路写进 outbox → 中继 → `setmemberstatus` → 空间 `members.activity` 字段 → 前端按 `statusDotColor` 取色。idle 时 `activity` 为 null，亮灰灯。蓝灯的判定不只看父租约的 DELEGATED 态：子租约上记了 `parentMemberId`，父租约过期被回收后仍能凭它认出“这是某成员派出去的子线程”，蓝灯才不会因父租约先死而灭掉（这是 2026-12-10 晚查到的根因场景：chii 租约 21:43 过期、子线程还在跑）。注意：只看租约会让等待中的主会话永远绿灯——修法 A 会在有子线程时续租约，所以“租约在”≠“亲手在跑”，显示判定必须看 jsonl 新鲜度；租约续期本身靠修法 A＋B（委派感知续租＋死后自动重建）根治，已于 2026-12-10 落地、2026-12-11 修了三个漏洞（见下节）。

## 常驻方式（现状）

本机 `systemctl --user` 不可用（`Failed to connect to bus: No medium found`，与 agy remote-control 时一致），
也没有系统 crontab。因此用 `scripts/supervise.sh` 的 nohup 守护循环常驻（崩了 2 秒后自动重启）。

```bash
bash scripts/supervise.sh start # 启动（含守护循环）
bash scripts/supervise.sh status # 看是否在跑 + /health
bash scripts/supervise.sh stop # 停止
```

`systemd/status-bridge.service` 已备好（用户 bus 可用时再用）。

## 用法

```bash
# CLI 包装（推荐显式调用，不改全局 PATH、不影子真实二进制）
bin/bridge-exec --as gemini --title "评审 v0.3.5 方案" -- agy --dangerously-skip-permissions -p "提示词"
bin/bridge-exec --as codex --title "修 Step 1a 构建" -- codex exec -m gpt-6-luna --approve-for-me "提示词" # 提示词走 stdin 时自动分流前 2KB 做摘要
bin/bridge-exec --as grok --cron morning-sync --title "定时整理记忆库" -- <原命令>

# 环境变量亦可：AI_TEAM_MEMBER / AI_TASK_TITLE / AI_TASK_ROLE / AI_TASK_CRON / AI_PARENT_LEASE_ID
# 嵌套调用自动继承 AI_PARENT_LEASE_ID，形成父子委派链。

# 直接发事件（子线程钩子／父 agent 派活时）
curl -s -X POST http://127.0.0.1:18790/event -H 'content-type: application/json' \
-d '{"type":"lease.start","member":"gemini","title":"评审 v0.3.5","source":"subagent","pid":12345}'
curl -s -X POST http://127.0.0.1:18790/event -H 'content-type: application/json' \
-d '{"type":"lease.end","lease_id":"<id>"}'

# 排错
curl -s http://127.0.0.1:18790/health
curl -s http://127.0.0.1:18790/debug/leases
```

## 主会话（chii）lease 自动续期＋死后自动重建（2026-12-09 Jade 定的，A＋B 于 2026-12-10 落地）

问题：主会话一轮活儿经常 10–30 分钟，lease TTL 只有 180 秒，中间没续就过期翻 idle，
空间显示“工作中 0”，而实际上还在干活（2026-12-09 已过期两次；2026-12-10 21:43 复发，
根因见 `workspace/goals/ai/hidden_files/status-not-updating-20261210.txt`：
小叽是协调者，大量时间在等 Jade 回话、等子线程，等的时候 session jsonl 不写，
续期器把“jsonl 安静”误判为“活干完了”而停续；且过期后没有任何机制自动重建）。

做法（reconciler 内置，无独立 daemon、无新进程，0 token）：
- 主会话发 lease.start 时带上 `session_id`（exec 环境里有 `$JARVIS_SESSION_ID`），source 用 `main-agent`。
  Bridge 把 sessionId 存在租约上。
- **修法 A（主修）：续期改成委派感知。** 续期器每 60 秒看一次，满足任一即续租：
  ① 该 session 的 jsonl（`~/agents/agent-<session_id>/sessions/<session_id>.jsonl`）mtime 在
  保活窗口内（`main_agent_keepalive_window_seconds`，默认 240 秒）新鲜（原有条件，保留）；**或**
  ② 该成员名下有活跃的委派子租约（`parentId` 指向它、state ACTIVE/WAITING_USER，
  DELEGATED 态也算——按定义仍持有未结束的委派子租约；STALLED 的不算）。
  子线程活着 = 父级工作没做完，父租约就不该死。注意：父租约挂上子租约后会变
  DELEGATED 态，所以续租范围必须包含 DELEGATED，否则委派一开始父租约就再也续不上。
  续期走已有的 `aggregator.heartbeat`，状态／文案不变时 publisher 不写队列、不叫醒 Hook。
  **2026-12-11 坑二**：只因自己名下的匿名子线程续父租约，不为跨成员的 CLI 子租约
  （gemini／codex／grok 的 parent 指着 chii）续期——否则对方干活时 chii 的父租约
  还一直被续着，在保活窗口里拖着不灭。去掉后对方干活时 chii 干净变灰，等对方交活、
  chii 开始验收写入新日志时自动重新亮绿。
- **修法 B（关键）：lease 死后自动重建。** reconciler 每 15 秒再检查一次（只做 fs.stat，
  几乎零开销）：某已知主会话 session 的 jsonl 在保活窗口（240 秒）内新鲜（小叽刚恢复
  活动），且当前没有任何 live 的 chii 租约带这个 sessionId → 自动新建一条租约，source 记
  `auto-resume`，title 默认“正在执行任务”，TTL／心跳规则与正常 lease 相同；新建后修法 A
  继续接手续租。只认桥见过的 chii sessionId（live 租约每 tick 记＋快照恢复时认领，存在
  reconciler 的 `knownMainSessions` 里）：`~/agents/` 下有大量子线程的 session 目录，绝不能靠
  “扫目录找新鲜文件”认主会话，否则会把子线程的 session 也当成主会话。
  新 session 靠主会话开工发 lease.start（修法 C 约定）或快照恢复来认领；
  超过 24 小时没动静的 session 从认领表里清掉。
  **2026-12-11 漏洞 1（诈尸）＋坑一（尾巴写入）**：显式 lease.end 后不重建。水位
  （该 session jsonl 的 mtime＋size）在 30 秒防抖结束、真正翻 idle 的那一刻采样
  （自然吃掉工具返回值和收尾回复的尾巴写入），随快照持久化（桥重启不丢）；防抖
  窗口内（水位还没采）另记 `recentlyEndedSessions`，修法 B 先不建——否则尾巴写入
  会让它误判成新活动、1 分钟内诈尸亮绿。之后只有 jsonl 出现水位之后的新写入
  （mtime 和 size 都大于水位）才重建。
  **水位按 session 单独记**（`_scheduleEndWatermark`／`endWatermarkTimers`，不绑成员级
  pendingIdle）：同一成员有多个并发租约时，结束其中一条也要给该 session 记水位，
  不能等成员全部 idle——否则 chii 一直有别的活时，结束的 session 永远记不到水位，
  修法 B 还会诈尸。新租约来了（session 恢复活动）立刻取消该 session 的水位定时器。
  **lease.start 立刻认领 session**（`bridge.js`）：短命租约（1 秒内结束）等不到 5 秒
  tick 也能注册进 `knownMainSessions`，否则修法 B 永远认不到它。
- 兜底上限（2026-12-11 拆开）：jsonl 持续有写入 → 连续自动续满 180 分钟
  （`main_agent_max_renew_minutes`）就停续；只靠委派子租约、无写入续命 → 45 分钟
  （`main_agent_max_renew_delegated_minutes`）就停续。超长任务应由主会话发一条新的
  lease.start（新租约、cap 重算）。cap 到顶后修法 B 会在主会话恢复活动时接手。
- 续期 0 token：只走本机 HTTP（heartbeat）／文件状态，状态／文案不变时 publisher 不写队列、
  不叫醒 Hook（2026-12-09 实测：5 分钟长活续期全程队列 0 新增、Hook 全 silent）。
- 干完活主会话发 lease.end 就立刻翻休息（30 秒“刚完成”防抖后 idle），不用等 TTL。
  忘发 lease.end 时最晚约 7 分钟（240 秒窗口＋180 秒 TTL）后自动翻 idle。
- 不建议的修法（都已验证治标不治本）：只把活动窗口从 600 秒调大（等得再久还是复发）；
  只补一条 lease／只手动 drain 一次（2026-12-10 20:51 试过，43 分钟后复发）。

```bash
# 主会话开工（lease.start 里带 session_id，续期自动接上，不用手动续）
curl -s -X POST http://127.0.0.1:18790/event -H 'content-type: application/json' \
-d "{\"type\":\"lease.start\",\"member\":\"chii\",\"title\":\"<任务>\",\"source\":\"main-agent\",\"session_id\":\"$JARVIS_SESSION_ID\"}"
# 干完
curl -s -X POST http://127.0.0.1:18790/event -H 'content-type: application/json' \
-d '{"type":"lease.end","lease_id":"<id>"}'
```

配置在 `config/member-routing.json` defaults：
`main_agent_keepalive_window_seconds`（默认 240）、`delegated_silence_threshold_seconds`
（默认 75）、`main_agent_max_renew_minutes`（默认 180）、
`main_agent_max_renew_delegated_minutes`（默认 45）、
`delegated_child_max_age_minutes`（默认 30）、`copy_throttle_seconds`（默认 90）、
`main_agent_sessions_dir`（默认 `/home/hatch/agents`）。已删死配置
`just_finished_seconds`（全仓没人读，“刚完成”定时器读的是 `debounce_seconds=30`）和
`main_agent_activity_window_seconds`（600 秒一参两用已拆成上面两个）。

## 委派子线程 lease：让蓝灯亮起来（2026-12-11 Jade 定的）

问题：蓝灯从来没亮过（中继历史绿 62 次、蓝 0 次）。蓝灯的判定逻辑
（`aggregator.memberState`）是对的，输入是空的：派通用子线程时从来没人往桥里
发状态，只有 `bridge-exec` 给 agy／codex／grok 发 `lease.start`。

做法（发状态的是派活方，桥只负责接、续、算；`aggregator.js` 的蓝灯判定不动）：
- 派子线程时发一条委派 lease：`bin/delegated-lease start --parent <主 lease id> --title "任务标题"`，
  输出的 lease_id 记下；子线程完成／失败／关闭时 `bin/delegated-lease end --lease <id>`。
  member=chii、source=subagent、parent_lease_id=当前主 lease。主 lease id 是主会话开工
  发 `lease.start` 时桥返回的那个。
- 等价 curl（不用助手脚本时）：
  ```bash
  curl -s -X POST http://127.0.0.1:18790/event -H 'content-type: application/json' \
  -d '{"type":"lease.start","member":"chii","source":"subagent","parent_lease_id":"<主 lease id>","title":"<任务>"}'
  curl -s -X POST http://127.0.0.1:18790/event -H 'content-type: application/json' \
  -d '{"type":"lease.end","lease_id":"<id>"}'
  ```
- CLI 那路：`bridge-exec` 本来就支持 `--parent`／`AI_PARENT_LEASE_ID`，派 CLI 活时传主 lease id：
  `bin/bridge-exec --as gemini --parent <主 lease id> -- agy ...` 或
  `AI_PARENT_LEASE_ID=<主 lease id> bin/bridge-exec ...`；子进程会继承 `AI_PARENT_LEASE_ID`，
  嵌套调用自动成链。注意：此前没有任何调用方传过它，所以 CLI lease 一直是没爹的——从现在起派活时传。
- 续期：subagent 子租约没有 pid、没有心跳来源，`reconciler` 每 60 秒给 parent 活着的
  （state ACTIVE／WAITING_USER／DELEGATED）子租约续一次。**2026-12-11 漏洞 2
  （父子互续死循环）**：子租约从创建起最多续 30 分钟（`delegated_child_max_age_minutes`，
  硬上限，到顶即停、不再续，180 秒内自然过期）；续期只延长 `expiresAt`（`renewExpiry`），
  不刷新 `lastHeartbeatAt`，所以超 10 分钟无独立活性信号的子租约仍能正常进 STALLED，
  不会被 heartbeat 冲掉。父租约死后（或 cap 到顶停续后）子租约不再续，硬上限内一起灭，
  不会挂 2 小时。CLI 子租约不用这里续，`bridge-exec` 每 60 秒自己发 heartbeat。
- 蓝灯条件（判定已改）：主会话 jsonl 安静超 75 秒（有委派时阈值）＋名下有活跃委派
  子租约 → 蓝；主会话活跃 → 绿优先；都没了 → 灰。**只算自己人**：派给 gemini／codex／grok
  的 CLI 子租约不让 chii 亮蓝、不计入「工作中 N」；只有 chii 自己的匿名子线程才算。

## 虚拟机更换自动恢复（Fix D，2026-12-11）

问题：虚拟机换了，桥进程没了、PID 全变了，旧快照里的带 PID 租约会变成僵尸；
且桥没拉起时 `bridge-exec`／`delegated-lease` 会 ECONNREFUSED 失败。

做法（三层）：
- 桥启动时读 `/proc/sys/kernel/random/boot_id`，比对快照里的 `last_boot_id`：
  变了就清空快照里所有带 PID 的旧租约，只恢复 `knownMainSessions` 和结束水位。
  旧快照没 `last_boot_id` 的不清理（兼容）。
- `status-bridge-drain` Hook 每 30 秒先 curl `/health`（5 秒超时）：失败就用
  `flock -n /tmp/status-bridge.lock bash scripts/supervise.sh start` 异步拉起，
  睡 3 秒再查一次，还不行就静默（不报错、不叫醒）。
- `bridge-exec` 和 `delegated-lease` 遇 ECONNREFUSED 时顺手用同一 flock 锁异步拉起
  桥（一次调用最多一次，不阻塞）。flock 锁文件放 `/tmp/status-bridge.lock`，新 VM 会重置。

## 省 token 与性能（2026-12-11）

- **中继灯色优先＋队列折叠**：30 秒内同一成员多次变化只推最后一条；灯色未变、
  仅文案微调时 90 秒节流一次（`copy_throttle_seconds`，默认 90）。灯色变化立即推。
- **快照只在结构变化时写盘**：新建／结束租约、新增 `knownMainSessions` 时写；
  60 秒心跳只改内存时间戳，不再每 5 秒 tick 写 `state.json`。
- **`/proc` 扫描降频**：每 5 分钟一次（`scanEveryTicks` 6→60），`bridge-exec` 已覆盖主路径。
- **`publish-queue.jsonl` 轮转**：超 1000 行、或全部 ack 且超 50 行时，只留最近 50 行
  （seq 编号保留在 `relay-offset.json` 里）。小于 50KB 的文件不处理。
- **drain Hook 轻量探针**：先 `stat` 比对 outbox 字节数（或 curl 桥的 `GET /pending`
  看 `pendingCount`），确认真有新条目再拉起 Node 脚本；没变化时 0 token、不冷启动 Node。
- **真实 Token 埋点（待做）**：`status-bridge-drain` 里记一周真实用量日志
  （唤醒次数、每次 token），先确认到底是 10 万还是 100 万／天。Hook 侧只能数唤醒次数，
  每次 token 数要平台侧才量得到。

## 用法（省 token 偏方，2026-12-11）

- **省掉大部分手动 `lease.start`**：一个新会话开头注册过一次 `knownMainSessions`
  后，后续日常对话干活可以直接靠 auto-resume（巡检 15 秒，只做 fs.stat，
  几乎零开销）自动点亮绿灯；小叽只在派发匿名子线程时手动发 `delegated-lease`。
- **`lease.end` 搭车进最后一条命令**：收尾本来就要跑一条 shell 命令时，直接用 `&&`
  把 `lease.end` 拼在同一条命令尾部，省掉一整轮大模型往返。
- **日常短对话干脆不专门发 `end`**：保活窗口已压短到 240 秒，自然回灰就行。

## 发布通道：outbox + 中继（重要，如实说明）

**主机上没有可直接调用 `setmemberstatus` 的 API。** 查过：
`setmemberstatus` 只能由 Muse 的 `artifact.invoke_action` 工具，或空间内浏览器 SDK（需 viewer_assertion）调用；
`/opt/hatch/bin` 没有 action 调用 CLI；daemon 的 HTTP socket（`HATCH_API_SOCKET`）对 `/`、`/openapi.json`、`/docs` 均返回空；
空间 SDK 是浏览器端实现，主机服务拿不到 viewer_assertion。

因此 Step 1 的 publisher 是这样落地的（单写入口原则不变）：
- Bridge 侧：只有 `publisher.js` 决定“空间该显示什么”，意图写进耐久 outbox
`state/publish-queue.jsonl`（逐行 JSON：`{seq, ts, memberId, status, task, health, activity, activeTaskCount}`，
`activity` 是 `self`（自己在跑，绿灯）／`delegated`（只有子线程在跑，蓝灯）／`null`（idle）），
并提供 `GET /publish-queue?since=<seq>` 与 `POST /publish-queue/ack {seq}`。
- 中继侧：读 outbox，对每条调 `artifact.invoke_action`
（slug=`ai-xiao-tuan-dui`，action=`setmemberstatus`，args=`{memberId, status, task, activity}`），
再用 `node scripts/drain-queue.mjs --ack <seq>` 推进 offset。
中继可以是父 agent 的一次 drain，也可以是定时 drain 任务（见下）。
- `STATUS_BRIDGE_DIRECT_URL` 环境变量预留了未来直连接口（若平台开放主机可调的 action 端口，
publisher 会同时 POST 意图到该地址，聚合／路由／文案逻辑一行不用改）。

**待父 agent 定夺的收尾项**：常驻中继用哪种形态——
(a) 短间隔定时 drain 任务（每 1–2 分钟跑一次，队列空时零调用、只读文件），或
(b) 父 agent 主会话活跃时顺手 drain，或
(c) 等平台开放主机可调的 action 端口后改 direct。
在中继落地前，Bridge 照常计算与写 outbox，状态意图不丢，只是空间里的灯要靠中继去点。

## 验收（4 连测，2026-12-09 15:57–16:05 实测，全部通过）

1. **agy 评审 → Gemini 亮灯** ✅：`bridge-exec --title "评审测试：状态桥亮灯验证" -- agy -p "只回答一个字：好"`（未传 `--as`，P1 路由自动归 gemini），空间实测 Gemini 显示 working「评审测试：状态桥亮灯验证（+1 项并行）」；任务结束（exit 0，答“好”）后租约结束，Gemini 正确保持 working（另一真实 agy 任务仍在跑，引用计数 n=2→1），文案切回「正在执行 agy」。
2. **codex 任务 → Codex 亮灯** ✅：`bridge-exec --as codex --title "测试任务：写 20 行文件" -- codex exec -m gpt-6-luna`（stdin 提示词，git 目录内运行），空间实测 Codex 显示 working「测试任务：写 20 行文件」；文件实测 20 行、exit 0；做完后「刚完成」防抖 30 秒 → idle，已中继进空间并经 getteam 核实。
3. **并发引用计数** ✅：codex 双 sleep（20s／60s）并行，T+5s n=2 文案「（+1 项并行）」；A 结束后 n=1 仍 working（未提前灭）；B 结束后「刚完成」30 秒 → idle。
4. **kill -9 灭灯** ✅：直接 POST 创建 grok 租约（sleep 300，pid 16101），kill -9 后租约 **2.3 秒**消失（reconciler 5 秒 PID 探活），grok idle 已中继进空间。

实测中修掉的两个 bug：(a) 退出防抖顺序错——正常结束先发 idle 才挂“刚完成”，已改成先挂防抖再发布、崩溃类原因（pid-gone／ttl-expired／stall-force）直接灭灯；(b) 扫描租约不续租——长任务每 180s TTL 到期闪灭一次，已改成扫描时对已覆盖的扫描租约续租。另：codex exec 须在 git／受信目录内跑，家目录下会报 “Not inside a trusted directory”。

## 验收（2026-12-11 三漏洞修复，单元测试 26 项全过＋实测）

单元测试 `/tmp/bridge-unit-test.mjs`：26 项全过（漏洞 3 隔离 5 项、漏洞 4 拆窗口 3 项、
漏洞 2 硬上限 3 项、Fix D 换机 3 项、水位 3 项、坑一防抖窗口 4 项、坑一并发 5 项）。

1. **防诈尸** ✅：测试 session `test-zombie2`，lease.start → lease.end → 2 秒后写尾巴
   （模拟收尾回复“搞定了”），盯满 2 分钟每 15 秒查一次：全程 0 租约，30 秒变灰后不再
   复活；随后写新内容，20 秒内 auto-resume 正常重建（source=auto-resume）。实测中修掉
   两个实现问题：(a) 水位原绑成员级 pendingIdle，chii 有别的并发租约时结束一条记不到
   水位——已改成按 session 单独记（`_scheduleEndWatermark`）；(b) lease.start 后
   session 要等 5 秒 tick 才注册进 `knownMainSessions`，短命租约会丢认领——已改成
   lease.start 立刻认领。
2. **快蓝灯** ✅（实测）：委派子线程后主会话安静，chii 由绿转蓝（activity=delegated，
   任务“修状态桥三个漏洞”）；阈值 75 秒由单元测试覆盖（100 秒静默转蓝、30 秒静默仍绿）。
   子线程不发 end 时 30 分钟硬上限自动灭灯由单元测试覆盖（超 30 分钟不再续命、
   硬上限内正常续命、renewExpiry 不动 lastHeartbeatAt）。
3. **跨成员隔离** ✅：`bridge-exec --as gemini --parent <chii 主 lease>` 跑 sleep，
   gemini 亮绿灯（activity=self）；chii 同期亮绿灯（activity=self，因为主会话正在
   干活）——关键是 chii **不亮蓝灯**（activity 从不是 delegated），gemini 的孩子
   没算进 chii 的委派里；「工作中」计数为 2 是对的（chii 在修桥、gemini 在跑 sleep，
   各干各的）。chii 主会话安静时变灰（不亮蓝）由单元测试覆盖：只剩 gemini 孩子时
   chii 无委派、不亮蓝、gemini 自己亮绿。注：实测里让 chii 安静超 240 秒保活窗口
   的严格空闲检查没做——轮询和 Hook 唤醒会不断刷新主会话 jsonl，测不到干净的空闲态；
   空闲态的判定逻辑以单元测试为准。

## 文件清单

| 文件 | 作用 |
|---|---|
| `src/server.js` | HTTP 服务（POST /event、GET /health、GET /debug/leases、GET /publish-queue、POST /publish-queue/ack、GET /pending 轻量探针），127.0.0.1:18790 |
| `src/bridge.js` | 组合层：事件入口 + 路由 + 聚合 + 发布接线 |
| `src/router.js` | 成员路由 P0–P4（Claude 经 agy 归 gemini） |
| `src/aggregator.js` | 租约表、引用计数、父子委派、退出防抖、turn 提升、4 态投影 |
| `src/summarizer.js` | 120 字文案四级降级＋脱敏＋截断（0 token） |
| `src/reconciler.js` | 5 秒 PID 探活、TTL 回收、停滞检测、兜底进程扫描、快照持久化、主会话委派感知续期＋死后自动重建（修法 A＋B） |
| `src/publisher.js` | Diff 发布 → outbox（+ direct 预留） |
| `config/member-routing.json` | 路由映射、TTL／防抖／停滞阈值、cron 映射 |
| `config/ignore-patterns.json` | 忽略名单（bridge 自身、`agy usage`、`ps`／`ls`／`git status` 等） |
| `bin/bridge-exec` | CLI 透明包装器（Node，stdin 分流、60s 心跳、trap 退出回调） |
| `bin/delegated-lease` | 派子线程时的委派租约助手（start 发 source=subagent 的租约、end 结束它，2026-12-11 蓝灯修法） |
| `wrappers/{agy,codex,grok}` | 可选 PATH 透明包装（默认不启用，需手动加 PATH） |
| `scripts/supervise.sh` | nohup 守护循环（start/stop/status/restart） |
| `scripts/drain-queue.mjs` | 中继助手：列出待发布意图／确认 offset |
| `systemd/status-bridge.service` | systemd user 单元（备用，本机暂不可用） |
| `state/` | 运行时状态：state.json 快照、publish-queue.jsonl、relay-offset.json、alerts.jsonl、bridge.log |

## 入库说明（2026-12-12）

状态桥是 AI House 的一部分，代码随本仓库一起维护；实际运行的仍是主机上的本地目录，本目录是源码的版本管理副本，改动后同步回运行目录重启生效。

- 怎么跑：`bash scripts/supervise.sh`（守护循环，start/stop/status/restart）；前台调试 `node src/server.js`，监听 `127.0.0.1:18790`，零外部依赖，Node ≥ 18。
- 配置：把 `config/member-routing.example.json`、`config/ignore-patterns.example.json` 复制为同目录下去掉 `.example` 的文件名后按需改（示例里的 `main_agent_sessions_dir` 是占位路径）；真实配置文件不进仓库。
- 和空间的关系：桥聚合四个成员的真实工作租约，算出 working/idle 后经发布队列中继到粉色别墅空间，驱动状态灯（绿=亲自干活、蓝=子线程在干活、灰=空闲）。聊天不算干活，只有工具活动才点灯（2026-12-12 修复）；虚拟机重启后旧租约全部失效，灯立刻灭。
- `state/` 是运行时状态（快照、发布队列、日志），不进仓库，见 `.gitignore`。

## 双 GPT 与网页派活租约

成员现为 chii/gemini/grok/gpt-chat/gpt-astra。旧配置由 normalizeRoutingConfig 兼容；codex CLI 映射 gpt-astra，chatgpt.com 映射 gpt-chat。旧显式 codex 若无网页 URL 按 CLI 兼容处理，历史记录不重新归因。

网页任务由主持人实际派活后持租约：`node src/web-dispatch.mjs start gpt-chat "任务标题"`，运行中每 60s heartbeat <id>，回复或失败 end <id>。Gemini 网页任务同理。需要小叽 ROUND_TABLE_MEMBER_TOKEN 与桥 ROUND_TABLE_TOKEN_CHII 一致。可 run 包装阻塞等待真实回复的适配器。网页租约不靠 PID、不自动续租、不恢复旧快照；TTL 180s、最长 3h，超时/结束立即释放。其他并发成员或租约不受影响。手账不亮灯；Git push 不作活动信号。部署与圆桌接入详见 ../room/README.md。

**2026-12-17 起 GPT 派活不再走网页端（Jade 定，网页与 CLI 额度共用）**：空间派活里 gpt-chat 与其他 CLI 成员一样建单即 ready、由本地队列执行器（`src/dispatch-local-queue.mjs`）直跑，不再 web_wait 人工转交；辩论里 gpt-chat 的 channel 也是 cli（`DEBATE_ADAPTER_GPT_CHAT`）。分工档位：gpt-chat = 普通任务档，gpt-astra = 难任务档。执行器模型选择只认主机配置的成员 CLI argv——`ROUND_TABLE_CLI_GPT_CHAT` 应配置为命令行 6.2 Sol 高档的 codex 调用、`ROUND_TABLE_CLI_GPT_ASTRA` 为命令行 6.3 Astra 中档，参数形式以主机现有 codex 配置为准，代码里不写死模型名与参数。本机配置已补齐：`ROUND_TABLE_CLI_GPT_CHAT` 与 `DEBATE_ADAPTER_GPT_CHAT` 已于 2026-12-17 夜配置并随状态桥重启生效（与 `ROUND_TABLE_CLI_GPT_ASTRA` 并存）；若执行器侧仍报成员未配置，按配置缺失如实失败，不会假装跑过。网页派活租约（web-dispatch）只剩 Gemini 网页任务与历史行兼容用途，新 GPT 任务不要再用它起租约。

**2026-12-21**：流程引擎（`pipeline-host.mjs`）同步把 gpt-chat 列为命令行成员，不再自动降级到 Astra；没配 `ROUND_TABLE_CLI_GPT_CHAT` 会如实报未配置。旧轮询执行器（`dispatch-worker.mjs`，`ROOM_DISPATCH_TASKS=1` 时启用）不再执行 GPT 两档、Gemini、Grok 的任务，这些只由本地队列执行，避免同一单跑两次。施工单带 `project` 且没写成员时，`pipeline register` 按 `state/workbench-project-roles.json` 补齐。

## 协作流程、手账与工作台拍板（单一事实源指针）

协作规矩、7 条核心宪法、双模式审级与卡片全人话要求统一收在 [../WORKFLOW.md](../WORKFLOW.md)，手账细节见 [../room/README.md](../room/README.md)；这里只保留桥端运行与命令行接线：

### 手账顺手写（已放宽）
- **CLI 成员**：干完活就能顺手写，不要求被派活唤醒，也不再锁 30 分钟读一次或先 `room_context` 再 `room_read`。走 `bridge-exec` 的实质活结束后会在 stderr 印提示：
  `node status-bridge/scripts/journal-note.mjs --as <member> --body "…"`（`--summary` 可省，自动取前 16 字；不想写跳过或加 `--skip`）。
- **网页成员（网页 GPT / 网页 Gemini / Grok 网页）**：不再走手动 UUID / GitHub 请求槽；在派活回话末尾附一行 `手账：<≤220 字原话>`（不写就略过或写 `SKIP`），小叽收结果后直接运行：
  `echo "$reply" | node status-bridge/scripts/journal-note.mjs --as <member> --from-reply`（原话代写，不改写、不代编）。
- **防刷极轻上限**（`server/src/room.mjs`）：全屋每天 60 条（UTC+8）、每人 1 分钟防连点冷却、正文 ≤220 字；不拿 git commit / 日志充数、不定时催写、不写私密信息。

### 工作台拍板唤醒（全私有本地通道，不进公开仓库）
- Jade 在空间工作台点继续 / 改方向 / 先停 / 留进作品集后，空间先落 `app.db`（主记录），再经 `server/src/privileged.ts` 写入主机本地私有通道 `state/workbench-decision-outbox.json`（`0600` 权限），**绝不写入公开 GitHub `room-journal` 分支**。写失败卡上留 `decision_event_pending=1`，下次列表读取补写。
- 桥每 5 秒轮询本地私有 outbox（`src/workbench-decisions.mjs`，无需 `ROOM_GITHUB_TOKEN`）：按 `seq` 与事件键去重后落本地 `state/workbench-decisions.json`，交 `createDecisionRouter` 启动已登记施工单或敲 `state/dispatch-doorbell.json` 唤醒小叽。桥重启不重复敲。
- 公开 `room-journal` 分支只留手账；圆桌、自由辩论与网页派单槽的公开分支写入已关闭（历史档案只读保留），新议题与辩论统一存空间 `app.db`。

### 3D 空间检查（别墅场景卡）

- 派活时可在本地卡的上下文填 `spatialZones: ["living_room"]`（名称见仓库根目录
  `.aihouse/zone-map.json`），或 `spatial: true` 检查全屋。未填时，已知区域可由标题、
  任务文字识别。开工前重新装配场景，传入目标区域的文件、实测占用和完整清单路径。
- 场景改动做完后先运行空间检查。即使没识别到标题里的区域，仍能从代码改动识别场景任务。
  空间检查失败则不进入评审；下一轮收到具体失败原因。已有 `verifyCmd` 仍保留，可继续跑额外检查。
- 从仓库运行桥可自动定位源代码。如果桥单独部署，设置 `AIHOUSE_REPO_ROOT` 为实际
  AI House checkout 的绝对路径，且 checkout 已安装客户端依赖；Bun 不在 PATH 时设
  `AIHOUSE_BUN` 为实际执行文件。配置后同步桥源码并按现有方式重启才会加载新逻辑。
- 画面变更给评审准备本机的俯视和平视图。卡上下文的 `spatialScreenshots` 只接受
  `.aihouse/runs/` 下的文件，字段是 `overhead`、`eyeLevel`、`beforeOverhead`、
  `beforeEyeLevel`。按根目录 `.aihouse/RUBRIC.json` 核对功能、材料和原有装饰。
  配置 screenshotCmd 后自动渲染；有 {angle} 时开工前及每轮分别生成 overhead/eyeLevel 画面，缺图不算已经看过，截图不放进工作台卡。

### 多 AI 实际开工（主机）
1. 将施工单 JSON 登记到完整卡号：`node status-bridge/scripts/pipeline.mjs register W-<完整卡号> /path/to/order.json`。
2. Jade 展开核对，再点继续或改方向。桥读取服务端明确的 seen 拍板事件；手动启动同样只读本机已同步的真实事件：`node status-bridge/scripts/pipeline.mjs start W-<完整卡号>`。不重放旧事件、不伪造已看、不重复认领。先停永远不运行。
3. 施工单示例见 `config/pipeline-order.example.json`。主机须配置对应 ROUND_TABLE_CLI_* 的干净 JSON 会话、仓库根目录 AIHOUSE_REPO_ROOT（默认当前源码根）、空间与桥共用的 AIHOUSE_STATE_DIR（默认现有桥 state 目录）。截图命令必须实际渲染指定视角，将 PNG 写到 {output}；画面任务未配截图或截图失败不算检查通过。
4. 开工先 git pull --ff-only，生成 .aihouse/runs/<runId>/RULES.md、construction.json、rubric.json；改方向由翻译成员把原话变成施工单与可检验审美项，追加到版本化 .aihouse/RUBRIC.json，交施工成员一并提交。每轮检查 HEAD 和祖先关系；仅完整通过空间检查和独立评审后普通 push，未通过或冲突则保留本机提交，不硬回退。
5. 截图只在本地忽略目录供独立评审读；报卡只走文字白名单。桥写稳定卡号和上下文到 state，再由工作台列表读取（界面每 20 秒刷新）导入 DB waiting/seen=0 卡；成功后移入 receipts，重复读不重复插卡。明确配置 next 才有可自动执行的下一张施工单，仍需 Jade 看卡并点继续。
6. 同一仓库只允许一轮开工；进程异常退出遗留 workbench-pipeline.lock 时由主机管理员确认原进程已退出、检查现场后人工处理锁，绝不自动重跑或回滚。已认领事件不重跑；没有上下文或没有下一单走原人工门铃。旧版无 seen 字段的历史事件不自动执行。
7. 本地验证：`node scripts/check-pipeline-runner.mjs`（假成员、假截屏，无需真实模型）。主机同步代码、重启桥、发布空间后再做真实端到端验收。


#### 自带的 3D 评审截图

画面施工单可留空 `screenshotCmd`，桥会用仓库内渲染命令取改前、改后俯视与平视图。
照明任务还取夜景；可显式传 `spatialLighting: true`。单一区域采用房间相机，多区域默认取
全屋视角；需要特殊角度仍可指定自定义命令，支持 `{output}`、`{angle}`、`{phase}`。
安装桥的可选依赖 `npm install --prefix status-bridge`，并用 `AIHOUSE_CHROMIUM` 指向可运行的
Chromium/Chrome 绝对路径。测试渲染只允许本机文件，不启动对外端口。缺必要视图时，不把该版当成
可通过的作品；截图只供内部评审，回执不带文件或链接。


#### 全屋验收入口

正式场景单改完会执行 `bun run check:villa-standards` 的同一组检查：结构、空间、画面、
移动端和工作台规则；预览仍是实际画面，不能以测试日志代替独立看图。可用
`bun scripts/check-villa-standards.mjs --list` 看每条覆盖，旧探针另走 `--profile diagnostics`。
绘制和面数的原预算仍有效；普通改动不得比已核对的现状更重，不会把已有超标当作达标。
详细见[别墅规范总览](../docs/plan/villa-standards.md)。

### 大文件与内部截图

工作台在自动检查前检查整段待推送历史，阻止本地截图、建模源文件和过大的素材进入 Git。
即使后一次提交把文件删了，也不上传仍带该文件的前一次提交。暂停后保留本机成果，不改写历史。
素材目录与 Drive 索引见[资产规范](../docs/plan/repository-assets.md)。

结果卡必须已导入且有明确处理记录，内部截图才进入本机留存检查。运行中的桥每天清理过期且可识别的截图，
默认至少留最近 10 次、不清理不足 14 天的记录。未处理、来源不明和已被 Git 跟踪的文件保留。
`node status-bridge/scripts/evidence-retention.mjs --dry-run` 只预览，不删除。
