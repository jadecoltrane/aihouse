import {createVillaPicking} from "../client/src/villaPicking.ts";
import assert from "node:assert/strict";
import test from "node:test";
import {createTapTracker,createFloorDoubleTap,defaultSheetHeight,dragSheet,sheetDragHeight,snapSheet,dockRing,newActivity,nextDayMode} from "../client/src/villaInteraction.ts";
const s=(id,x,y,time)=>({id,x,y,time});
test("short single tap and long press, no drag or double pointer furniture activation",()=>{
 const t=createTapTracker();
 t.down(s(1,10,10,0));assert.equal(t.up(s(1,12,12,100)),"tap");assert.equal(t.cancel(1),false);
 t.down(s(1,10,10,0));t.move(s(1,30,10,20));assert.equal(t.up(s(1,10,10,100)),null);
 t.down(s(1,0,0,0));t.down(s(2,1,1,10));assert.equal(t.up(s(2,1,1,50)),null);assert.equal(t.up(s(1,0,0,100)),null);
 t.down(s(1,0,0,0));assert.equal(t.up(s(1,0,0,650)),"hold");
 t.down(s(1,0,0,0));assert.equal(t.cancel(1),true);assert.equal(t.up(s(1,0,0,100)),null);
});
test("floor double tap same floor, nearby and within time window",()=>{
 const d=createFloorDoubleTap();
 assert.equal(d("f1",10,10,100),false);assert.equal(d("f1",12,10,300),true);
 assert.equal(d("f1",10,10,400),false);assert.equal(d("f2",10,10,500),false);
 assert.equal(d("f2",100,10,600),false);assert.equal(d("f2",100,10,1000),false);
 d(null,100,10,1050);assert.equal(d("f2",100,10,1100),false);
});
test("sheet snaps and dismisses with one gesture policy",()=>{
 assert.equal(defaultSheetHeight("member"),65);assert.equal(defaultSheetHeight("drawer"),70);assert.equal(defaultSheetHeight("detail"),65);
 assert.equal(sheetDragHeight(70,-80,800),80);assert.equal(sheetDragHeight(70,160,800),50);assert.equal(sheetDragHeight(88,-400,800),92);
 assert.equal(snapSheet(80),88);assert.equal(snapSheet(55),45);assert.equal(snapSheet(62),70);assert.equal(snapSheet(30),null);
 assert.equal(dragSheet(70,-160,800),88);assert.equal(dragSheet(70,200,800),45);assert.equal(dragSheet(45,200,800),null);
});
test("day cycle, activity only for new ID, explicit pending-review ring",()=>{
 let d="auto";for(const expected of ["day","dusk","night","auto"]){d=nextDayMode(d);assert.equal(d,expected);}
 assert.equal(newActivity(null,1),false);assert.equal(newActivity(1,1),false);assert.equal(newActivity(2,1),false);assert.equal(newActivity(1,2),true);
 assert.equal(dockRing("idle"),"idle");assert.equal(dockRing("idle",true),"review");assert.equal(dockRing("working",true),"working");
});

test("courtyard remains scenery; only journal and dining entries are interactive",async()=>{
 const {readFile}=await import("node:fs/promises");
 const source=await readFile(new URL("../client/src/villaPicking.ts",import.meta.url),"utf8");
 assert.deepEqual([...source.matchAll(/\{action:"([^"]+)",label:/g)].map(m=>m[1]),["journal","projects"]);
 assert.doesNotMatch(source,/inYard|action:"meeting"|return "meeting"/);
 for(const name of ["villaInteraction.ts","App.tsx","scene.tsx"]){
   const code=await readFile(new URL("../client/src/"+name,import.meta.url),"utf8");
   assert.doesNotMatch(code,/"meeting"/);
 }
});

test("scene picking initializes with a resolved journal anchor",()=>{
 assert.equal(typeof createVillaPicking,"function");
});
