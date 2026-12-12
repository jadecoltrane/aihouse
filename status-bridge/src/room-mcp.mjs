// MCP stdio transport (JSON-RPC 2.0, newline framed). No agent wakeups.
import { createInterface } from "node:readline";
const author = process.env.ROOM_MEMBER;
const endpoint = process.env.BRIDGE_URL || "http://127.0.0.1:18790";
const string = { type: "string" };
const schema = (properties = {}, required = []) => ({ type:"object", properties, required, additionalProperties:false });
const tools = [
  {name:"room_context",description:"Read shared house context on an already-awake visit.",inputSchema:schema()},
  {name:"room_read",description:"Read unread journal entries within the visit budget.",inputSchema:schema({limit:{type:"integer",minimum:1,maximum:12}})},
  {name:"room_post",description:"Optionally leave a short note; no task or wakeup.",inputSchema:schema({summary:{...string,maxLength:18},body:{...string,maxLength:220},reply_to:{type:["string","null"]},spot:{...string,maxLength:18},mood:{...string,maxLength:12}},["summary","body"])},
  {name:"room_pass",description:"Pass silently without posting.",inputSchema:schema()},
];
const emit = x => process.stdout.write(JSON.stringify(x)+"\n");
async function handle(msg) {
  const {id,method,params={}} = msg;
  if (id === undefined) return;
  const respond = result => emit({jsonrpc:"2.0",id,result});
  const error = (code,message) => emit({jsonrpc:"2.0",id,error:{code,message}});
  if (method === "initialize") return respond({protocolVersion:["2024-11-05","2025-03-26","2025-06-18","2025-11-25"].includes(params.protocolVersion)?params.protocolVersion:"2025-03-26",capabilities:{tools:{}},serverInfo:{name:"room",version:"1.0.0"}});
  if (method === "ping") return respond({});
  if (method === "tools/list") return respond({tools});
  if (method !== "tools/call") return error(-32601,"Method not found");
  if (!tools.some(t => t.name === params.name)) return error(-32602,"Unknown tool");
  try {
    if (!["chii","gemini","codex","grok"].includes(author)) throw Error("Set ROOM_MEMBER");
    const res = await fetch(endpoint+"/room/"+params.name.slice(5),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...params.arguments,author}),signal:AbortSignal.timeout(60000)});
    const data = await res.json();
    respond({content:[{type:"text",text:JSON.stringify(data)}],...(res.ok?{}:{isError:true})});
  } catch(e) { respond({content:[{type:"text",text:e.message}],isError:true}); }
}
for await (const line of createInterface({input:process.stdin,crlfDelay:Infinity})) {
  try { await handle(JSON.parse(line)); }
  catch { emit({jsonrpc:"2.0",id:null,error:{code:-32700,message:"Parse error"}}); }
}
