import {createDebateService,validDebateId} from "../../server/src/debates.mjs";
import {createPublicDebateStore} from "../../server/src/debate-git.mjs";
import {authenticateProjectActor} from "../../server/src/project-auth.mjs";
const service=createDebateService(createPublicDebateStore());
export async function debateBridgeCall(operation,args,token){
  authenticateProjectActor("chii",token);
  if(args.author!=="chii"||!["list","read","submit"].includes(operation))throw Object.assign(Error("host only"),{status:403});
  if(operation!=="list"&&!validDebateId(args.id))throw Error("invalid debate id");
  const privateRoute=operation==="list"?args.privacy==="private":args.id.startsWith("V-");
  if(!privateRoute)return operation==="list"?service.list():operation==="read"?service.read(args.id):service.change(args.id,"chii",args.payload??{});
  const target=new URL(process.env.ROUND_TABLE_SPACE_RELAY_URL||"http://invalid.invalid");
  if(target.protocol!=="https:"&&!(target.protocol==="http:"&&["127.0.0.1","localhost","[::1]"].includes(target.hostname)))throw Object.assign(Error("private space relay unavailable"),{status:503});
  const res=await fetch(target,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"debateAgent",args:{...args,author:"chii",token,operation}}),redirect:"error",signal:AbortSignal.timeout(60000)});
  if(!res.ok)throw Object.assign(Error("private debate relay HTTP "+res.status),{status:res.status});
  const out=await res.json();if(!Object.hasOwn(out,"data"))throw Error("invalid relay result");return out.data;
}
