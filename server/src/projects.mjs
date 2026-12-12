// Round table: public-archive sealing. Host-side only (the local bridge and
// the space's privileged handlers import this module); portable space
// actions use projects-core.mjs, re-exported here so existing bridge and
// test imports keep working unchanged.
import { randomBytes, createCipheriv, createDecipheriv } from "node:crypto";
import { Buffer } from "node:buffer";
import { projectBlind } from "./projects-core.mjs";
export * from "./projects-core.mjs";
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { status }); };
// Public Git files are visible even during blind voting. Encrypt each vote and
// dispatch ticket until safe to reveal; AES-GCM key is server-only, never in Git.
function keyOf(secret){
  if(typeof secret!=="string"||! /^[0-9a-f]{64}$/i.test(secret))fail("ROUND_TABLE_SEAL_KEY (64 hex) required",503);
  return Buffer.from(secret,"hex");
}
export function seal(value,secret){
  const nonce=randomBytes(12),cipher=createCipheriv("aes-256-gcm",keyOf(secret),nonce);
  const encrypted=Buffer.concat([cipher.update(JSON.stringify(value),"utf8"),cipher.final()]);
  return {sealed:true,nonce:nonce.toString("base64"),tag:cipher.getAuthTag().toString("base64"),ciphertext:encrypted.toString("base64")};
}
export function unseal(value,secret){
  if(!value?.sealed)return value;
  const decipher=createDecipheriv("aes-256-gcm",keyOf(secret),Buffer.from(value.nonce,"base64"));
  decipher.setAuthTag(Buffer.from(value.tag,"base64"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(value.ciphertext,"base64")),decipher.final()]).toString("utf8"));
}
export function publicFiles(p,secret){
  if(p.meta.privacy!=="public"||!p.meta.id.startsWith("P-"))fail("private project cannot enter Git",403);
  const m=structuredClone(p.meta);delete m.gptBrief;
  m.budget.tickets=m.budget.tickets.map(({id,...t})=>({...t,secret:seal(id,secret)}));
  const files={"meta.json":m,"review.json":p.review};
  for(const [a,o] of Object.entries(p.opinions)){
    files["opinions/"+a+".json"]=projectBlind(p)?seal(o,secret):o;
  }
  return files;
}
export function decodePublic(meta,review,opinions,secret){
  if(meta.privacy!=="public"||!meta.id.startsWith("P-"))fail("invalid public archive",503);
  meta.budget.tickets=meta.budget.tickets.map(({secret:s,...t})=>({...t,id:unseal(s,secret)}));
  return {meta,review,opinions:Object.fromEntries(Object.entries(opinions).map(([a,o])=>[a,unseal(o,secret)]))};
}
