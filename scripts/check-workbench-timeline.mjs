import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { currentPulse, belongsToStep, projectState, nextPlan, consentLabel, recentChanges } from "../client/src/progress.ts";
import { writeHeartbeat, clearHeartbeat, lockStepMap, previewStep, loadStepMap } from "../status-bridge/src/pipeline-host.mjs";
import { createQueuedReporter } from "../status-bridge/src/pipeline-runner.mjs";

const project={id:"p1",name:"甲",steps:[{id:"login",title:"邮箱登录"},{id:"sync",title:"学习记录同步"}],
  currentStep:1,mapVersion:"v1",archiveState:"ongoing",status:"active"};
const pulse={active:true,project:"甲",version:"v1",stepId:"login",stepIndex:1,updatedAt:200000,startedAt:190000,
  member:"gemini",stage:"正在评审",iter:2,timeoutMs:120000};
const card={projectId:"p1",stepId:"login",stepVersion:"v1",stepNumber:1};
function temp(t) {
  const dir=mkdtempSync(join(tmpdir(),"timeline-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test("live labels require a fresh matching project, step and plan",()=>{
  assert.equal(currentPulse(project,[pulse],201000,false),pulse);
  for(const change of [{stepId:"sync"},{stepIndex:2},{version:"v2"},{project:"乙"},{active:false},
    {timeoutMs:5000},{updatedAt:5000},{updatedAt:230000},{version:undefined}]){
    assert.equal(currentPulse(project,[{...pulse,...change}],201000,false),undefined);
  }
  assert.equal(currentPulse(project,[pulse],201000,true),undefined);
  assert.equal(currentPulse({...project,status:"paused"},[pulse],201000,false),undefined);
  assert.equal(projectState(project,1,false,pulse),"等你拍板");
  assert.equal(projectState(project,0,false),"暂无新动态");
  assert.equal(projectState(project,0,true,pulse),"同步延迟");
  assert.match(nextPlan(project),/计划第 2 步.*学习记录同步/);
  assert.doesNotMatch(nextPlan({...project,status:"done"}),/计划/);
});
test("no guessed attachment across plan versions, ids or projects",()=>{
  assert.equal(belongsToStep(project,1,card),true);
  for (const delta of [{projectId:"p2"},{stepNumber:2},{stepId:null},{stepVersion:"old"}])
    assert.equal(belongsToStep(project,1,{...card,...delta}),false);
  assert.deepEqual(recentChanges([{seq:4},{seq:2}],2),[{seq:4}]);
  assert.deepEqual(recentChanges([{seq:4}],null),[]);
  assert.doesNotMatch(consentLabel(null,1),/推进/);
  assert.match(consentLabel("handoff",1),/接棒/);
});
test("simultaneous runs cannot erase each other's status, each trail stays small",t=>{
  const dir=temp(t);
  const read=()=>readdirSync(join(dir,"workbench-pulses")).map(file=>JSON.parse(readFileSync(join(dir,"workbench-pulses",file))));
  writeHeartbeat(dir,{...pulse,run:"alpha"});
  for(let i=0;i<10;i++)writeHeartbeat(dir,{...pulse,run:"beta",project:"乙",stage:"检查"+i});
  assert.equal(read().length,2);
  clearHeartbeat(dir,"alpha");
  assert.equal(read().length,1);
  assert.equal(read()[0].project,"乙");
  assert.equal(read()[0].trail.length,6);
  assert.equal(read()[0].trail.at(-1).stage,"检查9");
  clearHeartbeat(dir,"beta");
  assert.equal(read().length,0);
});
test("report copy distinguishes a real follow-up order, a plan and a milestone",async t=>{
  const stateDir=temp(t);
  const map=lockStepMap({stateDir,project:project.name,steps:project.steps});
  const {pendingStep}=previewStep(map,1,"完成");
  for (const [i,next,effect] of [[1,{stepIndex:2,stepId:"sync"},"advance"],[2,null,"record"],[3,null,"milestone"],[4,{stepIndex:3},undefined]]) {
    const report=createQueuedReporter({stateDir,card:{id:"W-sample"},event:{seq:i},context:{project:project.name,next}});
    const id=await report({actor:"chii",title:"检查登录",summary:"完成"},{pendingStep:{...pendingStep,milestoneApproved:i===3}});
    const saved=JSON.parse(readFileSync(join(stateDir,"workbench-report-queue",id+".json")));
    assert.equal(saved.stepId,"login");
    assert.equal(saved.stepVersion,"v1");
    assert.equal(saved.effect,effect);
    assert.equal(saved.title,"[甲] 检查登录");
    if(i===1)assert.match(saved.nextStep,/学习记录同步/);
    else assert.doesNotMatch(consentLabel(saved.effect,saved.stepNumber),/推进/);
  }
  assert.equal(loadStepMap(stateDir,project.name).currentStep,1);
});
test("migration keeps old cards unbound; new cards bind in either import order; visit log is read-only",t=>{
  const db=new DatabaseSync(":memory:");
  t.after(()=>db.close());
  const folder=new URL("../drizzle/",import.meta.url);
  for(const name of readdirSync(folder).filter(n=>/^\d+.*\.sql$/.test(n)).sort()){
    if(name.startsWith("0024")) db.exec("INSERT INTO workbench_cards(id,actor,title,summary,created_at) VALUES('old','grok','[甲] 第 1 步','旧结果',1)");
    db.exec(readFileSync(new URL(name,folder),"utf8"));
  }
  const add=db.prepare("INSERT INTO workbench_cards(id,actor,title,summary,step_id,step_number,step_version,created_at) VALUES(?,'chii','[甲] 登录','已提交','login',1,'v1',2)");
  add.run("before");
  db.exec("INSERT INTO workbench_projects(id,name,created_at,updated_at) VALUES('p1','甲',1,1)");
  add.run("after");
  assert.deepEqual(db.prepare("select project_id from workbench_cards order by id").all().map(c=>c.project_id),["p1","p1",null]);
  const changes=()=>db.prepare("select * from workbench_changes order by seq desc").all();
  assert.equal(changes().length,2);
  assert.equal(db.prepare("select sum(seen) AS seen from workbench_cards").get().seen,0);
  db.exec("UPDATE workbench_cards SET seen=1 WHERE id='before'");
  assert.equal(changes().length,2);
  db.exec("UPDATE workbench_cards SET seen=0,revision=revision+1 WHERE id='before'");
  assert.match(changes()[0].label,/重新核对/);
  db.exec("UPDATE workbench_cards SET status='paused',direction_note='等素材',decided_at=3 WHERE id='before'");
  assert.match(changes()[0].label,/等素材/);
  db.exec("UPDATE workbench_projects SET pinned=1,criteria_json='[]'");
  assert.equal(changes().length,4);
  db.exec("UPDATE workbench_projects SET status='paused',pause_reason='等图片',updated_at=4");
  assert.match(changes()[0].label,/等图片/);
  db.exec("UPDATE workbench_projects SET status='active',current_step=2,updated_at=5");
  db.exec("UPDATE workbench_projects SET current_step=1,updated_at=6");
  assert.match(changes()[0].label,/重新打开第 1 步/);
  assert.equal(db.prepare("pragma foreign_key_check").all().length,0);
});
