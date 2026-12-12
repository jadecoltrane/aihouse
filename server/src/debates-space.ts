import {z,type Ctx} from "@hatch/space-sdk";
import { privileged } from "@space/privileged";
import {and,eq} from "drizzle-orm";
import * as schema from "./schema";
import {createDebateService,debateIndex,type DebateRecord,type DebateStore,validDebateId} from "./debates-core.mjs";

/**
 * 自由辩论在空间侧的接线：私密辩论（V-）存在本空间数据库里，状态机用
 * 可移植核心 debates-core；公开辩论（D-）的档案在 GitHub 分支上，读写
 * 要密钥与密封，全部经 privileged 主机层执行（publicDebate*）；主持人
 * 令牌校验同样只在主机层比对（verifyMemberToken），令牌不进 action 代码。
 */
function privateService(ctx:Ctx){
  const db=ctx.db<typeof schema>(),table=schema.privateDebates;
  function parse(s:string):DebateRecord{const d=JSON.parse(s) as DebateRecord;if(d.privacy!=="private"||!d.id.startsWith("V-"))throw Error("invalid private debate");return d;}
  async function read(id:string){if(!/^V-[0-9a-f]{12}$/.test(id))throw Error("invalid private id");const [row]=await db.select().from(table).where(eq(table.id,id)).limit(1);if(!row)throw Error("debate not found");return parse(row.payload);}
  const store:DebateStore={
    async list(){return (await db.select().from(table)).map(r=>debateIndex(parse(r.payload)));},
    read,
    async create(d){if(d.privacy!=="private"||!d.id.startsWith("V-"))throw Error("private debate required");await db.insert(table).values({id:d.id,revision:d.revision,payload:JSON.stringify(d)});},
    async mutate(id,fn){for(let i=0;i<4;i++){const d=await read(id),rev=d.revision,before=JSON.stringify(d),out=fn(d),payload=JSON.stringify(d);if(payload===before)return out;const rows=await db.update(table).set({revision:d.revision,payload}).where(and(eq(table.id,id),eq(table.revision,rev))).returning({id:table.id});if(rows.length)return out;}throw Error("debate conflict");}
  };
  return createDebateService(store);
}
async function publicList(ctx:Ctx){
  const {data}=await ctx.executePrivileged(privileged.publicDebateList,{});
  return data as z.infer<typeof debateIndexShape>[];
}
async function publicRead(ctx:Ctx,id:string){
  const {data}=await ctx.executePrivileged(privileged.publicDebateRead,{id});
  return data as z.infer<typeof debateViewShape>;
}
async function publicCreate(ctx:Ctx,args:z.infer<typeof debateCreateShape>){
  const {data}=await ctx.executePrivileged(privileged.publicDebateCreate,{question:args.question,privacy:args.privacy,type:args.type,participants:args.participants,...(args.geminiChannel?{geminiChannel:args.geminiChannel}:{}),...(args.safeTopic?{safeTopic:args.safeTopic}:{}),...(args.budget!==undefined?{budget:args.budget}:{})});
  return data as z.infer<typeof debateIndexShape>;
}
async function publicChange(ctx:Ctx,id:string,actor:string,args:Record<string,unknown>){
  const {data}=await ctx.executePrivileged(privileged.publicDebateChange,{id,actor,args});
  return data;
}
const state=z.enum(["OPEN","RUNNING","SUMMARIZING","DONE"]);
export const debateIndexShape=z.object({id:z.string(),question:z.string(),privacy:z.enum(["public","private"]),state,createdAt:z.string(),participants:z.array(z.string())});
export const debateCreateShape=z.object({question:z.string(),privacy:z.enum(["public","private"]),type:z.enum(["listen","decision"]),participants:z.array(z.string()),geminiChannel:z.enum(["web","cli"]).optional(),safeTopic:z.string().optional(),budget:z.number().optional()});
const turn=z.object({id:z.string(),member:z.string(),round:z.number(),channel:z.string(),status:z.string(),body:z.string().optional(),tldr:z.string().optional(),side:z.string().optional(),position:z.string().optional(),challenge:z.string().nullable().optional(),weight:z.number().optional(),truncated:z.boolean().optional()});
export const debateViewShape=debateIndexShape.extend({geminiChannel:z.enum(["web","cli"]),round:z.number(),maxRounds:z.number(),maxTurns:z.number(),budget:z.number(),spent:z.number(),reserve:z.number(),active_speaker:z.string().nullable(),blind:z.boolean(),focus:z.array(z.string()),redTeam:z.boolean(),redGuestReplaces:z.string().nullable(),turns:z.array(turn),board:z.record(z.string(),z.object({side:z.string(),tldr:z.string(),position:z.string(),round:z.number()})),summary:z.object({consensus:z.string(),differences:z.array(z.string()),hardest:z.string(),questions:z.array(z.string()),kind:z.string(),at:z.string()}).nullable(),reason:z.string().nullable()});
function assertValidId(id:string){if(!validDebateId(id))throw Error("invalid debate id");}
export async function listDebates(ctx:Ctx){const [p,g]=await Promise.allSettled([privateService(ctx).list(),publicList(ctx)]);if(p.status==="rejected")throw Error("private debate unavailable");return {debates:[...p.value,...(g.status==="fulfilled"?g.value:[])].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),publicUnavailable:g.status==="rejected"};}
export async function createDebateForJade(ctx:Ctx,args:z.infer<typeof debateCreateShape>){return args.privacy==="private"?privateService(ctx).create(args):publicCreate(ctx,args);}
export async function readDebateForJade(ctx:Ctx,id:string){assertValidId(id);return id.startsWith("V-")?privateService(ctx).read(id):publicRead(ctx,id);}
export const debateAgentShape=z.object({author:z.literal("chii"),token:z.string(),operation:z.enum(["list","read","submit"]),id:z.string().optional(),privacy:z.enum(["public","private"]).optional(),payload:z.record(z.string(),z.unknown()).optional()});
export async function debateAgent(ctx:Ctx,args:z.infer<typeof debateAgentShape>){
  const {ok}=await ctx.executePrivileged(privileged.verifyMemberToken,{actor:args.author,token:args.token});
  if(!ok)throw Error("debate credential rejected");
  if(args.operation==="list")return {data:args.privacy==="private"?await privateService(ctx).list():await publicList(ctx)};
  if(!args.id)throw Error("id required");
  assertValidId(args.id);
  const priv=args.id.startsWith("V-");
  if(args.privacy!==undefined&&(args.privacy==="private")!==priv)throw Error("archive privacy mismatch");
  if(args.operation==="read")return {data:priv?await privateService(ctx).read(args.id):await publicRead(ctx,args.id)};
  const payload=args.payload??{};
  return {data:priv?await privateService(ctx).change(args.id,"chii",payload):await publicChange(ctx,args.id,"chii",payload)};
}
