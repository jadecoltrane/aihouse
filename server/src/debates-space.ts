import {z,type Ctx} from "@hatch/space-sdk";
import {and,eq} from "drizzle-orm";
import * as schema from "./schema";
import {createDebateService,debateIndex,type DebateRecord,type DebateStore,validDebateId} from "./debates.mjs";
import {createPublicDebateStore} from "./debate-git.mjs";
import {authenticateProjectActor} from "./project-auth.mjs";
const pub=createDebateService(createPublicDebateStore());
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
const state=z.enum(["OPEN","RUNNING","SUMMARIZING","DONE"]);
export const debateIndexShape=z.object({id:z.string(),question:z.string(),privacy:z.enum(["public","private"]),state,createdAt:z.string(),participants:z.array(z.string())});
export const debateCreateShape=z.object({question:z.string(),privacy:z.enum(["public","private"]),type:z.enum(["listen","decision"]),participants:z.array(z.string()),geminiChannel:z.enum(["web","cli"]).optional(),safeTopic:z.string().optional(),budget:z.number().optional()});
const turn=z.object({id:z.string(),member:z.string(),round:z.number(),channel:z.string(),status:z.string(),body:z.string().optional(),tldr:z.string().optional(),side:z.string().optional(),position:z.string().optional(),challenge:z.string().nullable().optional(),weight:z.number().optional(),truncated:z.boolean().optional()});
export const debateViewShape=debateIndexShape.extend({geminiChannel:z.enum(["web","cli"]),round:z.number(),maxRounds:z.number(),maxTurns:z.number(),budget:z.number(),spent:z.number(),reserve:z.number(),active_speaker:z.string().nullable(),blind:z.boolean(),focus:z.array(z.string()),redTeam:z.boolean(),redGuestReplaces:z.string().nullable(),turns:z.array(turn),board:z.record(z.string(),z.object({side:z.string(),tldr:z.string(),position:z.string(),round:z.number()})),summary:z.object({consensus:z.string(),differences:z.array(z.string()),hardest:z.string(),questions:z.array(z.string()),kind:z.string(),at:z.string()}).nullable(),reason:z.string().nullable()});
function forId(ctx:Ctx,id:string){if(!validDebateId(id))throw Error("invalid debate id");return id.startsWith("V-")?privateService(ctx):pub;}
export async function listDebates(ctx:Ctx){const [p,g]=await Promise.allSettled([privateService(ctx).list(),pub.list()]);if(p.status==="rejected")throw Error("private debate unavailable");return {debates:[...p.value,...(g.status==="fulfilled"?g.value:[])].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),publicUnavailable:g.status==="rejected"};}
export function createDebateForJade(ctx:Ctx,args:z.infer<typeof debateCreateShape>){return (args.privacy==="private"?privateService(ctx):pub).create(args);}
export function readDebateForJade(ctx:Ctx,id:string){return forId(ctx,id).read(id);}
export const debateAgentShape=z.object({author:z.literal("chii"),token:z.string(),operation:z.enum(["list","read","submit"]),id:z.string().optional(),privacy:z.enum(["public","private"]).optional(),payload:z.record(z.string(),z.unknown()).optional()});
export async function debateAgent(ctx:Ctx,args:z.infer<typeof debateAgentShape>){
  authenticateProjectActor(args.author,args.token);
  if(args.operation==="list")return {data:await (args.privacy==="private"?privateService(ctx):pub).list()};
  if(!args.id)throw Error("id required");
  const s=forId(ctx,args.id);return {data:args.operation==="read"?await s.read(args.id):await s.change(args.id,"chii",args.payload??{})};
}
