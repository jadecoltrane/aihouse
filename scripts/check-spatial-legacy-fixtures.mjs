#!/usr/bin/env bun
import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Group,BoxGeometry,Mesh,MeshBasicMaterial} from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {FLOOR_Y} from "../client/src/house/villaConfig.ts";
import {createSpatialSlots} from "../client/src/house/spatialSlots.ts";
import {captureSpatialScene} from "./check-spatial-reality.mjs";
import {auditLegacySpatial,makeLegacyBaseline} from "./spatial-legacy.mjs";

const root=new Group(),furn=new Group(),outside=new Group();
root.name="houseRoot";furn.name="furn_1f";outside.name="courtyard";
root.add(furn,outside);
const mat=new MeshBasicMaterial();
function fixture(group,name,x,y,z){
  const owner=new Group();owner.name=name;owner.position.set(x,y,z);
  const mesh=new Mesh(new BoxGeometry(.2,.2,.2),mat);mesh.position.y=.10;
  owner.add(mesh);group.add(owner);return owner;
}
const a=fixture(furn,"first_table",2,FLOOR_Y.f1,1);
const b=fixture(furn,"second_table",2.08,FLOOR_Y.f1,1.08);
const c=fixture(furn,"floating_vase",1,FLOOR_Y.f1+.04,1);
fixture(outside,"new_tree",2,FLOOR_Y.f1+.12,-1);
const collect=(baseline)=>{root.updateMatrixWorld(true);
  return auditLegacySpatial(captureSpatialScene(root,{furn_1f:furn,courtyard:outside},createSpatialSlots()),baseline);};
const original=collect();
assert.deepEqual(new Set(original.findings.map(f=>f.rule)),new Set(["overlap","support","exterior"]));
const baseline=makeLegacyBaseline(original.findings);
assert.equal(collect(baseline).regressions.length,0);
assert.throws(()=>collect({version:1,findings:[{...baseline.findings[0],severity:"bad"}]}),/Invalid legacy spatial baseline/);
const dummy=new Group();dummy.name="unrelated node";
furn.children.unshift(dummy);dummy.parent=furn;
assert.equal(collect(baseline).regressions.length,0,"sibling index shifts must not invalidate stable baselines");
b.position.x-=.025;
assert(collect(baseline).regressions.some(f=>f.rule==="overlap"),"moved/worsened interpenetration must fail");
c.position.y-=.08;
assert(collect(baseline).regressions.some(f=>f.rule==="support"),"sunk prop must fail");
a.position.x-=.6;
assert(!collect(baseline).findings.some(f=>f.rule==="overlap"),"old findings disappear when repaired");
mat.dispose();

const approved=JSON.parse(readFileSync(new URL("../.aihouse/spatial-legacy-baseline.json",import.meta.url),"utf8"));
let actual;
const v=buildVilla({manualViewAnimation:true,onSpatialSnapshot(root,groups,slots){
  actual=auditLegacySpatial(captureSpatialScene(root,groups,slots),approved);
}});
v.dispose();
assert(actual.counts.furnishingSolids>1000);
assert(actual.counts.exteriorSolids>100);
assert.deepEqual(actual.regressions,[]);
console.log("Legacy spatial fixtures passed: exact baseline, moved/worsened overlap, gapped/sunk support, exterior intrusion, reorder stability and production baseline.");
