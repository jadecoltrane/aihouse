// Historical read-only view of legacy public round-table projects on room-journal.
// The public room-journal branch is journal-only: no new round-table data or
// web-chat slots may be written there (existing history is preserved read-only).
// New round-table projects live exclusively in private space storage (app.db).
import { Buffer } from "node:buffer";
import { decodePublic } from "./projects.mjs";
const ROOT="room/projects/";
const BASE="https://api.github.com/repos/jadecoltrane/aihouse";
const branch="room-journal";
const fail=(message,status=503)=>{throw Object.assign(new Error(message),{status});};
const READ_ONLY_MSG="room-journal is journal-only; new round-table projects must use private storage (app.db)";
export function createPublicProjectStore({token=process.env.ROOM_GITHUB_TOKEN,secret=process.env.ROUND_TABLE_SEAL_KEY,fetcher=fetch}={}){
  async function call(path){
    const headers={accept:"application/vnd.github+json","x-github-api-version":"2022-11-28"};
    if(token)headers.authorization="Bearer "+token;
    const r=await fetcher(BASE+path,{method:"GET",headers,signal:AbortSignal.timeout(15000)});
    if(!r.ok)fail("project archive HTTP "+r.status,r.status===404?404:503);
    return r.json();
  }
  async function head(){
    const ref=await call("/git/ref/heads/"+branch);
    return {sha:ref.object.sha};
  }
  async function file(path,sha){
    const f=await call("/contents/"+ROOT+path+"?ref="+sha);
    return JSON.parse(Buffer.from(f.content,"base64").toString("utf8"));
  }
  async function load(id,h){
    if(!/^P-[0-9a-f]{12}$/.test(id))fail("public id required",404);
    const [m,review]=await Promise.all([file(id+"/meta.json",h.sha),file(id+"/review.json",h.sha)]);
    const names=[...new Set(m.timeline.filter(e=>e.kind==="opinion_submitted").map(e=>e.member))];
    const opinions=Object.fromEntries(await Promise.all(names.map(async a=>[a,await file(id+"/opinions/"+a+".json",h.sha)])));
    return decodePublic(m,review,opinions,secret);
  }
  return {
    async list(){return (await file("index.json",(await head()).sha)).projects;},
    async read(id){return load(id,await head());},
    async create(){fail(READ_ONLY_MSG,403);},
    async mutate(){fail(READ_ONLY_MSG,403);},
  };
}
