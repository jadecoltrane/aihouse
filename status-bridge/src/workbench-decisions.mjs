// Server-issued private decisions only; one durable claim per approved event.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  atomicJson, loadContext, claim, repoRoot, parseDecisionNotes,
  splitItemizedDecision, loadStepMap, advanceStepMap, ringDoorbell, command,
} from "./pipeline-host.mjs";
import { markEvidenceConsumed } from "./evidence-retention.mjs";
import { readPrivateWorkbenchDecisions, decisionEventKey } from "../../server/src/workbench-decision-store.mjs";

// Called synchronously under the durable claim, only on explicit approval.
function commitPendingStep(stateDir, previous) {
  const pending = previous.pendingStep;
  if (!pending) return; // legacy cards already recorded progress when queued
  const map = loadStepMap(stateDir, pending.project);
  if (!map || map.currentStep !== pending.completedStep || map.mapVersion !== pending.version ||
      map.updatedAt !== pending.updatedAt || map.stepMapHash !== pending.hash ||
      map.milestonePendingApproval || map.completedSteps.some(s => s.stepIndex === pending.completedStep)) {
    throw Error("这张卡对应的步骤已变化，已停止推进，请重新核对");
  }
  advanceStepMap(stateDir, pending.project, pending);
}

export function createDecisionRouter({stateDir,launchPipeline,log,cwd=repoRoot,run=command}) {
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
    // 作品集收割：Jade 点了「留这个」。只敲门铃唤醒小叽把这次拍板/里程碑
    // 收进 Memory 故事板（配图走 Google Drive），绝不重跑下一步、不派活。
    if(decision==="harvest-keep"){
      if(seen!==true||!Number.isInteger(seq)||seq<1)return {action:"blocked",cardId};
      const claimed=claim(stateDir,event);
      if(!claimed.finish)return {action:claimed.action,cardId};
      try{
        ringDoorbell(stateDir,{
          kind:"portfolio-harvest",
          cardId,
          seq,
          note:typeof note==="string"?note:"",
        });
        claimed.finish("done");
        return {action:"harvest-woken",cardId};
      }catch(e){claimed.finish("failed");log?.warn?.("[workbench-decisions] harvest notify failed",cardId,e.message);return {action:"failed",cardId};}
    }
    if(decision==="pause")return {action:"recorded",cardId};
    if(!["continue","redirect"].includes(decision))return {action:"ignored",cardId};
    // Decisions come exclusively from the server's private local outbox after its DB gate.
    // Older events predate the explicit seen field; fail closed.
    if(seen!==true||!Number.isInteger(seq)||seq<1)return {action:"blocked",cardId};
    const previous=loadContext(stateDir,cardId);
    if(!previous)return {action:"doorbell-only",cardId};
    if(decision==="redirect"&&(!note||!note.trim()))return {action:"blocked",cardId};

    const parsedNote=parseDecisionNotes(note);

    // 退回旧版申请：绝不自动覆盖或回滚，直接敲门铃交由小叽安全处理并保现场。
    if(parsedNote.kind==="rollback-request"){
      if(active)return {action:"busy",cardId};
      const claimed=claim(stateDir,event);
      if(!claimed.finish)return {action:claimed.action,cardId};
      try{
        ringDoorbell(stateDir,{
          kind:"rollback-request",
          cardId,
          seq,
          project:previous.project??"粉色别墅",
          rollbackTarget:parsedNote.rollbackTarget,
          rollbackReason:parsedNote.rollbackReason,
        });
        claimed.finish("done");
        return {action:"rollback-requested",cardId,rollbackTarget:parsedNote.rollbackTarget,rollbackReason:parsedNote.rollbackReason};
      }catch(e){claimed.finish("failed");log?.warn?.("[workbench-decisions] rollback notify failed",cardId,e.message);return {action:"failed",cardId};}
    }

    // 逐条暂缓自动拆分支（checkpoint 卡）：暂缓项拆独立分支+待办，放行项继续推进，不整筐打回、不硬回滚。
    if(parsedNote.kind==="itemized"&&parsedNote.heldItems.length>0&&previous.checkpoint){
      if(active)return {action:"busy",cardId};
      const claimed=claim(stateDir,event);
      if(!claimed.finish)return {action:claimed.action,cardId};
      const finish=claimed.finish;
      active=true;
      try{
        const split=await splitItemizedDecision({
          stateDir,
          cwd,
          cardId,
          seq,
          project:previous.project??"粉色别墅",
          commitSha:previous.commitSha??previous.bestSha??null,
          parsedDecision:parsedNote,
          run,
        });
        if (parsedNote.approvedItems.length && !previous.humanHandoff && !previous.pendingStep?.milestoneApproved) {
          commitPendingStep(stateDir, previous);
        }
        if(parsedNote.approvedItems.length>0&&!previous.humanHandoff&&!previous.pendingStep?.milestoneApproved&&previous.next&&typeof launchPipeline==="function"){
          const nextContext={...previous.next,itemizedSplit:split};
          await launchPipeline({card:{id:cardId,seen,decision:"continue"},context:nextContext,event});
          finish("done");
          return {action:"pipeline-launched",cardId,itemizedSplit:split};
        }
        ringDoorbell(stateDir,{
          kind:"itemized-split",
          cardId,
          seq,
          project:previous.project??"粉色别墅",
          splitId:split.splitId,
          approvedCount:split.approvedItems.length,
          heldCount:split.created.length,
          branches:split.created.map((c)=>c.branch??c.plannedBranch),
        });
        finish("done");
        return {action:"itemized-split",cardId,itemizedSplit:split};
      }catch(e){finish("failed");log?.warn?.("[workbench-decisions] itemized split failed",cardId,e.message);return {action:"failed",cardId};}
      finally{active=false;}
    }

    // @我 接棒卡点「继续」：推进步骤地图完成当前人工步，并立刻唤醒下一棒。
    if(decision==="continue"&&previous.humanHandoff){
      if(active)return {action:"busy",cardId};
      const claimed=claim(stateDir,event);
      if(!claimed.finish)return {action:claimed.action,cardId};
      const finish=claimed.finish;
      active=true;
      try{
        const hh=previous.humanHandoff;
        commitPendingStep(stateDir, previous);
        const project = hh.project || previous.project || "粉色别墅";
        const map = loadStepMap(stateDir, project);
        if (!map || map.finished || map.milestonePendingApproval || map.currentStep !== hh.stepIndex ||
            (hh.stepId && map.steps[hh.stepIndex - 1]?.id !== hh.stepId) ||
            (hh.version && (map.mapVersion !== hh.version || map.updatedAt !== hh.updatedAt || map.stepMapHash !== hh.hash))) {
          throw Error("接棒步骤已变动，请重新核对");
        }
        const afterHandoff=advanceStepMap(stateDir,project,{
          completedStep:hh.stepIndex,
          summary:note?.trim()||`Jade 已完成第 ${hh.stepIndex} 步接棒`,
        });
        if (afterHandoff?.milestonePendingApproval) {
          ringDoorbell(stateDir,{kind:"milestone-required",cardId,seq,project:afterHandoff.project});
          finish("done");
          return {action:"milestone-required",cardId};
        }
        if(previous.next&&typeof launchPipeline==="function"){
          const nextContext={
            ...previous.next,
            handoffNote:note?.trim()||"",
            completedHandoffStep:hh.stepIndex,
          };
          await launchPipeline({card:{id:cardId,seen,decision},context:nextContext,event});
          finish("done");
          return {action:"pipeline-launched",cardId,handoffCompleted:true,completedStep:hh.stepIndex,nextStepIndex:hh.nextStepIndex??null};
        }
        ringDoorbell(stateDir,{
          kind:"handoff-next-baton",
          cardId,
          seq,
          project:hh.project||previous.project||"粉色别墅",
          completedStep:hh.stepIndex,
          nextStepIndex:hh.nextStepIndex??null,
          nextOwner:hh.nextOwner||"",
          note:note?.trim()||"",
        });
        finish("done");
        return {action:"handoff-woken",cardId,handoffCompleted:true,completedStep:hh.stepIndex,nextStepIndex:hh.nextStepIndex??null};
      }catch(e){finish("failed");log?.warn?.("[workbench-decisions] handoff resume failed",cardId,e.message);return {action:"failed",cardId};}
      finally{active=false;}
    }

    const context=decision==="continue"&&previous.checkpoint?previous.next:previous;
    const recordStep = decision === "continue" && previous.checkpoint && previous.pendingStep;
    const canLaunch = context && typeof launchPipeline === "function";
    if(!canLaunch && !recordStep)return {action:"doorbell-only",cardId};
    if(active)return {action:"busy",cardId};
    const claimed=claim(stateDir,event);
    if(!claimed.finish)return {action:claimed.action,cardId};
    const finish=claimed.finish;
    active=true;
    try{
      if(recordStep) commitPendingStep(stateDir, previous);
      if(!canLaunch) {
        finish("done");
        return {action:"doorbell-only",cardId};
      }
      await launchPipeline({card:{id:cardId,seen,decision},context,event});
      finish("done");
      return {action:"pipeline-launched",cardId};
    }catch(e){finish("failed");log?.warn?.("[workbench-decisions] launch failed",cardId,e.message);return {action:"failed",cardId};}
    finally{active=false;}
  }
  return {routeDecision};
}

export function createWorkbenchDecisionPoller({ stateDir, log, onDecision, readDecisions }) {
  const stateFile = join(stateDir, "workbench-decisions.json");
  const doorbellFile = join(stateDir, "dispatch-doorbell.json");
  const fetchDecisions = typeof readDecisions === "function"
    ? readDecisions
    : () => readPrivateWorkbenchDecisions(stateDir);

  function loadLocal() {
    try {
      const v = JSON.parse(readFileSync(stateFile, "utf8"));
      if (v && Number.isInteger(v.processedSeq) && Array.isArray(v.events)) return v;
    } catch { /* missing or half-written */ }
    return { processedSeq: 0, events: [], pending: [] };
  }

  let polling = false;
  async function tick() {
    if (polling) return;
    polling = true;
    try { await poll(); } finally { polling = false; }
  }
  async function poll() {
    let source;
    try {
      source = await fetchDecisions();
    } catch (e) {
      log?.warn?.("[workbench-decisions] private read failed:", e.message);
      return;
    }
    const events = Array.isArray(source?.events) ? source.events : [];
    const maxSeq = events.reduce((m, e) => Math.max(m, Number.isSafeInteger(e?.seq) ? e.seq : 0), 0);
    const local = loadLocal();
    const seenKeys = new Set(local.events.map(decisionEventKey));
    const seenSeqs = new Set(local.events.map((e) => e?.seq));
    const fresh = events
      .filter((e) => (e?.seq ?? 0) > local.processedSeq && !seenSeqs.has(e?.seq) && !seenKeys.has(decisionEventKey(e)))
      .sort((a, b) => a.seq - b.seq);
    const pending = [...(local.pending ?? [])];
    for (const e of fresh) {
      if (!pending.some((p) => p.seq === e.seq || decisionEventKey(p) === decisionEventKey(e))) pending.push(e);
    }
    if (!pending.length) {
      if (maxSeq > local.processedSeq) {
        atomicJson(stateFile, { processedSeq: maxSeq, events: local.events, pending: [] });
      }
      return;
    }
    const merged = [...local.events];
    for (const e of fresh) {
      if (!merged.some((x) => x.seq === e.seq || decisionEventKey(x) === decisionEventKey(e))) merged.push(e);
    }
    merged.sort((a, b) => a.seq - b.seq);
    const nextProcessedSeq = Math.max(maxSeq, local.processedSeq);
    atomicJson(stateFile, { processedSeq: nextProcessedSeq, events: merged, pending });
    // Ring only after the local copy is durable, so the woken agent can
    // actually read the decision from state/workbench-decisions.json.
    // Known jobs have exactly one dispatcher; only legacy/manual decisions ring the host hook.
    if (typeof onDecision === "function") {
      for (const e of [...pending]) {
        let delivery = "received";
        try {
          const result = await onDecision(e);
          if (result?.action === "busy") break;
          if (result?.action === "failed" || result?.action === "blocked") delivery = result.action;
          else if (!result?.action || ["already-claimed", "ignored"].includes(result.action)) delivery = "unconfirmed";
          if (result?.action === "doorbell-only") {
            writeFileSync(doorbellFile, JSON.stringify({ at: Date.now(), cardId: e.cardId, seq: e.seq }));
          }
        } catch (err) {
          log?.warn?.("[workbench-decisions] route failed:", err.message);
          // A callback may already have taken effect. Require manual review.
          delivery = "unconfirmed";
        }
        const index = merged.findIndex(x => decisionEventKey(x) === decisionEventKey(e));
        const receipt = { ...e, delivery };
        if (index === -1) merged.push(receipt);
        else merged[index] = receipt;
        pending.shift();
        atomicJson(stateFile, { processedSeq: nextProcessedSeq, events: merged, pending });
      }
    } else {
      const lastEv = pending[pending.length - 1];
      writeFileSync(doorbellFile, JSON.stringify({ at: Date.now(), cardId: lastEv?.cardId, seq: lastEv?.seq }));
      atomicJson(stateFile, { processedSeq: nextProcessedSeq, events: merged, pending: [] });
    }
  }

  return { tick };
}
