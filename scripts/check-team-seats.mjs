import assert from "node:assert/strict";
import test from "node:test";


test("four visible residents: GPT is working if either execution channel is working", async()=>{
 const {displaySeats,displayMemberName}=await import("../client/src/teamSeats.ts");
 const idleAt="2026-12-17T01:00:00.000Z", chatAt="2026-12-17T02:00:00.000Z", astraAt="2026-12-17T03:00:00.000Z";
 const person=(id,name,status="idle",updated_at=idleAt,activity=null,task="")=>({id,name,status,updated_at,activity,task,role:"internal",animal:"codex"});
 const others=[person("chii","叽"),person("gemini","Gemini"),person("grok","Grok")];
 const chat=person("gpt-chat","GPT Chat");
 const astra=person("gpt-astra","GPT Astra");
 const show=(a,b)=>{const seats=displaySeats([...others,a,b]);assert.deepEqual(seats.map(x=>x.id),["chii","gemini","grok","gpt"]);assert.deepEqual(seats.map(x=>x.name),["小叽","Gemini","Grok","GPT"]);return seats[3];};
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
 assert.equal(displayMemberName("Claude"),"已退出成员");
 const {readFile}=await import("node:fs/promises");
 const app=await readFile(new URL("../client/src/App.tsx",import.meta.url),"utf8");
 assert.equal((app.match(/displaySeats\(memberStatus\.data\?\.members/g)??[]).length,1);
 assert.doesNotMatch(app,/members\.filter\(\(m\) => m\.id === "gpt-chat"/);
 const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
 const [roundTable, debate, agenda, drawer, widget, team, teamBar, workbench, dispatchTasks, localQueue, webLeases, worker, projectAuth, schema] = await Promise.all([
   "client/src/RoundTable.tsx","client/src/DebatePanel.tsx","client/src/Agenda.tsx","client/src/VillaDrawer.tsx",
   "client/src/Widget.tsx","client/src/team.tsx","client/src/TeamBar.tsx","client/src/Workbench.tsx",
   "server/src/dispatch-tasks.ts","status-bridge/src/dispatch-local-queue.mjs","status-bridge/src/dispatch-web-leases.mjs",
   "status-bridge/src/dispatch-worker.mjs","server/src/project-auth.mjs","server/src/schema.ts",
 ].map(read));
 assert.doesNotMatch(roundTable,/Claude|GPT Chat|GPT Astra/);
 assert.doesNotMatch(debate,/Claude|GPT Chat|GPT Astra|命令行|脱敏/);
 assert.doesNotMatch(roundTable,/api\.(?:createRoundTable|chooseRoundTable|stopRoundTable)\(/);
 assert.doesNotMatch(debate,/api\.createDebate\(/);
 assert.match(agenda,/旧圆桌和辩论记录/);
 assert.match(agenda,/api\.generateWorkbenchOpinions/);
 assert.equal((agenda.match(/api\.listRoundTable\(/g)??[]).length,1);
 assert.equal((agenda.match(/api\.listDebates\(/g)??[]).length,1);
 assert.doesNotMatch(drawer,/<AgendaPanel/);
 assert.doesNotMatch(workbench,/<AgendaPanel/);
 const phone=await read("client/src/VillaPhone.tsx");
 assert.equal((phone.match(/<AgendaPanel /g)??[]).length,1);
 assert.match(phone,/RESIDENT_IDS.map/);
 assert.match(widget,/displaySeats/);
 assert.doesNotMatch(team,/Claude/);
 assert.doesNotMatch([teamBar,workbench,agenda,roundTable,debate,widget].join("\n"),/api\.(?:createDispatchTask|controlDispatchTask)\(/);
 assert.match(dispatchTasks,/createDispatchTask/);
 assert.match(dispatchTasks,/"gpt-chat"/);
 assert.match(dispatchTasks,/"gpt-astra"/);
 assert.match(projectAuth,/"gpt-chat":/);
 assert.match(projectAuth,/"gpt-astra":/);
 assert.match(schema,/dispatch_tasks/);
 assert.match(schema,/gpt-chat/);
 assert.match(schema,/gpt-astra/);
 for(const source of [localQueue,webLeases,worker]) assert.ok(source.length>100);
});
