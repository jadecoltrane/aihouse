import { defineAction, z, type Ctx } from "@hatch/space-sdk";
import { privileged } from "@space/privileged";
import { and, desc, eq, inArray } from "drizzle-orm";
import * as schema from "./schema";
const table=schema.dispatchTasks;
const member=z.enum(["chii","gemini","grok","gpt-chat","gpt-astra"]);
const state=z.enum(["queued","approval","ready","web_wait","starting","running","web_sent","stopping","done","failed","timeout","cancelled"]);
const taskShape=z.object({id:z.string(),memberId:member,task:z.string(),state,risk:z.string(),brief:z.string(),result:z.string(),createdAt:z.number(),updatedAt:z.number(),revision:z.number()});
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
async function create(ctx:Ctx,memberId:Task["memberId"],task:string){
 const now=Date.now(),row:Task={id:"T-"+crypto.randomUUID(),memberId,task,state:"queued",risk:"",brief:"",result:"",createdAt:now,updatedAt:now,revision:0};
 await ctx.db<typeof schema>().insert(table).values(row);ctx.invalidateQueries(["dispatchTasks"]);return row;
}
/** 本地队列直跑成员（主人 2026-12-14 定，取消排队等小叽预检）：
 *  CLI 成员建单即 ready、brief=原任务、risk=""，门铃带任务 JSON 落桥的
 *  本地队列由执行器直接跑；gpt-chat 仍走 web_wait 人工转交（不带任务）；
 *  chii 是主持人本人，保持 queued 旧流程。 */
const CLI_DIRECT:Task["memberId"][]=["gemini","grok","gpt-astra"];
async function createAndRing(ctx:Ctx,memberId:Task["memberId"],task:string){
 const now=Date.now();
 const direct=CLI_DIRECT.includes(memberId);
 const row:Task={id:"T-"+crypto.randomUUID(),memberId,task,
  state:direct?"ready":memberId==="gpt-chat"?"web_wait":"queued",
  risk:"",brief:direct?task:"",result:"",createdAt:now,updatedAt:now,revision:0};
 await ctx.db<typeof schema>().insert(table).values(row);ctx.invalidateQueries(["dispatchTasks"]);
 await ctx.executePrivileged(privileged.ringDispatchDoorbell,direct?{task:{id:row.id,memberId,task}}:{}).catch(()=>{});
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
  if(r.state!=="running"&&r.state!=="done"&&r.state!=="failed")continue;
  const [row]=await db.select().from(table).where(eq(table.id,r.id)).limit(1);
  if(!row)continue;
  if(row.state==="done"||row.state==="failed"||row.state==="cancelled"||row.state==="timeout")continue;
  try{
   if(r.state==="running"){
    if(row.state!=="running")await update(ctx,row,{state:"running"});
   }else if(r.state==="done"){
    await update(ctx,row,{state:"done",result:r.result});
    await db.insert(schema.milestones).values({memberId:row.memberId,text:row.task});
    ctx.invalidateQueries(["team"]);
   }else{
    await update(ctx,row,{state:"failed",result:r.result||"这次没跑成，再试一次。"});
   }
  }catch{/* revision 已被别的写者推进，下一轮 list 再合并 */}
 }
}
async function update(ctx:Ctx,row:Task,patch:Partial<Pick<Task,"state"|"risk"|"brief"|"result">>){
 const [next]=await ctx.db<typeof schema>().update(table).set({...patch,updatedAt:Date.now(),revision:row.revision+1}).where(and(eq(table.id,row.id),eq(table.revision,row.revision))).returning();
 if(!next)throw Error("任务已更新，请刷新后再试");
 ctx.invalidateQueries(["dispatchTasks"]);return next;
}
const nextReady=(row:Task):State=>row.memberId==="gpt-chat"?"web_wait":"ready";
function requireState(row:Task,allowed:State[]){if(!allowed.includes(row.state))throw Error("任务状态已经变了，请刷新");}
export const dispatchActions={
 listDispatchTasks:defineAction({description:"Read private dispatch receipts, merging local executor results first; never wakes members.",request:z.object({}),response:z.object({tasks:z.array(taskShape)}),privileged:[privileged.readDispatchResults],async handler(ctx){await mergeDispatchResults(ctx);return {tasks:await list(ctx)};}}),
 createDispatchTask:defineAction({description:"Jade submits one named task: CLI members go straight to the local queue and run without Chii preflight; GPT Chat waits for web handoff; Chii stays queued.",request:z.object({memberId:member,task:z.string().trim().min(1).max(120)}),response:taskShape,privileged:[privileged.ringDispatchDoorbell],async handler(ctx,args){return createAndRing(ctx,args.memberId,args.task);}}),
 controlDispatchTask:defineAction({description:"Owner approves a specific preflight revision, cancels, requests stop, or retries a terminal task.",request:z.object({id:z.string(),revision:z.number(),op:z.enum(["approve","cancel","retry"])}),response:taskShape,privileged:[privileged.ringDispatchDoorbell],async handler(ctx,args){
  const row=await read(ctx,args.id);if(row.revision!==args.revision)throw Error("任务已更新，请刷新");
  if(args.op==="approve"){requireState(row,["approval"]);const next=await update(ctx,row,{state:nextReady(row)});
   if(CLI_DIRECT.includes(row.memberId))await ctx.executePrivileged(privileged.ringDispatchDoorbell,{task:{id:row.id,memberId:row.memberId,task:row.brief||row.task}}).catch(()=>{});
   else await ctx.executePrivileged(privileged.ringDispatchDoorbell,{}).catch(()=>{});
   return next;}
  if(args.op==="retry"){requireState(row,["failed","timeout","cancelled"]);return createAndRing(ctx,row.memberId,row.task);}
  await ctx.executePrivileged(privileged.ringDispatchDoorbell,{}).catch(()=>{});
  requireState(row,[...pending,...active]);if(row.state==="stopping")return row;
  return update(ctx,row,{state:active.includes(row.state)?"stopping":"cancelled"});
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
    patch={brief:args.brief,risk:args.risk,state:args.risk?"approval":nextReady(row)};break;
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
