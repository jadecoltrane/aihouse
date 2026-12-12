import { timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";
const NAMES={chii:"CHII",gemini:"GEMINI",grok:"GROK","gpt-chat":"GPT_CHAT","gpt-astra":"GPT_ASTRA"};
export function authenticateProjectActor(actor,token,env=process.env){
  const name=typeof actor==="string"&&Object.hasOwn(NAMES,actor)?NAMES[actor]:null;
  const expected=name?env["ROUND_TABLE_TOKEN_"+name]:null;
  if(typeof expected!=="string"||expected.length<32||typeof token!=="string"||Buffer.byteLength(token)!==Buffer.byteLength(expected)||
    !timingSafeEqual(Buffer.from(token,"utf8"),Buffer.from(expected,"utf8"))){
    throw Object.assign(new Error("project credential rejected"),{status:403});
  }
  if(Object.values(NAMES).some(n=>n!==name&&env["ROUND_TABLE_TOKEN_"+n]===expected))throw Object.assign(new Error("project credentials must be distinct"),{status:503});
  return actor;
}
export async function projectAgentCall(service,actor,args){
  switch(args.operation){
    case "list":return service.list(actor);
    case "read":return service.read(args.id,actor);
    case "submit":return service.change(args.id,actor,args.payload??{});
    default:throw Object.assign(new Error("unknown project operation"),{status:400});
  }
}
