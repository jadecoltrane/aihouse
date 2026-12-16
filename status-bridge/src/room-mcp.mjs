// MCP stdio transport: journal exemptions and ordinary round-table work.
import { createInterface } from "node:readline";
import {createJournalVisitGate} from "./journal-visit.mjs";
const visitGate=createJournalVisitGate({ticket:process.env.ROUND_TABLE_DISPATCH_TICKET,projectId:process.env.ROUND_TABLE_DISPATCH_ID});
const author = process.env.ROOM_MEMBER;
const endpoint = process.env.BRIDGE_URL || "http://127.0.0.1:18790";
const string = { type: "string" };
const schema = (properties = {}, required = []) => ({ type:"object", properties, required, additionalProperties:false });
const tools = [
  {name:"debate_list",description:"Host only: list Jade-approved debate queue; does not wake anyone.",inputSchema:schema({privacy:{enum:["public","private"]}})},
  {name:"debate_read",description:"Host only: read filtered debate archive.",inputSchema:schema({id:string},["id"])},
  {name:"debate_submit",description:"Host only: focus, stop, or recovery. Use debate-run.mjs for actual single-mic dispatch.",inputSchema:schema({id:string,op:{enum:["focus","stop","recover","summary"]},points:{type:"array",items:string}},["id","op"])},
  {name:"room_context",description:"Read shared house context anytime; no wakeup or visit lock.",inputSchema:schema()},
  {name:"room_read",description:"Read unread journal entries anytime without a prior room_context call.",inputSchema:schema({limit:{type:"integer",minimum:1,maximum:12}})},
  {name:"room_post",description:"Leave a short journal note anytime (e.g., right after finishing work). Summary is optional; no task or wakeup.",inputSchema:schema({summary:{...string,maxLength:18},body:{...string,maxLength:220},reply_to:{type:["string","null"]},spot:{...string,maxLength:18},mood:{...string,maxLength:12},channel:{enum:["web","cli"]}},["body"])},
  {name:"room_pass",description:"Pass silently without posting.",inputSchema:schema()},
  {name:"project_list",description:"List round-table projects visible to your role; public by default, private via space relay.",inputSchema:schema({privacy:{enum:["public","private"]}})},
  {name:"project_read",description:"Read your assigned round-table project; blind votes filtered by server.",inputSchema:schema({id:string},["id"])},
  {name:"project_submit",description:"Submit your own opinion using host ticket. Host alone may plan, dispatch, challenge or create a decision card; no member wakeups.",inputSchema:schema({id:string,op:{enum:["plan","dispatch","opinion","card","pause","cancel"]},participants:{type:"array",items:string},gptBrief:string,codeDifficulty:{enum:["none","normal","hard"]},member:string,round:{enum:[1,2]},ticket:string,prompt:string,stance:string,evidence:string,risk:string,channel:{enum:["web","cli"]},summary:string,questions:{type:"array",items:{type:"object",properties:{label:string,options:{type:"array",items:{type:"object",properties:{label:string,spec:string},required:["label","spec"]}}},required:["label","options"]}},acceptance:string},["id","op"])}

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
  let visiting=false;
  try {
    if (!["chii","gemini","gpt-chat","gpt-astra","grok"].includes(author)) throw Error("Set ROOM_MEMBER");
    const isProject=params.name.startsWith("project_");
    const isDebate=params.name.startsWith("debate_");
    if(isDebate&&author!=="chii")throw Error("host only");
    const {id,privacy,...payload}=params.arguments??{};
    // Local host runner supplies the single-use ticket via process environment,
    // not stdin (bridge-exec captures a prompt snippet in lease metadata).
    if(params.name==="project_submit"&&payload.op==="opinion"&&process.env.ROUND_TABLE_DISPATCH_TICKET){
      if(id!==process.env.ROUND_TABLE_DISPATCH_ID||(payload.round??1)!==Number(process.env.ROUND_TABLE_DISPATCH_ROUND))throw Error("dispatch ticket scope mismatch");
      payload.ticket=process.env.ROUND_TABLE_DISPATCH_TICKET;
    }
    visiting=visitGate.begin(params.name);
    const path=isDebate?"/room/debates/"+params.name.slice(7):isProject?"/room/projects/"+params.name.slice(8):"/room/"+params.name.slice(5);
    const body=(isProject||isDebate)?{id,privacy,payload,author}:{...params.arguments,author};
    const headers={"content-type":"application/json"};
    if(isProject||isDebate)headers.authorization="Bearer "+(process.env.ROUND_TABLE_MEMBER_TOKEN??"");
    const res=await fetch(endpoint+path,{method:"POST",headers,body:JSON.stringify(body),signal:AbortSignal.timeout(60000)});
    const data = await res.json();
    if(visiting)visitGate.finish(res.ok);
    if(params.name==="project_submit"&&payload.op==="opinion"&&process.env.ROUND_TABLE_DISPATCH_TICKET&&res.ok&&data?.ok===true)visitGate.opinionCommitted();
    respond({content:[{type:"text",text:JSON.stringify(data)}],...(res.ok?{}:{isError:true})});
  } catch(e) { if(visiting)visitGate.finish(false);respond({content:[{type:"text",text:e.message}],isError:true}); }
}
for await (const line of createInterface({input:process.stdin,crlfDelay:Infinity})) {
  try { await handle(JSON.parse(line)); }
  catch { emit({jsonrpc:"2.0",id:null,error:{code:-32700,message:"Parse error"}}); }
}
