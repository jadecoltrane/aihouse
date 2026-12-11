# AI 小团队 3D 空间 · 全面盘点与清污准备（pre-v2-clean）

日期：2026-12-06 19:48 CST。本轮只做备份 + 扫描，**未删除、移动或修改任何业务代码和文件**。等主人~确认清单后再清理。

## 1. 备份方式（无 Git）

- 本项目**不是 Git 仓库**（`git rev-parse` 报错，向上无 `.git`），无法建 `backup/pre-v2-clean` 分支/tag。
- 平台自带版本快照：`~/workspace/space-versions/ai-xiao-tuan-dui/`，当前 live = **v37**（另有 v28–v36 快照），这是现行回退方式。
- 本轮额外做了一份源码 tar 备份（在打包目录之外，手机不会下载）：
  `~/workspace/backups/ai-xiao-tuan-dui/backup-pre-v2-clean-20261206-1948.tar.gz`
  19MB，106 个条目，sha256 `e308329344bfa5a4122e1601530be97346527449c59b798bdad6dc880a21190f`。
  含 client/src、server/src、drizzle、space.json、package.json、DATA-PLAN.md、app.db；不含 node_modules、audits、.bun-cache、dist/.space-build 等生成物。
- 模型侧已有台账 `~/workspace/models/版本台账.md` 和隔离区 `~/workspace/models/archive/`（11 个旧 GLB 已在里面）。

## 2. 扫描方法与口径

- 资产引用：在 `client/src`、`server/src`、`client/index.html`、`client/build.mjs` 里按文件名 grep import；再与 `client/dist` 实际打包清单对账（dist 里有的才是手机会下载的）。
- 代码：grep 关键词 + 导出符号引用计数 + 逐段读 scene/App/pathfind/interactables/team。
- 体积为 MiB 近似（MB 标注）。`client/src/assets` 共 21.00MB / 51 个文件，其中被引用 13.99MB、未引用 7.01MB；`client/dist`（手机实际下载）15.00MB，未引用资产**没有被打包**。

## 3. 盘点表

| 文件路径 / 键名 | 所属分类 | 体积 | 判定无用的依据（确认无引用） | 建议动作 | 风险等级 |
| --- | --- | --- | --- | --- | --- |
| `client/src/assets/base-house.webp` | 1 废弃资产 | 0.53MB | 代码零引用；DATA-PLAN 记为已被真 3D 房间取代的旧底图方案；不在 dist | 移入隔离区 | 低 |
| `client/src/assets/{chii,gemini,grok,codex}-{prone,sit,sleep,walk}.png`（16 张）+ `{gemini,grok,codex}-back.png`（3 张） | 1 废弃资产 | 5.82MB | 代码零引用（team.tsx 只 import desk/stand/slack 三姿势）；不在 dist；旧贴片时代的睡/趴/走/背影姿势 | 移入隔离区 | 低 |
| `client/src/assets/room-{chii,gemini,grok,codex,kitchen,living,yard}.jpg`（7 张） | 1 废弃资产 | 0.66MB | 代码零引用；不在 dist；旧分房间卡片时代的房间图 | 移入隔离区 | 低 |
| `client/src/assets/media-generation-*.json`（7 个） | 1 废弃资产 | <0.01MB | 代码零引用；生图工具的元数据残留 | 移入隔离区 | 低 |
| `~/workspace/ai-xiao-tuan-dui/media-generation-base-house-*.webp`（9 张）+ 同名 json | 1 废弃资产 | 4.9MB | 在 artifact 之外、不打包；旧底图方案的历次生成稿，现行房间是代码搭建 | 移入隔离区 | 低 |
| `~/workspace/models/house-tripo.glb` | 1 废弃资产 | 140.2MB | 弃用的 Tripo 小屋原始文件；代码零引用、不打包；台账/DATA-PLAN 均记已弃用换回代码房间。注意它同时是「原始高模」性质，删了不可再生（重生成要花积分） | 保留（或移入隔离区，勿直接删） | 高 |
| `~/workspace/models/{chii,gemini,gpt,grok,grok-v1-axe,house}.glb`（6 个 three.ws Forge 生成） | 1 废弃资产 | 112.3MB | GLB 头 generator 为 three.ws Forge，是 Tripo Q 版之前的上一代模型；代码零引用、不打包；grok-v1-axe 还是已砍掉的斧头版 | 移入隔离区 | 中 |
| `~/workspace/models/archive/*.glb`（11 个：小叽 3 骨/v1/v2-fixed/v3/v3-fixed、Gemini v1/v2/v3、GPT v1/v2、Grok v2） | 1 废弃资产 | 29.2MB | 已在隔离区、不打包；台账逐个记了驳回/未验收/叫停原因 | 保留（已隔离，新版跑通后再议） | 低 |
| `~/workspace/models/mixamo/*-simplified.glb`（4 个）+ `chii-q-55k.glb` + `chii-q-mixamo.fbx` | 1 废弃资产 | 61.3MB | Mixamo 绑骨失败路线的中间产物；代码零引用、不打包；但 chii-q-simplified 是台账记的简化源，v2 若复用减面流程可能还要 | 移入隔离区 | 中 |
| `~/workspace/models/{chii,gemini,grok,gpt}-q.glb`（4 个 Tripo 原始高模） | 1 / 白名单 | 549.5MB | **原始高模**（台账登记），按红线只标注不建议删；不打包。注：命名不是 `*_raw.glb`，全仓无 `*_raw.glb`、无 `.blend`/`.blend1` | 保留 | 高 |
| `~/workspace/models/rigged/chii-basecolor.png` | 1 废弃资产 | 4.73MB | 小叽 v2 的 Base Color 导出图（给主人~微调嘴角腮红用）；不打包；新模型重做后对应关系失效 | 移入隔离区 | 中 |
| `~/workspace/models/rigged/previews/`（验收预览图）+ `models/previews/`（含 node_modules）+ `models/refs/`（参考图 48 张） | 1 废弃资产 | 35MB + 51MB + 10.9MB | 不打包；previews 是历次验收图，refs 是生成参考图，v2 上传新图时可能还要对照 | 保留 | 中 |
| `~/workspace/models/mixamo-tools/`（Blender 4.5.3 本体 + tar.xz + node_modules） | 1 废弃资产 | 1.94GB | 不打包；本地绑骨工具链，v2 本地绑骨还要用；其中 blender tar.xz 377MB 与已解压本体重复 | 保留（tar.xz 可移入隔离区） | 中 |
| `client/src/assets/{chii,gemini,grok,codex}.glb`（线上现用 4 模型） | 1 / 现用 | 9.63MB | **现用、被引用、在 dist**；小叽=8 骨 v2、Grok=8 骨 v1（与 rigged 源文件哈希一致），Gemini/Codex=静态。v2 新模型验收换入后才退役 | 保留（换入新版后移入隔离区） | 高 |
| `client/src/assets/{chii,gemini,grok,codex}.png`（desk 姿势）+ `*-slack.png`（4 张） | 1 / 现用 | 1.14MB + 1.58MB | 被引用、在 dist；现用途仅为 GLB 加载前/失败时的 2D 立牌顶替（scene.tsx:1934） | 保留（v2 若改占位方案可省 2.72MB 下载） | 中 |
| `client/src/assets/*-stand.png`（4 张）+ `chii-white-dress.jpg` | 1 / 现用 | 1.56MB + 0.09MB | 被引用、在 dist；stand 同时是面板/小部件圆形头像裁切源，白裙图是小叽头像 | 保留 | 中 |
| `client/dist/`、`client/dist-cvm/`、`.space-build/`、`.space-build-cvm/`、`server/dist/` | 1 生成物 | 各约 15MB | 构建产物，每次构建再生；不是源码，不要手删手改 | 保留（构建系统管理） | 中 |
| `audits/`（99 个审计目录） | 1 生成物 | 227MB | 平台审计截图/报告，不打包、不进手机 | 保留（平台管理，勿手删） | 中 |
| `node_modules/` + `.bun-cache/` | 1 生成物 | 135MB + 37MB | 依赖与缓存，不打包原样进手机（打包后 JS 约 1MB） | 保留 | 低 |
| `scene.tsx:309-317 FIGURE_SCALE`（chii 0.859 / gemini 0.97 / grok 0.978 / codex 0.929）+ 292-308 行脸宽实测注释 | 2 旧模型补丁 | — | 现用：按旧模型实测脸宽/本高写死的等比缩放（含整体缩小 13%）；新模型必须按新实测重定，不能沿用 | 重置（新模型实测后重填） | 高 |
| `scene.tsx:2776 group.rotation.y = yaw - π/2`（Tripo 模型正面朝 +X） | 2 旧模型补丁 | — | 现用朝向硬修正；新模型若按规范统一正面朝向，此 -90° 必须去掉或改值，留着会全体侧身 | 重置 | 高 |
| `scene.tsx:1551-1558 DESK_YAW / IDLE_YAW` | 2 旧模型补丁 | — | 现用：工位/待机朝向，本身是布局逻辑，但数值与上面的 +X 修正耦合 | 保留（与朝向规范一起复核） | 中 |
| `App.tsx:127 WAVE_MEMBERS = {chii, grok}` + 1206-1242 挥手后冒气泡时序 | 2 旧模型补丁 | — | 现用：只有小叽/Grok 有 Wave 动画的写死名单；新模型四人若都有动画，此名单应删 | 删代码（v2 时） | 中 |
| `scene.tsx:2095-2118` 按名找 `Idle/Walk/Sit/Wave` 动画 + `animName` 状态机 | 2 旧模型补丁 | — | 现用且是骨骼动画正道；无旧骨骼命名兼容代码（代码里没有 arm_l 等骨名引用，骨名只出现在 team.tsx 注释） | 保留 | 低 |
| `scene.tsx:2737-2743` 静态模型坐姿绕过（少抬 0.18、后仰 -0.23、压扁 0.08）+ 1992-1994 抱枕 + `interactables.ts sitY`（沙发 0.5 / 长椅 0.28） | 2 旧模型补丁 | — | 现用：为无 Sit 动画的 Gemini/Codex 及旧 Sit 臀高 0.31 校准的写死值；新模型 Sit 臀高变了要重校 | 重置 | 中 |
| `scene.tsx:2626-2628, 2745-2752` 果冻呼吸/弹跳/歪头（静态模型）与 rigged 分支 | 2 旧模型补丁 | — | 现用：静态模型靠程序化动作装活；四人都有骨骼动画后可整段删 | 删代码（v2 时） | 中 |
| `team.tsx:52-92 CLAY headScale/headShift/avatarScale` 等头像裁切参数 | 2 旧模型补丁 | — | 现用：按旧贴片图逐人调的头像放大/偏移；换头像图要重调 | 重置 | 低 |
| `scene.tsx:2054-2056` 包围盒归一化（脚底落地、水平居中）+ 2078-2092 材质修正（emissive 托暗部、normalScale 0.1、aoMap 0.35） | 2 旧模型补丁 | — | 现用：为旧减面模型法线噪点/脸发灰打的补丁；新模型贴图 1K 后需复核是否还需要 | 重置 | 中 |
| 脚底蓝色光圈 | 3 废弃 UI | — | **已不存在**：全仓无蓝色脚圈代码；现只有白色点击波纹 ring（scene.tsx:1905）和调试用黄色碰撞半径圈（1963） | 保留（无需清理） | 低 |
| 家具气泡图标 | 3 废弃 UI | — | **已不存在**：interactables.ts:25 注释明说已改为家具底部橙色描边框（scene.tsx:1880-1904） | 保留（无需清理） | 低 |
| `scene.tsx:1505 debugCollision = true` + 1687-1776 调试网格/路径线/`window.__pathGrid` + App `debugPaths` | 3 临时调试 | — | 现用且主人~要求默认开着验收穿模；验收通过后应默认关（保留开关） | 保留（验收后重置为 false） | 中 |
| `theme.css` 的 `.breathe`、`.walk-bob`、`.glow-pulse`、`.fireplace-flicker` 及对应 keyframes | 3 死代码 | — | 类名在 TSX 中零引用（breathe 只是 scene 里的变量名）；旧贴片时代 CSS 动画残留 | 删代码 | 低 |
| `pathfind.ts:67 obstaclesRegistered`（仅内部用）、`72 obstacleRects`（导出但零外部引用） | 3 死代码 | — | 导出符号引用计数为 0；obstacleRects 是调试预留 | 删代码（或保留调试口） | 低 |
| `spaceTarget.ts widgetId/widgetInstance` 导出 | 3 死代码 | — | 导出但零外部引用；是平台脚手架约定文件，动它收益为零 | 保留 | 低 |
| `package.json` 的 `recharts` 依赖 | 3 死代码 | — | 代码零引用；但属模板依赖、包管理不在本轮范围 | 保留（拿不准，见下） | 中 |
| 大段注释掉的旧代码 / 临时测试按钮 | 3 死代码 | — | 未发现：无注释掉的代码块；所有按钮都是正式功能（昼夜、横屏、复位、抽屉、名牌） | 保留（无需清理） | 低 |
| `console.*` 共 6 处（App 2 处寻路警告、pathfind 2 处、scene 碰撞注册 info + 点地板坐标 debug） | 3 死代码 | — | 不算过多；前 5 处是防穿模规范要求的警告/调试，`[floor]` 坐标打印是校准家具的调试口 | 保留 | 低 |
| 障碍物坐标 | 4 寻路逻辑 | — | **已不是手写估算**：scene.tsx:1466 `obstacleRectsFromRoom` 用 Box3 量真实包围盒自动生成，膨胀 FIGURE_RADIUS=0.62 / SEAT_PAD=0.3 | 保留 | 低 |
| 寻路失败兜底 | 4 寻路逻辑 | — | **无直线退化**：pathfind.ts 找不到路走到最近可达格 + warn，障碍未注册返回 []，App 两处调用失败即取消移动 | 保留 | 低 |
| `scene.tsx:60-181 MEMBER_ANCHORS / PUBLIC_SPOTS / HUBS / HUB_LINK / ROOM_DOORS / KITCHEN_EAST_LANE / MEETING_SEATS / YARD_PITS` | 4 寻路逻辑 | — | 现用手写锚点/门洞/中转坐标，属已确认布局逻辑（白名单）；新模型半径变了需复核间距，不是脏数据 | 保留 | 中 |
| `pathfind.ts FIGURE_RADIUS=0.62 / SEAT_PAD=0.3 / APPROACH_R=0.85 / 网格 0.1 / 边界 ±7.9,±5.65` | 4 寻路逻辑 | — | 按旧模型最宽 1.24 写死；新模型最宽变了要重测重填 | 重置 | 高 |
| `App.tsx moveTo`（自主演出）与 `walkPath`（点选指令）两套移动驱动 + scriptQueue 演出队列 + life/support/meeting 多套自主行为 | 4 重复实验 | — | 现用且互相打架的风险点（靠 userHold/commandSeq 仲裁）；不是死代码，v2 重构时值得合并成一条移动管线 | 重置（v2 架构时） | 中 |
| `interactables.ts` approach/action/hitbox/outline 坐标 | 4 寻路逻辑 | — | 现用、已抽成配置表（符合防坑规范）；数值与旧模型半径/坐姿耦合 | 保留（复核数值） | 中 |
| 后端 `members.status/task` + `setMemberStatus` | 4 状态逻辑 | — | 真实派活状态（白名单）；客户端无手动翻状态的 UI 入口，只由叽派活/收活时调用；无旧版残留字段（needs_confirm 已在 drizzle 0004 清掉） | 保留 | 低 |
| `members.animal` 枚举 `chick/gemini/grok/codex` | 4 状态逻辑 | — | 旧动物时代命名残留（叽=chick），但与 MODEL_SRC/FIGURE_SRC 键耦合，改名要连数据迁移 | 保留（拿不准，见下） | 中 |
| `localStorage` 键 `chii-bedtime-summary-YYYY-M-D`（App.tsx:1180） | 5 运行时缓存 | 每日 1 键 | 唯一 localStorage 使用：晚安小结每日一次标记；**旧日期键从不清理**，会逐日累积（无坐标/状态数据） | 重置（v2 加版本号时顺手清旧键） | 低 |
| sessionStorage / IndexedDB / Service Worker / CacheStorage | 5 运行时缓存 | — | 代码中**均不存在**，无旧缓存键名问题；静态资源缓存由平台构建哈希文件名管理 | 保留（无需清理） | 低 |
| 后端 mock/模拟数据 | 5 历史数据 | — | 无 mock：members/activity/milestones 都是真实记录；activity 保留 7 天自动清理，milestones 为纪念品累计（白名单数据） | 保留 | 低 |
| `actions.ts ensureTeam / ensureMilestones` 一次性种子与回填逻辑 | 5 历史数据 | — | 每次 getTeam 都跑的幂等检查；ensureMilestones 是一次性回填的历史逻辑，确认已回填后可删 | 删代码（拿不准，见下） | 中 |
| 僵尸任务状态（working 但任务早已结束） | 5 历史数据 | — | 本轮未读生产数据核对（不为盘点动数据）；状态靠叽收活时翻 idle，无超时自动回收机制 | 重置（需主人~确认当前四人状态） | 中 |

## 4. 汇总：能瘦身多少

- **手机实际下载（dist 15.00MB）**：移走未引用资产瘦身 **0MB**——它们本来就没被打包。
  v2 若去掉 2D 立牌顶替（desk+slack 贴片），可再省约 **2.72MB**；4 个 GLB 共 9.63MB 将被新模型替换，体积取决于新导出（规范目标单人 1–3MB）。
- **源码静态目录（client/src/assets 21.00MB）**：确认无引用的 7.01MB 可移入隔离区，目录瘦身约 **7.0MB**。
- **打包目录之外**：旧底图稿 4.9MB、three.ws 旧模型 112.3MB、Mixamo 中间产物 61.3MB 可隔离；Tripo 小屋 140.2MB 与四人原始高模 549.5MB 按红线保留。以上都不影响手机下载。

## 5. 拿不准、请主人~定夺

1. `~/workspace/models/house-tripo.glb`（140.2MB）：已弃用，但它是原始高模性质、删了要花积分重生成。保留还是隔离？
2. `~/workspace/models/mixamo/*-simplified.glb`（61.3MB）：Mixamo 路线已放弃，但 chii 简化源在台账里登记着，v2 减面流程是否还要？
3. `models/refs/` 参考图（10.9MB）与两处 previews（86MB）：v2 上传新图、验收对照还要不要？
4. `mixamo-tools/` 里的 Blender tar.xz（377MB，与已解压本体重复）：可否只留本体？
5. 线上贴片（desk/slack，2.72MB 下载）：v2 还要不要 2D 立牌顶替加载/失败兜底？
6. `package.json` 的 recharts（零引用模板依赖）：动依赖要走包管理流程，本轮未碰。
7. `members.animal=chick` 旧命名与 `ensureMilestones` 回填逻辑：改名/删除都要碰真实数据结构，是否纳入 v2？
8. 当前四人 working/idle 状态是否有僵尸任务：本轮未核对生产数据，请主人~确认或授权下一轮只读核对。

## 6. 白名单确认

代码搭建的房间主体与布局（scene.tsx build* 系列、锚点/门洞表）、聊天派活与状态数据（server actions/schema、app.db）、账号认证（本项目内无密钥/认证代码）、原始高模（4 个 *-q.glb）——均未上榜为删除项，本轮未做任何改动。
