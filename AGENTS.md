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
   - **顺手小改直通车**：改错别字、调明确小数值等一句话说清的小改动，不走重型闭环，快改留痕后直接报简明确认卡。

2. **成员分工与 Fresh-Eye 盲审（防硬挑刺）**
   - 按文首真实分工；纯方案 Gemini 网页、仓库验收 agy、普通代码网页 GPT、最难代码 Astra、Grok 盲审/调研、小叽统筹调度与拍板后发布。
   - 盲审必须新开零历史空白会话、强制选用与施工者不同的模型家族，严禁喂施工过程聊天记录。
   - **严禁硬凑毛病**：若无功能故障、未违背 `PLAN.md`/`RULES.md`、无明显全景孤岛，盲审必须直接放行（`pass`）。

3. **防打地鼠铁律与规矩瘦身**
   - 收到任何单点吐槽（如“柱子太亮”“这段生硬”），严禁直接转发做局部补丁；必须先做**同类项横扫（Sibling Scope）**一次端平，同类视觉/结构参数收进共享总控表，禁止在子零件里单独写死。
   - 盲审必查**全景孤岛**，代码项目修完全局不一致后尽量把断言补进自动校验脚本。
   - 提炼出的新偏好同步更新进 `docs/RULES.md`，但必须先合并/清理冲突旧条文，**生效规矩总数控制在 15～20 条以内**。

4. **安全底线与异常处理（绝不越界）**
   - **绝不自动硬回滚**：严禁 `git reset --hard` 或清空工作区；动手前若检测到意外未提交的本地改动，先暂停发卡询问。自动返修恶化或 3 轮未修完时立刻停手保现场，列清各轮指标与推荐 `commitSha` 等 Jade 拍板。
   - **没看过、没签字绝不往下跑或发布**：自动返修只在同一张卡内进行，跑完必停 `waiting`；未确认卡片已看过（`seen=true` 或 `seenAt` 非空）且已拍板前，严禁推进下一步、交棒或发布。
   - **内部截图与大文件不乱塞**：验证截图仅存本地 `.aihouse/runs/`（必进 `.gitignore`），上报卡片时强制剥离 `screenshot` 字段；重型模型/贴图原文件放本地素材目录，仓库 `docs/ASSETS.md` 只记存放路径。
   - **超时必提醒**：单步超时或网页通道掉线时，优先切本地 CLI 替补，仍失败立即发大白话“卡住提醒卡”，绝不静默失联。

5. **工作台卡片永远带项目名、只说人话**
   - 卡片标题必须带 `[项目名]` 前缀；正文禁止堆叠原始 JSON 或报错堆栈，用通俗中文写清：① 这轮做了啥（含同步统一的同类项）；② 换人盲审与全景孤岛结论；③ GitHub 查看入口与版本建议；④ 点“继续”或“改方向”会发生什么。
