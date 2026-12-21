// pipeline-host 拆分（2026-12-21）：io 职责，纯搬运。
// 门面 ../pipeline-host.mjs re-export，调用方零改动。
import { atomicWriteJson } from "../../../server/src/atomic-json.mjs";
import { readProjectRoles } from "../../../server/src/project-roles-store.mjs";
import { runMembersFromRoles } from "../../../server/src/project-roles.mjs";
import { memberEnv } from "../member-adapter.mjs";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = process.env.AIHOUSE_REPO_ROOT || fileURLToPath(new URL("../../../", import.meta.url));

export const stateRoot = fileURLToPath(new URL("../../state/", import.meta.url));

export const jargon = /pipeline|typecheck|import|commit|verify|penalty|\bP[0123]\b|盲审|流水线|返修|校验未过|停机/i;

const privatePath = /(?:\.aihouse[\\/]+runs|screenshot(?:Path)?|data:image\/|https?:\/\/|\b[\w.-]+\.(?:png|jpe?g|webp|tsx?|mjs|json)\b)/i;

export const plain = (s, fallback, max=500) => typeof s === "string" && s.trim() && !jargon.test(s) && !privatePath.test(s) ? s.trim().slice(0,max) : fallback;

export function atomicJson(path, value) { atomicWriteJson(path, value); }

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

export const appearanceStandard = "docs/specs/anti-whack-a-mole.md";

export const DEFAULT_BLAST_RADIUS_MAX_FILES = 5;

export const DEFAULT_STEP_TIMEOUT_MS = 15 * 60 * 1000;

export const DEFAULT_MILESTONE_INTERVAL = 3;

export const MAX_CONSTITUTION_ARTICLES = 7;
// 2026-12-17 起 GPT 普通档（gpt-chat）也走命令行（ROUND_TABLE_CLI_GPT_CHAT），网页只剩 Gemini 网页。

// 2026-12-17 起 GPT 普通档（gpt-chat）也走命令行（ROUND_TABLE_CLI_GPT_CHAT），网页只剩 Gemini 网页。
export const CLI_MEMBERS = ["gpt-chat", "gpt-astra", "gemini", "grok"];

export const WEB_MEMBERS = ["gemini-web"];

export const WEB_FALLBACK = { "gemini-web": "gemini" };

/**
 * 施工单带 project 且没写 builder / reviewer / translator 时，按工作台保存的项目角色表补齐
 * （没保存过就用默认分工）。施工单里明确写的成员优先。hard:true 的难活交给「架构」。
 */

/**
 * 施工单带 project 且没写 builder / reviewer / translator 时，按工作台保存的项目角色表补齐
 * （没保存过就用默认分工）。施工单里明确写的成员优先。hard:true 的难活交给「架构」。
 */
export function fillRunMembers(context, stateDir) {
  if (!context || typeof context.project !== "string" || !context.project.trim()) return context;
  const missing = ["builder", "reviewer", "translator"].filter((k) => !context[k]);
  if (!missing.length) return context;
  const { roles, source } = readProjectRoles(stateDir, context.project);
  const members = runMembersFromRoles(roles, { hard: context.hard === true });
  const filled = { ...context, roleSource: { source, filled: missing } };
  for (const k of missing) filled[k] = members[k];
  return filled;
}

/**
 * 第一层：核心宪法（≤7 条，全员常驻，机器校验条数）。
 * 只留真红线；不含临时日期/额度状态，领域细则按需挂载第二层手册。
 */
