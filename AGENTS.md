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
- Follow [WORKFLOW.md](WORKFLOW.md) for approval, checks and pushing. Recheck
  the exact source against `origin/main` before pushing. The stationmaster's
  platform release and receipt are separate; a source push does not publish the space.

## This artifact's data

This artifact's data lives in `~/workspace/ts-spaces/<slug>/app.db`, managed by
the app. If you are the main agent, follow your own Artifacts instructions for
reading and changing a web artifact's records. Do not run sqlite or scripts
against `~/workspace/ts-spaces/<slug>/app.db`.

## Before starting any task: preflight

Before editing, run the start-of-work check with the files you plan to touch and
a one-line description of the request:

```sh
node status-bridge/scripts/pipeline.mjs tier-check <files...> --spec="<request>" --plain
```

It lists likely risks, how to verify them, which files import the ones you will
change, and which existing checks cover them. Use what applies to this step; it
does not widen scope, permissions or the review tier. Suspected problems never
block (Jade 2026-12-21): only proven defects (type errors, budget overruns,
missing auth, non-compliant assets) stop work; suspected risks are noted for
the workbench and work proceeds; uncertain ones are logged for periodic audit. In your hand-off, say what
you verified, what was simulated and what remains unverified. When a defect
comes back, add a regression case and a preflight entry (see docs/README.md).

## Villa scene edits: shared spatial contract

Start with the [whole-villa standards and coverage map](docs/specs/villa-standards.md).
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

Follow [AI House 场景改动规范](docs/specs/anti-whack-a-mole.md). Before changing a
surface, tint, light or shade, locate the same material/use/lighting family
across the relevant assembly layers. Record what changes, what is inspected
but stays unchanged, and any justified exception. Prefer a shared named
control. This is a whole-scene inspection, not permission to redesign it.
Review matched before/after whole-scene images first, then local evidence.

## Asset safety

Follow [the villa asset policy](docs/specs/repository-assets.md). Do not stage
internal workbench evidence, local logs, model masters, or high-res originals.
Run `bun run check:repo-assets` on reviewed staged changes. Never work around
the outbound asset check with a force push or unauthorized history rewrite.

## AI House 协作守则

协作流程、**7 条核心宪法**、按需领域手册、双模式审级、工作台卡片规范与隐私边界均以仓库根 [WORKFLOW.md](WORKFLOW.md) 为**单一事实源**（此处不重复复读）。

- 阅读顺序：本文件 → WORKFLOW.md → docs/README.md（交接状态与下一项工作）→ 开工检查列出的专项文档。`docs/archive/` 为历史记录，冲突时以 WORKFLOW.md 和 `docs/specs/` 为准；现行规范只在 `docs/specs/`。
- 机器校验核心宪法条数（上限 7 条）：`node status-bridge/scripts/pipeline.mjs constitution-check`
- 站长全局实时状态仅由小叽经 `node status-bridge/scripts/pipeline.mjs stationmaster-state` 统筹，成员只拿本步交接单。
- 别墅手账规则与顺手写法见 [room/README.md](room/README.md)；状态桥运行细节见 [status-bridge/README.md](status-bridge/README.md)。

## Database migrations

- Add a new forward migration only; never edit a migration already applied to `app.db`. Journal entries stay monotonic.
- Migration timestamps must not collide with existing ones; check `drizzle/meta/_journal.json` before adding.
- Secrets never enter the repo or public branches; private decision data stays in host-local state files (0600).
