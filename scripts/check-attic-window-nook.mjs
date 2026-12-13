import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {FLOOR_Y, LAYOUT, ROUND_WINDOWS} from "../client/src/house/villaConfig.ts";
import {FURNITURE_CATALOG} from "../client/src/house/furnitureConfig.ts";

const g=buildFurniture(createMaterials(2),{fullCollection:true}).groups.furn_3f;g.updateMatrixWorld(true);
const box=o=>new T.Box3().setFromObject(o,true);
const find=name=>{const node=g.getObjectByName(name);assert(node,name);return node;};
const bench=find("attic_window_bench"),telescope=find("attic_vintage_telescope");
const b=box(bench),t=box(telescope);
assert(Math.abs(b.min.y-FLOOR_Y.f3)<1e-5 && Math.abs(t.min.y-FLOOR_Y.f3)<.006,"ground contacts");
assert(b.max.y<6 && b.max.z<2.75 && t.max.z<2.75 && b.max.x+.02<t.min.x,"open bench and separate tripod both clear round-window wall");
for(const [group,id] of [[bench,"attic_bench"],[telescope,"attic_telescope"]]){
 const registered=FURNITURE_CATALOG.find(o=>o.id===id).footprint;
 group.traverse(node=>{
   assert(!node.isLight&&!node.castShadow);
   // Navigation footprint encloses mesh at foot/body height and permits the optical barrel to overhang.
   if(!node.isMesh||node.parent.name==="attic_telescope_optics")return;
   const q=box(node);
   assert(q.min.x>=registered.x0-1e-6&&q.max.x<=registered.x1+1e-6&&q.min.z>=registered.z0-1e-6&&q.max.z<=registered.z1+1e-6,id);
 });
}
const window=ROUND_WINDOWS[0];
const optics=find("attic_telescope_optics"),origin=optics.getWorldPosition(new T.Vector3());
const direction=new T.Vector3(0,1,0).applyQuaternion(optics.getWorldQuaternion(new T.Quaternion()));
for(const z of [2.76,LAYOUT.main.z1-.03,LAYOUT.main.z1+.014]){
 const point=origin.clone().addScaledVector(direction,(z-origin.z)/direction.z);
 const dx=point.x-window.center,dy=point.y-window.y;
 assert(dx>.036&&dy<-.036&&Math.hypot(dx,dy)<window.r-.035,"optics passes through the lower-right glass pane, off the star string and mullions");
}
const gap=new T.Box3(new T.Vector3(1.44,FLOOR_Y.f3+.03,1.89),new T.Vector3(2.31,6.5,2.385));
assert(!b.intersectsBox(gap)&&!t.intersectsBox(gap),"benchtop remains approachable after tripod change");
assert(find("attic_warm_star_chain").count===18,"retain existing night star-chain");
assert(!g.getObjectByName("collection_cabinet_attic_bench")&&!g.getObjectByName("attic_ceramic_rabbit"),"replace rather than visually stack old cabinet and clutter");
console.log("Attic round-window nook: grounded seating, tripod, open approach, and optics project across a clear pane.");
