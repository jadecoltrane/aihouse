#!/usr/bin/env node
// Register a construction order; start only from an existing server decision;
// run tier/fast-track/write-lock/doc-sync checks; manage step-maps and appeals.
import { readFileSync } from "node:fs";
import { preflight, checklist } from "../src/preflight.mjs";
import { analyzeImpact } from "../src/impact.mjs";
import { join } from "node:path";
import {
  stateRoot, repoRoot, saveContext, assertContext, safeId,
  checkWriteLock, evaluateFastTrack, checkDocSync, determineReviewTier,
  determineRunMode, selectDomainHandbooks, validateConstitution, buildStationmasterState,
  listAppeals, ruleAppeal, parseStepsMarkdown, lockStepMap, loadStepMap, validateStepExecution,
  listProjects, registerProject, updateProjectProgress,
  enqueuePublishRequest, listPublishRequests, listPublishReceipts, getPublishStatus, ackPublishRequest,
  listDeferredBranches, resolveDeferredBranch, fillRunMembers,
} from "../src/pipeline-host.mjs";
import { createDecisionRouter } from "../src/workbench-decisions.mjs";
import { createPipelineLauncher, resumeAfterAppeal } from "../src/pipeline-runner.mjs";
const [op,id,file]=process.argv.slice(2);
const flag=(name)=>process.argv.find(x=>x.startsWith(`--${name}=`))?.slice(name.length+3)??"";
const stateDir=flag("state-dir")||process.env.AIHOUSE_STATE_DIR||stateRoot;
try {
  if(op==="tier-check"||op==="fast-track-check"){
    const lock=checkWriteLock(stateDir);
    const files=process.argv.slice(3).filter(x=>!x.startsWith("--"));
    const specArg=flag("spec");
    const modeArg=flag("mode")||(op==="fast-track-check"?"daily-direct":"major-project");
    const visualArg=process.argv.includes("--visual");
    const runMode=determineRunMode({mode:modeArg,plannedFiles:files,spec:specArg,visual:visualArg});
    const tier=determineReviewTier({mode:runMode.runMode==="daily-direct"?"fast-track":"formal",plannedFiles:files,spec:specArg,visual:visualArg});
    const handbooks=selectDomainHandbooks({spec:specArg,plannedFiles:files,visual:visualArg});
    const gate=evaluateFastTrack({changedFiles:files,spec:specArg});
    const docSync=checkDocSync({cwd:repoRoot,changedFiles:files});
    const risks=preflight({spec:specArg,plannedFiles:files,visual:visualArg});
    const impact=analyzeImpact({cwd:repoRoot,plannedFiles:files});
    if(process.argv.includes("--plain"))console.log(checklist(risks,impact));
    else console.log(JSON.stringify({lock,runMode,tier,handbooks,gate,docSync,preflight:risks,impact},null,2));
    if(lock.locked||(op==="fast-track-check"&&runMode.runMode!=="daily-direct"))process.exitCode=1;
  }else if(op==="constitution-check"){
    const target=id||join(repoRoot,"WORKFLOW.md");
    const res=validateConstitution(readFileSync(target,"utf8"));
    console.log(JSON.stringify(res,null,2));
    if(!res.ok)process.exitCode=1;
  }else if(op==="stationmaster-state"){
    const project=id||"粉色别墅";
    console.log(JSON.stringify(buildStationmasterState({stateDir,project}),null,2));
  }else if(op==="step-map-lock"){
    const project=id||"粉色别墅";
    const md=readFileSync(file,"utf8");
    const steps=parseStepsMarkdown(md);
    const interval=Number(flag("interval"))||3;
    const mapVersion=flag("version")||"v1";
    const currentStep=Number(flag("current"))||1;
    const locked=lockStepMap({stateDir,project,mapVersion,steps,milestoneInterval:interval,currentStep});
    console.log(JSON.stringify(locked,null,2));
  }else if(op==="project-list"){
    console.log(JSON.stringify(listProjects(stateDir),null,2));
  }else if(op==="project-create"||op==="project-import"){
    const project=id;
    if(!project)throw Error("用法：pipeline project-create|project-import <项目名> [--steps=步1|步2|--steps-file=docs/STEPS.md] [--current=1] [--repo=owner/repo] [--summary=...]");
    const stepsFile=flag("steps-file");
    const stepsInline=flag("steps");
    let steps=[];
    if(stepsFile){
      steps=parseStepsMarkdown(readFileSync(stepsFile,"utf8"));
    }else if(stepsInline){
      steps=stepsInline.split(/[|\n]/).map((s)=>s.trim()).filter(Boolean);
    }
    const currentStep=Number(flag("current"))||1;
    const rec=registerProject({
      stateDir,
      name:project,
      repo:flag("repo"),
      summary:flag("summary"),
      origin:op==="project-import"?"imported":"new",
      runMode:flag("mode")||"major-project",
      status:flag("status")||"active",
      steps,
      currentStep,
      currentOwner:flag("owner")||"chii",
      milestoneInterval:Number(flag("interval"))||3,
      mapVersion:flag("version")||"v1",
      overwrite:process.argv.includes("--overwrite"),
    });
    console.log(JSON.stringify(rec,null,2));
  }else if(op==="project-step"){
    const project=id;
    const stepNum=Number(file);
    const updated=updateProjectProgress({
      stateDir,
      name:project,
      currentStep:Number.isInteger(stepNum)?stepNum:undefined,
      status:flag("status")||undefined,
      currentOwner:flag("owner")||undefined,
      summary:flag("summary")||undefined,
      repo:flag("repo")||undefined,
      clearMilestonePending:process.argv.includes("--clear-milestone"),
    });
    console.log(JSON.stringify(updated,null,2));
  }else if(op==="step-map-check"){
    const project=id||"粉色别墅";
    const stepIndex=Number(file);
    const stepMap=loadStepMap(stateDir,project);
    if(!stepMap)throw Error(`未找到项目「${project}」的锁定步骤地图`);
    const checked=validateStepExecution({stepMap,requestedStepIndex:Number.isInteger(stepIndex)?stepIndex:undefined,mapVersion:flag("version")||undefined});
    console.log(JSON.stringify({stepMap:{project:stepMap.project,mapVersion:stepMap.mapVersion,currentStep:stepMap.currentStep,totalSteps:stepMap.totalSteps,completedSinceMilestone:stepMap.completedSinceMilestone,milestoneInterval:stepMap.milestoneInterval},checked},null,2));
    if(!checked.ok)process.exitCode=1;
  }else if(op==="appeal-list"){
    console.log(JSON.stringify(listAppeals(stateDir),null,2));
  }else if(op==="appeal-rule"){
    const ruled=ruleAppeal({stateDir,appealId:id,decision:file,ruler:flag("by")||"chii",reason:flag("reason")});
    console.log(JSON.stringify(ruled,null,2));
  }else if(op==="appeal-resume"){
    const cwdArg=flag("cwd")||repoRoot;
    const resumed=await resumeAfterAppeal({stateDir,appealId:id,cwd:cwdArg,log:console});
    console.log(JSON.stringify(resumed,null,2));
  }else if(op==="publish-enqueue"){
    const filesArg=flag("files")?flag("files").split(",").map((s)=>s.trim()).filter(Boolean):[];
    const queued=enqueuePublishRequest({
      stateDir,
      publishId:id,
      cardId:flag("card")||"W-direct",
      seq:Number(flag("seq"))||0,
      project:flag("project")||"粉色别墅",
      slug:flag("slug")||"ai-xiao-tuan-dui",
      commitSha:flag("sha"),
      baseSha:flag("base")||null,
      changedFiles:filesArg,
      builder:flag("builder")||"pipeline",
      title:flag("title")||"",
      summary:flag("summary")||"",
      spec:flag("spec")||"",
      runMode:flag("mode")||"daily-direct",
      reviewTier:flag("tier")||"L0",
      visual:process.argv.includes("--visual"),
    });
    console.log(JSON.stringify(queued,null,2));
  }else if(op==="publish-list"){
    console.log(JSON.stringify({queued:listPublishRequests(stateDir),receipts:listPublishReceipts(stateDir)},null,2));
  }else if(op==="publish-status"){
    console.log(JSON.stringify(getPublishStatus(stateDir,id),null,2));
  }else if(op==="publish-ack"){
    const receipt=ackPublishRequest({
      stateDir,
      publishId:id,
      status:file||"published",
      publisher:flag("by")||"chii",
      artifactVersion:flag("version")||null,
      note:flag("reason")||flag("note")||"",
    });
    console.log(JSON.stringify(receipt,null,2));
  }else if(op==="deferred-list"){
    console.log(JSON.stringify(listDeferredBranches(stateDir),null,2));
  }else if(op==="deferred-resolve"){
    const resolved=resolveDeferredBranch({
      stateDir,
      itemId:id,
      status:file||"done",
      ruler:flag("by")||"chii",
      reason:flag("reason")||"",
    });
    console.log(JSON.stringify(resolved,null,2));
  }else if(op==="register"){
    safeId(id);
    const context=fillRunMembers(JSON.parse(readFileSync(file,"utf8")),stateDir);
    const modeInfo=determineRunMode({
      runMode:context.runMode??null,mode:context.mode??"formal",lockedRunMode:context.lockedRunMode??null,
      plannedFiles:context.plannedFiles,spec:context.spec,visual:context.visual===true,
      isNewProject:context.isNewProject===true,totalSteps:context.totalSteps??1,
      downgradeApprovedBy:context.downgradeApprovedBy??null,
    });
    if(modeInfo.downgradeBlocked)throw Error(modeInfo.downgradeReason);
    const tierInfo=determineReviewTier({
      mode:modeInfo.runMode==="daily-direct"?"fast-track":(context.mode??"formal"),
      plannedFiles:context.plannedFiles,spec:context.spec,
      visual:context.visual===true,requestedTier:context.reviewTier??null,
      lockedTier:context.lockedReviewTier??null,downgradeApprovedBy:context.downgradeApprovedBy??null,
    });
    if(tierInfo.downgradeBlocked)throw Error(tierInfo.downgradeReason);
    const handbooks=selectDomainHandbooks({spec:context.spec,plannedFiles:context.plannedFiles,visual:context.visual===true,domain:context.domain??null});
    const stamped={
      ...context,
      runMode:modeInfo.runMode,lockedRunMode:modeInfo.runMode,runModeReasons:modeInfo.reasons,
      reviewTier:tierInfo.tier,lockedReviewTier:tierInfo.tier,reviewTierReasons:tierInfo.reasons,
      mountedHandbooks:handbooks.map((h)=>({id:h.id,title:h.title,docs:h.docs})),
    };
    assertContext(stamped);saveContext(stateDir,id,stamped);
    console.log(`已登记施工单（模式：${modeInfo.runMode==="daily-direct"?"日常直通":"大项目"}｜审级：${tierInfo.tier}｜施工：${stamped.builder}｜复核：${stamped.reviewer??"无"}${stamped.roleSource?`（按${stamped.roleSource.source==="saved"?"项目角色表":"默认分工"}补齐）`:""}｜挂载手册：${handbooks.map((h)=>h.title).join("、")||"无"}）。`);
  }else if(op==="start"){
    safeId(id);
    const events=JSON.parse(readFileSync(join(stateDir,"workbench-decisions.json"),"utf8")).events;
    const event=events.filter(e=>e.cardId===id).sort((a,b)=>b.seq-a.seq)[0];
    if(!event||event.seen!==true||!["continue","redirect"].includes(event.decision))throw Error("没有已看并拍板的真实记录，不开工。");
    const router=createDecisionRouter({stateDir,launchPipeline:createPipelineLauncher({stateDir,log:console}),log:console});
    const out=await router.routeDecision(event);console.log(JSON.stringify(out));
    if(!["pipeline-launched","itemized-split","handoff-woken","rollback-requested"].includes(out.action))process.exitCode=1;
  }else throw Error("用法：pipeline register|start|tier-check|fast-track-check|constitution-check|stationmaster-state|project-list|project-create|project-import|project-step|step-map-lock|step-map-check|appeal-list|appeal-rule|appeal-resume|publish-enqueue|publish-list|publish-status|publish-ack|deferred-list|deferred-resolve");
}catch(e){console.error(e.message);process.exitCode=1;}
