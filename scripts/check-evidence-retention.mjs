import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createDecisionRouter } from "../status-bridge/src/workbench-decisions.mjs";
import { markEvidenceConsumed, pruneConsumedEvidence } from "../status-bridge/src/evidence-retention.mjs";

const tmp=mkdtempSync(join(tmpdir(),"aihouse-ledger-fixture-"));
const root=join(tmp,"repo"), stateDir=join(tmp,"state"), runs=join(root,".aihouse","runs");
const receipts=join(stateDir,"workbench-report-receipts");
const git=(...args)=>execFileSync("git",["-C",root,...args],{stdio:"ignore"});
const mk=id=>id.toString(16).padStart(32,"0");
const which=id=>join(runs,mk(id));
const image=id=>join(which(id),"iter-1-overhead-night.png");
const marker=id=>join(which(id),".evidence-consumed.json");
const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(56)]);
const mark=(n,consumedAt)=>markEvidenceConsumed({repoRoot:root,stateDir,runId:mk(n),receiptId:"W-"+mk(n),consumedAt});
const prune=overrides=>pruneConsumedEvidence({repoRoot:root,stateDir,keepNewest:3,minAgeDays:7,maxRuns:20,...overrides});
const t=Date.now(), day=86_400_000;

try {
  mkdirSync(runs,{recursive:true});mkdirSync(receipts,{recursive:true});
  git("init","-b","main");git("config","user.name","Test");git("config","user.email","test@example.test");
  writeFileSync(join(root,".gitignore"),".aihouse/runs/\n");git("add",".gitignore");git("commit","-m","fixture");
  for(let i=1;i<=13;i++){
    mkdirSync(which(i));
    writeFileSync(join(which(i),"RULES.md"),"rules");
    writeFileSync(join(which(i),"rubric.json"),"{}");
    writeFileSync(join(which(i),"construction.json"),JSON.stringify({cardId:"W-source",baseSha:"c".repeat(40),spec:"scene"}));
    writeFileSync(image(i),png);
    if(i!==13)writeFileSync(join(receipts,"W-"+mk(i)+".json"),JSON.stringify({id:"W-"+mk(i)}));
  }
  // Clean terminal runs, with deterministic relative order.
  for(const i of [1,2,3,4,5,6,7,8,9,10,11,12].slice(0,11)){
    if([5,6,7,8,9].includes(i))continue;
    assert.deepEqual(mark(i,new Date(t+i*1000)),{marked:true,images:1});
  }
  assert.equal(mark(1).reason,"already marked");
  // 5/6: unexpected file and soft link. A cleverly named symlink is still not evidence.
  writeFileSync(join(which(5),"original-vroid.blend"),"never delete user data");
  assert.equal(mark(5).marked,false);
  const original=join(tmp,"original.png");writeFileSync(original,png);
  unlinkSync(image(6));symlinkSync(original,image(6));
  writeFileSync(marker(6),readFileSync(marker(1)));
  assert.equal(mark(6).marked,false);
  // 7: hard links do not qualify either.
  unlinkSync(image(7));linkSync(original,image(7));
  assert.equal(mark(7).marked,false);
  // 8: a Git-tracked image cannot be marked or pruned.
  git("add","-f",image(8));
  assert.equal(mark(8).marked,false);
  // 9: an unacknowledged active run has no authority to mark.
  assert.equal(existsSync(marker(9)),false);
  // 10: an originally accepted marker does not cover replaced bytes.
  const updated=Buffer.from(png);updated[updated.length-1]=9;writeFileSync(image(10),updated);
  // 11: the marker itself cannot be a symlink.
  unlinkSync(marker(11));symlinkSync(marker(1),marker(11));
  // 12: plausible marker content was copied from another folder, not valid in this one.
  writeFileSync(marker(12),readFileSync(marker(1)));
  // 13: absent imported receipt, no marker; symlink run cannot be read.
  assert.equal(mark(13).marked,false);
  symlinkSync(which(1),which(14),"dir");
  assert.equal(mark(14).marked,false);
  assert.equal(markEvidenceConsumed({repoRoot:root,stateDir,runId:"../../original",receiptId:"W-../../original"}).marked,false);

  // Explicit keep minimums and age cannot be bypassed, even with a backdated consumedAt.
  assert.throws(()=>prune({keepNewest:0}),/retention bounds/);
  assert.throws(()=>prune({minAgeDays:0}),/retention bounds/);
  const tooSoon=prune({dryRun:false,now:t+day});
  assert.equal(tooSoon.removed.length,0);

  const dry=prune({now:t+30*day});
  assert.equal(dry.dryRun,true);
  assert.deepEqual(dry.eligible.map(x=>x.runId),[mk(2),mk(1)]);
  assert.ok([1,2].every(i=>existsSync(image(i))));
  const live=prune({now:t+30*day,dryRun:false});
  assert.deepEqual(live.removed,[mk(2),mk(1)]);
  assert.equal(live.bytes,png.length*2);
  assert.ok([1,2].every(i=>!existsSync(image(i))&&existsSync(marker(i))&&existsSync(join(which(i),"construction.json"))));
  assert.ok([3,4,5,6,7,8,9,10,11,12,13].every(i=>existsSync(image(i))));
  assert.equal(readFileSync(original).length,png.length);
  assert.equal(prune({now:t+30*day,dryRun:false}).bytes,0);
  const router=createDecisionRouter({stateDir,cwd:root});
  await router.routeDecision({cardId:"W-"+mk(9),decision:"pause",seq:17,seen:false});
  assert.equal(existsSync(marker(9)),false,"an imported receipt by itself does not authorize cleanup");
  await router.routeDecision({cardId:"W-"+mk(9),decision:"pause",seq:18,seen:true});
  assert.equal(existsSync(marker(9)),true,"persisted terminal decision makes acknowledged evidence eligible after retention");
  assert.equal(existsSync(image(9)),true,"marking does not delete evidence");
  console.log("Evidence retention: explicit opt-in, age, newest, receipts, fingerprints, tracked files, links and metadata passed.");
} finally {
  rmSync(tmp,{recursive:true,force:true});
}
