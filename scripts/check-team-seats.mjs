import assert from "node:assert/strict";
import test from "node:test";


test("four visible residents: GPT is working if either execution channel is working", async()=>{
 const {displaySeats,displayMemberName}=await import("../client/src/teamSeats.ts");
 const idleAt="2026-12-17T01:00:00.000Z", chatAt="2026-12-17T02:00:00.000Z", astraAt="2026-12-17T03:00:00.000Z";
 const person=(id,name,status="idle",updated_at=idleAt,activity=null,task="")=>({id,name,status,updated_at,activity,task,role:"internal",animal:"codex"});
 const others=[person("chii","小叽"),person("gemini","Gemini"),person("grok","Grok")];
 const chat=person("gpt-chat","GPT Chat");
 const astra=person("gpt-astra","GPT Astra");
 const show=(a,b)=>{const seats=displaySeats([...others,a,b]);assert.deepEqual(seats.map(x=>x.id),["chii","gemini","grok","gpt"]);assert.equal(seats[3].name,"GPT");return seats[3];};
 assert.equal(show(chat,astra).status,"idle");
 const chatLive={...chat,status:"working",task:"A",updated_at:chatAt,activity:"self"};
 const astraLive={...astra,status:"working",task:"B",updated_at:astraAt,activity:"self"};
 assert.equal(show(chatLive,astra).status,"working");
 assert.equal(show(chat,astraLive).status,"working");
 assert.equal(show(chat,astraLive).updated_at,astraAt);
 assert.equal(show(chatLive,astraLive).task,"A / B");
 assert.equal(show({...chatLive,status:"idle"},astraLive).status,"working");
 assert.equal(show(chatLive,{...astraLive,status:"idle"}).status,"working");
 assert.equal(show({...chatLive,status:"idle"},{...astraLive,status:"idle"}).updated_at,astraAt);
 assert.equal(show(chat,{...astraLive,activity:"delegated"}).activity,"delegated");
 assert.equal(show(chatLive,{...astraLive,activity:"delegated"}).activity,"self");
 for(const name of ["GPT Chat","GPT Astra","gpt-chat","gpt-astra","GPT Chat · 6.2","GPT Astra · 6.3"])assert.equal(displayMemberName(name),"GPT");
 assert.equal(displayMemberName("Gemini"),"Gemini");
 const {readFile}=await import("node:fs/promises");
 const app=await readFile(new URL("../client/src/App.tsx",import.meta.url),"utf8");
 assert.equal((app.match(/displaySeats\(memberStatus\.data\?\.members/g)??[]).length,2);
 assert.doesNotMatch(app,/members\.filter\(\(m\) => m\.id === "gpt-chat"/);
});
