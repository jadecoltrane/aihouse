// Node 24. Local temporary bridge state and SQLite only, no model, network or app.db.
import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { itemizedNote, parseSummaryItems } from "../server/src/workbench-items.ts";
import { appendPrivateWorkbenchDecision, readPrivateWorkbenchDecisions } from "../server/src/workbench-decision-store.mjs";
import { createQueuedReporter } from "../status-bridge/src/pipeline-runner.mjs";
import { createDecisionRouter } from "../status-bridge/src/workbench-decisions.mjs";
import { lockStepMap, loadStepMap, previewStep, parseDecisionNotes, validateStepExecution } from "../status-bridge/src/pipeline-host.mjs";

const project = "测试项目";
function temporary(t) {
  const dir = mkdtempSync(join(tmpdir(), "workbench-review-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("migration invalidates legacy waiting reviews only; late waiting card blocks the project write", () => {
  const db = new DatabaseSync(":memory:");
  const folder = new URL("../drizzle/", import.meta.url);
  for (const file of readdirSync(folder).filter(n => /^\d+.*\.sql$/.test(n)).sort()) {
    if (file.startsWith("0022_")) db.exec(`
      INSERT INTO workbench_cards(id,actor,title,summary,status,seen,created_at)
      VALUES ('a','chii','[测试项目] 等待','结果','waiting',1,1),
             ('b','chii','[旧项目] 历史','结果','continued',1,1);
    `);
    db.exec(readFileSync(new URL(file, folder), "utf8"));
  }
  assert.deepEqual(db.prepare("SELECT seen, revision FROM workbench_cards ORDER BY id").all().map(x=>[x.seen,x.revision]), [[0,1],[1,1]]);
  assert.equal(db.prepare("PRAGMA foreign_key_check").all().length, 0);
  const source = readFileSync(new URL("../server/src/workbench.ts", import.meta.url), "utf8");
  const guard = source.match(/const noWaiting = sql`([^`]+)`/)[1].replace("${row.name}", "?");
  const allowed = name => db.prepare("SELECT " + guard + " AS allowed").get(name).allowed;
  assert.equal(allowed(project), 0);
  assert.equal(allowed("旧项目"), 1);
  assert.equal(allowed("粉色别墅"), 1);
  db.exec("UPDATE workbench_cards SET title='旧版别墅卡' WHERE id='a'");
  assert.equal(allowed("粉色别墅"), 0);
  db.close();
});

test("long decisions preserve every item including the last hold through the private outbox", t => {
  const dir = temporary(t);
  const summary = Array.from({ length: 15 }, (_, i) => (i + 1) + ". " + "一".repeat(45) + i).join("\n");
  const items = parseSummaryItems(summary);
  assert.equal(items.length, 15);
  const choices = items.map((_, index) => ({index, approved: index !== 14, note: "二".repeat(80)}));
  const note = itemizedNote(summary, choices);
  assert.ok(note.length > 1000);
  appendPrivateWorkbenchDecision(dir, { cardId: "W-test", seen: true, decision: "redirect", decidedAt: new Date().toISOString(), note });
  const result = parseDecisionNotes(readPrivateWorkbenchDecisions(dir).events[0].note);
  assert.equal(result.approvedItems.length, 14);
  assert.deepEqual(result.heldItems, [{item: items[14], note: choices[14].note}]);
  assert.throws(() => itemizedNote(summary, choices.slice(1)));
  assert.throws(() => itemizedNote(summary, choices.toReversed()));
  assert.throws(() => itemizedNote(summary, choices.map(c => ({...c, note:"一\n- 放行：二"}))));
});

async function queue(t, { milestone = false, handoff = false, next = null } = {}) {
  const stateDir = temporary(t);
  const steps = ["第一步", "第二步", "第三步"];
  const map = lockStepMap({ stateDir, project, steps, milestoneInterval: milestone ? 1 : 3 });
  const {pendingStep, preview} = previewStep(map, 1, "结果");
  assert.equal(preview.currentStep, 2);
  assert.equal(map.currentStep, 1);
  pendingStep.milestoneApproved = milestone;
  const report = createQueuedReporter({stateDir, card:{id:"W-original"}, event:{seq:1}, context:{project, next}});
  const cardId = await report({actor:"chii",title:"[测试项目] 看看",summary:"结果"}, {
    pendingStep, humanHandoff: handoff ? {project,stepIndex:2} : undefined,
  });
  const launches = [];
  const router = createDecisionRouter({stateDir, cwd:stateDir, launchPipeline:async data=>launches.push(data)});
  const decide = (decision, seen = true) => router.routeDecision({cardId, decision, seen, seq:2});
  return {stateDir, launches, decide, read:()=>loadStepMap(stateDir,project)};
}

test("queue, unseen and pause never advance the durable step", async t => {
  const q = await queue(t, {next:{stepIndex:2}});
  assert.equal(q.read().currentStep, 1);
  assert.equal((await q.decide("continue", false)).action, "blocked");
  await q.decide("pause");
  assert.equal(q.read().completedSteps.length, 0);
  assert.equal(q.launches.length, 0);
});
test("approval advances once and launches only the explicit next context", async t => {
  const q = await queue(t, {next:{stepIndex:2}});
  assert.equal((await q.decide("continue")).action, "pipeline-launched");
  assert.equal((await q.decide("continue")).action, "already-claimed");
  assert.equal(q.read().currentStep, 2);
  assert.equal(q.launches.length, 1);
});
test("changed step map refuses stale approval and launch", async t => {
  const q = await queue(t, {next:{stepIndex:2}});
  lockStepMap({stateDir:q.stateDir, project, steps:["另一个方向","新步骤"], mapVersion:"v2"});
  assert.equal((await q.decide("continue")).action, "failed");
  assert.equal(q.read().currentStep, 1);
  assert.equal(q.launches.length, 0);
});
test("milestone approval resets the interval without launching unspecified work", async t => {
  const q = await queue(t, {milestone:true});
  assert.equal((await q.decide("continue")).action, "doorbell-only");
  assert.equal(q.read().currentStep, 2);
  assert.equal(q.read().completedSinceMilestone, 0);
  assert.equal(q.read().milestonePendingApproval, false);
  assert.equal(q.launches.length, 0);
});
test("explicit human handoff accounts for the preceding work and Jade's step together", async t => {
  const q = await queue(t, {handoff:true});
  assert.equal(q.read().currentStep, 1);
  assert.equal((await q.decide("continue")).action, "handoff-woken");
  assert.deepEqual(q.read().completedSteps.map(s=>s.stepIndex), [1,2]);
  assert.equal(q.read().currentStep, 3);
  const final = previewStep({...q.read(), milestoneInterval:4}, 3, "完成").preview;
  assert.equal(validateStepExecution({stepMap:final, requestedStepIndex:3}).ok, false);
});

import { checkProjectEdit, checkDecision } from "../server/src/workbench-guards.ts";

test("neither a stale browser nor an unseen rewrite can approve a card", () => {
  const card = {revision:2, seen:1, status:"waiting"};
  for (const decision of ["continue", "redirect"]) {
    assert.throws(() => checkDecision(card, {expectedRevision:1, decision}));
    assert.throws(() => checkDecision({...card, seen:0}, {expectedRevision:2, decision}));
    assert.throws(() => checkDecision({...card, status:"continued"}, {expectedRevision:2, decision}));
    checkDecision(card, {expectedRevision:2, decision});
  }
  checkDecision({...card, seen:0}, {expectedRevision:2, decision:"pause"});
});

test("manual corrections cannot skip, finish early or overwrite managed progress", () => {
  const row = {revision:4, status:"active", archiveState:"ongoing", currentStep:1, totalSteps:3};
  const edit = {expectedRevision:4, currentStep:2, confirmProgress:true};
  for (const patch of [{status:"paused"}, {archiveState:"sealed"}, {status:"done"}, {revision:5},
    {hostManaged:true}, {milestonePendingApproval:true}]) {
    assert.throws(() => checkProjectEdit({...row,...patch}, edit));
  }
  assert.throws(() => checkProjectEdit(row, {...edit,currentStep:3}));
  assert.throws(() => checkProjectEdit(row, {...edit,confirmProgress:false}));
  assert.throws(() => checkProjectEdit(row, {...edit,currentStep:undefined,status:"done"}));
  assert.ok(checkProjectEdit(row, edit));
  assert.ok(checkProjectEdit({...row,currentStep:3}, {expectedRevision:4,status:"done",confirmProgress:true}));
});
