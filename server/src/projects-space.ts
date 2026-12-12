import { z, type Ctx } from "@hatch/space-sdk";
import { privileged } from "@space/privileged";
import { and,eq } from "drizzle-orm";
import * as schema from "./schema";
import { createProjectService,projectIndex,type Project,type ProjectStore } from "./projects-core.mjs";

/**
 * 圆桌在空间侧的接线：私有项目（S-）存在本空间数据库里，状态机用可移植
 * 核心 projects-core；公开项目（P-）的档案在 GitHub 分支上，读写要密钥
 * 与密封，全部经 privileged 主机层执行（publicProject*）；成员令牌校验
 * 同样只在主机层比对（verifyMemberToken），令牌不进 action 代码。
 */
function privateService(ctx:Ctx){
  const db=ctx.db<typeof schema>();
  const table=schema.privateProjects;
  function parse(payload:string):Project{
    const p=JSON.parse(payload) as Project;
    if(p.meta.privacy!=="private"||!p.meta.id.startsWith("S-"))throw new Error("invalid private archive");
    return p;
  }
  async function read(id:string){
    if(!/^S-[0-9a-f]{12}$/.test(id))throw new Error("private id required");
    const [row]=await db.select().from(table).where(eq(table.id,id)).limit(1);
    if(!row)throw new Error("project not found");
    return parse(row.payload);
  }
  const store:ProjectStore={
    async list(){return (await db.select().from(table)).map(r=>projectIndex(parse(r.payload)));},
    read,
    async create(p){
      if(p.meta.privacy!=="private"||!p.meta.id.startsWith("S-"))throw new Error("private archive required");
      await db.insert(table).values({id:p.meta.id,revision:p.meta.revision,payload:JSON.stringify(p)});
    },
    async mutate(id,fn){
      for(let i=0;i<4;i++){
        const p=await read(id),revision=p.meta.revision,before=JSON.stringify(p),result=fn(p),payload=JSON.stringify(p);
        if(before===payload)return result;
        const rows=await db.update(table).set({revision:p.meta.revision,payload}).where(and(eq(table.id,id),eq(table.revision,revision))).returning({id:table.id});
        if(rows.length)return result;
      }
      throw new Error("project conflict, retry");
    }
  };
  return createProjectService(store);
}
async function publicList(ctx:Ctx,actor:string){
  const {data}=await ctx.executePrivileged(privileged.publicProjectList,{actor});
  return data as z.infer<typeof indexShape>[];
}
async function publicRead(ctx:Ctx,id:string,actor:string){
  const {data}=await ctx.executePrivileged(privileged.publicProjectRead,{id,actor});
  return data as z.infer<typeof detailShape>;
}
async function publicCreate(ctx:Ctx,args:z.infer<typeof createShape>){
  const {data}=await ctx.executePrivileged(privileged.publicProjectCreate,{question:args.question,type:args.type,privacy:args.privacy,...(args.participants?{participants:args.participants}:{})});
  return data as z.infer<typeof indexShape>;
}
async function publicChange(ctx:Ctx,id:string,actor:string,args:Record<string,unknown>){
  const {data}=await ctx.executePrivileged(privileged.publicProjectChange,{id,actor,args});
  return data;
}
export const stateShape=z.enum(["OPEN","OPINIONS","DECISION","EXECUTING","REVIEWING","SIGN_OFF","ARCHIVED","PAUSED","CANCELLED"]);
export const indexShape=z.object({id:z.string(),question:z.string(),type:z.enum(["listen","execute"]),privacy:z.enum(["public","private"]),state:stateShape,createdAt:z.string(),participants:z.array(z.string()),waitingForJade:z.boolean()});
export const createShape=z.object({question:z.string(),type:z.enum(["listen","execute"]),privacy:z.enum(["public","private"]),participants:z.array(z.string()).optional()});
const opinion=z.object({stance:z.string(),evidence:z.string(),risk:z.string(),at:z.string()});
const card=z.object({summary:z.string(),questions:z.array(z.object({id:z.string(),label:z.string(),options:z.array(z.object({id:z.string(),label:z.string(),spec:z.string()}))})),acceptance:z.string()});
const frozen=z.object({question:z.string(),type:z.string(),clauses:z.array(z.object({question:z.string(),choice:z.string(),spec:z.string()})),acceptance:z.string(),executor:z.string(),reviewer:z.string(),frozenAt:z.string()});
export const detailShape=z.object({meta:z.object({id:z.string(),question:z.string(),privacy:z.enum(["public","private"]),type:z.enum(["listen","execute"]),state:stateShape,participants:z.array(z.string()),requested:z.array(z.string()),roles:z.record(z.string(),z.string()),createdAt:z.string(),revision:z.number(),budget:z.object({limit:z.number(),tickets:z.array(z.object({member:z.string(),round:z.number(),at:z.string().optional(),prompt:z.string().nullable().optional()}))}),timeline:z.array(z.object({at:z.string(),kind:z.string(),member:z.string().optional(),round:z.number().optional(),blind:z.boolean().optional(),visible:z.array(z.string()).optional()})),card:card.nullable(),frozen_spec:frozen.nullable()}),opinions:z.record(z.string(),z.object({first:opinion.optional(),challenge:opinion.optional()})),review:z.object({reviewer:z.string(),evidence:z.array(z.unknown()),status:z.string()}),blind:z.boolean()});
export async function listForJade(ctx:Ctx){
  const [priv,pub]=await Promise.allSettled([privateService(ctx).list("jade"),publicList(ctx,"jade")]);
  if(priv.status==="rejected")throw new Error("private archive unavailable");
  const projects=[...priv.value,...(pub.status==="fulfilled"?pub.value:[])].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  return {projects,publicUnavailable:pub.status==="rejected"};
}
export async function createForJade(ctx:Ctx,args:z.infer<typeof createShape>){return args.privacy==="private"?privateService(ctx).create(args):publicCreate(ctx,args);}
export async function readForJade(ctx:Ctx,id:string){return id.startsWith("S-")?privateService(ctx).read(id,"jade"):publicRead(ctx,id,"jade");}
export async function chooseForJade(ctx:Ctx,args:{id:string;revision:number;choices:Record<string,string>}){
  if(args.id.startsWith("S-"))await privateService(ctx).change(args.id,"jade",{op:"choose",revision:args.revision,choices:args.choices});
  else await publicChange(ctx,args.id,"jade",{op:"choose",revision:args.revision,choices:args.choices});
  return {ok:true as const};
}
export async function stopForJade(ctx:Ctx,args:{id:string;op:"pause"|"cancel"}){
  if(args.id.startsWith("S-"))await privateService(ctx).change(args.id,"jade",{op:args.op});
  else await publicChange(ctx,args.id,"jade",{op:args.op});
  return {ok:true as const};
}
export const agentShape=z.object({author:z.enum(["chii","gemini","grok","gpt-chat","gpt-astra"]),token:z.string(),operation:z.enum(["list","read","submit"]),id:z.string().optional(),privacy:z.enum(["public","private"]).optional(),payload:z.record(z.string(),z.unknown()).optional()});
export async function agentCall(ctx:Ctx,args:z.infer<typeof agentShape>){
  const {ok}=await ctx.executePrivileged(privileged.verifyMemberToken,{actor:args.author,token:args.token});
  if(!ok)throw new Error("project credential rejected");
  const actor=args.author;
  if(args.operation==="list"){
    return {data:args.privacy==="private"?await privateService(ctx).list(actor):await publicList(ctx,actor)};
  }
  if(!args.id||!(/^[PS]-[0-9a-f]{12}$/).test(args.id))throw new Error("project id required");
  if(args.privacy!==undefined&&(args.privacy==="private")!==args.id.startsWith("S-"))throw new Error("archive privacy mismatch");
  if(args.operation==="read"){
    return {data:args.id.startsWith("S-")?await privateService(ctx).read(args.id,actor):await publicRead(ctx,args.id,actor)};
  }
  const payload=args.payload??{};
  return {data:args.id.startsWith("S-")?await privateService(ctx).change(args.id,actor,payload):await publicChange(ctx,args.id,actor,payload)};
}
