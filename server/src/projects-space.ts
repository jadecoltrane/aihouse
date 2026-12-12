import { z, type Ctx } from "@hatch/space-sdk";
import { and,eq } from "drizzle-orm";
import * as schema from "./schema";
import { createProjectService,projectIndex,type Project,type ProjectStore } from "./projects.mjs";
import { createPublicProjectStore } from "./project-git.mjs";
import { authenticateProjectActor,projectAgentCall } from "./project-auth.mjs";

const publicService=createProjectService(createPublicProjectStore());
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
export const stateShape=z.enum(["OPEN","OPINIONS","DECISION","EXECUTING","REVIEWING","SIGN_OFF","ARCHIVED","PAUSED","CANCELLED"]);
export const indexShape=z.object({id:z.string(),question:z.string(),type:z.enum(["listen","execute"]),privacy:z.enum(["public","private"]),state:stateShape,createdAt:z.string(),participants:z.array(z.string()),waitingForJade:z.boolean()});
export const createShape=z.object({question:z.string(),type:z.enum(["listen","execute"]),privacy:z.enum(["public","private"]),participants:z.array(z.string()).optional()});
const opinion=z.object({stance:z.string(),evidence:z.string(),risk:z.string(),at:z.string()});
const card=z.object({summary:z.string(),questions:z.array(z.object({id:z.string(),label:z.string(),options:z.array(z.object({id:z.string(),label:z.string(),spec:z.string()}))})),acceptance:z.string()});
const frozen=z.object({question:z.string(),type:z.string(),clauses:z.array(z.object({question:z.string(),choice:z.string(),spec:z.string()})),acceptance:z.string(),executor:z.string(),reviewer:z.string(),frozenAt:z.string()});
export const detailShape=z.object({meta:z.object({id:z.string(),question:z.string(),privacy:z.enum(["public","private"]),type:z.enum(["listen","execute"]),state:stateShape,participants:z.array(z.string()),requested:z.array(z.string()),roles:z.record(z.string(),z.string()),createdAt:z.string(),revision:z.number(),budget:z.object({limit:z.number(),tickets:z.array(z.object({member:z.string(),round:z.number(),at:z.string().optional(),prompt:z.string().nullable().optional()}))}),timeline:z.array(z.object({at:z.string(),kind:z.string(),member:z.string().optional(),round:z.number().optional(),blind:z.boolean().optional(),visible:z.array(z.string()).optional()})),card:card.nullable(),frozen_spec:frozen.nullable()}),opinions:z.record(z.string(),z.object({first:opinion.optional(),challenge:opinion.optional()})),review:z.object({reviewer:z.string(),evidence:z.array(z.unknown()),status:z.string()}),blind:z.boolean()});
function forId(ctx:Ctx,id:string){return id.startsWith("S-")?privateService(ctx):publicService;}
export async function listForJade(ctx:Ctx){
  const [priv,pub]=await Promise.allSettled([privateService(ctx).list("jade"),publicService.list("jade")]);
  if(priv.status==="rejected")throw new Error("private archive unavailable");
  const projects=[...priv.value,...(pub.status==="fulfilled"?pub.value:[])].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  return {projects,publicUnavailable:pub.status==="rejected"};
}
export function createForJade(ctx:Ctx,args:z.infer<typeof createShape>){return (args.privacy==="private"?privateService(ctx):publicService).create(args);}
export function readForJade(ctx:Ctx,id:string){return forId(ctx,id).read(id,"jade");}
export async function chooseForJade(ctx:Ctx,args:{id:string;revision:number;choices:Record<string,string>}){await forId(ctx,args.id).change(args.id,"jade",{op:"choose",revision:args.revision,choices:args.choices});return {ok:true as const};}
export async function stopForJade(ctx:Ctx,args:{id:string;op:"pause"|"cancel"}){await forId(ctx,args.id).change(args.id,"jade",{op:args.op});return {ok:true as const};}
export const agentShape=z.object({author:z.enum(["chii","gemini","grok","gpt-chat","gpt-astra"]),token:z.string(),operation:z.enum(["list","read","submit"]),id:z.string().optional(),privacy:z.enum(["public","private"]).optional(),payload:z.record(z.string(),z.unknown()).optional()});
export async function agentCall(ctx:Ctx,args:z.infer<typeof agentShape>){
  const actor=authenticateProjectActor(args.author,args.token);
  if(args.operation!=="list"&&!args.id)throw new Error("project id required");
  const service=args.operation==="list"?(args.privacy==="private"?privateService(ctx):publicService):forId(ctx,args.id!);
  return {data:await projectAgentCall(service,actor,args)};
}
