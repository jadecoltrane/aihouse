// Host-only operations. No rollback, no shell interpolation, no automatic next card.
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, statSync, realpathSync, unlinkSync } from "node:fs";
import { join, resolve, relative, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { configuredArgv, memberEnv, createCliAdapter } from "./member-adapter.mjs";

export const repoRoot = process.env.AIHOUSE_REPO_ROOT || fileURLToPath(new URL("../../", import.meta.url));
export const stateRoot = fileURLToPath(new URL("../state/", import.meta.url));
export const jargon = /pipeline|typecheck|import|commit|verify|penalty|\bP[012]\b|盲审|流水线|返修|校验未过|停机/i;
const privatePath = /(?:\.aihouse[\\/]+runs|screenshot(?:Path)?|data:image\/|https?:\/\/|\b[\w.-]+\.(?:png|jpe?g|webp|tsx?|mjs|json)\b)/i;
export const plain = (s, fallback, max=500) => typeof s === "string" && s.trim() && !jargon.test(s) && !privatePath.test(s) ? s.trim().slice(0,max) : fallback;
export function atomicJson(path, value) {
  const tmp = path + "." + process.pid + "." + Math.random().toString(36).slice(2) + ".tmp";
  writeFileSync(tmp, JSON.stringify(value,null,2)+"\n", {mode:0o600});
  renameSync(tmp,path);
}
export function safeId(id) {
  if (typeof id !== "string" || !/^W-[a-zA-Z0-9-]{1,76}$/.test(id)) throw Error("invalid card ID");
  return id;
}
export function loadContext(stateDir,id) {
  safeId(id);
  const own=join(stateDir,"workbench-card-context",id+".json");
  if(existsSync(own)) return JSON.parse(readFileSync(own,"utf8"));
  const legacy=join(stateDir,"workbench-cards-meta.json");
  return existsSync(legacy)?JSON.parse(readFileSync(legacy,"utf8"))[id]:undefined;
}
export function saveContext(stateDir,id,context) {
  const dir=join(stateDir,"workbench-card-context");
  mkdirSync(dir,{recursive:true,mode:0o700});
  atomicJson(join(dir,safeId(id)+".json"),context);
}
export function runId(cardId,seq) {
  return createHash("sha256").update(safeId(cardId)+":"+String(seq)).digest("hex").slice(0,32);
}
export function claim(stateDir,event) {
  const dir=join(stateDir,"workbench-run-claims");
  mkdirSync(dir,{recursive:true,mode:0o700});
  const path=join(dir,runId(event.cardId,event.seq)+".json");
  const lock=join(stateDir,"workbench-pipeline.lock");
  if(existsSync(path))return {action:"already-claimed"};
  try {writeFileSync(lock,JSON.stringify({pid:process.pid,cardId:event.cardId,seq:event.seq}),{flag:"wx",mode:0o600});}
  catch(e){if(e.code==="EEXIST")return {action:"busy"};throw e;}
  try {writeFileSync(path,JSON.stringify({cardId:event.cardId,seq:event.seq,status:"running",at:Date.now()}),{flag:"wx",mode:0o600});}
  catch(e){unlinkSync(lock);if(e.code==="EEXIST")return {action:"already-claimed"};throw e;}
  return {finish(status){try{atomicJson(path,{cardId:event.cardId,seq:event.seq,status,at:Date.now()});}finally{unlinkSync(lock);}}};
}
export function command(argv,{cwd=repoRoot,env=memberEnv(),timeout=300000}={}) {
  if(!Array.isArray(argv)||!argv.length||argv.some(x=>typeof x!=="string"||!x||x.includes("\0")))throw Error("invalid command argv");
  return new Promise(resolveResult=>{
    let log="",done=false;
    const child=spawn(argv[0],argv.slice(1),{cwd,env,stdio:["ignore","pipe","pipe"],detached:true});
    const append=c=>{log=(log+c.toString()).slice(-12000);};
    child.stdout.on("data",append);child.stderr.on("data",append);
    const finish=passed=>{if(done)return;done=true;clearTimeout(timer);resolveResult({passed,log});};
    const timer=setTimeout(()=>{try{process.kill(-child.pid,"SIGKILL");}catch{child.kill("SIGKILL");}finish(false);},timeout);
    child.once("error",e=>{append(String(e));finish(false);});
    child.once("close",code=>finish(code===0));
  });
}
export const appearanceStandard = "docs/plan/anti-whack-a-mole.md";
const appearanceWords = /夜景|夜色|亮度|偏亮|偏暗|太亮|太暗|灯光|照明|材质|反光|饱和[度]?|色调|颜色|色温|压暗|调亮|调暗|\b(?:night|lighting|material|brightness|gloss|saturation|color|colour)\b/i;
export function appearancePolicy(context) {
  const explicit = typeof context.appearanceFamily==="string"?[context.appearanceFamily]:context.appearanceFamily;
  const families=(Array.isArray(explicit)?explicit:[]).filter(x=>typeof x==="string"&&x.trim()).map(x=>x.trim());
  if(!families.length&&!appearanceWords.test([context.title,context.spec,context.directionNote].join(" ")))return null;
  return {standard:appearanceStandard, families, 
    scope:"先跨层扫同用途、同材质、同时段的物件；列共享参数、核对范围、授权里要改的内容及有理由的例外。查全屋不等于改全屋；其他几何、既有成果和未受影响时段不变。",
    reviewOrder:["overhead","nightOverhead","eyeLevel","nightEyeLevel"]};
}
export function validAppearanceSweep(sweep) {
  const bounded=(x)=>typeof x==="string"&&x.trim().length>0&&x.length<=800;
  return !!sweep&&bounded(sweep.reference)&&bounded(sweep.sharedControl)
    &&Array.isArray(sweep.inspected)&&sweep.inspected.length>=2&&sweep.inspected.length<=30
    &&sweep.inspected.every(bounded)&&new Set(sweep.inspected.map(x=>x.trim())).size>=2
    &&Array.isArray(sweep.exceptions)&&sweep.exceptions.length<=20&&sweep.exceptions.every(bounded);
}
export function assertContext(context) {
  if(!context || typeof context.spec!=="string" || !context.spec.trim()) throw Error("missing construction spec");
  const family=m=>m==="gpt-chat"||m==="gpt-astra"?"gpt":m;
  if(context.appearanceFamily!==undefined){
    const f=typeof context.appearanceFamily==="string"?[context.appearanceFamily]:context.appearanceFamily;
    if(context.visual!==true||!Array.isArray(f)||!f.length||f.length>8||f.some(v=>typeof v!=="string"||!v.trim()||v.length>100))
      throw Error("appearanceFamily requires bounded names and visual=true");
  }
  const members=["gpt-astra","gpt-chat","gemini","grok"];
  if(!members.includes(context.builder)||!members.includes(context.reviewer)||family(context.builder)===family(context.reviewer)) throw Error("builder and reviewer must be different model families");
  if(!Array.isArray(context.verifyCmd)||!context.verifyCmd.length)throw Error("verifyCmd required");
  if(context.screenshotCmd!==undefined&&(!Array.isArray(context.screenshotCmd)||!context.screenshotCmd.length))throw Error("invalid screenshotCmd");
  if(context.maxIters!==undefined&&(!Number.isInteger(context.maxIters)||context.maxIters<1||context.maxIters>3))throw Error("maxIters must be 1–3");
}
export function memberCaller(member,cwd=repoRoot) {
  const argv=configuredArgv("ROUND_TABLE_CLI_"+member.toUpperCase().replaceAll("-","_"));
  const adapter=createCliAdapter({argv,env:memberEnv(),mode:"json",cwd});
  return packet=>adapter.dispatch({packet,deadline:Date.now()+2*3600000});
}
export async function syncMain(cwd=repoRoot,run=command) {
  const git=async (...args)=>{const r=await run(["git",...args],{cwd});if(!r.passed)throw Error("git preflight failed: "+args[0]);return r.log.trim();};
  if(await git("branch","--show-current")!=="main")throw Error("pipeline requires main");
  if(await git("status","--porcelain"))throw Error("working tree not clean; preserve it and stop");
  await git("pull","--ff-only","origin","main");
  return git("rev-parse","HEAD");
}
export async function translateDirection({context,note,id,cwd=repoRoot,call=memberCaller}) {
  if(typeof note!=="string"||!note.trim())throw Error("redirect requires Jade's note");
  const rubricPath=join(cwd,".aihouse","RUBRIC.json");
  const rubric=JSON.parse(readFileSync(rubricPath,"utf8"));
  if(!Array.isArray(rubric.checks))throw Error("invalid rubric");
  const translated=await call(context.translator??context.reviewer,cwd)({kind:"pipeline-direction",note,previousSpec:context.spec,rubric,
    appearancePolicy:appearancePolicy({...context,directionNote:note}),
    instruction:"把 Jade 原话翻译为施工单 spec（范围、禁止改动、验收标准）和审美检查项 checks。涉及光色材质时，列同类检查范围、共用设置和有理由的例外；区分检查与改动，不扩大授权。只回 JSON {spec,checks}。不自行施工、不改文件、不编造喜好。"});
  if(typeof translated.spec!=="string"||!translated.spec.trim()||!Array.isArray(translated.checks)||!translated.checks.length||translated.checks.length>10||translated.checks.some(c=>typeof c!=="string"||!c.trim()||c.length>800))throw Error("invalid direction translation");
  for(const [i,check] of translated.checks.entries()){
    const key="jade-"+id+"-"+(i+1);
    if(!rubric.checks.some(x=>x.id===key))rubric.checks.push({id:key,check,source:note});
  }
  atomicJson(rubricPath,rubric);
  return {...context,spec:translated.spec,rubric:JSON.stringify(rubric),directionNote:note};
}
export function prepareRun({cwd=repoRoot,id,context,card,baseSha}) {
  const dir=join(cwd,".aihouse","runs",id);
  mkdirSync(dir,{recursive:true,mode:0o700});
  const rubric=readFileSync(join(cwd,".aihouse","RUBRIC.json"),"utf8");
  atomicJson(join(dir,"construction.json"),{cardId:card.id,baseSha,spec:context.spec,originalDirection:context.directionNote??null,appearancePolicy:context.visual===true?appearancePolicy(context):null,builder:context.builder,reviewer:context.reviewer,visual:context.visual===true});
  atomicJson(join(dir,"rubric.json"),{repository:JSON.parse(rubric),additional:context.rubric??""});
  writeFileSync(join(dir,"RULES.md"),[
    "# 开工前立规矩","只做施工单范围；保留已有成果。","先同步 main，禁止 git reset --hard、强推、改写历史或擅自回退。",
    "涉及光色材质先按 docs/plan/anti-whack-a-mole.md 查同类、用共用设置、列例外，先看全景后看近景。","施工与评审必须不同模型家族、干净会话。","每轮自动检查；画面任务必须有真实截图，截图仅供独立评审，不发工作台、不进 Git。",
    "最多三轮；变差就保留现场停下，报一张待看卡。未看、未明确拍板不得启动；不串联下一步。",
    "给 Jade 的卡全用大白话；只写文字和仓库版本，不带图片、截图路径、日志。"
  ].join("\n")+"\n",{mode:0o600});
  return {dir,rubric:rubric+"\n"+(context.rubric??"")};
}
export async function captureInternal({context,dir,iter,angle,phase="day",zone="",cwd=repoRoot,run=command}) {
  if(context.visual!==true)return {passed:true,screenshotPath:null};
  const path=join(dir,"iter-"+iter+(angle?"-"+angle:"")+(phase==="night"?"-night":"")+".png");
  if(existsSync(path))return {passed:false,screenshotPath:null};
  const argv=context.screenshotCmd.map(x=>x.replaceAll("{output}",path).replaceAll("{angle}",angle??"eyeLevel").replaceAll("{phase}",phase).replaceAll("{zone}",zone));
  const r=await run(argv,{cwd,env:{...memberEnv(),AIHOUSE_SCREENSHOT_PATH:path}});
  try {
    const st=statSync(path), rel=relative(realpathSync(dir),realpathSync(path));
    if(!r.passed||!st.isFile()||st.size<24||st.size>25*1024*1024||isAbsolute(rel)||rel.startsWith("..")||!readFileSync(path).subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error();
    return {passed:true,screenshotPath:path};
  } catch {return {passed:false,screenshotPath:null};}
}
