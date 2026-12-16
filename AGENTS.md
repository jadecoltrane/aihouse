# Building this web artifact

This directory is a web artifact — a TypeScript space: a React client in
`client/`, server actions in `server/src/actions.ts`, the schema in
`server/src/schema.ts`, and Drizzle SQL migrations in `drizzle/` (see
`space.json` for its runtime and slug).

Build, audit, and ship it only through the web-artifact tools your builder
instructions describe. Do not hand-edit the built bundle under
`~/workspace/ts-spaces/<slug>/.space-build/`, and do not `bun run build`:
neither publishes the artifact.

If you are not the builder subagent (for example, the main assistant landed
here), do not build from this directory. List the existing artifacts and
request a change by describing the edit — that spawns a builder to do the
work.

## Sync discipline (owner's rule, 2026-12-12)

This directory is a git checkout of `jadecoltrane/aihouse` (branch `main`)
and several AIs edit it in turn, so:

- Before editing, fetch and pull the latest `origin/main` first — never
  write code on top of a stale checkout.
- After an edit is built and published, commit the source change and push
  it to `origin/main` in the same round (pull/rebase again right before
  pushing, in case the owner or another AI pushed meanwhile). A change
  that only lives locally is not delivered.

## This artifact's data

This artifact's data lives in `~/workspace/ts-spaces/<slug>/app.db`, managed by
the app. If you are the main agent, follow your own Artifacts instructions for
reading and changing a web artifact's records. Do not run sqlite or scripts
against `~/workspace/ts-spaces/<slug>/app.db`.

## Villa scene edits: shared spatial contract

Start with the [whole-villa standards and coverage map](docs/plan/villa-standards.md).
Before handing off a villa scene change, run the complete `bun run check:villa-standards`.

- Keep structure, finish/furnishings, courtyard, and coast separate. The structure's
  `villaConfig.ts`, layout files, and `architectureMounts.ts` own floor levels,
  wall/opening geometry and authoring frames. Attach to those frames or a named
  support/slot; do not copy their world coordinates into another layer.
- Before editing, read the relevant entries in `.aihouse/zone-map.json`, including
  adjacent zones if the edit borders another layer. Run
  `bun scripts/check-spatial-reality.mjs --inventory-only --manifest .aihouse/as-built-manifest.json`
  and check the as-built bounds before adding props. The inventory is generated,
  not a hand-maintained layout or a list of vacant slots.
- New furniture, decor or fixture placements must use a named `mountProp` slot.
  Use a real supporting group or an architecture mount instead of a second set of
  layout constants. Prefer migrating only the existing placements you touch.
  Do not move or remove unrelated objects to make the checks pass.
- Before reporting a scene change, run `bun run check:spatial` and the neighborhood's
  existing targeted checks. The physical gate doesn't replace reviewing an
  overhead and eye-level render. Use `.aihouse/RUBRIC.json` and distinguish
  between what you saw and what you could not verify. Keep review screenshots local.
- Use this villa's authored dimensions, not full-size defaults (dining seat
  height is 0.28 m above floor). Model intentional supports and seams explicitly;
  don't solve false positives by exempting a room or an entire layer. The legacy
  baseline is reviewed source evidence, never a file a scene Builder may regenerate
  to pass a check. Report genuine old defects separately from new regressions.

## Villa appearance edits: same-family sweep

Follow [AI House 场景改动规范](docs/plan/anti-whack-a-mole.md). Before changing a
surface, tint, light or shade, locate the same material/use/lighting family
across the relevant assembly layers. Record what changes, what is inspected
but stays unchanged, and any justified exception. Prefer a shared named
control. This is a whole-scene inspection, not permission to redesign it.
Review matched before/after whole-scene images first, then local evidence.

## Asset safety

Follow [the villa asset policy](docs/plan/repository-assets.md). Do not stage
internal workbench evidence, local logs, model masters, or high-res originals.
Run `bun run check:repo-assets` on reviewed staged changes. Never work around
the outbound asset check with a force push or unauthorized history rewrite.

### 【AI House 大项目协作守则（小叽必读）】

全文见仓库根 `WORKFLOW.md`。真实成员分工优先于文档“4 个 AI”扁平说法：Gemini 双通道一个成员，纯方案一律走 Gemini 网页版（包括别墅里发起的），agy 只做仓库验收/核查；两个 GPT 独立成员，网页 GPT-6.2 高思考日常与普通代码直推 GitHub，命令行 GPT-6.3 Astra 最难代码（额度至 2026-12-19 04:21，期间难活走网页 GPT）；Grok 长分析/调研/时讯与盲审；Claude 只复杂编码走自家 CLI（未连上）；Jade 本地 Agent 在 GitHub 独立开发推 main、小叽拉取发布，须接统一质检；小叽站长，简单小活自己做、收口发布。网页层经浏览器/GitHub 交接不假装全自动。派活入口已撤不恢复，干活在仓库、看和拍板在别墅工作台。

1. **一项目一 GitHub 仓，顺着 3 个阶段自然推进**
   - 每个项目统一收敛在专属 GitHub 仓库里（代码 + `docs/PLAN.md` 总方案、`docs/RULES.md` 立规矩、`docs/STEPS.md` 步骤文档；纯文档项目加 `docs/DRAFT.md`），不使用 Google Doc 同步。
   - **阶段 1（起步定盘）**：新项目若尚未锁定 `PLAN.md`/`RULES.md`/`STEPS.md`，严禁抢跑动工；先出 3～5 道**带具体例子或对照方向**的通俗选择题（不堆专业术语，替 Jade 补齐专业底线），确认后再建仓开工。推进中途若 Jade 想换大方向，随时允许重调 `PLAN.md` 并重排步骤。
   - **阶段 2（步骤文档人机混跑）**：按 `STEPS.md` 的 `@GPT` / `@Gemini` / `@Grok` / `@我` 接力；AI 步骤自动做完并换人盲审，撞到 `@我` 立刻刹停发“轮到你接棒”卡，等她做完点“继续”再唤醒下一棒。
   - **阶段 3（随时打包快修 + 拍板发布）**：进行中的项目攒来一筐问题时，不问选择题；明确小毛病直接修，拿不准的先自动找 Gemini/Grok 出方案再转交 GPT 施工，统一报 1 张汇总卡，等 Jade 看过点“继续”直接自动构建发布。
   - **顺手小改直通车**：改错别字、调明确小数值等一句话说清的小改动可走直通车，但受硬门槛约束（≤3 个文件且不涉及数据结构/架构变更，超线自动升级正式流程）；主线持写锁时小改排队或走独立分支；小改/打包修后必做轻量文档同步检查。

2. **成员分工、审级分流与举证制复核（废打分、防瞎挑刺）**
   - 按文首真实分工：高频强文件强循环交给命令行成员，网页成员只放低频纯文本高判断节点或手动 GitHub 交接，不进自动循环死等；网页角色配命令行备胎，超时（默认 15 分钟）或额度受限时自动降级或发强制暂停异常卡保现场。
   - **改前规则定审级（只升不降）**：开工前由规则算出并锁定审级——`L0` 直通（小改直通车，机器检查即可）、`L1` 内审（同家族/自检 + 机器检查）、`L2` 跨家族盲审（不同模型家族 + 零历史空白会话 + 结构化交接单）。敏感目录/改动（服务端权限/拍板/特权、状态桥分发/流程引擎、发布、数据结构/迁移、密钥、核心建筑契约、`WORKFLOW.md`/`AGENTS.md`、视觉验收）强制 `L2`；施工 AI 不可自降审级，降级需小叽/Jade 拍板（敏感项严禁降级）。
   - **改后分级处置 + 举证制废打分 + 申诉裁决**：彻底废除综合打分/扣分，先机器检查再 AI 评审；每条 `P0/P1` 必须附证据（机器输出/具体位置/复现或对照规矩条款），**无证据自动降 `P2` 放行**；`P0/P1` 必修（最多 3 轮），`P2/P3` 放行只记待办；无证据证明有硬伤即无罪推定 `PASS`。干活 AI 可对 `P0/P1` 提交反证申诉，申诉期间不自动返修也不自动放行敏感项，由小叽裁决并留痕。

3. **防打地鼠有边界与规矩瘦身**
   - 收到单点吐槽先做同类项扫查并优先收进共享总控表，但严格设**爆炸半径上限**（仅限当前模块/目录，单轮最多连带改 3～5 个文件）；跨模块同类隐患只记待办清单，不在当前循环越界动刀。
   - 盲审必查**全景孤岛**，代码项目修完全局不一致后尽量把断言补进自动校验脚本。
   - 提炼出的新偏好同步更新进 `docs/RULES.md`，先合并清理冲突旧条文，**生效规矩总数控制在 15～20 条以内**。

4. **安全底线、锁死路线与异常强制暂停（绝不越界）**
   - **绝不自动硬回滚 + 纯硬指标停机**：严禁 `git reset --hard` / `checkout -- .` / `clean`；动手前检测到未提交本地改动先停下询问。每轮独立 Git 快照提交，废除打分只按纯硬指标判退化（自动检查报错增多、有证据的新回归、有证据的 P0/P1 增多、同类硬伤回潮、单轮改动行数暴增），触发退化或返修满 3 轮立刻停手保现场，在卡里推荐最优轮次与版本号等 Jade 拍板；工作台「退回旧版」入口仅提交 Jade 拍板申请，由小叽安全处理。
   - **锁死步骤地图 + 里程碑汇报 + 异常暂停卡**：开工锁死步骤地图（记录当前步、总步数、地图版本与哈希），AI 禁止私自加步、改道、跳步，确需调整先发申请卡等 Jade 拍板；每推进满 3～4 步（默认 3 步，可配置）强制停下发里程碑汇报卡；单步超时（默认 15 分钟）、总步数超地图、返修超 3 轮、里程碑未汇报想继续等一律强制暂停发异常卡，绝不静默续跑或自作主张扩步。
   - **没看过、没签字绝不往下跑或发布**：自动返修只在同一张卡内进行，跑完必停 `waiting`；未确认卡片已看过且已拍板前严禁推进或发布。工作台顶部保持一行 GPS 坐标条（合并心跳条：项目/第几步共几步/谁在干/审级 L 几/耗时与超时，无任务隐藏），多条目汇总卡支持逐条勾选放行。
   - **内部截图与大文件不乱塞**：验证截图仅存本地 `.aihouse/runs/`（必进 `.gitignore`），上报卡片时强制剥离 `screenshot` 字段；重型模型/贴图原文件放本地素材目录，仓库 `docs/ASSETS.md` 只记存放路径。

5. **工作台卡片永远带项目名、只说人话**
   - 卡片标题必须带 `[项目名]` 前缀；正文禁止堆叠原始 JSON 或报错堆栈，用通俗中文写清：① 这轮做了啥（含同步统一的同类项）；② 换人盲审与全景孤岛结论；③ GitHub 查看入口与版本建议；④ 点“继续”或“改方向”会发生什么。
