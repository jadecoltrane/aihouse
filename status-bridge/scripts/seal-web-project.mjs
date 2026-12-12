// stdin: {"id":"UUID","projectId":"P-...","payload":{"op":"read|opinion","round":1,"ticket":"..."},"pem":"..."}.
// stdout: encrypted request only. Do not print or commit stdin.
import { sealWebProject } from "../../server/src/web-project-envelope.mjs";
let input="";for await(const c of process.stdin){input+=c;if(input.length>24000)throw Error("input too large");}
const {pem,...request}=JSON.parse(input);
console.log(JSON.stringify(sealWebProject(request,pem),null,2));
