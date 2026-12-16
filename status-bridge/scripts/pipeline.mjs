#!/usr/bin/env node
// Register a construction order; start only from an existing server decision.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { stateRoot, saveContext, assertContext, safeId } from "../src/pipeline-host.mjs";
import { createDecisionRouter } from "../src/workbench-decisions.mjs";
import { createPipelineLauncher } from "../src/pipeline-runner.mjs";
const [op,id,file]=process.argv.slice(2);
const stateDir=process.env.AIHOUSE_STATE_DIR||stateRoot;
try {
  safeId(id);
  if(op==="register"){
    const context=JSON.parse(readFileSync(file,"utf8"));assertContext(context);saveContext(stateDir,id,context);
    console.log("已登记施工单，等 Jade 看卡并拍板。");
  }else if(op==="start"){
    const events=JSON.parse(readFileSync(join(stateDir,"workbench-decisions.json"),"utf8")).events;
    const event=events.filter(e=>e.cardId===id).sort((a,b)=>b.seq-a.seq)[0];
    if(!event||event.seen!==true||!["continue","redirect"].includes(event.decision))throw Error("没有已看并拍板的真实记录，不开工。");
    const router=createDecisionRouter({stateDir,launchPipeline:createPipelineLauncher({stateDir,log:console}),log:console});
    const out=await router.routeDecision(event);console.log(JSON.stringify(out));
    if(out.action!=="pipeline-launched")process.exitCode=1;
  }else throw Error("用法：pipeline register <完整卡号> <施工单.json> 或 pipeline start <完整卡号>");
}catch(e){console.error(e.message);process.exitCode=1;}
