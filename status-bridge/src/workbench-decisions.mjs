// Server-issued decisions only; one durable claim per approved event.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadContext, claim, repoRoot } from "./pipeline-host.mjs";
import { markEvidenceConsumed } from "./evidence-retention.mjs";

export function createDecisionRouter({stateDir,launchPipeline,log,cwd=repoRoot}) {
  let active=false;
  async function routeDecision(event) {
    const {cardId,decision,note,seq,seen}=event??{};
    // The room emits this only after the persisted decision. The retention
    // helper independently requires the imported receipt; merely queueing or
    // displaying a card does not make the evidence eligible for cleanup.
    const finished=typeof cardId==="string"?cardId.match(/^W-([0-9a-f]{32})$/):null;
    if(finished&&seen===true&&Number.isSafeInteger(seq)&&seq>0&&["continue","redirect","pause"].includes(decision)){
      try{await markEvidenceConsumed({repoRoot:cwd,stateDir,runId:finished[1],receiptId:cardId});}
      catch(e){log?.warn?.("[workbench] keep evidence, could not record consumption:",e.message);}
    }
    if(decision==="pause")return {action:"recorded",cardId};
    if(!["continue","redirect"].includes(decision))return {action:"ignored",cardId};
    // The room journal is written only by the server after its DB gate.
    // Older events predate the explicit seen field; fail closed.
    if(seen!==true||!Number.isInteger(seq)||seq<1)return {action:"blocked",cardId};
    const previous=loadContext(stateDir,cardId);
    if(!previous||typeof launchPipeline!=="function")return {action:"doorbell-only",cardId};
    if(decision==="redirect"&&(!note||!note.trim()))return {action:"blocked",cardId};
    const context=decision==="continue"&&previous.checkpoint?previous.next:previous;
    if(!context)return {action:"doorbell-only",cardId};
    if(active)return {action:"busy",cardId};
    const claimed=claim(stateDir,event);
    if(!claimed.finish)return {action:claimed.action,cardId};
    const finish=claimed.finish;
    active=true;
    try{
      await launchPipeline({card:{id:cardId,seen,decision},context,event});
      finish("done");
      return {action:"pipeline-launched",cardId};
    }catch(e){finish("failed");log?.warn?.("[workbench-decisions] launch failed",cardId,e.message);return {action:"failed",cardId};}
    finally{active=false;}
  }
  return {routeDecision};
}

export function createWorkbenchDecisionPoller({ room, stateDir, log, onDecision }) {
  const stateFile = join(stateDir, "workbench-decisions.json");
  const doorbellFile = join(stateDir, "dispatch-doorbell.json");

  function loadLocal() {
    try {
      const v = JSON.parse(readFileSync(stateFile, "utf8"));
      if (v && Number.isInteger(v.processedSeq) && Array.isArray(v.events)) return v;
    } catch { /* missing or half-written: treat as first run */ }
    return null;
  }

  let polling=false;
  async function tick() {
    if(polling)return;
    polling=true;
    try { await poll(); } finally { polling=false; }
  }
  async function poll() {
    let remote;
    try {
      remote = await room.readWorkbenchDecisions();
    } catch (e) {
      log?.warn?.("[workbench-decisions] read failed:", e.message);
      return;
    }
    const events = Array.isArray(remote?.events) ? remote.events : [];
    const maxSeq = events.reduce((m, e) => Math.max(m, e?.seq ?? 0), 0);
    const local = loadLocal();
    if (!local) {
      // First run: align the watermark silently, never ring for history.
      writeFileSync(stateFile, JSON.stringify({ processedSeq: maxSeq, events }, null, 2) + "\n");
      if (maxSeq > 0) log?.info?.(`[workbench-decisions] baseline aligned at seq ${maxSeq} (no doorbell for old events)`);
      return;
    }
    const fresh = events.filter((e) => (e?.seq ?? 0) > local.processedSeq).sort((a,b)=>a.seq-b.seq);
    const pending=[...(local.pending??[]),...fresh];
    if (!pending.length) return;
    const merged = [...local.events];
    for (const e of fresh) if (!merged.some((x) => x.seq === e.seq)) merged.push(e);
    merged.sort((a, b) => a.seq - b.seq);
    writeFileSync(stateFile, JSON.stringify({ processedSeq: Math.max(maxSeq,local.processedSeq), events: merged, pending }, null, 2) + "\n");
    // Ring only after the local copy is durable, so the woken agent can
    // actually read the decision from state/workbench-decisions.json.
    // Known jobs have exactly one dispatcher; only legacy/manual decisions ring the host hook.
    if (typeof onDecision === "function") {
      for (const e of [...pending]) {
        try { const result=await onDecision(e); if(result?.action==="busy")break; if(result?.action==="doorbell-only")writeFileSync(doorbellFile,JSON.stringify({at:Date.now(),cardId:e.cardId,seq:e.seq})); }
        catch (err) { log?.warn?.("[workbench-decisions] route failed:", err.message); break; }
        pending.shift();
        writeFileSync(stateFile,JSON.stringify({processedSeq:Math.max(maxSeq,local.processedSeq),events:merged,pending},null,2)+"\n");
      }
    } else writeFileSync(doorbellFile, JSON.stringify({at:Date.now()}));
  }

  return { tick };
}
