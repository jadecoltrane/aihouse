import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync,readFileSync,mkdirSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {preflight} from "../status-bridge/src/preflight.mjs";
import {prepareRun, checkDocSync, validateConstitution, constitutionMatches} from "../status-bridge/src/pipeline-host.mjs";

const root=fileURLToPath(new URL("../",import.meta.url));
function fixture(t){
  const cwd=mkdtempSync(join(tmpdir(),"house-"));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  mkdirSync(join(cwd,".aihouse"));
  writeFileSync(join(cwd,".aihouse","RUBRIC.json"),"{}");
  return cwd;
}
test("hair checks isolate lighting layers without copying the prompt",()=>{
  const items=preflight({spec:"刘海和后发 private-example",visual:true});
  assert.deepEqual(items.map(x=>x.id),["hair"]);
  assert.match(items[0].verify,/转灯/);
  assert.doesNotMatch(JSON.stringify(items),/private-example/);
});
test("combine motion, scene, privacy and visual risks without duplicates",()=>{
  assert.deepEqual(preflight({spec:"坐下换装，家具，隐私",visual:true}).map(x=>x.id),["motion","scene","private"]);
  assert.equal(preflight({visual:true})[0].id,"visual");
  assert.deepEqual(preflight({spec:"修正拼写"}),[]);
});
test("CLI preflight uses planned paths and spec",t=>{
  const cwd=fixture(t);
  const report=JSON.parse(execFileSync(process.execPath,[join(root,"status-bridge/scripts/pipeline.mjs"),
    "tier-check","client/src/Workbench.tsx","--spec=派活","--state-dir="+cwd],{cwd,encoding:"utf8"}));
  assert.deepEqual(report.preflight.map(x=>x.id),["dispatch","handoff","ui"]);
});
test("real run preparation sends the same guidance to both roles",t=>{
  const cwd=fixture(t);
  const {dir,rubric}=prepareRun({cwd,id:"sample",context:{spec:"工作台派活",builder:"example",
    plannedFiles:["client/src/Workbench.tsx"],rubric:"keep-me"},card:{id:"local"},baseSha:"a".repeat(40)});
  const rules=readFileSync(join(dir,"RULES.md"),"utf8");
  const saved=JSON.parse(readFileSync(join(dir,"construction.json"),"utf8"));
  assert.match(rules,/允许工作台独立派活/);
  assert.doesNotMatch(rules,/绝不恢复派活/);
  assert.match(rubric,/keep-me/);
  assert.equal(saved.preflight.length,3);
  for(const {verify} of saved.preflight) assert.ok(rules.includes(verify)&&rubric.includes(verify));
});
test("detect drift even when the number of articles stays the same",t=>{
  const cwd=fixture(t);
  const source=readFileSync(join(root,"WORKFLOW.md"),"utf8");
  assert.ok(constitutionMatches(validateConstitution(source).articles));
  writeFileSync(join(cwd,"WORKFLOW.md"),source.replace("允许工作台独立派活","旧版规则"));
  assert.ok(checkDocSync({cwd}).reminders.some(x=>x.includes("核心条款")));
});
