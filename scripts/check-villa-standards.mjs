#!/usr/bin/env bun
import {spawnSync} from "node:child_process";
import {existsSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {parseArgs} from "node:util";

const dir=dirname(fileURLToPath(import.meta.url));
const root=resolve(dir,"..");
const TASKS={
  structure:[
    ["architecture-mounts","白模和装饰独立、挂点随结构、允许替换外观"],
    ["villa-assembly","原别墅和不同格局的替代白模可装配"],
    ["door-cutaways","开口和切墙后的视口正常，恢复不缺件"],
    ["elevator-cutaways","三层剖视的井底遮挡、轿厢归属及全屋恢复"],
    ["roof-openings","屋顶开口保留，空洞不被面片挡住"],
    ["audit-architecture","指定屋顶、茶室与外墙接缝的高面积共面检查"],
  ],
  space:[
    ["spatial-reality","全屋实测占用、支撑、旧物变差、关键通路、外景越界和交互"],
    ["dining-seat-heights","餐厅四个座位及交互点为 28 厘米"],
    ["sunroom-tea","花房茶几、吊椅、地毯与入口净空"],
    ["rose-walk-clearance","海边步道不被沙地或小碎屑盖住"],
  ],
  appearance:[
    ["outdoor-night-balance","室外白漆总控、亮度上限、灯具和玻璃独立"],
    ["interior-night-balance","室内反光、局部灯池和花房夜色"],
    ["indoor-lamp-reference","室内灯具和两处平台亮度参考"],
    ["spatial-weather","下雨下雪不进主屋和茶室"],
    ["night-strollers","清醒夜间保留少量海边行人，睡眠和天气限制不变"],
  ],
  mobile:[
    ["scene-budget","移动和停下的像素预算、闲时刷新及阴影策略"],
    ["mobile-transparent","手机和桌面的透明层顺序和移动时减少透明绘制"],
    ["villa-static-budget","静态绘制和面数不许继续超出当前基线（原预算另列）"],
    ["mirror-reflection","一楼镜面真反射只在中/近景朝向镜头时限帧渲染"],
  ],
  workflow:[
    ["pipeline-runner","已看/拍板门槛、独立验收、文字回执、停机留现场"],
    ["pipeline-spatial","改前清单、自动拦截、全景先于局部、证据不入回执"],
    ["repo-assets-fixtures","模型、内部证据和超额资产不进外发提交"],
    ["evidence-retention","只清理过期、已处理的本机评审截图"],
  ],
  diagnostics:[
    ["scene","旧整场检查：已知部分屋面覆盖探针失败"],
    ["furniture","旧家具目录检查：已知阁楼抱枕与长凳范围相交"],
    ["villa-walk-route","旧动线检查：已知阁楼北端起点目前不通"],
    ["room-light-budget","旧灯位常量检查：与当前厨房灯位存在差异"],
  ],
};
const defaultProfiles=Object.keys(TASKS).filter(name=>name!=="diagnostics");
export function inspectionPlan(profiles=[]) {
  const names=profiles.length?[...new Set(profiles)]:defaultProfiles;
  if(names.some(name=>!Object.hasOwn(TASKS,name))) throw Error("Valid profiles: "+Object.keys(TASKS).join(", "));
  return names.flatMap(profile=>TASKS[profile].map(([task,purpose])=>({profile,task,purpose})));
}
export function inspectVilla(plan, {manifest, strictBudget=false, run=spawnSync}={}) {
  const results=[];
  for(const {profile,task,purpose} of plan) {
    const file=resolve(dir,(task.startsWith("audit-")?"":"check-")+task+".mjs");
    if(!existsSync(file)) throw Error("Required villa check missing: "+task);
    const args=[file,...(task==="spatial-reality"?["--core-only",...(manifest?["--manifest",resolve(manifest)]:[])]:[]),
      ...(task==="mobile-transparent"?["--layers-only"]:[]),
      ...(task==="villa-static-budget"&&strictBudget?["--strict"]:[])];
    console.log(`\n[${profile}] ${purpose}`);
    const outcome=run(process.execPath,args,{cwd:root,stdio:"inherit",timeout:75_000});
    const passed=outcome.status===0 && !outcome.error;
    if(outcome.error)console.error(outcome.error.message);
    results.push({profile,task,passed});
  }
  return results;
}
function main() {
  const {values}=parseArgs({options:{profile:{type:"string",multiple:true},manifest:{type:"string"},list:{type:"boolean"},"strict-budget":{type:"boolean"}}});
  const plan=inspectionPlan(values.profile);
  if(values.list){
    for(const {profile,task,purpose} of plan)console.log(`${profile}\t${task}\t${purpose}`);
    return;
  }
  const results=inspectVilla(plan,{manifest:values.manifest,strictBudget:values["strict-budget"]});
  const failed=results.filter(x=>!x.passed);
  console.log(`\nVilla standards: ${results.length-failed.length}/${results.length} passed.`);
  for(const {profile,task} of failed)console.error(`FAILED [${profile}] ${task}`);
  if(failed.length)process.exitCode=1;
}
if(import.meta.main)main();
