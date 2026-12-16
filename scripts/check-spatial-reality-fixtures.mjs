#!/usr/bin/env bun
import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import { Group, Mesh, BoxGeometry, MeshBasicMaterial } from "three";
import { createSpatialSlots } from "../client/src/house/spatialSlots.ts";
import { FLOOR_Y } from "../client/src/house/villaConfig.ts";
import { captureSpatialScene, checkSpatialClaims, checkSpatialRoutes } from "./check-spatial-reality.mjs";
import { buildVilla } from "../client/src/house/index.ts";

const m=new MeshBasicMaterial();
function box(w,h,d,x=0,y=0,z=0) {
  const g=new Mesh(new BoxGeometry(w,h,d),m);
  g.position.set(x,y,z);return g;
}
const root=new Group(),support=new Group();
root.add(support); support.position.set(1,2,-3);
const slots=createSpatialSlots();
const surface=box(1,.1,1,0,.05);surface.name="fixture_surface";support.add(surface);
const base={id:"cup",room:"fixture",support,position:[0,.10,0],maxSize:[.2,.3,.2],contact:{kind:"surface",object:surface}};
slots.register(base);
assert.throws(()=>slots.register(base),/Duplicate spatial slot/);
const prop=new Group(); prop.name="cup";
prop.add(box(.1,.1,.1,0,.05));
slots.mountProp(base.id,"fixture.ts",prop);
assert.throws(()=>slots.mountProp(base.id,"other.ts",new Group()),/already occupied by fixture.ts/);
assert.throws(()=>slots.mountProp("missing","other.ts",new Group()),/Unknown spatial slot/);
const inspect=()=>{
  root.updateMatrixWorld(true);
  return checkSpatialClaims(slots,captureSpatialScene(root,{furn_1f:support},slots));
};
assert.deepEqual(inspect(),[]);
prop.position.y+=.01;
assert(inspect().some(x=>/SUPPORT.*10\.0 mm/.test(x)),"a 1 cm gap must fail");
prop.position.y-=.02;
assert(inspect().some(x=>/SUPPORT.*-10\.0 mm/.test(x)),"a 1 cm sink must fail");
prop.position.y+=.01;
const obstruction=box(.05,.05,.05,0,.15,0); // unnamed and not registered; still physical
root.add(obstruction);obstruction.position.add(support.position);
assert(inspect().some(x=>x.startsWith("OVERLAP cup")),"an unnamed legacy object must not be ignored");
root.remove(obstruction);

const outside=new Group();root.add(outside);
const outdoor=new Group();outdoor.add(box(.14,.16,.14,0,.08));
slots.register({id:"outside",room:"courtyard",support:outside,
  position:[1,FLOOR_Y.f1+.12,0],maxSize:[.20,.2,.20],exterior:true});
slots.mountProp("outside","garden.ts",outdoor);
assert(inspect().some(x=>x.startsWith("FOOTPRINT outside")),"outside asset intruding into inside air must fail");

const v=buildVilla({manualViewAnimation:true,onSpatialSnapshot(r,groups){
  const blocker=box(.50,1.2,.55,.55,FLOOR_Y.f1+.60,1.80);
  groups.furn_1f.add(blocker);
  // Position the fixture in world space even if the floor group is translated.
  blocker.position.copy(groups.furn_1f.worldToLocal(blocker.position));
  assert(checkSpatialRoutes(r,groups).some(x=>x.startsWith("ROUTE 1F")),"a new blockage in the true villa entrance must fail");
  blocker.removeFromParent();
}});
v.dispose();m.dispose();
console.log("Failure fixtures passed: duplicate slot, floating/sunk prop, unnamed overlap, courtyard intrusion and real villa walkway blocker.");
