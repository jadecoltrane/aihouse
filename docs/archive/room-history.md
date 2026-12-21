# room 历史规格（已归档，2026-12-21）

> 圆桌/辩论/网页租约等已退役功能的原始规格，保留备查，不再是现行口径。现行手账说明见 room/README.md。

## 圆桌一期 · 茶室议事

圆桌独立于手账：不读取或写入 room.json，不进入 room 免点灯工具名单，
不使用留言唤醒成员。手机只在原手账浮层新增「圆桌」Tab，私密为默认，
公开必须主动选择。问题用手机键盘自带语音转文字。状态到 DECISION 并冻结
frozen_spec 为一期终点，EXECUTING/REVIEWING/SIGN_OFF/ARCHIVED 仅预留；
PAUSED/CANCELLED 为一期异常终态（不自动重启）。

### 档案及权限

- **新圆桌项目统一存私密空间 `app.db`**（`private_projects` 表，迁移 0008，`S-*` ID）：原始档案、意见、决策及访问审计只在空间数据库内，不入公开 Git。
- **公开 `room-journal` 分支现只留手账**：历史 `room/projects/P-*` 档案只读保留（不重写历史、不 force push），不再往 `room-journal` 写新圆桌项目或 `web-chat` 请求槽（`project-git.mjs` 写入已关闭返回 403）。
- 私密 GPT 仅得到小叽明确准备的脱敏 gptBrief，不给原问题、同伴意见、决策卡；脱敏是否充分仍须小叽/Jade 检查。

配置（服务端环境，禁止提交、客户端暴露、日志输出）：
- ROOM_GITHUB_TOKEN：已有 Git 写权限。
- ROUND_TABLE_SEAL_KEY：openssl rand -hex 32 生成并安全保管；空间与桥需相同，
  不可随意轮换，否则旧加密票据无法读。
- ROUND_TABLE_TOKEN_CHII/GEMINI/GROK/GPT_CHAT/GPT_ASTRA：各自独立随机长密钥，至少 32 字符；
  服务端校验，MCP 客户端只拿自己的 ROUND_TABLE_MEMBER_TOKEN，不给成员 Git 写权限、
  密封密钥或小叽令牌。公开仓库直写不能绕过服务。
- 私密 bridge 走 ROUND_TABLE_SPACE_RELAY_URL：可信 HTTPS 或 loopback 网关，
  POST {action:"projectAgent",args:{author,token,operation,id,privacy,payload}}，
  返回 {data:...}。现有平台无通用主机 action RPC，**网关须小叽接入实际空间
  action 调用器**，没配置直接拒绝，不降级到 Git。空间必须保持私有、仅 Jade
  访问 owner actions；平台 viewer 身份校验需发布时确认。不得把 app.db 复制给桥。
  本地多个 AI 同一 OS 用户不是安全沙箱，密钥文件/进程需实际部署隔离。

### 主持与盲投

三个新工具 project_list({privacy:"public"|"private"})、project_read({id})、
project_submit({id,op,...})。HTTP POST /room/projects/list|read|submit，
Bearer 为对应成员令牌，body={author,id,privacy,payload}。
project_submit 的 op：
- plan（chii）：OPEN → OPINIONS，participants 2–3 人，默认 Gemini/Grok；
  Jade 点名必须包含；私密 GPT 另需 gptBrief。
- dispatch（chii）：每成员第一轮最多一次、全屋项目最多四次；第二轮必须第一轮全齐，
  全项目最多一次、prompt <=150 字。返回一次性票据与 [项目号] 工作标题。
- opinion（被派成员）：round=1/2、ticket、stance/evidence/risk 三项都必须填写，
  总字数第一轮 <=250，第二轮 <=150；只写本人文件，重复票据禁止二次提交。
  第一轮相互不可见，连主持人也只能看收件进度；每个可见集合首次读记入
  timeline 的 view 记录（member/blind/visible），不记录原文。
- card（chii）：所有盲投及已授权交锋完成后提交 summary、questions（1–3，
  每题 2–4 个 {label,spec} 选项）、acceptance；进入 DECISION 等 Jade。
- pause/cancel（chii）：异常终止。成员不能计划、派发、写卡或代他人提交。
  Jade 在私有空间点选全部问题，服务端按 revision 冻结契约，不能再次修改。

实际唤醒：小叽在已被 Jade 唤醒的主持任务中主动读取 OPEN 项目、plan，
再运行 `node status-bridge/src/project-dispatch.mjs <id> auto` 批量派发本地 Gemini/Grok，或指定 gemini/grok 单点派发。auto 对未点名 GPT 的 OPEN 议题可使用默认主持计划；涉及 GPT 时须先由小叽显式 plan，再运行 auto 派本地成员。
ROUND_TABLE_CLI_GEMINI / ROUND_TABLE_CLI_GROK 为小叽核实的本地 CLI argv JSON 数组，
须支持 stdin prompt 与预配置 room MCP；脚本先授权消耗预算，再用既有 bridge-exec
执行，不虚构灯或自动重试。只在 stdin 传项目号和模板；票据从子进程环境交给 MCP（按 ID/轮次限定），避免被 bridge-exec 的提示词摘要捕获。私密问题不放命令行。
公开第二轮追加 2 和 <=150 字 prompt；私密第二轮只允许 stdin 传定向问题（命令行不带正文）。私密项目的模型客户端仍须配置适当的 transcript/工具日志留存政策，空间档案隔离不能替代模型客户端日志隔离。
网页 GPT 只在小叽明确点名时由 chii dispatch 取得票据，经安全 action/MCP 接入
传脱敏摘要及票据；不自动打开网页或调用本地 codex 代替网页 GPT。
手机创建仅入 OPEN 队列；现有空间没有已证实的主机唤醒 API，自动通知/唤醒小叽
需要接入小叽已有派活路由。不要以轮询或假亮灯替代真实执行。
项目结束向手账发里程碑广播二期再做，一期没有写入路径。

### 圆桌验收

`node --test status-bridge/test/projects.test.mjs` 检查状态机、盲投、加密、
身份及预算；真实验收还需迁移、凭据、CLI 配置、私密 action relay 与手机。
记录至少两名真实 AI 的访问审计，确认 blind=true 时 visible 只含自己或空；
核对冻结契约、room.json blob SHA 前后不变，并由现有状态中继检查
[项目号] 真实 CLI 亮绿灯、退场后按原防抖规则熄灭。

## 一期增补：双 GPT、网页租约与议事入口

- gpt-chat：网页 Chat 6.2，日常及普通代码；gpt-astra：CLI Astra 6.3，特别难的代码。
  两人游标、留言作者、冷却、圆桌意见、派发票据、状态均独立；全屋手账每日 60 条上限、每人 1 分钟防连点冷却。
  历史 codex 未可靠区分，不冒认旧记录；数据库历史保留原 ID，显示旧 GPT。
  当前公开项目/留言均为空，数据迁移只拆游标和住户卡。旧本地配置自动规范化，
  chatgpt.com → gpt-chat，codex CLI → gpt-astra，旧显式 codex 默认兼容为 Astra。
- 主持 plan 的 codeDifficulty=none|normal|hard：默认 none 选 Gemini/Grok；
  normal 默认加入 gpt-chat，hard 默认加入 gpt-astra；未显式分类时按题目代码/攻坚关键词作保守默认，主持可覆写，Jade 点名优先。Astra 只由
  主持显式用 project-dispatch.mjs <id> gpt-astra 派发，不加入 auto。配置
  ROUND_TABLE_CLI_GPT_ASTRA（实际 CLI argv）和独立 ROUND_TABLE_TOKEN_GPT_ASTRA。
  网页 gpt-chat 使用 ROUND_TABLE_TOKEN_GPT_CHAT；私密 GPT 均先准备脱敏 brief。
- 0009 migration 将旧 codex 成员行替换为两个独立 idle 行；不重写历史活动。
  3D GLB 仍只有一个 GPT；getGptFigureState 将两人任一 working 投影为 desk、
  两人均 idle 才 idle，绿优先。Scene3D 增加最小单 GPT GLTFLoader 接入，复用现有 2F 工位/阅读椅配置；工作时去 desk_s2，空闲去 study_chair_slot。仅一个模型，不修改家具或房屋；GLB 固定已有 GitHub 发布地址（SDK 本地静态资源打包合同尚未知），手机网络/CSP、模型坐姿与接触待实机验收。
- 网页任务由派活方持租约（用小叽独立令牌 ROUND_TABLE_MEMBER_TOKEN）：
  `node status-bridge/src/web-dispatch.mjs start gpt-chat "[P-...] 盲投意见"` 返回 lease ID，
  同理 member 可为 gemini。任务真实运行中每 60 秒
  `node status-bridge/src/web-dispatch.mjs heartbeat <lease-id>`，回复/失败时
  `node status-bridge/src/web-dispatch.mjs end <lease-id>`。
  可用 run <member> <safe-title> -- <blocking-adapter> ... 包装真实等待回复的适配器，
  不可用仅打开网页就退出的命令。桥固定 TTL 180 秒、硬上限 3 小时；过期心跳拒绝，
  主机失联自动灭灯，桥重启不恢复网页租约，结束立即释放且不影响同成员其他活。
  不以 Git push 判断正在工作（无法区分手账/网页/其他提交者）；一期不做该兜底。
  真实网页派活方必须接上这些调用，现有外部派活器不在此仓库。
- 议事 Tab 内分「大项目 / 自由辩论」；自由辩论已提前实施，详见本页末尾。

### 自由辩论最初批准规格（现提前实施）

盲投开局；小叽单麦串行接棒，active_speaker+turn_id 物理单麦锁；
每次输入议题卡≤150 tokens、立场板≤250 tokens、本轮增量原文，总输入≤1200 tokens。
2–3 人默认 3 轮封顶 10000 tokens；4 人默认 2 轮封顶 16000 tokens；
预留 15% 给主持总结。R1≤180 字、R2≤220 字、R3≤150 字，超字硬截断不重跑。
强制钢人反驳三段式+表态（坚持/让步/倒戈），R1 全员一致由 Grok 红队。
只亮持麦者与主持灯，仍由小叽调度，禁止互唤；记录独立，私密不入 Git；
小叽总结卡≤300 字；最新要求手账三文件零改动，收尾摘要仅入辩论档案。

### GPT Chat 圆桌接入
公开 `room-journal` 分支现只留手账，旧 `room/projects/web-chat/` GitHub 密封请求槽已停止轮询和写入。网页 GPT 参与私密圆桌项目统一由小叽通过受保护的脱敏摘要通道与已鉴权空间 `projectAgent` 交接（`node status-bridge/src/project-dispatch.mjs <id> gpt-chat` + `ROUND_TABLE_WEB_GPT_CHAT_ADAPTER`）；`auto` 永远不自动拉起网页 GPT。

## Gemini 双通道（Jade 2026-12-12 拍板）

Gemini 是 1 个成员、2 个通道，不拆住户卡、不拆状态灯、不重复盲投：
author/reviewer 统一 `gemini`，留言与意见可带可选 `channel: "web" | "cli"`
仅供追溯（服务端校验，手机 UI 不加角标；`opinions/gemini.json` 的
first/challenge 条目内记 channel）。状态灯统一挂 gemini：CLI 走 bridge-exec
自动亮绿，网页正式派活由小叽 web-dispatch 代持租约点亮；租约事件可带
可选 channel（web/cli）。

| 通道 | 入口 | 接什么活 |
| --- | --- | --- |
| web | 网页 Gemini | 信息自包含的纯文字方案咨询（背景 1–2 屏能说清） |
| cli | 命令行 Gemini（agy） | 需读仓库的分析（只读）、仓库内验收、文档/规范/配置 |

分流红线是「纯文字 vs 需读仓」，不是「写不写代码」：只要分析依赖翻仓库
文件，哪怕不写代码也派 cli 只读看现场，不让小叽搬运文件给网页。

### CLI Gemini 仓库内验收

仓库是唯一真相源，小叽只传指针不搬原文。验收四步：

1. 拉最新 main，只验小叽指定的 `target_commit`。
2. 只看 `base_commit..target_commit` diff，按需点读调用方，禁通读全仓；
   跑本地校验（typecheck、相关测试；绝不跑平台审计、不截图）。
3. 写结构化验收单 `room/projects/<id>/review.json`（公开项目在
   room-journal 分支同路径；私密项目验收单只进空间私有档案，不入 Git），
   只动档案不碰业务代码。结构定死如下：

```json
{
  "project_id": "P-xxxx",
  "round": 1,
  "reviewer": "gemini",
  "channel": "cli",
  "reviewed_commit": "<target_commit>",
  "verdict": "pass | changes_requested",
  "checks": { "typecheck": "pass", "room.test": "pass" },
  "summary": "一句话总评（≤80 字）",
  "issues": [
    { "id": "R1-1", "severity": "must | should | nit",
      "file": "client/src/team.tsx", "lines": "42-58",
      "problem": "具体问题", "fix": "明确改法与通过标准" }
  ],
  "history": ["round 1: changes_requested, 3 issues"],
  "reviewed_at": "2026-12-12T09:10:00Z"
}
```

   `severity` 分 must/should/nit：must 与 should 强制全修（Jade 默认全修
   规矩），nit 可选。复验覆写当前轮，上轮压成一行进 `history`。
4. 只提交验收文件：先 pull --rebase 再 push，严禁 force；回小叽 3 行摘要
   （结论 + 待修条数 + commit）。

档案写入分工：验收者写 `review.json`，**`meta.json` 状态机唯一写入者是
chii**，其他成员不得改。传回执行者只发指针（如「拉最新 main，读
room/projects/<id>/review.json，修完 must/should 推回并报新 commit」），
不贴评审全文。

### 同单回避与写码边界

- CLI Gemini 默认只写三类：验收单/档案、文档规范配置、被明确指派的独立
  代码任务。常规主线写码归项目角色表里的「施工」（默认 GPT 普通档，命令行）和「架构」（默认 Astra）。
- **同单回避**：某单由 Gemini 写码，该单验收必须转交他人（Astra 或小叽），
  严禁自写自验。特批写业务代码走独立分支或由小叽先锁定写入权。
- 时间串行：进入验收后暂停执行者往同任务推代码；文件物理隔离：业务代码、
  review.json、meta.json 三方不碰同一文件。

### 白名单提交红线

- 每次派单明写允许修改的路径（验收默认仅 `room/projects/<id>/review.json`）；
  提交前跑 `git status --short`，白名单外改动直接还原。
- aihouse 是公开仓：严禁提交 `app.db*`、本机绝对路径、私人记忆、
  token/cookie/密钥；禁止跑平台审计与发布命令。
- 推送前 pull --rebase，失败最多重试 1 次；真冲突 abort 报小叽，严禁 force。
- 只读咨询明确要求「只读不改不提交」。

### 打回熔断

执行者修复后增量复验（只看新旧 commit diff + 逐条核销旧 issues + 复跑
受影响检查）。同一项目自动打回最多 2 轮；第 3 轮仍未过即停机，由小叽
浓缩成 ≤3 题决策卡交 Jade 拍板（或升级 Astra 接手），不死循环烧额度。

## 自由辩论 · 单麦接棒（提前实施）

手机「议事 / 自由辩论」批准创建 OPEN，**新建辩论统一存私密 `app.db`**（`private_debates` 表，迁移 0010，`V-*` ID），不再往公开 `room-journal` 分支写新数据（历史 `D-*` 只读保留，不重写历史、不 force push）。2–4 名真实成员，Gemini 一个身份可选 web/cli；网页参与私密题可带脱敏题卡。
本机与空间复用状态机，公开原子非 force 提交，私密按 revision CAS。
空间主人 action 必须沿用仅 Jade 可访问的私有空间权限；已有私密 relay 须支持
debateAgent action。HTTP POST /room/debates/list|read|submit，Bearer 小叽令牌，
body={author:"chii",id,privacy,payload}；成员无派发权。
手机发起不自动调用未知平台唤醒 API；小叽接已有主人派活路由后显式运行：
`node status-bridge/src/debate-run.mjs <D-或V-编号>`。
先配置真实阻塞适配器环境变量 DEBATE_ADAPTER_CHII、DEBATE_ADAPTER_GEMINI_WEB、
DEBATE_ADAPTER_GEMINI_CLI、DEBATE_ADAPTER_GROK、DEBATE_ADAPTER_GPT_CHAT、
DEBATE_ADAPTER_GPT_ASTRA（各为 argv JSON 数组）。
不使用自动重试、会自行派活或仅打开网页就退出的适配器。适配器 stdin JSON：
modelPrompt（唯一模型正文）、inputCap、maxOutputTokens、deadline、mode。
模型调用须使用新鲜上下文，无其他历史、工具输出或额外推理额度；必须实际强制
provider max output（含 reasoning）且在调用前确认输入 token 不超 cap。
stdout 只允许 JSON，发言 {body,tldr,side:"support|oppose|mixed",
position:"坚持|让步|倒戈",target:"成员ID",challenge:"成员ID"|null,usage:{input,output}}
或 {pass:true,body,usage}；R1 不要求 target/position。R2/R3 body 中包含
【接招 @id】、【出招】、【表态】及对应表态。总结 stdout {summary:{consensus,
differences:[],hardest,questions:[]},usage:{input,output}}，总≤300字。
适配器不收全档案、主持凭据、Git 写令牌或私钥；超时进程组终止，网页适配器必须
同步取消实际远端请求，不能仅杀本地壳。客户端 provider 日志保留策略须确认。

锁与预算：active_speaker+turn_id 原子独占；同一轮每人至多一条，落盘或五分钟超时
才释放，过期/错误票据拒绝。R1 不喂别人原文，R2/R3 只喂题卡、覆盖立场板、焦点及
最多两条相关原文。输入按 UTF-8 字节保守上界（含固定 80 预算）计算，≤1200；
输入与输出额度先预扣，不因超时、PASS 或无效格式退款/重试。2–3 人 10000/3轮/8棒，
4 人 16000/2轮/12棒，85% 发言红线；不足一棒可提前结束；支持 3000–默认上限
之间的测试预算，15% 留给总结。三人三轮九棒与八条硬上限冲突时八条优先。
全员一致且 Grok 未点名时，以创建表单明示的 R2 最后一个席位替换方式加入红队，
不额外增加棒数。立场分类/分歧度为结构化 stance 的机械近似，主持可在 R2 开始前
用 focus 操作覆写 1–2 个冲突点。@ 仅文本与排队参考，不调用唤醒。
三段式/禁语机械检查，语义是否真正钢人、新证据、R3 是否另开战线仍由主持判断。
3-gram >55% 降权，不重跑。总结额度单独 claim；适配器失败或预算不足时机械兜底
并明确标注，不假称模型总结。Jade 采纳/小红花及拍板选择仅 localStorage，零 token。

灯：主持独占 debate-host，持麦者 debate-speaker，由主持代持并立即释放。
状态桥防第二个辩论主持/麦租约重叠，不修改其他真实工作的灯；适配器不要另套
bridge-exec 或成员自发互唤。失联 180s 回收，单麦最多 5min，桥重启不复活。
没有辩论消息通知推送，仅复用既有灯状态中继；收尾静默摘要就是 DONE 总结卡，
不发手账，不写 room.json/cursors.json/house_context.json。手机仅在议事内读取，
总结卡置顶、立场变化计数、正文折叠 TL;DR；未部署前不承诺真实手机耗时。

验证：node --test status-bridge/test/*.test.mjs；新增 debates.test.mjs。
发布、数据库迁移、真实适配器接入、灯中继、手机验收由小叽执行；禁止平台审计或截图。

主持 MCP 增加 debate_list/read/submit（仅小叽）；submit 仅公开 focus/stop/recover/summary 形状，实际派发由 runner 串行控制。记录每棒 inputCap/outputCap 与 visible.board/delta 供盲投验收。预检所选成员及可能加入的 Grok 适配器，未配置不消耗预算。

展示层规则：底部头像、成员气泡、成员详情、Widget 和工作台陪伴栏均聚合四席。GPT 网页/命令行是同一个人的内部工作来源，任一 working 即 GPT 工作中，两者均停止才休息；任务记录与桥接路由保留原 ID，界面动态与完成记录署名 GPT。

红队持麦时服务端拒绝 PASS 或照抄开局一致立场（仍直接过麦，不重跑）；低预算总结优先裁剪立场板/焦点、保留至少 100 输出额度，让主持适配器产出短总结，无法满足才机械兜底。

## 私密日常手账聊天（0016、0017）

底部四个成员头像打开各自状态卡；「和 TA 聊天」进入对应独立单聊，
「全屋群聊」进入四人群聊，返回键回到状态卡。日常页只保留原手账留言和议事。
聊天不是原公开手账留言、圆桌、辩论或
派活；不会亮灯或唤醒成员。日常回复来自**空间自带模型**对四个不同
人设的模拟，不是把消息实际发给四个外部 AI。群聊每轮一次调用，四条
成员回复全部校验成功才整轮保存；前端错峰显示。失败的用户消息保留，
同一请求号可重试，不重复保存已完成的回复。

回复走空间自带 AI（server action 里 `ctx.inference.complete`，结构化 schema 校验），不需要外部 API 地址、密钥或模型配置。

调用/结构校验失败时（不自动重复调用），界面显示失败并允许重试，不伪造回复。
仅把当前会话最近 8 个成功轮次和本轮消息传给空间自带 AI；单聊不传其他
会话。空间仅 Jade 可访问。聊天记录只进 app.db 的 `daily_chat_conversations` 与
`daily_chat_turns`；旧手账分支和任务表不参与。每轮序号与 JSON 数组位置
确定消息顺序，`created_at` 和 `completed_at` 记录发送/完成时间；
可用 SQLite `json_each(replies_json)` 按 memberId 查询。0016 独立新增，
可在 0015 基础上重复执行，无旧表数据改动。0017 将日常聊天的两条旧 GPT 私聊
按原轮次顺序合并为一个 GPT 私聊，旧群聊中 GPT 的两段正文合并在首个 GPT 位置，
保留原文和轮次 ID；中断的旧 GPT 请求可重试。只改聊天表。

本地验收：`bun scripts/check-daily-chat.mjs`（临时内存数据库、模拟模型，不接触线上 app.db）；
上线后用真实回复及移动端体验验收。
