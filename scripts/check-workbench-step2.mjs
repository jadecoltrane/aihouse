// Run with Bun 1.3.10. Uses an isolated in-memory DB, never the live app.db.
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import * as schema from "../server/src/schema.ts";
import { listWorkbenchMeetings, createWorkbenchMeeting, generateWorkbenchOpinions, decideWorkbenchMeeting, draftFromWorkbenchMeeting } from "../server/src/meeting-store.ts";
import { OWNER_OPTIONS, ownerSeat, ownerRoute } from "../client/src/workbenchOwners.ts";
import { CHAT_MEMBER_IDS } from "../server/src/daily-chat-core.mjs";

const root = new URL("../", import.meta.url);
const read = path => readFileSync(new URL(path, root), "utf8");
const sql = new Database(":memory:");
sql.exec("PRAGMA foreign_keys=ON");
const migrations = readdirSync(new URL("drizzle/", root)).filter(f => /^\d{4}.*\.sql$/.test(f)).sort();
const step2 = "0018_workbench_meetings.sql";
assert.ok(migrations.includes(step2));
for (const migration of migrations.filter(f => f < step2)) sql.exec(read("drizzle/" + migration));
sql.exec(`
  INSERT INTO workbench_projects (id,name,status,current_step,total_steps,current_owner,steps_json,created_at,updated_at)
  VALUES ('p1','仍在推进','active',2,5,'gpt-chat','[{"title":"一步","owner":"gpt-chat"}]',1,2),
         ('p2','暂挂项目','paused',1,3,'gpt-astra','[{"title":"一步","owner":"gpt-astra"}]',1,2),
         ('p3','已经结项','done',3,3,'gemini','[]',1,2);
  INSERT INTO workbench_cards (id,actor,title,summary,status,seen,created_at) VALUES ('w1','gpt-chat','[仍在推进] 第 2 步','待确认','waiting',0,1);
  INSERT INTO private_projects VALUES ('old-round',1,'{"old":true}');
  INSERT INTO private_debates VALUES ('old-debate',1,'{"old":true}');
`);
const tableNames = sql.query("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all().map(x => x.name);
const oldRows = tableNames.map(name => [name, sql.query(`SELECT * FROM "${name}"`).all()]);
sql.exec(read("drizzle/" + step2));
for (const [name, rows] of oldRows) {
  const actual = sql.query(`SELECT * FROM "${name}" /* after migration */`).all();
  if (name === "workbench_projects") {
    assert.ok(actual.every(row => row.archive_state === null));
    assert.deepEqual(actual.map(({ archive_state, ...row }) => row), rows);
  } else assert.deepEqual(actual, rows);
}
assert.equal(sql.query("PRAGMA foreign_key_check").all().length, 0);
sql.exec("UPDATE workbench_projects SET archive_state='sealed' WHERE id='p2'");
assert.deepEqual(sql.query("SELECT status,current_step,current_owner,archive_state FROM workbench_projects WHERE id='p2'").get(),
  {status:"paused",current_step:1,current_owner:"gpt-astra",archive_state:"sealed"});

assert.deepEqual(OWNER_OPTIONS.map(x => x.id), CHAT_MEMBER_IDS);
assert.deepEqual(OWNER_OPTIONS.map(x => x.label), ["小叽", "Gemini", "Grok", "GPT"]);
for (const route of ["gpt-chat","gpt-astra"]) {
  assert.equal(ownerSeat(route), "gpt");
  assert.equal(ownerRoute(ownerSeat(route), route), route);
}
assert.equal(ownerSeat("gemini-web"), "gemini");
assert.equal(ownerRoute("gemini", "gemini-web"), "gemini-web");
assert.equal(ownerRoute("gpt", "chii"), "gpt-astra");
assert.equal(ownerSeat("claude"), "");
assert.throws(() => ownerRoute("claude"));

const db = drizzle(sql, { schema });
const ctx = { db: () => db };
const id = crypto.randomUUID();
const topic = { id, question: "给学习项目增加一个复习页吗？" };
const meeting = await createWorkbenchMeeting(ctx, topic);
assert.equal(meeting.conclusion, null);
assert.deepEqual(meeting.opinions, []);
assert.deepEqual(await createWorkbenchMeeting(ctx, topic), meeting);
await assert.rejects(() => createWorkbenchMeeting(ctx, {...topic, question:"另一个题"}));
await assert.rejects(() => decideWorkbenchMeeting(ctx, {id, conclusion:"做"}));
await assert.rejects(() => draftFromWorkbenchMeeting(ctx, {id, kind:"project"}));
await assert.rejects(() => draftFromWorkbenchMeeting(ctx, {id, kind:"todo"}));
await assert.rejects(() => generateWorkbenchOpinions(ctx, id, async () => { throw Error("network failure"); }));
assert.deepEqual((await listWorkbenchMeetings(ctx)).meetings[0], meeting);
await assert.rejects(() => generateWorkbenchOpinions(ctx, id, async () => [{memberId:"gpt", content:"赞成。"}]));
assert.deepEqual((await listWorkbenchMeetings(ctx)).meetings[0], meeting);
const replies = CHAT_MEMBER_IDS.map(memberId => ({ memberId, content: memberId === "chii" ? "主人~，先做简单的复习。" : "先确认范围和时间。" }));
let calls=0;
const generate=async question => { calls++; assert.equal(question,topic.question); return replies; };
const withOpinions = await generateWorkbenchOpinions(ctx,id,generate);
assert.deepEqual(withOpinions.opinions,replies);
assert.equal(withOpinions.conclusion,null);
assert.deepEqual(await generateWorkbenchOpinions(ctx,id,generate),withOpinions);
assert.equal(calls,1);
const conclusion = "先做简单的复习页。";
const decided = await decideWorkbenchMeeting(ctx,{id,conclusion});
assert.equal(decided.conclusion,conclusion);
assert.deepEqual(await decideWorkbenchMeeting(ctx,{id,conclusion}),decided);
await assert.rejects(() => decideWorkbenchMeeting(ctx,{id,conclusion:"另一个决定"}));
const project = await draftFromWorkbenchMeeting(ctx,{id,kind:"project"});
assert.equal(project.projectDraft.summary,conclusion);
assert.equal(project.todoDraft,null);
const both = await draftFromWorkbenchMeeting(ctx,{id,kind:"todo"});
assert.deepEqual(both.todoDraft,{title:topic.question,body:conclusion});
assert.deepEqual(await draftFromWorkbenchMeeting(ctx,{id,kind:"project"}),both);
assert.deepEqual(await draftFromWorkbenchMeeting(ctx,{id,kind:"todo"}),both);
assert.deepEqual((await listWorkbenchMeetings(ctx)).meetings[0],both);
// Independent sessions cannot overwrite someone else's completed opinion array.
const id2 = crypto.randomUUID();
await createWorkbenchMeeting(ctx,{id:id2,question:"第二个话题"});
let release;
const first = generateWorkbenchOpinions(ctx,id2,() => new Promise(resolve => {release=resolve;}));
while (!release) await Promise.resolve();
const second = await generateWorkbenchOpinions(ctx,id2,async()=>replies);
release(replies.map(r=>({...r,content:r.content+" 另一版。"})));
assert.deepEqual(await first,second);
// Neither meeting operations nor sealing change real queue, legacy data or card decisions.
for (const [name, rows] of oldRows) {
  if (name === "workbench_projects") continue;
  assert.deepEqual(sql.query(`SELECT * FROM "${name}"`).all(),rows);
}
assert.equal(sql.query("SELECT count(*) n FROM workbench_projects").get().n,3);
assert.throws(()=>sql.exec("INSERT INTO workbench_meetings (id,question,created_at,conclusion) VALUES ('bad','bad',1,'not allowed')"));
assert.throws(()=>sql.exec("INSERT INTO workbench_meetings (id,question,created_at,todo_draft_json) VALUES ('bad','bad',1,'{}')"));
console.log("PASS: 0018 preserves prior rows and routing, separate archive shelf, four owner seats, persistent meeting opinions/conclusion/drafts, manual retry and idempotency, no queue or project side effects");

const workbench = read("client/src/Workbench.tsx");
const agenda = read("client/src/Agenda.tsx");
const actions = read("server/src/meetings.ts");
const store = read("server/src/meeting-store.ts");
const server = read("server/src/workbench.ts");
assert.doesNotMatch(workbench,/CompanionStrip|WorkbenchGpsBar|录入已有项目|api\.getMemberStatus/);
assert.match(workbench,/archiveState === "ongoing"/);
assert.match(workbench,/archiveState === "sealed"/);
assert.match(workbench,/historyOpen && <ProjectHistory/);
assert.match(workbench,/api\.listWorkbenchHistory/);
assert.match(workbench,/origin: "new"/);
assert.match(workbench,/ownerRoute\(e.target.value, project.currentOwner\)/);
assert.match(workbench,/PROJECT_CATEGORY_LABEL/);
assert.match(workbench,/projectCategoryLabel\(project\)/);
assert.match(workbench,/projectCategoryLabel\(p\)/);
assert.match(workbench,/登记本步完成/);
assert.match(workbench,/project.currentStep \+ 1/);
assert.match(workbench,/status: "done", confirmProgress: true/);
assert.match(workbench,/expectedRevision: card.revision/);
assert.match(workbench,/expectedRevision: project.revision/);
assert.match(workbench,/step.index < project.currentStep && !locked/);
assert.doesNotMatch(workbench,/step.index < project.currentStep && \(\s*<button\s+type="button"\s+className="wb-step-set"/);
assert.match(workbench,/带着这步去聊/);
assert.match(workbench,/onStepChat\(stepChatMember, stepChatDraft\)/);
assert.match(workbench,/第 \$\{currentItem.index\} 步/);
assert.doesNotMatch(read("client/src/workbench.css"),/\.wb-expand\{[^}]*text-decoration:underline/);
assert.doesNotMatch(read("client/src/roomJournal.css"),/\.room-expand\{[^}]*text-decoration:underline/);
assert.match(server,/row\.archiveState \?\? \(row\.status === "done"/);
assert.match(server,/where\(eq\(table.status, "waiting"\)\)/);
assert.match(server,/listWorkbenchHistory: defineAction/);
assert.match(actions,/ctx\.inference\.complete\(/);
assert.doesNotMatch(actions+store,/executePrivileged\(|createDispatchTask\(|registerWorkbenchProject\(|fetch\(|room-journal|setTimeout\(/);
assert.doesNotMatch(agenda,/api\.(?:createRoundTable|createDebate|createDispatchTask|registerWorkbenchProject)\(/);
assert.match(agenda,/旧圆桌和辩论记录/);
assert.match(agenda,/api\.listDebates\(\{ archiveOnly: true \}\)/);
assert.match(read("client/src/DebatePanel.tsx"),/api\.readDebate\(\{id,archiveOnly:true\}\)/);
assert.match(read("server/src/debates-space.ts"),/else if\(!pullOnly&&/);
assert.doesNotMatch(read("client/src/villaPicking.ts"),/label:"别墅手账"/);
assert.match(agenda,/onProjectDraft\(meeting.projectDraft\)/);
assert.equal((read("client/src/VillaDrawer.tsx").match(/<WorkbenchPanel/g)??[]).length,1);
console.log("PASS: workbench navigation, archive scope and private meeting source guards");
sql.close();
