// Run with Bun, or bundle with esbuild (platform=node, format=esm, packages=external)
// and run the emitted script in this same directory.
import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import { buildVilla } from "../client/src/house/index.ts";
import { captureVillaWalkGeometry } from "../client/src/house/villaWalkGeometry.ts";
import { createVillaNavigator, createVillaOrderBook, VILLA_LIFT_LANDINGS } from "../client/src/house/villaWalkRoute.ts";

const p = (floor,x,z) => ({floor,x,z});
const rect = (x,z,X,Z) => [{x,z},{x:X,z},{x:X,z:Z},{x,z:Z}];
const floor = (support,blockers=[]) => ({support,blockers});
const all = (f) => ({1:f,2:f,3:f});
const bound = rect(-4,-4,4,4);
const obstruction = (polygon) => ({minY:0,maxY:2,polygon});
function walk(nav,actor,from,to,minPoints) {
  const plan=nav.plan(actor,from,to);
  assert(plan.ok,JSON.stringify(plan));
  assert.equal(plan.legs.length,1);
  const route=plan.legs[0];
  assert.equal(route.kind,"walk");
  assert(route.points.length>=minPoints);
  assert.deepEqual(route.points[0],from);
  assert.deepEqual(route.points.at(-1),to);
  assert(route.points.slice(1).every((b,i)=>nav.clearSegment(route.points[i],b)));
  return route;
}

const around=createVillaNavigator(all(floor([bound],[obstruction(rect(-.08,-4,.08,1))])));
const left=p(1,-1,0),right=p(1,1,0);
assert(!around.clearSegment(left,right),"swept actor disc must detect thin wall");
walk(around,"grok",left,right,3);
const divided=createVillaNavigator(all(floor([rect(-4,-4,-.05,4),rect(.05,-4,4,4)])));
assert.equal(divided.plan("gpt",left,right).reason,"unreachable","no walking between disconnected slabs");
assert.equal(around.plan("gpt-chat",left,right).reason,"unknown-actor");
assert.equal(around.plan("grok",left,p(0,1,1)).reason,"invalid-point");
assert.equal(around.plan("grok",left,p(1,Infinity,1)).reason,"invalid-point");
assert.equal(around.planSlot("grok",left,"missing").reason,"unknown-slot");

const clear=createVillaNavigator(all(floor([bound])));
const confirmed={id:"villa-lift",canCarry:(actor,from,to)=>actor==="chii"&&from===1&&to===3};
assert.equal(clear.plan("chii",left,p(3,2,0)).reason,"lift-not-ready");
assert.equal(clear.plan("grok",left,p(3,2,0),confirmed).reason,"lift-not-ready");
const ride=clear.plan("chii",left,p(3,2,0),confirmed);
assert(ride.ok);
assert.deepEqual(ride.legs.map(leg=>leg.kind),["walk","lift","walk"]);
assert.deepEqual(ride.legs[0].points.at(-1),VILLA_LIFT_LANDINGS[1]);
assert.deepEqual(ride.legs[2].points[0],VILLA_LIFT_LANDINGS[3]);
assert.equal(ride.legs[1].entryFacing,"north");
assert.equal(ride.legs[1].exitFacing,"east");

const book=createVillaOrderBook();
const order=(actor,id,source)=>({actor,id,source,intent:{to:right}});
assert(book.submit(order("grok","r1","routine")));
assert.equal(book.atCheckpoint("grok").id,"r1");
assert(book.submit(order("grok","m1","manual")));
assert(!book.submit(order("grok","m1","manual")));
assert(!book.submit(order("grok","r2","routine")));
assert(book.submit(order("chii","r3","routine")));
assert.equal(book.active("grok").id,"r1","manual orders don't change pose mid-step");
assert.equal(book.atCheckpoint("grok").id,"m1");
assert(!book.finish("grok","r1"));
assert(!book.submit(order("grok","r2","routine")));
assert.equal(book.atCheckpoint("chii").id,"r3");
assert(book.finish("grok","m1"));
assert(book.submit(order("grok","r2","routine")));

const villa=buildVilla({manualViewAnimation:true});
try {
  const actual=createVillaNavigator(captureVillaWalkGeometry(villa.group,villa.groups));
  walk(actual,"grok",p(1,.55,1.8),p(1,.9,-.79),2);
  walk(actual,"gpt",p(2,.9,-.79),p(2,-.4,-1.8),3);
  walk(actual,"gemini",p(3,2,-.55),p(3,2,.8),2);
  assert(!actual.clear(p(3,2.18,.60)),"old pink-bed approach is too close to the fixture");
  assert(actual.planSlot("grok",p(3,2,-.55),"bed_b2_slot").ok,"pink-bed entry now has a reachable stand point");
  const doorInside=p(1,2.03,-2.50),doorOutside=p(1,2.03,-3.27);
  assert(actual.clear(doorInside)&&actual.clear(doorOutside));
  assert.equal(actual.plan("chii",doorInside,doorOutside).reason,"unreachable","closed real tea door survives cutaway");
  villa.setView("open");
  villa.advanceView(performance.now()+300);
  assert.equal(actual.plan("chii",doorInside,doorOutside).reason,"unreachable","opening the camera cutaway does not open a physical door");
  assert(!actual.clear(VILLA_LIFT_LANDINGS[3]),"3F landing is blocked in the current physical layout");
  assert.equal(actual.plan("chii",p(1,.55,1.8),p(3,2,.8)).reason,"lift-not-ready");
  assert.equal(actual.plan("chii",p(1,.55,1.8),p(3,2,.8),confirmed).reason,"unreachable","even a lift capability must not bypass blocked landing");
} finally {
  villa.dispose();
}
console.log("Villa walk route: verified real 1F–3F same-floor routes, blocked tea door and lift, thin obstacle, unsupported gap, manual order priority.");
