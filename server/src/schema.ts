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

// Single-person dispatch receipts are private to the space. Revision guards every transition.
export const dispatchTasks=sqliteTable("dispatch_tasks",{
 id:text("id").primaryKey(),memberId:text("member_id",{enum:["chii","gemini","grok","gpt-chat","gpt-astra"]}).notNull(),task:text("task").notNull(),
 state:text("state",{enum:["queued","approval","ready","web_wait","starting","running","web_sent","stopping","done","failed","timeout","cancelled"]}).notNull(),
 risk:text("risk").notNull(),brief:text("brief").notNull(),result:text("result").notNull(),createdAt:integer("created_at").notNull(),updatedAt:integer("updated_at").notNull(),revision:integer("revision").notNull(),
});
