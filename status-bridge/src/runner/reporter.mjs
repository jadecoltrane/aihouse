// pipeline-runner 拆分（2026-12-21）：reporter 职责，纯搬运。
// 门面 ../pipeline-runner.mjs re-export，调用方零改动。
import { atomicJson, loadStepMap, plain, runId, saveContext } from "../pipeline-host.mjs";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Stable receipt ID: the space imports this exact card once; the next context is
// registered BEFORE publishing the waiting card. No screenshot field ever crosses.
export function createQueuedReporter({stateDir,card,event,context}) {
  const id="W-"+runId(card.id,event.seq);
  return async (payload, meta = {})=>{
    const dir=join(stateDir,"workbench-report-queue");
    mkdirSync(dir,{recursive:true,mode:0o700});
    const report={id,actor:payload.actor,title:plain(payload.title,"这一轮先停在这里",120),
      summary:plain(payload.summary,"这一步已经停下，具体改动请看仓库里的版本。",2000),
      reviewBy:payload.reviewBy,reviewText:plain(payload.reviewText,"这次检查没有完整结束，请先核对现有成果。",4000),
      nextStep:plain(payload.nextStep,"看完再决定接下来怎么做。",500),
      changedFiles:(payload.changedFiles??[]).filter(f=>typeof f==="string"&&!f.includes(".aihouse/runs")).slice(0,60),
      commitSha:payload.commitSha??undefined};
    // Redirect always revises this job; continue only runs a separately specified
    // next construction order. No implicit rerun or automatic next job.
    if(!context.next && !meta.humanHandoff && !meta.keepNextStep)report.nextStep="看完再点：继续只把决定交给成员安排下一步；改方向会按你写的新要求重新做；先停就不再动。你不点就一直停在这里。";
    const next = meta.next !== undefined ? meta.next : (context.next ?? null);
    const pending = meta.pendingStep;
    const handoff = meta.humanHandoff;
    const name = pending?.project ?? handoff?.project ?? context.project;
    const map = name ? loadStepMap(stateDir,name) : null;
    const index = pending?.completedStep ?? handoff?.stepIndex ?? context.stepIndex;
    const step = map?.steps?.[index-1];
    const version = pending?.version ?? handoff?.version ?? context.mapVersion;
    // Never attach a result to a subsequently replaced step map.
    if (name && plain(name,"",60) === name && !name.includes("]") && !report.title.startsWith("["+name+"]"))
      report.title = ("["+name+"] "+report.title.replace(/^\[[^\]]+\]\s*/,"")).slice(0,120);
    if (step && report.title.startsWith("["+name+"]") && map.mapVersion === version &&
        (!pending || pending.hash === map.stepMapHash) && (!context.stepId || context.stepId === step.id)) {
      Object.assign(report,{stepId:step.id,stepNumber:index,stepVersion:version});
      const planned = map.steps[index];
      const nextLabel = planned && plain(planned.title,"",120);
      if (handoff) {
        report.effect = "handoff";
        report.nextStep = "请先亲自完成第 "+handoff.stepIndex+" 步。点「我已完成接棒，确认」后，后台会核对进度。";
      } else if (pending?.milestoneApproved) {
        report.effect = "milestone";
        report.nextStep = "确认本阶段成果后记录进度，后续安排以仓库回执为准。";
      } else if (pending && next && planned && nextLabel && next.stepIndex === planned.index &&
                 (!next.stepId || next.stepId === planned.id) && (!next.mapVersion || next.mapVersion === version) &&
                 (!next.project || next.project === name)) {
        report.effect = "advance";
        report.nextStep = "同意后，后台核对本步并尝试开始第 "+planned.index+" 步「"+nextLabel+"」。";
      } else if (pending && !next) {
        report.effect = "record";
        report.nextStep = "同意后登记本步完成。"+(nextLabel ? "计划下一步是「"+nextLabel+"」，等待另行安排。" : "后续安排以仓库回执为准。");
      }
    }
    saveContext(stateDir,id,{
      ...context,
      checkpoint:true,
      pendingStep:meta.pendingStep ?? null,
      humanHandoff:meta.humanHandoff ?? null,
      next:meta.next !== undefined ? meta.next : (context.next??null),
      ...(meta.bestSha?{bestSha:meta.bestSha}:{}),
      ...(Array.isArray(meta.iterHistory)?{iterHistory:meta.iterHistory}:{}),
      ...(meta.appealId?{appealId:meta.appealId,pausedForAppeal:true}:{}),
      ...(meta.appealCommitSha?{appealCommitSha:meta.appealCommitSha}:{}),
      ...(meta.appealBaseSha?{appealBaseSha:meta.appealBaseSha}:{}),
      ...(meta.commitSha?{commitSha:meta.commitSha}:{}),
    });
    atomicJson(join(dir,id+".json"),report);
    return id;
  };
}

export function parseDiffLines(numstatLog) {
  if (typeof numstatLog !== "string" || !numstatLog.trim()) return 0;
  let total = 0;
  for (const line of numstatLog.trim().split("\n")) {
    const [added, deleted] = line.split("\t");
    const a = Number(added), d = Number(deleted);
    if (Number.isFinite(a)) total += a;
    if (Number.isFinite(d)) total += d;
  }
  return total;
}

export function readSpaceSlug(cwd, fallback = "ai-xiao-tuan-dui") {
  try {
    const p = join(cwd, "space.json");
    if (existsSync(p)) {
      const parsed = JSON.parse(readFileSync(p, "utf8"));
      if (typeof parsed?.slug === "string" && parsed.slug.trim()) return parsed.slug.trim();
    }
  } catch { /* fallback */ }
  return fallback;
}
