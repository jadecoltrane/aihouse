import test from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { sealWebProject,openWebProject,publicPem } from "../../server/src/web-project-envelope.mjs";
const {privateKey}=generateKeyPairSync("rsa",{modulusLength:2048,privateKeyEncoding:{type:"pkcs8",format:"pem"},publicKeyEncoding:{type:"spki",format:"pem"}});
test("public Git envelope hides opinion and ticket, binds project and request IDs",()=>{
  const input={id:"550e8400-e29b-41d4-a716-446655440000",projectId:"P-123456789abc",payload:{op:"opinion",ticket:"SECRET_TICKET",stance:"BLIND_SENTINEL",evidence:"unique",risk:"risk"}};
  const request=sealWebProject(input,publicPem(privateKey));
  assert.ok(!JSON.stringify(request).includes("SECRET_TICKET"));
  assert.ok(!JSON.stringify(request).includes("BLIND_SENTINEL"));
  assert.deepEqual(openWebProject(request,privateKey),input.payload);
  assert.throws(()=>openWebProject({...request,projectId:"P-aaaaaaaaaaaa"},privateKey));
  assert.throws(()=>openWebProject({...request,id:"different"},privateKey));
  assert.throws(()=>openWebProject({...request,sealed:{...request.sealed,tag:Buffer.alloc(16).toString("base64")}},privateKey));
});
