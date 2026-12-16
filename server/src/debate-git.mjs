// Historical read-only view of legacy public debate archives on room-journal.
// The public room-journal branch is journal-only: no new debate data may be
// written there (existing history is preserved read-only without rewriting).
// New debates live exclusively in private space storage (app.db private_debates).
import {Buffer} from "node:buffer";
import {unseal} from "./projects.mjs";
const BASE="https://api.github.com/repos/jadecoltrane/aihouse",ROOT="room/debates/",branch="room-journal";
const fail=(m,status=503)=>{throw Object.assign(new Error(m),{status});};
const READ_ONLY_MSG="room-journal is journal-only; new debates must use private storage (app.db)";
export function createPublicDebateStore({token=process.env.ROOM_GITHUB_TOKEN,secret=process.env.ROUND_TABLE_SEAL_KEY,fetcher=fetch}={}){
  async function call(path){
    const headers={accept:"application/vnd.github+json","x-github-api-version":"2022-11-28"};
    if(token)headers.authorization="Bearer "+token;
    const r=await fetcher(BASE+path,{method:"GET",headers,signal:AbortSignal.timeout(15000)});
    if(!r.ok)fail("debate archive HTTP "+r.status,r.status===404?404:503);
    return r.json();
  }
  async function head(){const sha=(await call("/git/ref/heads/"+branch)).object.sha;return {sha};}
  async function file(path,h){const f=await call("/contents/"+ROOT+path+"?ref="+h.sha);return JSON.parse(Buffer.from(f.content,"base64").toString("utf8"));}
  async function load(id,h){
    if(!/^D-[0-9a-f]{12}$/.test(id))fail("public debate id required",404);
    const d=unseal(await file(id+"/record.json",h),secret);
    if(d.privacy!=="public"||d.id!==id)fail("invalid public debate");
    return d;
  }
  return {
    async list(){return (await file("index.json",await head())).debates;},
    async read(id){return load(id,await head());},
    async create(){fail(READ_ONLY_MSG,403);},
    async mutate(){fail(READ_ONLY_MSG,403);},
  };
}
