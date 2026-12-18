import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, existsSync, statSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  appendPrivateWorkbenchDecision,
  readPrivateWorkbenchDecisions,
} from "../../server/src/workbench-decision-store.mjs";
import {
  createWorkbenchDecisionPoller,
  createDecisionRouter,
} from "../src/workbench-decisions.mjs";
import { saveContext } from "../src/pipeline-host.mjs";

test("workbench decisions and private notes stay strictly local (never written to public room-journal)", async () => {
  const stateDir = mkdtempSync(join(tmpdir(), "wb-private-decisions-"));
  const origFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = async () => { fetchCalled = true; throw Error("network must never be called"); };
  try {
    const secretNote = "私密拍板说明：这段只给小叽看，绝不能进公开 GitHub 仓库";
    const r1 = appendPrivateWorkbenchDecision(stateDir, {
      cardId: "W-card-private-1",
      decision: "redirect",
      note: secretNote,
      decidedAt: "2026-12-16T19:10:00.000Z",
      seen: true,
    });
    assert.equal(r1.seq, 1);
    assert.equal(fetchCalled, false, "private decision append must not make any network/GitHub call");

    // Outbox file exists locally with restrictive permissions (0600) and keeps note intact
    const outboxFile = join(stateDir, "workbench-decision-outbox.json");
    assert.equal(existsSync(outboxFile), true);
    assert.equal(statSync(outboxFile).mode & 0o777, 0o600);
    const outbox = readPrivateWorkbenchDecisions(stateDir);
    assert.equal(outbox.events.length, 1);
    assert.equal(outbox.events[0].note, secretNote);

    // Retry dedup: same cardId+decision+decidedAt returns same seq without duplicating
    const dup = appendPrivateWorkbenchDecision(stateDir, {
      cardId: "W-card-private-1",
      decision: "redirect",
      note: secretNote,
      decidedAt: "2026-12-16T19:10:00.000Z",
      seen: true,
    });
    assert.equal(dup.duplicate, true);
    assert.equal(dup.seq, 1);
    assert.equal(readPrivateWorkbenchDecisions(stateDir).events.length, 1);

    // Unseen non-pause decision is still rejected
    assert.throws(
      () => appendPrivateWorkbenchDecision(stateDir, {
        cardId: "W-unseen",
        decision: "continue",
        note: null,
        decidedAt: "2026-12-16T19:11:00.000Z",
        seen: false,
      }),
      /not seen/,
    );

    // Bridge poller consumes private outbox, rings doorbell, and deduplicates across restarts
    const router = createDecisionRouter({ stateDir, log: { warn() {}, info() {} } });
    const poller = createWorkbenchDecisionPoller({
      stateDir,
      log: { warn() {}, info() {} },
      onDecision: (e) => router.routeDecision(e),
    });
    await poller.tick();

    const doorbellPath = join(stateDir, "dispatch-doorbell.json");
    assert.equal(existsSync(doorbellPath), true, "doorbell must be rung to wake Chii");
    const bell1 = JSON.parse(readFileSync(doorbellPath, "utf8"));
    assert.equal(bell1.cardId, "W-card-private-1");
    assert.equal(bell1.seq, 1);

    const consumed = JSON.parse(readFileSync(join(stateDir, "workbench-decisions.json"), "utf8"));
    assert.equal(consumed.processedSeq, 1);
    assert.equal(consumed.events[0].note, secretNote);

    // Simulate bridge restart + re-tick: must NOT re-ring doorbell
    rmSync(doorbellPath);
    const restartedPoller = createWorkbenchDecisionPoller({
      stateDir,
      log: { warn() {}, info() {} },
      onDecision: (e) => router.routeDecision(e),
    });
    await restartedPoller.tick();
    assert.equal(existsSync(doorbellPath), false, "restarted bridge must not re-ring already processed decision");

    // Registered card triggers pipeline launch through the private channel
    saveContext(stateDir, "W-card-auto-2", { builder: "gpt-astra", reviewer: "gemini", spec: "测试续跑" });
    appendPrivateWorkbenchDecision(stateDir, {
      cardId: "W-card-auto-2",
      decision: "continue",
      note: "可以继续",
      decidedAt: "2026-12-16T19:12:00.000Z",
      seen: true,
    });
    let launched = null;
    const router2 = createDecisionRouter({
      stateDir,
      launchPipeline: async (x) => { launched = x; },
      log: { warn() {}, info() {} },
    });
    const poller2 = createWorkbenchDecisionPoller({
      stateDir,
      log: { warn() {}, info() {} },
      onDecision: (e) => router2.routeDecision(e),
    });
    await poller2.tick();
    assert.equal(launched?.card?.id, "W-card-auto-2");
    assert.equal(launched?.event?.note, "可以继续");

    // Harvest-keep event with private designerNote also flows locally and wakes Chii
    appendPrivateWorkbenchDecision(stateDir, {
      cardId: "W-card-auto-2",
      decision: "harvest-keep",
      note: "🎞️ 留进作品集：设计手记原话：这里保留了暖色质感",
      decidedAt: "2026-12-16T19:13:00.000Z",
      seen: true,
    });
    await poller2.tick();
    const harvestBell = JSON.parse(readFileSync(doorbellPath, "utf8"));
    assert.equal(harvestBell.kind, "portfolio-harvest");
    assert.match(harvestBell.note, /设计手记原话/);
    assert.equal(fetchCalled, false, "entire decision->poller->router->doorbell flow must stay offline/private");
  } finally {
    globalThis.fetch = origFetch;
    rmSync(stateDir, { recursive: true, force: true });
  }
});

test("migration safety: private outbox seeds seq above legacy consumer processedSeq", async () => {
  const stateDir = mkdtempSync(join(tmpdir(), "wb-migrate-seq-"));
  try {
    // Existing host already had processedSeq=12 from the old public branch
    writeFileSync(
      join(stateDir, "workbench-decisions.json"),
      JSON.stringify({ processedSeq: 12, events: [{ seq: 12, cardId: "W-old", decision: "pause", note: null, decidedAt: "2026-12-15T00:00:00Z", seen: true }] }),
    );
    const appended = appendPrivateWorkbenchDecision(stateDir, {
      cardId: "W-first-private",
      decision: "continue",
      note: "第一条私有拍板绝不能被旧水位吞掉",
      decidedAt: "2026-12-16T19:20:00.000Z",
      seen: true,
    });
    assert.equal(appended.seq, 13, "first private seq must advance above legacy processedSeq");

    const routed = [];
    const poller = createWorkbenchDecisionPoller({
      stateDir,
      onDecision: async (e) => { routed.push(e); return { action: "doorbell-only", cardId: e.cardId }; },
    });
    await poller.tick();
    assert.equal(routed.length, 1);
    assert.equal(routed[0].cardId, "W-first-private");
    assert.equal(routed[0].seq, 13);
  } finally {
    rmSync(stateDir, { recursive: true, force: true });
  }
});

test("privileged.ts routes workbenchDecision to private local store, never room.mjs", () => {
  const privSource = readFileSync(new URL("../../server/src/privileged.ts", import.meta.url), "utf8");
  assert.match(privSource, /appendPrivateWorkbenchDecision/);
  assert.doesNotMatch(privSource, /appendWorkbenchDecision/);
});

test("failed, blocked and uncertain outcomes remain visible without a second launch", async t => {
  const stateDir=mkdtempSync(join(tmpdir(),"wb-receipts-"));
  t.after(()=>rmSync(stateDir,{recursive:true,force:true}));
  const events=["failed","blocked","throw","already-claimed","recorded"].map((cardId,i)=>({
    cardId,seq:i+1,decision:"continue",seen:true,decidedAt:"2026-12-18T00:00:00.000Z"
  }));
  const calls=[];
  const poller=createWorkbenchDecisionPoller({stateDir,readDecisions:()=>({events}),onDecision:async e=>{
    calls.push(e.cardId);
    if(e.cardId==="throw")throw Error("private error");
    return {action:e.cardId};
  }});
  await poller.tick();
  await poller.tick();
  const stored=JSON.parse(readFileSync(join(stateDir,"workbench-decisions.json"),"utf8"));
  assert.deepEqual(stored.events.map(e=>e.delivery),["failed","blocked","unconfirmed","unconfirmed","received"]);
  assert.deepEqual(calls,events.map(e=>e.cardId));
  assert.deepEqual(stored.pending,[]);
  assert.ok(!JSON.stringify(stored).includes("private error"));
});

test("outbox trimming waits until the consumer has persisted its own copy", t => {
  const dir=mkdtempSync(join(tmpdir(),"wb-backlog-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const events=Array.from({length:500},(_,i)=>({seq:i+1,cardId:"W-"+i,decision:"continue",seen:true,decidedAt:"1"}));
  writeFileSync(join(dir,"workbench-decision-outbox.json"),JSON.stringify({events}));
  appendPrivateWorkbenchDecision(dir,{...events[0],cardId:"new"});
  assert.equal(readPrivateWorkbenchDecisions(dir).events.length,501);
  writeFileSync(join(dir,"workbench-decisions.json"),JSON.stringify({processedSeq:2,events:events.slice(0,2)}));
  appendPrivateWorkbenchDecision(dir,{...events[0],cardId:"next"});
  assert.equal(readPrivateWorkbenchDecisions(dir).events[0].seq,3);
});
