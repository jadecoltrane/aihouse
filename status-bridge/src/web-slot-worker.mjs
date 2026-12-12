// Trusted local worker CLI; stdout is for the dispatch controller, not model logs.
// The actual web invocation/cancellation is supplied by Chii's existing local route.
import {workerWebSlot} from "./web-slot.mjs";
async function main(){
  const [op]=process.argv.slice(2),worker=workerWebSlot();
  if(op==="take"){console.log(JSON.stringify(await worker.take()));return;}
  if(!["status","reply"].includes(op))throw Error("usage: web-slot-worker.mjs take|status|reply");
  let input="";for await(const chunk of process.stdin){input+=chunk;if(Buffer.byteLength(input)>16000)throw Error("input too large");}
  const {id,claim,result}=JSON.parse(input);
  console.log(JSON.stringify(op==="status"?await worker.status(id,claim):await worker.reply(id,claim,result)));
}
main().catch(()=>{console.error("web slot worker refused or unavailable");process.exitCode=1;});
