import { dispatchReceiptState, isV2Dispatch } from "./dispatch-state.mjs";
import { defineAction, z, type Ctx } from "@hatch/space-sdk";
import { privileged } from "@space/privileged";
import { and, desc, eq, inArray } from "drizzle-orm";
import * as schema from "./schema";
const table=schema.dispatchTasks;
const member=z.enum(["chii","gemini","grok","gpt-chat","gpt-astra"]);
const state=z.enum(["queued","approval","ready","web_wait","starting","running","web_sent","stopping","done","failed","timeout","cancelled"]);
const taskShape=z.object({id:z.string(),memberId:member,task:z.string(),state,risk:z.string(),brief:z.string(),result:z.string(),createdAt:z.number(),updatedAt:z.number(),revision:z.number(),
 requestId:z.string().nullable(),project:z.string()});
type Task=z.infer<typeof taskShape>;
type State=Task["state"];
const active:State[]=["starting","running","web_sent","stopping"];
const pending:State[]=["queued","approval","ready","web_wait"];
async function read(ctx:Ctx,id:string):Promise<Task>{
 const [row]=await ctx.db<typeof schema>().select().from(table).where(eq(table.id,id)).limit(1);
 if(!row)throw Error("任务找不到了");return row;
}
async function list(ctx:Ctx){
 const db=ctx.db<typeof schema>();
 const [live,recent]=await Promise.all([db.select().from(table).where(inArray(table.state,[...pending,...active])),db.select().from(table).orderBy(desc(table.createdAt)).limit(100)]);
 return [...new Map([...recent,...live].map(t=>[t.id,t])).values()].sort((a,b)=>b.createdAt-a.createdAt);
}
/** 本地队列直跑成员（主人 2026-12-14 定，取消排队等小叽预检；
 *  2026-12-17 起 gpt-chat 也并入）：CLI 成员建单即 ready、brief=原任务、
 *  risk=""，门铃带任务 JSON 落桥的本地队列由执行器直接跑；chii 是
 *  主持人本人，保持 queued 旧流程。gpt-chat 不再走 web_wait 人工
 *  转交（网页端额度与 CLI 共用，Jade 2026-12-17 定）：它在执行器
 *  侧是普通任务档（命令行 6.2 Sol 高档），gpt-astra 是难任务档
 *  （命令行 6.3 Astra 中档），具体模型参数在桥的成员 CLI 配置里
 *  （ROUND_TABLE_CLI_GPT_CHAT / ROUND_TABLE_CLI_GPT_ASTRA），不在
 *  这里写死。web_wait/web_sent 状态与 handoff/request_stop 主机
 *  操作只为历史行保留兼容，新任务不再进入。 */
const CLI_DIRECT:Task["memberId"][]=["gemini","grok","gpt-chat","gpt-astra"];
/** 成员实际收到的文字：带项目时加 [项目名] 前缀，和工作台卡片标题一致。 */
function dispatchBrief(project:string,task:string){return project?`[${project}] ${task}`:task;}
async function byRequest(ctx:Ctx,requestId:string){
 const [row]=await ctx.db<typeof schema>().select().from(table).where(eq(table.requestId,requestId)).limit(1);
 return row;
}
/** 同一请求号只建一单；同一执行 ID 的投递可安全补送。 */
function sameRequest(row:Task,memberId:Task["memberId"],task:string,project:string){
 if(row.memberId!==memberId||row.task!==task||row.project!==project)throw Error("这个请求号已经用于另一条任务，请重新填写后再派发。");
 return row;
}
async function ensureDirectDelivery(ctx:Ctx,row:Task){
 const sent=await ctx.executePrivileged(privileged.ringDispatchDoorbell,{task:{id:row.id,memberId:row.memberId,task:row.brief||row.task}}).catch(()=>null);
 if(!sent?.ok)throw Error("任务已登记，但没确认送到主机。可重试送达，不会再建一单。");
 return row;
}
async function replayRequest(ctx:Ctx,row:Task){
 return row.state==="ready"&&isV2Dispatch(row.id)?ensureDirectDelivery(ctx,row):row;
}
async function createAndRing(ctx:Ctx,memberId:Task["memberId"],task:string,{requestId=null,project=""}:{requestId?:string|null;project?:string}={}){
 if(requestId){const prior=await byRequest(ctx,requestId);if(prior)return replayRequest(ctx,sameRequest(prior,memberId,task,project));}
 const now=Date.now();
 const direct=CLI_DIRECT.includes(memberId);
 const brief=dispatchBrief(project,task);
 const row:Task={id:(direct?"T-v2-":"T-")+crypto.randomUUID(),memberId,task,
  state:direct?"ready":"queued",
  risk:"",brief:direct?brief:"",result:"",createdAt:now,updatedAt:now,revision:0,requestId,project};
 try{await ctx.db<typeof schema>().insert(table).values(row);}
 catch(err){
  // 两次提交同时到达时由唯一索引兜底：读回先到的那一单。
  const prior=requestId?await byRequest(ctx,requestId):undefined;
  if(prior)return replayRequest(ctx,sameRequest(prior,memberId,task,project));
  throw err;
 }
 ctx.invalidateQueries(["dispatchTasks"]);
 if(direct)return ensureDirectDelivery(ctx,row);
 // 派给小叽：门铃没敲响不能假装 queued 成功（审计 P1）。
 const rung=await ctx.executePrivileged(privileged.ringDispatchDoorbell,{}).catch(()=>null);
 if(!rung?.ok)throw Error("任务已登记，但没确认唤醒小叽。可在回执里重试送达，不会再建一单。");
 return row;
}
/** 把桥本地执行器的结果文件合并进 DB（list 时先合并再返回）：
 *  running→running；done→done+result+完成记录（只在首次转 done 时加一次）；
 *  failed→failed+result。已是终态的行不再动。 */
async function mergeDispatchResults(ctx:Ctx){
 let results:{id:string,state:string,result:string}[]=[];
 try{results=(await ctx.executePrivileged(privileged.readDispatchResults,{})).results;}catch{return;}
 const db=ctx.db<typeof schema>();
 for(const r of results){
  const [row]=await db.select().from(table).where(eq(table.id,r.id)).limit(1);
  if(!row||!CLI_DIRECT.includes(row.memberId))continue;
  const state=dispatchReceiptState(row.state,r.state);
  if(!state)continue;
  try{
   const result=state==="running"?"":r.result||(state==="cancelled"?"主机已确认停止。":state==="failed"?"这次没跑成，再试一次。":"");
   await update(ctx,row,{state,result});
   if(state==="done"){
    await db.insert(schema.milestones).values({memberId:row.memberId,text:row.task});
    ctx.invalidateQueries(["team"]);
   }
  }catch{/* revision 已被别的写者推进，下一轮 list 再合并 */}
 }
}
async function update(ctx:Ctx,row:Task,patch:Partial<Pick<Task,"state"|"risk"|"brief"|"result">>){
 const [next]=await ctx.db<typeof schema>().update(table).set({...patch,updatedAt:Date.now(),revision:row.revision+1}).where(and(eq(table.id,row.id),eq(table.revision,row.revision))).returning();
 if(!next)throw Error("任务已更新，请刷新后再试");
 ctx.invalidateQueries(["dispatchTasks"]);return next;
}
function requireState(row:Task,allowed:State[]){if(!allowed.includes(row.state))throw Error("任务状态已经变了，请刷新");}
export const dispatchActions={
 listDispatchTasks:defineAction({description:"Read private dispatch receipts, merging local executor results first; never wakes members.",request:z.object({}),response:z.object({tasks:z.array(taskShape)}),privileged:[privileged.readDispatchResults],async handler(ctx){await mergeDispatchResults(ctx);return {tasks:await list(ctx)};}}),
 createDispatchTask:defineAction({description:"Jade submits one named task: CLI members (including GPT Chat, now a local CLI member) go straight to the local queue and run without Chii preflight; Chii stays queued.",request:z.object({memberId:member,task:z.string().trim().min(1).max(120),
  requestId:z.string().trim().min(8).max(80).regex(/^[A-Za-z0-9_-]+$/).optional(),project:z.string().trim().max(60).optional()}),
  response:taskShape,privileged:[privileged.ringDispatchDoorbell],
  async handler(ctx,args){
   const project=(args.project??"").trim();
   if(project){ // 派发项目必须真实存在且未结项/未封存（审计 P1）
    const [p]=await ctx.db<typeof schema>().select().from(schema.workbenchProjects)
      .where(eq(schema.workbenchProjects.name,project)).limit(1);
    if(!p)throw Error("这个项目不存在，请刷新后再派发。");
    if(p.status==="done"||p.archiveState==="sealed")throw Error("这个项目已结项/封存，不能再派发。");
   }
   return createAndRing(ctx,args.memberId,args.task,{requestId:args.requestId??null,project});}}),
 controlDispatchTask:defineAction({description:"Owner approves a specific preflight revision, cancels, requests stop, or retries a terminal task.",request:z.object({id:z.string(),revision:z.number(),op:z.enum(["approve","cancel","retry","redeliver"])}),response:taskShape,privileged:[privileged.ringDispatchDoorbell],async handler(ctx,args){
  const row=await read(ctx,args.id);if(row.revision!==args.revision)throw Error("任务已更新，请刷新");
  const direct=CLI_DIRECT.includes(row.memberId);
  if(args.op==="redeliver"){
   if(!direct){ // 小叽 queued：补敲门铃（审计 P1）
    requireState(row,["queued","approval","ready"]);
    const rung=await ctx.executePrivileged(privileged.ringDispatchDoorbell,{}).catch(()=>null);
    if(!rung?.ok)throw Error("还是没确认唤醒小叽，稍后再补敲。");
    return row;
   }
   requireState(row,["ready"]);
   // 旧版 CLI ready 也给补送：重投同一执行 ID，执行器按 ID 去重。
   return ensureDirectDelivery(ctx,row);
  }
  if(args.op==="approve"){requireState(row,["approval"]);const next=await update(ctx,row,{state:"ready"});
   if(direct)return ensureDirectDelivery(ctx,next);
   await ctx.executePrivileged(privileged.ringDispatchDoorbell,{}).catch(()=>{});
   return next;}
  if(args.op==="retry"){
   requireState(row,["failed","timeout","cancelled"]);
   return createAndRing(ctx,row.memberId,row.task,{requestId:"retry-"+row.id+"-"+crypto.randomUUID().slice(0,8),project:row.project});
  }
  requireState(row,[...pending,...active]);
  if(direct && ["ready","starting","running","stopping"].includes(row.state)){
   // Old CLI and web receipts share the same state names. Without v2
   // provenance, a local tombstone cannot prove that the old runner stopped.
   if(!isV2Dispatch(row.id))throw Error("这条旧任务需要小叽核对执行端，不能在这里确认停止。");
   // 'ready' can already be running on the host before the next receipt poll.
   // Do not call it cancelled until the host confirms no work is running.
   const next=row.state==="stopping"?row:await update(ctx,row,{state:"stopping",result:"等主机确认停止。"});
   const sent=await ctx.executePrivileged(privileged.ringDispatchDoorbell,{stopId:row.id}).catch(()=>null);
   if(!sent?.ok)throw Error("停止尚未送到主机。可在回执里重试停止。");
   return next;
  }
  if(row.state==="stopping")return row;
  const next=await update(ctx,row,{state:active.includes(row.state)?"stopping":"cancelled"});
  await ctx.executePrivileged(privileged.ringDispatchDoorbell,{}).catch(()=>{});
  return next;
 }}),
 dispatchTaskHost:defineAction({description:"Host-only durable queue and execution receipts. Requires Chii credential, never exposed to other members.",request:z.object({token:z.string(),op:z.enum(["list","read","preflight","claim","started","handoff","finish","fail","timeout","stopped","request_stop"]),id:z.string().optional(),revision:z.number().optional(),brief:z.string().trim().max(4000).optional(),risk:z.string().trim().max(500).optional(),result:z.string().trim().max(10000).optional()}),response:z.object({tasks:z.array(taskShape).optional(),task:taskShape.optional()}),privileged:[privileged.verifyMemberToken],async handler(ctx,args){
  const {ok}=await ctx.executePrivileged(privileged.verifyMemberToken,{actor:"chii",token:args.token});if(!ok)throw Error("host credential rejected");
  if(args.op==="list")return {tasks:await list(ctx)};
  if(!args.id)throw Error("task id required");
  const row=await read(ctx,args.id);if(args.op==="read")return {task:row};
  if(args.revision!==row.revision)throw Error("task revision changed");
  let patch:Partial<Pick<Task,"state"|"risk"|"brief"|"result">>;
  switch(args.op){
   case "preflight":
    requireState(row,["queued"]);if(!args.brief||args.risk===undefined)throw Error("preflight requires brief and explicit risk review");
    patch={brief:args.brief,risk:args.risk,state:args.risk?"approval":"ready"};break;
   case "claim":requireState(row,["ready"]);patch={state:"starting"};break;
   case "started":requireState(row,["starting"]);patch={state:"running"};break;
   case "handoff":requireState(row,["web_wait"]);patch={state:"web_sent"};break;
   case "finish":
    requireState(row,["running","web_sent"]);if(!args.result)throw Error("result required");
    patch={state:"done",result:args.result};break;
   case "fail":requireState(row,["starting","running","web_sent"]);patch={state:"failed",result:args.result||"这次没跑成，再试一次。"};break;
   case "timeout":requireState(row,["starting","running","web_sent"]);patch={state:"timeout",result:"等得太久，任务已停止；可以重试。"};break;
   case "request_stop":requireState(row,["web_sent"]);patch={state:"stopping",result:args.result||"等小叽确认网页已停止。"};break;
   case "stopped":requireState(row,["stopping"]);patch={state:"cancelled",result:"已确认停止。"};break;
   default:throw Error("unsupported host operation");
  }
  const next=await update(ctx,row,patch);
  if(args.op==="finish"){
   await ctx.db<typeof schema>().insert(schema.milestones).values({memberId:row.memberId,text:row.task});
   ctx.invalidateQueries(["team"]);
  }
  return {task:next};
 }}),
};
