// Explicit Chii handoff receipt is the only source of these web leases.
export function createDispatchWebLeases({relay,bridge,token,now=Date.now,log=console}){
 const leases=new Map();let busy=false,closed=false;
 const event=(type,fields)=>bridge.handleEvent({type,source:"web-dispatch",dispatch_token:token,...fields});
 function end(id){const lease=leases.get(id);if(!lease)return;leases.delete(id);event("lease.end",{lease_id:lease,reason:"ended"});}
 async function tick(){
  if(busy||closed)return;busy=true;
  try{
   const {tasks}=await relay("list");
   if(closed)return;
   const byId=new Map(tasks.map(t=>[t.id,t]));
   for(const id of leases.keys()){
    const row=byId.get(id);
    if(!row||!["web_sent","stopping"].includes(row.state)){end(id);continue;}
    if(!event("lease.heartbeat",{lease_id:leases.get(id)}).ok)leases.delete(id);
   }
   for(const row of tasks){
    if(row.memberId!=="gpt-chat"||row.state!=="web_sent")continue;
    // A browser session cannot be killed by the local CLI worker. Ask the host
    // to stop it, without declaring a successful cancellation.
    if(now()-row.updatedAt>=30*60*1000){
     await relay("request_stop",{id:row.id,revision:row.revision,result:"网页任务等得太久，小叽正在联系叫停。"});
     continue;
    }
    if(leases.has(row.id))continue;
    const started=event("lease.start",{member:"gpt-chat",title:"别墅派活 "+row.id});
    if(started.ok&&started.lease_id)leases.set(row.id,started.lease_id);
   }
  }catch{log.warn("web dispatch receipt temporarily unavailable");}finally{busy=false;}
 }
 return {tick,stop(){closed=true;for(const id of leases.keys())end(id);}};
}
