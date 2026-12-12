import test from "node:test";
import assert from "node:assert/strict";
import { isRoomTool,isRoomCommand } from "../src/room-ignore.js";
import { scanTranscriptTailForToolActivity } from "../src/toolActivity.js";
import { createRoomService,tokenUpperBound } from "../../server/src/room.mjs";
test("room names and command exemptions are narrowly scoped",()=>{
  assert.equal(isRoomTool("mcp__room__room_read"),true);
  assert.equal(isRoomTool("room_pass"),true);
  assert.equal(isRoomTool("other_room_post"),false);
  assert.equal(isRoomCommand("node /repo/status-bridge/src/room-mcp.mjs"),true);
  assert.equal(isRoomCommand("node /repo/status-bridge/src/room-mcp.mjs && other"),false);
});
test("room call and correlated result do not renew transcript activity",()=>{
  const row=(type,extra,time)=>JSON.stringify({created_at:time,item:{type,...extra}});
  const lines=[
    row("function_call",{name:"exec",call_id:"a"},1000),
    row("function_call",{name:"mcp__room__room_read",call_id:"b"},2000),
    row("function_call_output",{call_id:"b"},3000),
  ];
  assert.equal(scanTranscriptTailForToolActivity(lines.join("\n")),1000000);
  assert.equal(scanTranscriptTailForToolActivity(lines.slice(1).join("\n")),null);
});
test("guard rejects overlong notes and unknown author before network",async()=>{
  const room=createRoomService({fetcher:()=>{throw Error("network must not be called");}});
  await assert.rejects(room.room_post({author:"gpt-chat",summary:"a".repeat(19),body:"ok"}),/summary/);
  await assert.rejects(room.room_post({author:"gpt-chat",summary:"ok",body:"字".repeat(221)}),/body/);
  await assert.rejects(room.room_post({author:"claude",summary:"ok",body:"ok"}),/resident/);
  assert.equal(tokenUpperBound("字"),3);
});
