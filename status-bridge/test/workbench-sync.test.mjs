import assert from "node:assert/strict";
import test from "node:test";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {createWorkbenchSync} from "../src/workbench-sync.mjs";
const token="test-chii-token-private-fixture-012345678";
const env={ROUND_TABLE_TOKEN_CHII:token,ROUND_TABLE_SPACE_RELAY_URL:"https://integration.invalid/relay"};
const file=p=>readFileSync(new URL("../../"+p, import.meta.url),"utf8");

test("host uses fixed authenticated sync route and coalesces overlapping ticks",async()=>{
  let count=0,finish;
  const host=createWorkbenchSync({env,fetcher:(url,req)=>{
    count++;assert.equal(url.host,"integration.invalid");
    assert.equal(req.redirect,"error");
    assert.deepEqual(JSON.parse(req.body),{action:"syncWorkbenchHost",args:{token}});
    return new Promise(resolve=>{finish=resolve;});
  }});
  const first=host.tick(),second=host.tick();
  assert.equal(first,second);
  assert.equal(count,1);
  finish(new Response(JSON.stringify({data:{ran:true,syncDelayed:false}})));
  assert.deepEqual(await first,{ran:true,syncDelayed:false});
  await host.stop();
  assert.equal(host.tick(),undefined);
});

test("transport failure neither forges a receipt nor logs credentials; next tick tries again",async()=>{
  let count=0;
  const warnings=[];
  const host=createWorkbenchSync({env,log:{warn:m=>warnings.push(m)},fetcher:async()=>{
    return ++count<3 ? new Response("unavailable",{status:503}) : new Response(JSON.stringify({ran:false,syncDelayed:false}));
  }});
  assert.equal(await host.tick(),null);
  assert.equal(await host.tick(),null);
  assert.equal(warnings.length,1);
  assert.ok(!warnings[0].includes(token));
  assert.deepEqual(await host.tick(),{ran:false,syncDelayed:false});
});

test("snapshot migration is isolated and SQLite only permits one current lease",()=>{
  const db=new DatabaseSync(":memory:");
  db.exec("CREATE TABLE existing_projects (name TEXT); INSERT INTO existing_projects VALUES ('untouched');");
  db.exec(file("drizzle/0029_workbench_sync_snapshot.sql"));
  const take=db.prepare("UPDATE workbench_sync_snapshot SET lease_token=?,lease_until=? WHERE id=1 AND lease_until<=?");
  assert.equal(take.run("first",120,0).changes,1);
  assert.equal(take.run("overlap",121,1).changes,0);
  assert.equal(take.run("later",240,120).changes,1);
  const publish=db.prepare("UPDATE workbench_sync_snapshot SET snapshot_json=? WHERE id=1 AND lease_token=?");
  assert.equal(publish.run("stale","first").changes,0);
  assert.equal(publish.run("new","later").changes,1);
  assert.throws(()=>db.exec("INSERT INTO workbench_sync_snapshot (id) VALUES (2)"));
  assert.equal(db.prepare("SELECT name FROM existing_projects").get().name,"untouched");
  db.close();
});

test("card and project reads cannot drain reports, seed projects or send old decisions",()=>{
  // 2026-12-21 workbench.ts 拆分后同步本体在 workbench/sync.ts，断言读拼接。
  const source=["server/src/workbench.ts","server/src/workbench/sync.ts","server/src/workbench/reports.ts"].map(file).join("\n");
  const action=(n,next)=>source.slice(source.indexOf("  "+n+": defineAction"),source.indexOf("  "+next+": defineAction"));
  const cards=action("listWorkbenchCards","listWorkbenchHistory");
  const projects=action("listWorkbenchProjects","draftWorkbenchProject");
  assert.match(cards,/readWorkbenchSnapshot/);
  assert.match(projects,/listProjectsSnapshot/);
  for(const read of [cards,projects]) {
    assert.doesNotMatch(read,/executePrivileged|privileged:|drainWorkbenchReports|ensureAndSyncProjects|flushPendingDecisionEvents|\.insert\(|\.update\(/);
  }
  assert.match(action("syncWorkbenchHost","syncWorkbenchNow"),/verifyMemberToken/);
  assert.match(source,/eq\(syncTable\.leaseToken,token\)/);
  assert.doesNotMatch(file("client/src/TeamBar.tsx"),/syncWorkbenchNow|useWorkbenchProgress/);
  const queries=file("client/src/workbenchQueries.ts");
  assert.doesNotMatch(queries.slice(queries.indexOf("export function useWorkbenchCards"),queries.indexOf("export function useWorkbenchProgress")),/syncWorkbenchNow/);
  assert.match(queries,/useWorkbenchProgress[\s\S]*?api\.syncWorkbenchNow/);
});
