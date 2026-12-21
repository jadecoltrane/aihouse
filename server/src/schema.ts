import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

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

/**
 * 工作台卡片：成员在仓库里做完一步、评审完，由叽（或成员本人经叽）
 * 报一张卡进来。卡点规则：status=waiting 就是真停住，没有超时字段、
 * 没有自动继续路径；Jade 点继续/改方向/先停才变状态。seen=0 的卡
 * 服务端拒绝拍板（未看过不许继续）。截图可选，只在画面相关步骤带，
 * 字节存 ctx.blobs，这里只存 key。
 */
export const workbenchCards = sqliteTable("workbench_cards", {
  projectId: text("project_id"),
  stepId: text("step_id"),
  stepNumber: integer("step_number"),
  stepVersion: text("step_version"),
  effect: text("effect"),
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
  revision: integer("revision").notNull().default(1),
  seen: integer("seen").notNull().default(0),
  /** 拍板事件待补写：decide 时先置 1，事件成功写入主机本地私有通道
   *  workbench-decision-outbox.json 后清 0（绝不进公开 GitHub 分支）；
   *  写入失败不丢拍板（DB 是主记录），列表读取等下次机会会重试补写。 */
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
}, t => [index("workbench_card_step").on(t.projectId,t.stepVersion,t.stepId)]);

// One private projection for read-only workbench clients; only the sync
// actions acquire the lease and write this table.
export const workbenchSyncSnapshot = sqliteTable("workbench_sync_snapshot", {
  id: integer("id").primaryKey(),
  leaseToken: text("lease_token"),
  leaseUntil: integer("lease_until").notNull().default(0),
  updatedAt: integer("updated_at").notNull().default(0),
  snapshotJson: text("snapshot_json").notNull().default("{}"),
});

// 最近提交动态（Jade 2026-12-21）：仓库每次提交都进账本，
// 不管从对话派活、builder 还是外部 AI 推送来；刷新进度时
// 经 privileged 读 git log 同步进来，派发回执另算不混。
export const workbenchCommits = sqliteTable("workbench_commits", {
  sha: text("sha").primaryKey(),
  author: text("author").notNull(),
  subject: text("subject").notNull(),
  area: text("area").notNull().default(""),
  // 多仓库提交动态（2026-12-21）：项目-仓库对应只从工作台
  // 项目登记派生，同步时把项目名与仓库一并落账。
  project: text("project").notNull().default(""),
  repo: text("repo").notNull().default(""),
  committedAt: integer("committed_at").notNull(),
  syncedAt: integer("synced_at").notNull().default(0),
}, t => [index("workbench_commit_time").on(t.committedAt)]);

/** 协作队列导出状态（单行 id=1）：工作台单一源自动导出到
 *  Memory 仓库 Meta/collaboration/协作队列.md 的最近结果，
 *  失败明说不静默（2026-12-21 Jade 批准队列改造）。 */
export const workbenchQueueExport = sqliteTable("workbench_queue_export", {
  id: integer("id").primaryKey(),
  at: integer("at").notNull().default(0),
  ok: integer("ok").notNull().default(0),
  detail: text("detail").notNull().default(""),
});

// Local navigation journal, never the authority for executing a decision.
export const workbenchChanges = sqliteTable("workbench_changes", {
  seq: integer("seq").primaryKey({autoIncrement:true}),
  project: text("project").notNull(),
  label: text("label").notNull(),
  cardId: text("card_id"),
  at: integer("at").notNull(),
}, t => [index("workbench_change_project").on(t.project,t.seq)]);

/**
 * 工作台项目台账：登记新建项目与录入已有项目（含步骤地图与当前步）。
 * 供工作台顶部 GPS 坐标条、项目切换栏与主机侧步骤地图双向同步使用；
 * 只做进度管理、项目登记和角色分工；登记不派活，派活走 dispatch_tasks 并需 Jade 明确确认，也不替代拍板卡。
 */
export const workbenchProjects = sqliteTable("workbench_projects", {
  pinned: integer("pinned").notNull().default(0),
  pauseReason: text("pause_reason").notNull().default(""),
  criteriaJson: text("criteria_json").notNull().default("[]"),
  completionJson: text("completion_json"),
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
  // Separate shelf placement from step progress. Null keeps the old status
  // classification until Jade or Chii explicitly assigns a shelf.
  revision: integer("revision").notNull().default(1),
  hostUpdatedMs: integer("host_updated_ms"),
  ownerOverride: integer("owner_override").notNull().default(0),
  archiveState: text("archive_state", { enum: ["ongoing", "sealed"] }),
  currentStep: integer("current_step").notNull().default(1),
  totalSteps: integer("total_steps").notNull().default(1),
  /** 步骤列表 JSON：[{index, id, title, owner?, done?}] */
  stepsJson: text("steps_json").notNull().default("[]"),
  currentOwner: text("current_owner").notNull().default("chii"),
  /** 角色表 JSON：{builder, architect, artist, reviewer, translator}；缺项按 project-roles.mjs 默认值补齐。 */
  rolesJson: text("roles_json").notNull().default("{}"),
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
 // 工作台派发时由浏览器生成的稳定请求号；同号只建一单（部分唯一索引，旧行为空）。
 requestId:text("request_id"),project:text("project").notNull().default(""),
},t=>[uniqueIndex("dispatch_tasks_request_id").on(t.requestId).where(sql`request_id IS NOT NULL`)]);

// Each conversation is isolated. Store one complete, validated reply array per
// turn atomically rather than partially saving individual model responses.
export const dailyChatConversations = sqliteTable("daily_chat_conversations", {
  id: text("id", { enum: ["group", "chii", "gemini", "grok", "gpt"] }).primaryKey(),
  createdAt: integer("created_at").notNull(),
  generation: integer("generation").notNull().default(0),
  clearedAt: integer("cleared_at").notNull().default(0),
}, (table) => [
  check("daily_chat_conversation_id_check", sql`${table.id} IN ('group','chii','gemini','grok','gpt')`),
]);
export const dailyChatTurns = sqliteTable("daily_chat_turns", {
  seq: integer("seq").primaryKey({ autoIncrement: true }),
  requestId: text("request_id").notNull().unique(),
  conversationId: text("conversation_id", { enum: ["group", "chii", "gemini", "grok", "gpt"] })
    .notNull().references(() => dailyChatConversations.id, { onDelete: "cascade" }),
  message: text("message").notNull(),
  generation: integer("generation").notNull().default(0),
  kind: text("kind", { enum: ["jade", "catchup_group", "catchup_direct", "scheduled_group", "scheduled_direct", "work_record"] }).notNull().default("jade"),
  unreadCount: integer("unread_count").notNull().default(0),
  status: text("status", { enum: ["queued", "generating", "failed", "complete"] }).notNull(),
  attemptId: text("attempt_id").notNull(),
  repliesJson: text("replies_json").notNull().default("[]"),
  replyTimesJson: text("reply_times_json").notNull().default("[]"),
  /** 已读计划 {memberId: readAtMs}：发送时按真人随机延迟落库。 */
  readPlanJson: text("read_plan_json").notNull().default("{}"),
  readyAt: integer("ready_at"),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
  completedAt: integer("completed_at"),
}, (table) => [
  check("daily_chat_message_check", sql`
    (${table.kind} IN ('jade','work_record') AND length(trim(${table.message})) BETWEEN 1 AND 2000) OR
    (${table.kind} IN ('catchup_group','scheduled_group') AND ${table.conversationId} = 'group' AND ${table.message} = '') OR
    (${table.kind} IN ('catchup_direct','scheduled_direct') AND ${table.conversationId} <> 'group' AND ${table.message} = '')
  `),
  check("daily_chat_unread_check", sql`${table.unreadCount} BETWEEN 0 AND 8 AND ${table.unreadCount} <= CASE WHEN ${table.kind} = 'work_record' THEN 1 ELSE json_array_length(${table.repliesJson}) END`),
  check("daily_chat_status_check", sql`${table.status} IN ('queued','generating','failed','complete')`),
  check("daily_chat_replies_json_check", sql`json_valid(${table.repliesJson}) AND json_type(${table.repliesJson}) = 'array'`),
  check("daily_chat_updated_check", sql`${table.updatedAt} >= ${table.createdAt}`),
  check("daily_chat_completed_check", sql`${table.completedAt} IS NULL OR ${table.completedAt} >= ${table.createdAt}`),
  check("daily_chat_queue_check", sql`${table.status} <> 'queued' OR (${table.kind} = 'jade' AND ${table.readyAt} IS NOT NULL)`),
  check("daily_chat_reply_times_check", sql`json_valid(${table.replyTimesJson}) AND json_type(${table.replyTimesJson}) = 'array'`),
  check("daily_chat_round_check", sql`
    (${table.status} = 'complete' AND ${table.completedAt} IS NOT NULL AND (
      (${table.kind} = 'work_record' AND ${table.conversationId} = 'group' AND json_array_length(${table.repliesJson}) = 0) OR
      (${table.kind} <> 'work_record' AND ${table.conversationId} = 'group' AND json_array_length(${table.repliesJson}) BETWEEN 1 AND 8) OR
      (${table.kind} <> 'work_record' AND ${table.conversationId} <> 'group' AND json_array_length(${table.repliesJson}) BETWEEN 1 AND 2)
    ) AND (json_array_length(${table.replyTimesJson}) = 0 OR json_array_length(${table.replyTimesJson}) = json_array_length(${table.repliesJson})))
    OR (${table.kind} <> 'work_record' AND ${table.status} <> 'complete' AND ${table.completedAt} IS NULL AND json_array_length(${table.repliesJson}) = 0 AND json_array_length(${table.replyTimesJson}) = 0)
  `),
  index("daily_chat_arrived_idx").on(table.conversationId, table.seq).where(sql`${table.unreadCount} > 0`),
  index("daily_chat_turns_conversation_seq_idx").on(table.conversationId, table.seq),
  uniqueIndex("daily_chat_turns_generating_idx").on(table.conversationId).where(sql`${table.status} = 'generating'`),
  uniqueIndex("daily_chat_turns_queued_idx").on(table.conversationId).where(sql`${table.status} = 'queued'`),
]);

// Individual Jade messages keep their own identity and timestamp even when
// several are batched into one model call. The migration's insert trigger
// atomically assigns each message to exactly one queued round.
export const dailyChatInputs = sqliteTable("daily_chat_inputs", {
  requestId: text("request_id").primaryKey(),
  conversationId: text("conversation_id", { enum: ["group", "chii", "gemini", "grok", "gpt"] }).notNull()
    .references(() => dailyChatConversations.id, { onDelete: "cascade" }),
  generation: integer("generation").notNull(),
  message: text("message").notNull(),
  createdAt: integer("created_at").notNull(),
  attachmentName: text("attachment_name"),
  attachmentData: text("attachment_data"),
  // 历史 Jade 语音条（发语音入口与转写 2026-12-21 晚已撤，
  // Jade 拍板不需要）：列保留只为已发语音条还能播放，
  // 新消息不再写入。清空删行即删净。
  voiceData: text("voice_data"),
  voiceMime: text("voice_mime"),
  voiceDuration: integer("voice_duration"),
  turnSeq: integer("turn_seq").references(() => dailyChatTurns.seq, { onDelete: "cascade" }),
}, table => [
  index("daily_chat_inputs_turn_idx").on(table.turnSeq, table.createdAt),
  index("daily_chat_inputs_recent_idx").on(table.conversationId, table.generation, table.createdAt),
]);

export const dailyChatScheduleStatus = sqliteTable("daily_chat_schedule_status", {
  id: integer("id").primaryKey(),
  lastSuccessMs: integer("last_success_ms").notNull(),
});

// Content-free claims deliberately survive chat reset, so clearing cannot bypass frequency limits.
export const dailyChatFrequency = sqliteTable("daily_chat_frequency", {
  claimKey: text("claim_key").primaryKey(),
  channel: text("channel", { enum: ["group", "chii", "gemini", "grok", "gpt"] }).notNull(),
  claimedAt: integer("claimed_at").notNull(),
}, table => [
  check("daily_chat_frequency_channel_check", sql`${table.channel} IN ('group','chii','gemini','grok','gpt')`),
  index("daily_chat_frequency_channel_time_idx").on(table.channel, table.claimedAt),
]);

// Private meeting topics, complete simulated opinions, Jade's explicit
// conclusion and optional draft conversions. No host wake or public writes.
export const workbenchMeetings = sqliteTable("workbench_meetings", {
  id: text("id").primaryKey(),
  question: text("question").notNull(),
  createdAt: integer("created_at").notNull(),
  opinionsJson: text("opinions_json"),
  conclusion: text("conclusion"),
  decidedAt: integer("decided_at"),
  projectDraftJson: text("project_draft_json"),
  todoDraftJson: text("todo_draft_json"),
}, (table) => [
  check("meeting_conclusion_requires_opinions", sql`${table.conclusion} IS NULL OR ${table.opinionsJson} IS NOT NULL`),
  check("meeting_drafts_require_conclusion", sql`(${table.projectDraftJson} IS NULL AND ${table.todoDraftJson} IS NULL) OR ${table.conclusion} IS NOT NULL`),
]);
