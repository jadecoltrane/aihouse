#!/usr/bin/env node
// Register a construction order; start only from an existing server decision;
// run tier/fast-track/write-lock/doc-sync checks; manage step-maps and appeals.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  stateRoot, repoRoot, saveContext, assertContext, safeId,
  checkWriteLock, evaluateFastTrack, checkDocSync, determineReviewTier,
  listAppeals, ruleAppeal, parseStepsMarkdown, lockStepMap, loadStepMap, validateStepExecution,
} from "../src/pipeline-host.mjs";
import { createDecisionRouter } from "../src/workbench-decisions.mjs";
import { createPipelineLauncher } from "../src/pipeline-runner.mjs";
const [op,id,file]=process.argv.slice(2);
const stateDir=process.env.AIHOUSE_STATE_DIR||stateRoot;
const flag=(name)=>process.argv.find(x=>x.startsWith(`--${name}=`))?.slice(name.length+3)??"";
try {
  if(op==="tier-check"||op==="fast-track-check"){
    const lock=checkWriteLock(stateDir);
    const files=process.argv.slice(3).filter(x=>!x.startsWith("--"));
    const specArg=flag("spec");
    const modeArg=flag("mode")||(op==="fast-track-check"?"fast-track":"formal");
    const visualArg=process.argv.includes("--visual");
    const tier=determineReviewTier({mode:modeArg,plannedFiles:files,spec:specArg,visual:visualArg});
    const gate=evaluateFastTrack({changedFiles:files,spec:specArg});
    const docSync=checkDocSync({cwd:repoRoot,changedFiles:files});
    console.log(JSON.stringify({lock,tier,gate,docSync},null,2));
    if(lock.locked||(op==="fast-track-check"&&gate.upgradeRequired))process.exitCode=1;
  }else if(op==="step-map-lock"){
    const project=id||"粉色别墅";
    const md=readFileSync(file,"utf8");
    const steps=parseStepsMarkdown(md);
    const interval=Number(flag("interval"))||3;
    const mapVersion=flag("version")||"v1";
    const locked=lockStepMap({stateDir,project,mapVersion,steps,milestoneInterval:interval});
    console.log(JSON.stringify(locked,null,2));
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
  }else if(op==="register"){
    safeId(id);
    const context=JSON.parse(readFileSync(file,"utf8"));
    const tierInfo=determineReviewTier({
      mode:context.mode??"formal",plannedFiles:context.plannedFiles,spec:context.spec,
      visual:context.visual===true,requestedTier:context.reviewTier??null,
      lockedTier:context.lockedReviewTier??null,downgradeApprovedBy:context.downgradeApprovedBy??null,
    });
    if(tierInfo.downgradeBlocked)throw Error(tierInfo.downgradeReason);
    const stamped={...context,reviewTier:tierInfo.tier,lockedReviewTier:tierInfo.tier,reviewTierReasons:tierInfo.reasons};
    assertContext(stamped);saveContext(stateDir,id,stamped);
    console.log(`已登记施工单（规则审级：${tierInfo.tier}），等 Jade 看卡并拍板。`);
  }else if(op==="start"){
    safeId(id);
    const events=JSON.parse(readFileSync(join(stateDir,"workbench-decisions.json"),"utf8")).events;
    const event=events.filter(e=>e.cardId===id).sort((a,b)=>b.seq-a.seq)[0];
    if(!event||event.seen!==true||!["continue","redirect"].includes(event.decision))throw Error("没有已看并拍板的真实记录，不开工。");
    const router=createDecisionRouter({stateDir,launchPipeline:createPipelineLauncher({stateDir,log:console}),log:console});
    const out=await router.routeDecision(event);console.log(JSON.stringify(out));
    if(out.action!=="pipeline-launched")process.exitCode=1;
  }else throw Error("用法：pipeline register|start|tier-check|fast-track-check|step-map-lock|step-map-check|appeal-list|appeal-rule");
}catch(e){console.error(e.message);process.exitCode=1;}
