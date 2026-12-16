import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPipelineLauncher } from "../status-bridge/src/pipeline-runner.mjs";
const root=mkdtempSync(join(tmpdir(),"aihouse-spatial-pipeline-"));
const cwd=join(root,"checkout"),remote=join(root,"remote.git");
const git=(...args)=>execFileSync("git",args,{cwd,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
try{
  mkdirSync(join(cwd,".aihouse","runs"),{recursive:true});mkdirSync(join(cwd,"client/src/house"),{recursive:true});
  writeFileSync(join(cwd,".gitignore"),".aihouse/runs/\n.aihouse/as-built-manifest.json\n");
  writeFileSync(join(cwd,".aihouse/zone-map.json"),JSON.stringify({living_room:{aliases:["客厅"],files:["furniture.ts"]}}));
  writeFileSync(join(cwd,".aihouse/RUBRIC.json"),JSON.stringify({checks:[{id:"preserve-existing"}]}));
  writeFileSync(join(cwd,"client/src/house/furniture.ts"),"export const v=1;\n");
  git("init","-b","main");git("config","user.name","Test");git("config","user.email","test@example.test");git("add",".");git("commit","-m","fixture");
  execFileSync("git",["init","--bare",remote],{stdio:"ignore"});git("remote","add","origin",remote);git("push","-u","origin","main");
  process.env.AIHOUSE_REPO_ROOT=cwd;
  const packets=[], shots=[];let checks=0;
  const run=async(argv,opts)=>{
    if(argv[0]==="git"){try{return {passed:true,log:git(...argv.slice(1))};}catch(e){return {passed:false,log:String(e.stderr)}}}
    if(argv.includes("--inventory-only")){writeFileSync(join(cwd,".aihouse/as-built-manifest.json"),JSON.stringify({version:1,objects:[{name:"sofa",room:"living_room",boundingBox:{min:[0,0,0],max:[1,1,1]}}]}));return {passed:true,log:"inventory"};}
    if(argv.includes("scripts/check-spatial-reality.mjs")){checks++;return {passed:checks>1,log:checks===1?"OVERLAP: sofa/candle":"ok"};}
    if(argv.includes("scripts/render-spatial-review.mjs")){
      const dest=argv[argv.indexOf("--output")+1];
      shots.push([argv[argv.indexOf("--angle")+1],argv[argv.indexOf("--phase")+1],argv[argv.indexOf("--zone")+1]]);
      writeFileSync(dest,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),Buffer.alloc(32)]));return {passed:true,log:""};
    }
    return {passed:true,log:"ok"};
  };
  const call=member=>async packet=>{
    packets.push(packet);
    if(packet.kind==="pipeline-build"){
      writeFileSync(join(cwd,"client/src/house/furniture.ts"),"export const v="+(packet.iter+1)+";\n");
      git("add","client");git("commit","-m","fixture round "+packet.iter);
      return {commitSha:git("rev-parse","HEAD"),summary:"改了摆设",changedFiles:[]};
    }
    return {issues:[]};
  };
  const launch=createPipelineLauncher({stateDir:join(root,"state"),cwd,call,run});
  const card={id:"W-spatial",seen:true,decision:"continue"};
  const context={builder:"gpt-astra",reviewer:"gemini",spec:"在客厅放花并调整灯光",verifyCmd:["check"],visual:true,maxIters:2};
  await assert.rejects(launch({card:{...card,seen:false},context,event:{seq:1}}),/not seen/);
  const result=await launch({card,context,event:{seq:1}});
  assert.deepEqual(result.history.map(x=>x.phase),["verify","review"]);
  const [first,second,review]=packets;
  assert.deepEqual(first.spatialContext.zones.map(z=>z.id),["living_room"]);
  assert.equal(first.spatialContext.zones[0].objects[0].name,"sofa");
  assert.match(second.previousVerifyLog,/OVERLAP: sofa\/candle/);
  assert.deepEqual(Object.keys(review.spatialReview.images).sort(),["beforeEyeLevel","beforeNightEyeLevel","beforeNightOverhead","beforeOverhead","eyeLevel","nightEyeLevel","nightOverhead","overhead"]);
  assert.equal(shots.length,8);
  assert(shots.every(([, , zone])=>zone==="living_room"));
  assert.ok(!JSON.stringify(result.payload).includes(".png"));
  assert.equal(git("rev-parse","HEAD"),git("rev-parse","origin/main"));
  console.log("pipeline spatial gate, retry, internal views and fast-forward push passed");
}finally{rmSync(root,{recursive:true,force:true});}
