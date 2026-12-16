#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const MiB=1024*1024;
export const REPO_ASSET_LIMITS=Object.freeze({imageBytes:4*MiB,fileBytes:8*MiB,totalAssetBytes:12*MiB});
const privatePath=/(?:^|\/)(?:\.aihouse\/(?:runs|logs)(?:\/|$)|\.aihouse\/as-built-manifest\.json$|status-bridge\/state(?:\/|$)|\.model-assets(?:\/|$))/i;
const sourceAsset=/\.(?:blend\d*|vroid|vrm|glb|gltf|fbx|usd[acz]?|dae|obj|stl|psd|psb|kra|xcf|exr|hdr|tiff?|raw)$/i;
const image=/\.(?:png|jpe?g|webp|gif|bmp|avif|heic|svg|ktx2?)$/i;
const asset=/\.(?:pdf|wav|ogg|mp[34]|m4[av]|mov|zip|7z|tar|gz|bin|webm|woff2?|ttf)$/i;
const oid=/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/;
const nullOid=/^0+$/;
const quote=p=>JSON.stringify(p);

function git(cwd,args,input){
  const run=spawnSync("git",args,{cwd,input,encoding:"utf8",maxBuffer:32*MiB,timeout:30_000});
  if(run.error||run.status!==0)throw Error("git "+args[0]+": "+(run.error?.message??run.stderr.trim()));
  return run.stdout;
}
export function parseRawChanges(raw){
  const tokens=raw.split("\0");
  if(tokens.at(-1)!=="")throw Error("Incomplete git diff");
  tokens.pop();
  const items=[];
  for(let i=0;i<tokens.length;i+=2){
    const meta=tokens[i].match(/^:[0-7]{6} [0-7]{6} ([0-9a-f]+) ([0-9a-f]+) [ADMTUXB]$/);
    const path=tokens[i+1];
    if(!meta||!path||!oid.test(meta[2]))throw Error("Unreadable path from Git diff");
    if(!nullOid.test(meta[2]))items.push({id:meta[2],path});
  }
  return items;
}
export function inspectAssetChanges({cwd,staged=false,base,head,limits=REPO_ASSET_LIMITS}){
  let rows=[];
  if(staged){
    rows=parseRawChanges(git(cwd,["diff","--cached","--raw","--no-abbrev","-z","--no-renames","--"]));
  }else{
    if(!oid.test(base??"")||!oid.test(head??""))throw Error("Pass the full base and head commit IDs");
    git(cwd,["merge-base","--is-ancestor",base,head]);
    const versions=git(cwd,["rev-list",`${base}..${head}`]).trim().split("\n").filter(Boolean);
    for(const version of versions){
      const diff=git(cwd,["diff-tree","--root","--no-commit-id","--raw","--no-abbrev","--no-renames","-r","-m","-z",version,"--"]);
      rows.push(...parseRawChanges(diff));
    }
  }
  const unique=new Map(rows.map(r=>[r.id+"\0"+r.path,r]));
  const idSet=new Set([...unique.values()].map(r=>r.id));
  const ids=[...idSet];
  const size=new Map();
  if(ids.length) {
    const lines=git(cwd,["cat-file","--batch-check=%(objectname) %(objecttype) %(objectsize)"],ids.join("\n")+"\n").trim().split("\n");
    if(lines.length!==ids.length)throw Error("Git object list incomplete");
    for(const line of lines){
      const [id,type,length]=line.split(" ");
      if(!idSet.has(id)||!["blob","commit"].includes(type)||!/^[0-9]+$/.test(length??"")||!Number.isSafeInteger(Number(length)))
        throw Error("Missing or invalid Git object");
      size.set(id,type==="blob"?Number(length):0);
    }
  }
  const problems=[], assetOids=new Set();
  for(const {id,path} of unique.values()){
    const bytes=size.get(id);
    if(bytes===undefined)throw Error("Git object size not found");
    if(privatePath.test(path)){problems.push("LOCAL_ONLY "+quote(path)); continue;}
    if(sourceAsset.test(path)){problems.push("SOURCE_ASSET "+quote(path)); continue;}
    const picture=image.test(path);
    if(picture&&bytes>limits.imageBytes)problems.push("IMAGE_TOO_LARGE "+quote(path)+" ("+bytes+" bytes)");
    if(bytes>limits.fileBytes)problems.push("FILE_TOO_LARGE "+quote(path)+" ("+bytes+" bytes)");
    if(picture||asset.test(path)||bytes>MiB)assetOids.add(id);
  }
  const totalAssetBytes=[...assetOids].reduce((sum,id)=>sum+size.get(id),0);
  if(totalAssetBytes>limits.totalAssetBytes)problems.push("TOTAL_ASSETS_TOO_LARGE "+totalAssetBytes+" bytes in outbound commits");
  return {problems,totalAssetBytes,entries:unique.size};
}
function main(){
  const {values}=parseArgs({options:{staged:{type:"boolean"},base:{type:"string"},head:{type:"string"}}});
  if((values.staged===true)===!!(values.base||values.head)||!values.staged&&(!values.base||!values.head))
    throw Error("Use --staged OR --base FULL_SHA --head FULL_SHA");
  const result=inspectAssetChanges({cwd:process.cwd(),staged:values.staged===true,base:values.base,head:values.head});
  if(result.problems.length){
    for(const problem of result.problems)console.error(problem);
    console.error("Store model masters and review evidence outside Git. Keep the local work; do not push this history.");
    process.exitCode=1;
  }else console.log(`Repository asset check: ${result.entries} changed Git blobs, ${result.totalAssetBytes} bytes of new or changed assets.`);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main();
