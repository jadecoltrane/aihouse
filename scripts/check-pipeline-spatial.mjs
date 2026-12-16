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
  const packets=[], shots=[];let checks=0, builds=0, withSweep=true, withReview=true, withMaster=false;
  const run=async(argv,opts)=>{
    if(argv[0]==="git"){try{return {passed:true,log:git(...argv.slice(1))};}catch(e){return {passed:false,log:String(e.stderr)}}}
    if(argv.includes("--inventory-only")){writeFileSync(join(cwd,".aihouse/as-built-manifest.json"),JSON.stringify({version:1,objects:[{name:"sofa",room:"living_room",boundingBox:{min:[0,0,0],max:[1,1,1]}}]}));return {passed:true,log:"inventory"};}
    if(argv.includes("scripts/check-villa-standards.mjs")){checks++;return {passed:checks>1,log:checks===1?"OVERLAP: sofa/candle":"ok"};}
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
      writeFileSync(join(cwd,"client/src/house/furniture.ts"),"export const v="+(packet.iter+1)+";\n// revision "+(++builds)+"\n");
      git("add","client");
      if(withMaster){writeFileSync(join(cwd,"source.blend"),"model source fixture");git("add","-f","source.blend");}
      git("commit","-m","fixture round "+packet.iter);
      return {commitSha:git("rev-parse","HEAD"),summary:"改了摆设",changedFiles:[],
        ...(withSweep?{appearanceSweep:{reference:"客厅窗边灯",sharedControl:"统一的房间夜间亮度",
          inspected:["客厅：与参考一致","露台：没有受到影响"],exceptions:["露台工作灯保留原用途"]}}:{})};
    }
    return {issues:[],appearanceReviewed:withReview};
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
  assert.deepEqual(shots.slice(0,4),[
    ["overhead","day",""],["overhead","night",""],["eyeLevel","day","living_room"],["eyeLevel","night","living_room"]
  ]);
  assert.deepEqual(first.appearancePolicy.reviewOrder,["overhead","nightOverhead","eyeLevel","nightEyeLevel"]);
  assert.equal(review.appearanceSweep.inspected.length,2);
  assert.ok(!JSON.stringify(result.payload).includes(".png"));
  assert.ok(!JSON.stringify(result.payload).includes("统一的房间夜间亮度"));
  assert.equal(git("rev-parse","HEAD"),git("rev-parse","origin/main"));
  const approved=git("rev-parse","origin/main");
  withSweep=false;packets.length=0;shots.length=0;
  const missingSweep=await launch({card,context:{...context,maxIters:1},event:{seq:2}});
  assert.equal(missingSweep.history[0].phase,"verify");
  assert.equal(packets.filter(x=>x.kind==="pipeline-blind-review").length,0);
  assert.equal(git("rev-parse","origin/main"),approved);
  withSweep=true;withReview=false;packets.length=0;shots.length=0;
  const missingReview=await launch({card,context:{...context,maxIters:1},event:{seq:3}});
  assert.equal(missingReview.history[0].p1,1);
  assert.match(missingReview.payload.reviewText,/还没按全景核对/);
  assert.equal(git("rev-parse","origin/main"),approved);
  withReview=true;withMaster=true;packets.length=0;
  const assetStop=await launch({card,context,event:{seq:4}});
  assert.equal(assetStop.history.length,1,"never retry unpublished forbidden-asset history");
  assert.match(assetStop.payload.reviewText,/没有上传/);
  assert.equal(packets.filter(x=>x.kind==="pipeline-blind-review").length,0);
  assert.equal(git("rev-parse","origin/main"),approved);
  assert.equal(existsSync(join(cwd,"source.blend")),true,"preserve the private local master");
  console.log("spatial gate, approval, whole-scene evidence, and missing-sweep/review/asset rejection passed");
}finally{rmSync(root,{recursive:true,force:true});}
