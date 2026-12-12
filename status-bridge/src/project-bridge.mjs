import { createProjectService } from "../../server/src/projects.mjs";
import { createPublicProjectStore } from "../../server/src/project-git.mjs";
import { authenticateProjectActor,projectAgentCall } from "../../server/src/project-auth.mjs";
const publicStore=createPublicProjectStore();
const service=createProjectService(publicStore);
export const drainWebProjectRequests=()=>publicStore.drainWebChat();
export async function projectBridgeCall(operation,args,token){
  const actor=authenticateProjectActor(args.author,token);
  if(!["list","read","submit"].includes(operation))throw Object.assign(new Error("unknown project operation"),{status:404});
  if(operation!=="list"&&typeof args.id!=="string")throw Object.assign(new Error("project id required"),{status:400});
  const privateRoute=operation==="list"?args.privacy==="private":args.id.startsWith("S-");
  if(!privateRoute)return projectAgentCall(service,actor,{...args,operation});
  // Existing status bridge has no native space action RPC. An owner-installed,
  // authenticated relay is needed; never fall back to Git for private projects.
  const url=process.env.ROUND_TABLE_SPACE_RELAY_URL;
  if(!url)throw Object.assign(new Error("private space action relay not configured"),{status:503});
  const target=new URL(url);
  if(target.protocol!=="https:"&&!(target.protocol==="http:"&&["127.0.0.1","localhost","[::1]"].includes(target.hostname)))throw new Error("relay must be HTTPS or loopback");
  const res=await fetch(target,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"projectAgent",args:{...args,author:actor,token,operation}}),signal:AbortSignal.timeout(60000),redirect:"error"});
  if(!res.ok)throw Object.assign(new Error("private project relay HTTP "+res.status),{status:res.status});
  const body=await res.json();
  if(!Object.hasOwn(body,"data"))throw new Error("invalid private project relay response");
  return body.data;
}
