import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const members = sqliteTable("members", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  animal: text("animal", { enum: ["chick", "gemini", "grok", "codex"] }).notNull(),
  status: text("status", { enum: ["working", "idle"] })
    .notNull()
    .default("idle"),
  /** 蓝绿灯：working 时 self=成员自己在跑（绿灯），delegated=只有派出去的
   *  子线程在跑（蓝灯）；idle 时为 null。由 setMemberStatus 随状态一起写。 */
  activity: text("activity", { enum: ["self", "delegated"] }),
  task: text("task").notNull().default(""),
  sort: integer("sort").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/** Completed tasks kept as yard souvenirs / warehouse milestones. */
export const milestones = sqliteTable("milestones", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  memberId: text("member_id").notNull(),
  text: text("text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/**
 * P3 统一事件总线的持久化事件：setMemberStatus 在派活、换任务、
 * 完成时写入，协议只暴露 {id, agent, title, type, status}。
 * createdAt 仅供服务端排序/维护，不进入前端协议。
 */
export const taskEvents = sqliteTable(
  "task_events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    agent: text("agent").notNull(),
    title: text("title").notNull().default(""),
    type: text("type", {
      enum: ["kitchen", "bookshelf", "desk", "meeting", "workstation"],
    })
      .notNull()
      .default("workstation"),
    status: text("status", { enum: ["working", "done", "stuck"] }).notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [index("task_events_agent_id_idx").on(table.agent, table.id)],
);

export const activity = sqliteTable("activity", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  memberId: text("member_id").notNull(),
  text: text("text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Private round-table archives never leave app.db. Atomic compare-and-swap by revision.
export const privateProjects = sqliteTable("private_projects", {
  id: text("id").primaryKey(),
  revision: integer("revision").notNull(),
  payload: text("payload").notNull(),
});

export const privateDebates = sqliteTable("private_debates",{
  id:text("id").primaryKey(),revision:integer("revision").notNull(),payload:text("payload").notNull(),
});

/**
 * 工作台卡片：成员在仓库里做完一步、评审完，由叽（或成员本人经叽）
 * 报一张卡进来。卡点规则：status=waiting 就是真停住，没有超时字段、
 * 没有自动继续路径；Jade 点继续/改方向/先停才变状态。seen=0 的卡
 * 服务端拒绝拍板（未看过不许继续）。截图可选，只在画面相关步骤带，
 * 字节存 ctx.blobs，这里只存 key。
 */
export const workbenchCards = sqliteTable("workbench_cards", {
  id: text("id").primaryKey(),
  actor: text("actor").notNull(),
  title: text("title").notNull(),
  /** 改动说明：这一步改了什么，人话一句到几句。必填，报卡时没说明不算交付。 */
  summary: text("summary").notNull(),
  /** 改动文件列表，JSON 数组字符串。 */
  changedFiles: text("changed_files").notNull().default("[]"),
  reviewBy: text("review_by"),
  reviewText: text("review_text"),
  nextStep: text("next_step").notNull().default(""),
  nextIfNot: text("next_if_not"),
  commitSha: text("commit_sha"),
  screenshotKey: text("screenshot_key"),
  screenshotCaption: text("screenshot_caption"),
  status: text("status", { enum: ["waiting", "continued", "redirected", "paused"] })
    .notNull()
    .default("waiting"),
  seen: integer("seen").notNull().default(0),
  /** 拍板事件待补写：decide 时先置 1，事件成功追加到 room-journal 分支的
   *  workbench-decisions.json 后清 0；GitHub 写失败不丢拍板（DB 是主记录），
   *  列表读取等下次机会会重试补写 pending=1 的卡。 */
  decisionEventPending: integer("decision_event_pending").notNull().default(0),
  directionNote: text("direction_note"),
  /** 作品集收割提醒（2026-12-16 Jade 选「接上」）：拍板后自动判断。
   *  kind=milestone 里程碑卡，顺口问一句设计手记；kind=decision 带方案
   *  对比/取舍的拍板，提醒留进故事板。state=pending 等 Jade 点
   *  「留这个/不用留」，kept 已留（唤醒小叽收进 Memory 故事板），
   *  skipped 不用留。普通小卡 kind 为空，不打扰。 */
  harvestKind: text("harvest_kind", { enum: ["milestone", "decision"] }),
  harvestState: text("harvest_state", { enum: ["pending", "kept", "skipped"] }),
  /** Jade 随口留的设计手记原话（里程碑问的，选填，原样保存）。 */
  designerNote: text("designer_note"),
  harvestAt: integer("harvest_at", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
});

/**
 * 工作台项目台账：登记新建项目与录入已有项目（含步骤地图与当前步）。
 * 供工作台顶部 GPS 坐标条、项目切换栏与主机侧步骤地图双向同步使用；
 * 仅做进度管理与项目登记，不替代拍板卡，也不恢复派活入口。
 */
export const workbenchProjects = sqliteTable("workbench_projects", {
  id: text("id").primaryKey(),
  name: text("name").notNull().unique(),
  repo: text("repo").notNull().default(""),
  summary: text("summary").notNull().default(""),
  origin: text("origin", { enum: ["new", "imported"] })
    .notNull()
    .default("new"),
  runMode: text("run_mode", { enum: ["major-project", "daily-direct"] })
    .notNull()
    .default("major-project"),
  status: text("status", { enum: ["active", "paused", "done"] })
    .notNull()
    .default("active"),
  currentStep: integer("current_step").notNull().default(1),
  totalSteps: integer("total_steps").notNull().default(1),
  /** 步骤列表 JSON：[{index, id, title, owner?, done?}] */
  stepsJson: text("steps_json").notNull().default("[]"),
  currentOwner: text("current_owner").notNull().default("chii"),
  milestoneInterval: integer("milestone_interval").notNull().default(3),
  completedSinceMilestone: integer("completed_since_milestone").notNull().default(0),
  milestonePendingApproval: integer("milestone_pending_approval").notNull().default(0),
  mapVersion: text("map_version").notNull().default("v1"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Single-person dispatch receipts are private to the space. Revision guards every transition.
export const dispatchTasks=sqliteTable("dispatch_tasks",{
 id:text("id").primaryKey(),memberId:text("member_id",{enum:["chii","gemini","grok","gpt-chat","gpt-astra"]}).notNull(),task:text("task").notNull(),
 state:text("state",{enum:["queued","approval","ready","web_wait","starting","running","web_sent","stopping","done","failed","timeout","cancelled"]}).notNull(),
 risk:text("risk").notNull(),brief:text("brief").notNull(),result:text("result").notNull(),createdAt:integer("created_at").notNull(),updatedAt:integer("updated_at").notNull(),revision:integer("revision").notNull(),
});
