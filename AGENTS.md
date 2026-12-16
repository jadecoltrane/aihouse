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

## AI House 协作守则（小叽必读，三层体系）

完整人话说明、15 条核心宪法与技术细节统一收在仓库根 `WORKFLOW.md`（不在此重复堆叠）。执行时严格遵守三层隔离：

1. **第一层：核心宪法（≤15 条，全员常驻）**
   - 详见 `WORKFLOW.md` 核心宪法区块，机器校验上限 15 条（`node status-bridge/scripts/pipeline.mjs constitution-check`）。
   - 不可违背红线：**绝不自动硬回滚**（禁 `git reset --hard`/`checkout -- .`/`clean`）；**大项目模式没看没签字绝不往下或发布**；**内部截图不进卡不进 Git**；**工作台卡片全人话且带 `[项目名]`**；**不恢复派活入口**。
   - **真实成员分工**：Gemini 双通道（纯方案走网页版、仓库核查走 agy）；两 GPT 独立（网页 GPT-6.2 日常/普通代码直推 GitHub，CLI GPT-6.3 Astra 最难代码且额度冷却至 `2026-12-19 04:21` 不排单）；Grok 长分析/调研/盲审；Claude 复杂编码未连通；Jade 本地 Agent 推 `main` 后由小叽拉取过统一质检再发布；小叽站长负责统筹、简单小活、申诉裁决与收口发布。网页成员经浏览器/GitHub 交接，绝不假装全自动。
2. **第二层：领域手册（按需挂载，不全员塞满）**
   - 开工时按改动目录与任务类型自动挂载对应手册（`villa-appearance` / `workflow-engine` / `ui-craft` / `docs-rules` / `repo-assets`），施工单 `construction.json` 记录 `mountedHandbooks`，干哪类活只挂哪本。
3. **第三层：实时状态只给站长（小叽）**
   - 当前步、审级、写锁、里程碑、待裁决申诉与额度冷却等全局状态仅由小叽经 `pipeline stationmaster-state` 统筹，严禁广播全员；成员只拿本步交接单（经 `stripStationmasterState` 过滤），防状态污染与越权改道。
4. **双模式互斥与审级举证**
   - **大项目模式** vs **日常直通模式**开工前由规则定死互斥：日常直通仅限非敏感、≤3 文件、单步小改（衔接 L0，机器硬检查全过可直接发布）；一旦触碰敏感目录/视觉验收/超 3 文件/架构改动，单向自动升级为大项目模式并停下等签字，降级需 Jade 拍板且敏感项严禁降级。
   - 彻底废除打分，实行举证制与无罪推定（无证据 P0/P1 自动降 P2 放行，P2/P3 不阻塞，申诉由小叽裁决）；锁死步骤地图、每 3～4 步里程碑强制汇报、异常一律强制暂停保现场；逐条勾选与退回旧版可附一句话说明，后台按句安全处理。
