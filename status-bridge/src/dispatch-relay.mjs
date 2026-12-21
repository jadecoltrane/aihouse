// 小叽主机侧派单 RPC 客户端：dispatch-host.mjs 手动预检/交差用。
// 旧轮询执行器（dispatch-worker）已删（2026-12-21）：四位 CLI
// 成员全走本地队列，小叽的单走门铃+手动预检，轮询只剩空转。
// Private RPC; never put task content in argv or lease titles.
import {authenticateProjectActor} from "../../server/src/project-auth.mjs";
export function createDispatchRelay(env=process.env,fetcher=fetch){
 const token=env.ROUND_TABLE_TOKEN_CHII;authenticateProjectActor("chii",token,env);
 const target=new URL(env.ROUND_TABLE_SPACE_RELAY_URL);
 if(target.username||target.password||target.hash||!(target.protocol==="https:"||(target.protocol==="http:"&&["127.0.0.1","localhost","[::1]"].includes(target.hostname))))throw Error("dispatch relay unavailable");
 return async (op,fields={})=>{
  const response=await fetcher(target,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({action:"dispatchTaskHost",args:{token,op,...fields}}),redirect:"error",signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error("dispatch relay rejected");
  return response.json();
 };
}
