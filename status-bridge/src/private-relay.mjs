import {authenticateProjectActor} from "../../server/src/project-auth.mjs";
const fail=(message,status)=>Object.assign(Error(message),{status});
export function privateRoute(kind,op,args){
  if(!["project","debate"].includes(kind)||!["list","read","submit"].includes(op))throw fail("unknown archive operation",400);
  if(args.privacy!==undefined&&!["private","public"].includes(args.privacy))throw fail("invalid privacy",400);
  if(op==="list")return args.privacy==="private";
  if(!(kind==="project"?/^[PS]-[0-9a-f]{12}$/:/^[DV]-[0-9a-f]{12}$/).test(args.id??""))throw fail("invalid archive id",400);
  const priv=/^[SV]-/.test(args.id);
  if(args.privacy!==undefined&&priv!==(args.privacy==="private"))throw fail("archive privacy mismatch",403);
  return priv;
}
export async function relayPrivate(kind,operation,args,token,{env=process.env,fetcher=fetch}={}){
  const author=authenticateProjectActor(args.author,token,env);
  if(kind==="debate"&&author!=="chii")throw fail("host only",403);
  if(!privateRoute(kind,operation,args))throw fail("private archive required",403);
  let target;try{target=new URL(env.ROUND_TABLE_SPACE_RELAY_URL);}catch{throw fail("private space relay unavailable",503);}
  if(target.username||target.password||target.hash||!(target.protocol==="https:"||(target.protocol==="http:"&&["127.0.0.1","localhost","[::1]"].includes(target.hostname))))throw fail("private space relay unavailable",503);
  const body={action:kind==="project"?"projectAgent":"debateAgent",args:{author,token,operation,privacy:"private",...(operation==="list"?{}:{id:args.id}),...(operation==="submit"?{payload:args.payload??{}}:{})}};
  let response;
  try{response=await fetcher(target,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(60000)});}catch{throw fail("private relay transport failed",503);}
  if(!response.ok)throw fail("private relay rejected request",response.status);
  let out;try{out=await response.json();}catch{throw fail("invalid private relay response",502);}
  if(!out||!Object.hasOwn(out,"data"))throw fail("invalid private relay response",502);
  return out.data;
}
