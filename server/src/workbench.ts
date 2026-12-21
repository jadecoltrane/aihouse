
/**
 * 别墅工作台：仓库仍是干活的地方。这里看进度、拍板、设角色分工；派活走 dispatch-tasks 并需明确确认。
 *
 * 卡点规则（2026-12-16 定）：
 * - 一步做完先报一张卡，status=waiting 就停住，没有超时、没有
 *   任何自动继续的路径；Jade 点了按钮才变状态。
 * - 没看过的卡（seen=0）服务端直接拒绝拍板，不靠前端自觉。
 * - 每张卡必须带改动说明（summary 必填）和下一步；截图可选，
 *   新卡禁止附截图；历史截图保留，内部检查图片不进工作台。
 *
 * 卡文案铁律（2026-12-16 Jade 定，她原话「这些能不能写人话啊
 * 我已经看不懂你们在干嘛」）：标题/说明/评审/下一步全用人话，
 * 写清谁干什么、你点什么、点了会发生什么。禁止术语进卡
 * （pipeline/typecheck/import/commit/verify/P0/penalty/盲审/
 * 流水线/返修…），服务端直接拒收带术语的卡，报卡的人改成人话
 * 再报。文件名只进 changedFiles、版本号只进 commitSha，
 * 这两个字段不算文案。
 */
import { buildProjectDraft } from "./project-draft";
import { checkProjectRoles, normalizeProjectRoles } from "./project-roles.mjs";
import { checkDecision, checkProjectEdit } from "./workbench-guards";
import { itemizedNote } from "./workbench-items";
import { assertPlainWords, cardProject, cardProjectSql, cardShape, readRow, table, toOut, type CardOut } from "./workbench/cards";
import { classifyHarvest, sendDecisionEvent, sendHarvestEvent } from "./workbench/decisions";
import { criteriaShape, ensureAndSyncProjects, listProjectsSnapshot, normalizeProjectSteps, parseProjectSteps, projectRowToOut, projectShape, projectsTable, revision, rolesShape } from "./workbench/projects";
import { heartbeatShape, receiptShape } from "./workbench/reports";
import { changeShape, changes, readWorkbenchSnapshot, syncWorkbench } from "./workbench/sync";
import { exportWorkbenchQueue, normalizeRepo, queueExportState } from "./workbench/queue-export";
import { defineAction, z } from "@hatch/space-sdk";
import { privileged } from "@space/privileged";
import { and, desc, eq, inArray, isNotNull, isNull, max, ne, sql } from "drizzle-orm";
import * as schema from "./schema";

const repoSyncShape = z.object({
  project: z.string(), repo: z.string(),
  status: z.enum(["ok", "no-clone", "fetch-failed", "error"]),
  detail: z.string(),
});

/** 项目-仓库对应只从工作台登记派生（单一源）：填了仓库
 *  的进同步名单，没填的明说缺登记，不猜仓库名。 */
function projectRepos(projects: Awaited<ReturnType<typeof listProjectsSnapshot>>) {
  const repos: Array<{ project: string; repo: string }> = [];
  const missingRepo: string[] = [];
  for (const p of projects) {
    const repo = normalizeRepo(p.repo);
    if (repo) repos.push({ project: p.name, repo });
    else missingRepo.push(p.name);
  }
  return { repos, missingRepo };
}

async function syncAllRepoCommits(ctx: Parameters<typeof listProjectsSnapshot>[0],
  known?: Awaited<ReturnType<typeof listProjectsSnapshot>>) {
  const projects = known ?? await listProjectsSnapshot(ctx);
  const { repos, missingRepo } = projectRepos(projects);
  const { fetched, commits, repos: repoStates } =
    await ctx.executePrivileged(privileged.workbenchCommits, { repos, limit: 30 });
  const db = ctx.db<typeof schema>();
  const now = Date.now();
  for (const c of commits)
    await db.insert(schema.workbenchCommits)
      .values({ ...c, syncedAt: now })
      .onConflictDoUpdate({ target: schema.workbenchCommits.sha,
        set: { author: c.author, subject: c.subject, area: c.area,
          project: c.project, repo: c.repo,
          committedAt: c.committedAt, syncedAt: now } });
  return { synced: commits.length, fetched, syncedAt: now,
    repos: repoStates, missingRepo };
}

export const workbenchActions = {
  syncWorkbenchHost: defineAction({
    description:"Authenticated bridge synchronization; does not approve or dispatch new work.",
    request:z.object({token:z.string().min(1).max(512)}),
    response:z.object({ran:z.boolean(),syncDelayed:z.boolean()}),
    privileged:[privileged.verifyMemberToken,privileged.workbenchDecision,privileged.readWorkbenchReports,privileged.ackWorkbenchReport],
    async handler(ctx,{token}){
      const {ok}=await ctx.executePrivileged(privileged.verifyMemberToken,{actor:"chii",token});
      if(!ok)throw Error("workbench host credential rejected");
      return syncWorkbench(ctx);
    },
  }),
  syncWorkbenchNow: defineAction({
    description:"Explicit workbench refresh and compatibility fallback; shares the host sync lease.",
    request:z.object({}),
    response:z.object({ran:z.boolean(),syncDelayed:z.boolean()}),
    privileged:[privileged.workbenchDecision,privileged.readWorkbenchReports,privileged.ackWorkbenchReport],
    async handler(ctx){return syncWorkbench(ctx);},
  }),

  // 最近提交动态（Jade 2026-12-21）：同步所有项目仓库，
  // 不只 aihouse。项目-仓库对应只从工作台项目登记派生，
  // 不另手工登记；没填仓库的项目明说缺登记、不猜。每条
  // 动态标项目名。刷新进度时同步；打开工作台超过 5 分钟
  // 没同步也自动补一次。
  syncWorkbenchCommits: defineAction({
    description: "Sync recent commits from every registered project repository into the workbench ledger, labelled by project; projects without a registered repo are reported, never guessed.",
    request: z.object({}),
    response: z.object({ synced: z.number(), fetched: z.boolean(), syncedAt: z.number(),
      repos: z.array(repoSyncShape), missingRepo: z.array(z.string()) }),
    privileged: [privileged.workbenchCommits],
    async handler(ctx) {
      const r = await syncAllRepoCommits(ctx);
      ctx.invalidateQueries(["workbenchCommits"]);
      return r;
    },
  }),
  listWorkbenchCommits: defineAction({
    description: "List recent commits from all project repositories for the workbench feed, newest first, each labelled with its project; auto-syncs when stale and reports queue-export state.",
    request: z.object({}),
    response: z.object({
      commits: z.array(z.object({
        sha: z.string(), author: z.string(), subject: z.string(),
        area: z.string(), project: z.string(), repo: z.string(),
        committedAt: z.number(),
      })),
      syncedAt: z.number(), fetched: z.boolean(),
      repos: z.array(repoSyncShape), missingRepo: z.array(z.string()),
      queueExport: z.object({ at: z.number(), ok: z.boolean(), detail: z.string() }),
    }),
    privileged: [privileged.workbenchCommits],
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const projects = await listProjectsSnapshot(ctx);
      const { repos, missingRepo } = projectRepos(projects);
      const [latest] = await db.select({ at: max(schema.workbenchCommits.syncedAt) })
        .from(schema.workbenchCommits);
      let fetched = false;
      let repoStates: z.infer<typeof repoSyncShape>[] = [];
      if (!latest?.at || Date.now() - latest.at > 5 * 60_000) {
        try {
          const r = await syncAllRepoCommits(ctx, projects);
          fetched = r.fetched; repoStates = r.repos;
        } catch { /* 同步失败就显示账本里已有的，不装新鲜 */ }
      }
      const rows = await db.select().from(schema.workbenchCommits)
        .orderBy(desc(schema.workbenchCommits.committedAt)).limit(40);
      const [syncRow] = await db.select({ at: max(schema.workbenchCommits.syncedAt) })
        .from(schema.workbenchCommits);
      // 项目名以工作台当前登记为准（改名后旧动态跟随），
      // 对不上登记的旧行保留落账时的名字。
      const nameByRepo = new Map(repos.map(r => [r.repo, r.project]));
      return {
        commits: rows.map(r => ({ sha: r.sha, author: r.author, subject: r.subject,
          area: r.area, repo: r.repo,
          project: nameByRepo.get(r.repo) ?? r.project ?? "",
          committedAt: r.committedAt })),
        syncedAt: syncRow?.at ?? 0, fetched,
        repos: repoStates, missingRepo,
        queueExport: await queueExportState(ctx),
      };
    },
  }),
  // 协作队列手动重导出：工作台变化后自动导出，这里给
  // 失败后重试和首次导出一个明确入口，成败明说。
  exportWorkbenchQueue: defineAction({
    description: "Export the workbench (single source for projects/repos/next step/owner) to the Memory repo collaboration queue file now; reports success or the exact failure.",
    request: z.object({}),
    response: z.object({ at: z.number(), ok: z.boolean(), detail: z.string() }),
    privileged: [privileged.workbenchQueueExport],
    async handler(ctx) { return exportWorkbenchQueue(ctx); },
  }),
  listWorkbenchCards: defineAction({
    description:
      "List workbench checkpoint cards (newest first), live heartbeat, and registered projects with their current steps. Waiting cards never expire or auto-continue.",
    request: z.object({ summary: z.boolean().optional() }),
    response: z.object({
      pendingCount: z.number(), waitingActors: z.array(z.string()),
      cards: z.array(cardShape),
      pulses:z.array(heartbeatShape), changes:z.array(changeShape), serverTime:z.number(),
      meetingCount: z.number(),
      pendingMeetings:z.array(z.object({id:z.string(),question:z.string()})),
      deliveries: z.array(receiptShape.extend({title:z.string(),project:z.string()})),
      heartbeat: heartbeatShape.nullable().optional(),
      projects: z.array(projectShape).optional(),
      cardProjects: z.array(z.string()).optional(),
      syncDelayed: z.boolean(),
    }),
    async handler(ctx, {summary}) {
      const [snapshot,projects]=await Promise.all([readWorkbenchSnapshot(ctx),listProjectsSnapshot(ctx)]);
      const db = ctx.db<typeof schema>();
      const m = schema.workbenchMeetings;
      const pendingMeetings = await db.select({id:m.id,question:m.question}).from(m)
        .where(and(isNotNull(m.opinionsJson),isNull(m.conclusion))).orderBy(desc(m.createdAt));
      const reminders = (waiting: {title:string;actor:string}[]) => {
        const covered = new Set(waiting.map(row => cardProject(row.title)));
        const milestones = projects.filter(p => p.milestonePendingApproval && !covered.has(p.name));
        return {
          waitingActors: [...new Set(waiting.map(row => row.actor))],
          pendingCount: waiting.length + milestones.length,
          pendingMeetings, meetingCount: pendingMeetings.length,
          serverTime: Date.now(), syncDelayed: snapshot.syncDelayed,
        };
      };
      // Dock/home reads only: no queue consumption or privileged calls.
      if (summary) {
        const waiting = await db.select({actor:table.actor,title:table.title}).from(table)
          .where(eq(table.status, "waiting"));
        // 主页「最近动态」只看工作台动态（Jade 2026-12-21）：
        // summary 带最近 30 条工作台变化，不拉卡片全文。
        const recentChanges = await db.select().from(changes).orderBy(desc(changes.seq)).limit(30);
        return { ...reminders(waiting), cards: [], deliveries: [], changes: recentChanges, pulses: [] };
      }
      const recentChanges = await db.select().from(changes).orderBy(desc(changes.seq)).limit(50);
      // Preserve existing recent-card consumers, and never hide a waiting
      // checkpoint merely because over 100 newer records exist.
      const recent = await db.select().from(table).orderBy(desc(table.createdAt)).limit(100);
      const pending = await db.select().from(table).where(eq(table.status, "waiting")).orderBy(desc(table.createdAt));
      const rows = [...new Map([...recent, ...pending].map(row => [row.id, row])).values()]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      // Deduplicate project names in SQLite. Only fetch titles for cards
      // with an outstanding delivery, not all historical cards per poll.
      const cardFields={id:table.id,title:table.title,pending:table.decisionEventPending};
      const queued=await db.select(cardFields).from(table).where(eq(table.decisionEventPending,1));
      const receiptIds=[...snapshot.receipts.keys()];
      const noticeRows=new Map(queued.map(row=>[row.id,row]));
      for(let start=0;start<receiptIds.length;start+=400){
        const matches=await db.select(cardFields).from(table).where(inArray(table.id,receiptIds.slice(start,start+400)));
        for(const row of matches)noticeRows.set(row.id,row);
      }
      const deliveries=[...noticeRows.values()].flatMap(row=>{
        const delivery=row.pending?"queued" as const:snapshot.receipts.get(row.id);
        return delivery?[{cardId:row.id,title:row.title,project:cardProject(row.title),delivery}]:[];
      });
      const cardProjects=(await db.select({project:cardProjectSql}).from(table).groupBy(cardProjectSql)).map(row=>row.project);
      const cards: CardOut[] = [];
      for (const row of rows) cards.push(await toOut(ctx, row));
      return { ...reminders(pending), cards, deliveries, changes:recentChanges, pulses:snapshot.pulses,
        heartbeat:snapshot.heartbeat, projects, cardProjects };
    },
  }),

  listWorkbenchHistory: defineAction({
    description: "Read all decided cards for one project, including older records beyond the recent-card window. No state change.",
    request: z.object({ project: z.string().trim().min(1).max(120) }),
    response: z.object({ cards: z.array(cardShape), changes:z.array(changeShape) }),
    async handler(ctx, { project }) {
      const rows = await ctx.db<typeof schema>().select().from(table)
        .where(and(ne(table.status,"waiting"),sql`${cardProjectSql} = ${project}`)).orderBy(desc(table.createdAt)).limit(200);
      const cards: CardOut[] = [];
      for (const row of rows) if (cardProject(row.title) === project) cards.push(await toOut(ctx, row));
      const log = await ctx.db<typeof schema>().select().from(changes)
        .where(eq(changes.project,project)).orderBy(desc(changes.seq)).limit(200);
      return { cards, changes:log };
    },
  }),

  listWorkbenchProjects: defineAction({
    description:"Read the saved project snapshot without synchronizing or mutating it.",
    request:z.object({}),
    response:z.object({projects:z.array(projectShape)}),
    async handler(ctx){return {projects:await listProjectsSnapshot(ctx)};},
  }),

  draftWorkbenchProject: defineAction({
    description: "Turn a one-line idea into an editable project draft without creating a project or dispatching work.",
    request: z.object({ idea: z.string().trim().min(1).max(400) }),
    response: z.object({
      name: z.string().min(1).max(60),
      summary: z.string().min(1).max(400),
      steps: z.array(z.object({ title: z.string().min(1).max(120) })).min(1).max(30),
    }),
    async handler(_ctx, { idea }) {
      return buildProjectDraft(idea);
    },
  }),

  registerWorkbenchProject: defineAction({
    description:
      "Register a brand-new project (origin=new) or import an existing project along with its step map and current step (origin=imported). New projects and multi-step projects automatically lock into major-project mode. Plain human language required; never dispatches work.",
    request: z.object({
      name: z.string().trim().min(1).max(60),
      repo: z.string().trim().max(160).default(""),
      summary: z.string().trim().max(400).default(""),
      origin: z.enum(["new", "imported"]).default("new"),
      runMode: z.enum(["major-project", "daily-direct"]).default("major-project"),
      status: z.enum(["active", "paused", "done"]).default("active"),
      steps: z
        .array(
          z.object({
            title: z.string().trim().min(1).max(120),
            owner: z.string().trim().max(40).optional(),
          }),
        )
        .min(1)
        .max(30),
      archiveState: z.enum(["ongoing", "sealed"]).optional(),
      currentStep: z.number().int().min(1).default(1),
      currentOwner: z.string().trim().min(1).max(40).default("chii"),
      milestoneInterval: z.number().int().min(1).max(6).default(3),
    }),
    response: projectShape,
    privileged: [privileged.workbenchQueueExport],
    async handler(ctx, args) {
      assertPlainWords({
        项目名: args.name,
        项目说明: args.summary,
        ...Object.fromEntries(args.steps.map((s, i) => [`第${i + 1}步`, s.title])),
      });
      await ensureAndSyncProjects(ctx);
      const db = ctx.db<typeof schema>();
      const [dup] = await db
        .select({ id: projectsTable.id })
        .from(projectsTable)
        .where(eq(projectsTable.name, args.name))
        .limit(1);
      if (dup) {
        throw Error(`项目「${args.name}」已经录过了，直接点开它就能改当前步骤。`);
      }
      const normalizedSteps = normalizeProjectSteps(args.steps);
      const currentStep = args.origin === "new"
        ? 1
        : Math.max(1, Math.min(normalizedSteps.length, args.currentStep));
      // 护栏：新建项目或多步骤项目强制走大项目模式；只有已有录入的单步小项才允许日常直通。
      const resolvedRunMode: "major-project" | "daily-direct" =
        args.origin === "new" || normalizedSteps.length > 1
          ? "major-project"
          : args.runMode;
      const now = new Date();
      const id = `P-${crypto.randomUUID().slice(0, 10)}`;
      const [inserted] = await db
        .insert(projectsTable)
        .values({
          id,
          name: args.name,
          repo: args.repo,
          summary: args.summary,
          origin: args.origin,
          runMode: resolvedRunMode,
          status: args.status,
          archiveState: args.archiveState,
          currentStep,
          totalSteps: normalizedSteps.length,
          stepsJson: JSON.stringify(normalizedSteps),
          currentOwner: args.currentOwner,
          milestoneInterval: args.milestoneInterval,
          completedSinceMilestone: 0,
          milestonePendingApproval: 0,
          mapVersion: "v1",
          createdAt: now,
          updatedAt: now,
        })
        .returning();
      if (!inserted) throw Error("项目没存上，再试一次。");
      const out = projectRowToOut(inserted);
      ctx.invalidateQueries(["workbenchCards"]);
      ctx.invalidateQueries(["workbenchProjects"]);
      await exportWorkbenchQueue(ctx);
      return out;
    },
  }),

  updateWorkbenchProject: defineAction({
    description:
      "Update a registered workbench project's current step, status, owner, summary, repo, or step map.",
    request: z.object({
      id: z.string().min(1),
      pinned:z.boolean().optional(), pauseReason:z.string().trim().max(240).optional(),
      criteria:criteriaShape.optional(),
      archiveState: z.enum(["ongoing", "sealed"]).optional(),
      currentStep: z.number().int().min(1).optional(),
      status: z.enum(["active", "paused", "done"]).optional(),
      currentOwner: z.string().trim().min(1).max(40).optional(),
      roles: rolesShape.optional(),
      summary: z.string().trim().max(400).optional(),
      repo: z.string().trim().max(160).optional(),
      steps: z
        .array(
          z.object({
            title: z.string().trim().min(1).max(120),
            owner: z.string().trim().max(40).optional(),
            id: z.string().trim().max(120).optional(),
          }),
        )
        .min(1)
        .max(30)
        .optional(),
      expectedRevision: revision,
      confirmProgress: z.boolean().optional(),
    }),
    response: projectShape,
    privileged: [privileged.workbenchProjectRoles, privileged.workbenchQueueExport],
    async handler(ctx, args) {
      const roles = args.roles ? normalizeProjectRoles(args.roles) : null;
      const roleProblems = roles ? checkProjectRoles(roles) : [];
      if (roleProblems.length) throw Error(roleProblems[0]);
      assertPlainWords({
        项目说明: args.summary,
        ...(args.steps ? Object.fromEntries(args.steps.map((s, i) => [`第${i + 1}步`, s.title])) : {}),
      });
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(projectsTable)
        .where(eq(projectsTable.id, args.id))
        .limit(1);
      if (!row) throw Error("这个项目找不到了，刷新后再试。");

      const project = projectRowToOut(row);
      const guarded = checkProjectEdit(project, args);
      const nextSteps = args.steps ? normalizeProjectSteps(args.steps) : project.steps;
      if (args.steps && nextSteps.length !== project.steps.length) throw Error("请保留原有步骤数量。");
      const totalSteps = Math.max(1, nextSteps.length);
      const nextStep = args.currentStep ?? row.currentStep;
      const nextRunMode: "major-project" | "daily-direct" =
        totalSteps > 1 ? "major-project" : row.runMode;

      // Shelf-only changes must not rewrite the locked step map, owner routes,
      // progress, or host progress timestamp. Other explicit edits retain the
      // existing update behavior.
      const patch: Partial<typeof projectsTable.$inferInsert> = { revision: row.revision + 1 };
      if (args.pinned !== undefined) patch.pinned = args.pinned ? 1 : 0;
      if (args.pauseReason !== undefined && args.status !== "paused") throw Error("请在暂挂项目时填写原因。");
      if (args.status === "paused") patch.pauseReason = args.pauseReason ?? "";
      if (args.status === "active") patch.pauseReason = "";
      if (args.criteria) {
        const c = args.criteria;
        if (c.version !== project.mapVersion || project.steps.filter(s=>s.id===c.stepId).length !== 1)
          throw Error("这一步已变化，请重新核对。");
        patch.criteriaJson = JSON.stringify([...project.criteria.filter(item =>
          item.version === c.version && item.stepId !== c.stepId), c]);
      }
      if (args.steps && nextSteps.some((step,i)=>step.id!==project.steps[i]?.id))
        throw Error("请保留原步骤编号。");
      if (args.currentStep !== undefined || args.status === "done") {
        const completed = project.completed.filter(c => c.index < Math.min(row.currentStep,nextStep));
        if (nextStep > row.currentStep || args.status === "done")
          completed.push({index:row.currentStep,at:new Date().toISOString(),imported:false});
        patch.completionJson = JSON.stringify(completed);
      }
      if (args.steps !== undefined) Object.assign(patch, {
        currentStep: nextStep, totalSteps, stepsJson: JSON.stringify(nextSteps), runMode: nextRunMode,
      });
      else if (args.currentStep !== undefined) patch.currentStep = nextStep;
      if (args.archiveState !== undefined) patch.archiveState = args.archiveState;
      if (args.status !== undefined) patch.status = args.status;
      if (args.currentOwner !== undefined) Object.assign(patch, { currentOwner: args.currentOwner, ownerOverride: 1 });
      if (args.summary !== undefined) patch.summary = args.summary;
      if (args.repo !== undefined) patch.repo = args.repo;
      // 角色只影响之后开工的施工单，不改步骤和进度，等拍板时也可以调整。
      if (roles) patch.rolesJson = JSON.stringify(roles);
      if (guarded || args.repo !== undefined || args.summary !== undefined || roles) patch.updatedAt = new Date();
      // Match the same [project] prefix as cardProject, including legacy villa cards.
      // Test at UPDATE time so a newly arrived card blocks a stale open panel.
      const noWaiting = sql`NOT EXISTS (
        SELECT 1 FROM workbench_cards WHERE status = 'waiting'
        AND COALESCE(NULLIF(CASE WHEN substr(title,1,1) = '[' AND instr(title, ']') > 2
          THEN trim(substr(title, 2, instr(title, ']') - 2)) END, ''), '粉色别墅') = ${row.name}
      )`;
      const [updated] = await db.update(projectsTable).set(patch)
        .where(and(eq(projectsTable.id, args.id), eq(projectsTable.revision, args.expectedRevision),
          guarded || args.archiveState !== undefined ? noWaiting : undefined))
        .returning();
      if (!updated) throw Error("项目已变化或有成果等你拍板，请刷新核对。");
      const out = projectRowToOut(updated);
      ctx.invalidateQueries(["workbenchCards"]);
      ctx.invalidateQueries(["workbenchProjects"]);
      if (roles) {
        const synced = await ctx.executePrivileged(privileged.workbenchProjectRoles, { project: updated.name, roles })
          .catch(() => ({ ok: false }));
        if (!synced.ok) throw Error("角色已保存在工作台，但还没同步到主机；新开工仍按旧分工。稍后再点一次保存。");
      }
      await exportWorkbenchQueue(ctx);
      return out;
    },
  }),

  reportWorkbenchStep: defineAction({
    description:
      "Host/agent reporting only: file one finished repo step as a workbench card that stops at a checkpoint until Jade decides. A change summary is required; Screenshots are internal review evidence only; never attach them to a card. ALL card copy (title/summary/reviewText/nextStep/nextIfNot) must be plain human language Jade can read at a glance: who did what, what she taps, what happens when she taps it. No jargon (pipeline/typecheck/import/commit/verify/P0/penalty/盲审/流水线/返修) — the server rejects cards containing it.",
    request: z.object({
      step: z.object({projectId:z.string(),id:z.string(),version:z.string(),index:z.number().int().positive()}).optional(),
      actor: z.string().trim().min(1).max(40),
      title: z.string().trim().min(1).max(120),
      summary: z.string().trim().min(1).max(2000),
      changedFiles: z.array(z.string().trim().min(1).max(300)).max(60).default([]),
      reviewBy: z.string().trim().max(40).optional(),
      reviewText: z.string().trim().max(4000).optional(),
      nextStep: z.string().trim().min(1).max(500),
      nextIfNot: z.string().trim().max(500).optional(),
      commitSha: z.string().trim().max(64).optional(),
      screenshot: z
        .object({
          dataBase64: z.string().min(1).max(2_800_000),
          mimeType: z.enum(["image/png", "image/jpeg", "image/webp"]),
          caption: z.string().trim().max(200).optional(),
        })
        .optional(),
    }),
    response: cardShape,
    privileged: [privileged.workbenchQueueExport],
    async handler(ctx, args) {
      // actor 白名单（审计 P0）：报卡人只能是团队成员，
      // 不能任意字符串伪造。owner 守卫之外再收一层。
      if (!["chii","gemini","grok","gpt-chat","gpt-astra","gpt","codex","小叽","叽","Gemini","Grok","GPT"].includes(args.actor))
        throw Error("报卡人不在团队名单里。");
      assertPlainWords({
        标题: args.title,
        说明: args.summary,
        评审: args.reviewText,
        下一步: args.nextStep,
        不做会怎样: args.nextIfNot,
      });
      if(args.screenshot)throw Error("截图只给内部评审，不能发到工作台。");
      if (args.step) {
        const [project] = await ctx.db<typeof schema>().select().from(projectsTable)
          .where(eq(projectsTable.id,args.step.projectId)).limit(1);
        if (!project || project.name !== cardProject(args.title) || args.step.version !== project.mapVersion ||
            parseProjectSteps(project.stepsJson)[args.step.index-1]?.id !== args.step.id)
          throw Error("项目或步骤已变化，请刷新后再提交成果。");
      }
      const id = `W-${crypto.randomUUID()}`;
      const [row] = await ctx
        .db<typeof schema>()
        .insert(table)
        .values({
          id,
          actor: args.actor,
          projectId:args.step?.projectId,stepId:args.step?.id,stepNumber:args.step?.index,stepVersion:args.step?.version,
          title: args.title,
          summary: args.summary,
          changedFiles: JSON.stringify(args.changedFiles),
          reviewBy: args.reviewBy ?? null,
          reviewText: args.reviewText ?? null,
          nextStep: args.nextStep,
          nextIfNot: args.nextIfNot ?? null,
          commitSha: args.commitSha ?? null,
          screenshotKey:null,
          screenshotCaption:null,
          status: "waiting",
          seen: 0,
        })
        .returning();
      if (!row) throw Error("卡没报上，再试一次。");
      ctx.invalidateQueries(["workbenchCards"]);
      await exportWorkbenchQueue(ctx);
      return toOut(ctx, row);
    },
  }),

  rewriteWorkbenchCardCopy: defineAction({
    description:
      "Host/agent only: rewrite an existing card's copy (title/summary/reviewText/nextStep/nextIfNot) into plain human language on waiting cards only. Changes require a new review. Same no-jargon rule as reporting a card.",
    request: z.object({
      id: z.string(),
      title: z.string().trim().min(1).max(120).optional(),
      summary: z.string().trim().min(1).max(2000).optional(),
      reviewText: z.string().trim().max(4000).optional(),
      nextStep: z.string().trim().min(1).max(500).optional(),
      nextIfNot: z.string().trim().max(500).optional(),
    }),
    response: cardShape,
    async handler(ctx, args) {
      assertPlainWords({
        标题: args.title,
        说明: args.summary,
        评审: args.reviewText,
        下一步: args.nextStep,
        不做会怎样: args.nextIfNot,
      });
      const original = await readRow(ctx, args.id);
      if (original.status !== "waiting") throw Error("已拍板的记录不能改写。");
      if (args.title && cardProject(args.title) !== cardProject(original.title)) throw Error("不能更换成果卡所属项目。");
      const patch: Partial<typeof table.$inferInsert> = {};
      if (args.title !== undefined) patch.title = args.title;
      if (args.summary !== undefined) patch.summary = args.summary;
      if (args.reviewText !== undefined) patch.reviewText = args.reviewText;
      if (args.nextStep !== undefined && args.nextStep !== original.nextStep) { patch.nextStep = args.nextStep; patch.effect = null; }
      if (args.nextIfNot !== undefined) patch.nextIfNot = args.nextIfNot;
      if (Object.entries(patch).every(([k, v]) => original[k as keyof typeof original] === v)) return toOut(ctx, original);
      patch.revision = original.revision + 1;
      patch.seen = 0;
      const [next] = await ctx
        .db<typeof schema>()
        .update(table)
        .set(patch)
        .where(and(eq(table.id, args.id), eq(table.revision, original.revision), eq(table.status, "waiting")))
        .returning();
      if (!next) throw Error("这张卡找不到了，刷新后再试。");
      ctx.invalidateQueries(["workbenchCards"]);
      return toOut(ctx, next);
    },
  }),

  markWorkbenchSeen: defineAction({
    description:
      "Mark one workbench card as seen by Jade. A card cannot be decided (continue/redirect) until it has been seen; pausing is always allowed.",
    request: z.object({ id: z.string(), expectedRevision: revision }),
    response: cardShape,
    async handler(ctx, args) {
      const row = await readRow(ctx, args.id);
      if (row.status !== "waiting" || row.revision !== args.expectedRevision) throw Error("内容已变化，请重新展开核对。");
      if (row.seen === 1) return toOut(ctx, row);
      const [next] = await ctx
        .db<typeof schema>()
        .update(table)
        .set({ seen: 1 })
        .where(and(eq(table.id, args.id), eq(table.revision, args.expectedRevision), eq(table.status, "waiting")))
        .returning();
      if (!next) throw Error("这张卡找不到了，刷新后再试。");
      ctx.invalidateQueries(["workbenchCards"]);
      return toOut(ctx, next);
    },
  }),

  decideWorkbenchCard: defineAction({
    description:
      "Jade decides one waiting workbench card: continue (run the proposed next step), redirect (requires her new-direction note), or pause (stop here for now). Continue/redirect are rejected while the card is unseen; there is no timeout, so an undecided card simply stays waiting. A successful decision (including note) is written ONLY to the host-local private decision outbox (never to public GitHub / room-journal) so the status bridge can ring the doorbell and wake Chii; if that write fails the card stays flagged pending and is retried on the next list read.",
    request: z.object({
      id: z.string(),
      expectedRevision: revision,
      decision: z.enum(["continue", "redirect", "pause"]),
      choices: z.array(z.object({
        index: z.number().int().nonnegative(), approved: z.boolean(), note: z.string().max(80),
      })).min(2).max(1000).optional(),
      note: z.string().trim().max(1000).optional(),
    }),
    response: cardShape,
    privileged: [privileged.workbenchDecision, privileged.workbenchQueueExport],
    async handler(ctx, args) {
      const row = await readRow(ctx, args.id);
      checkDecision(row, args);
      let checkedProjectRevision: number | undefined;
      if (args.decision !== "pause" && row.projectId && row.stepId && row.stepNumber) {
        const [project] = await ctx.db<typeof schema>().select().from(projectsTable)
          .where(eq(projectsTable.id,row.projectId)).limit(1);
        if (!project || project.mapVersion !== row.stepVersion ||
            parseProjectSteps(project.stepsJson)[row.stepNumber-1]?.id !== row.stepId)
          throw Error("步骤计划已变，请先停下并核对新版成果。");
        checkedProjectRevision = project.revision;
      }
      if (args.choices && (args.note || args.decision === "pause" ||
          (args.decision === "redirect") !== args.choices.some(c => !c.approved))) {
        throw Error("勾选结果和拍板操作不一致，请重新核对。");
      }
      if (args.note?.startsWith("逐条确认：")) throw Error("请直接勾选要放行的条目。");
      if (args.decision === "redirect" && !args.note && !args.choices) {
        throw Error("改方向要先写一句新方向是什么。");
      }
      const status =
        args.decision === "continue"
          ? ("continued" as const)
          : args.decision === "redirect"
            ? ("redirected" as const)
            : ("paused" as const);
      const savedNote = args.choices ? itemizedNote(row.summary, args.choices) : args.note?.trim() || null;
      const harvestKind = classifyHarvest(row, args.decision, savedNote);
      const [next] = await ctx
        .db<typeof schema>()
        .update(table)
        .set({
          status,
          seen: row.seen,
          directionNote: savedNote,
          decidedAt: new Date(),
          decisionEventPending: 1,
          harvestKind,
          harvestState: harvestKind ? "pending" : null,
        })
        .where(and(eq(table.id,args.id),eq(table.status,"waiting"),eq(table.revision,args.expectedRevision),
          checkedProjectRevision === undefined ? undefined : sql`EXISTS (
            SELECT 1 FROM workbench_projects WHERE id=${row.projectId} AND revision=${checkedProjectRevision})`,
          args.decision === "pause" ? undefined : eq(table.seen, 1)))
        .returning();
      if (!next) throw Error("项目或拍板状态已经变化，请刷新后再核对。");
      // 拍板已落库（主记录）；事件写出失败不回滚，pending 标记会
      // 在下次列表读取时补写。桥轮询到事件后敲门铃唤醒小叽。
      await sendDecisionEvent(ctx, next);
      const [fresh] = await ctx
        .db<typeof schema>()
        .select()
        .from(table)
        .where(eq(table.id, args.id))
        .limit(1);
      ctx.invalidateQueries(["workbenchCards"]);
      await exportWorkbenchQueue(ctx);
      return toOut(ctx, fresh ?? next);
    },
  }),

  answerWorkbenchHarvest: defineAction({
    description:
      "Jade answers the portfolio-harvest reminder on an already-decided card: keep （留这个） wakes Chii via the decision-event channel to file the decision capsule / milestone chapter into the Memory storyboard (images via Google Drive links only), optionally with her one-sentence designer note kept verbatim; skip （不用留） just records the choice and never nags again. Also allows manually keeping a decided card that got no automatic reminder. Never re-runs the card's next step.",
    request: z.object({
      id: z.string(),
      answer: z.enum(["keep", "skip"]),
      designerNote: z.string().trim().max(300).optional(),
    }),
    response: cardShape,
    privileged: [privileged.workbenchDecision],
    async handler(ctx, args) {
      const row = await readRow(ctx, args.id);
      if (row.status === "waiting") throw Error("这张卡还没拍板，先拍板再决定留不留。");
      if (row.harvestState === "kept" && args.answer === "keep") return toOut(ctx, row);
      const note = args.designerNote?.trim() ? args.designerNote.trim() : null;
      const [next] = await ctx
        .db<typeof schema>()
        .update(table)
        .set({
          harvestKind: row.harvestKind ?? "decision",
          harvestState: args.answer === "keep" ? "kept" : "skipped",
          designerNote: args.answer === "keep" ? (note ?? row.designerNote ?? null) : row.designerNote ?? null,
          harvestAt: new Date(),
        })
        .where(and(eq(table.id, args.id),
          row.harvestState === null ? sql`${table.harvestState} IS NULL` : eq(table.harvestState, row.harvestState)))
        .returning();
      if (!next) { // 并发已处理：读回现状，不重复唤醒（审计 P2）
        const fresh = await readRow(ctx, args.id);
        return toOut(ctx, fresh);
      }
      if (args.answer === "keep" && row.harvestState !== "kept") await sendHarvestEvent(ctx, next);
      ctx.invalidateQueries(["workbenchCards"]);
      return toOut(ctx, next);
    },
  }),
};
