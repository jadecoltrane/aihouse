import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {buildShell} from "../client/src/house/shell.ts";
import {buildExterior} from "../client/src/house/exterior.ts";
import {createMaterials,box} from "../client/src/house/materials.ts";
import {installAtMount,windowMount} from "../client/src/house/architectureMounts.ts";
import {FLOOR_Y} from "../client/src/house/villaConfig.ts";
import {captureRoomFixtures} from "../client/src/house/roomLightBudget.ts";
import {facadeWindowFlowers} from "../client/src/house/facadeFlowers.ts";

const group=(name,y=0)=>{const g=new T.Group();g.name=name;g.position.y=y;g.userData={fullH:2.55,baseY:y};return g;};
const m=createMaterials(2,true);
const old=buildShell(m,{floorCovering:"villa"});
const plain=buildShell(m,{floorCovering:{ground:"#dbc2b7",upper:"#eee0dc"}});
for(const name of ["slab_1f","slab_2f","slab_3f"]){
 const verts=g=>g.children.filter(x=>x.isMesh).map(o=>[o.position.toArray(),o.geometry.attributes.position.count]);
 assert.deepEqual(verts(old[name]),verts(plain[name]),"new floor finishes must not move slabs, lift apertures or thresholds");
}
assert(plain.slab_1f.children.some(o=>o.material?.name==="villa_floor_finish_ground" && !o.material.map));
assert(plain.slab_3f.children.some(o=>o.material?.name==="villa_floor_finish_attic"));

// The actual fixture follows the room and its own local light offset.
const root=new T.Group();root.add(old.tea_pendant);
captureRoomFixtures(root);
const base=root.userData.roomFixtures[0][0].point;
assert(base.every((p,i)=>Math.abs(p-[1.8,2.42,-4.025][i])<1e-8));
old.tea_pendant.position.x+=1.25;captureRoomFixtures(root);
assert(Math.abs(root.userData.roomFixtures[0][0].point[0]-3.05)<1e-8);

let prepare=0, bind=0, phaseMix=0, roomMix=0, mounted;
const detached=buildVilla({
  mobile:true,manualViewAnimation:true,
  assembly:{
    structure(m,o) {
      const slab=group("slab_1f",.20), wall=group("wall_1f_s",.20);
      slab.add(box(4,.2,3,m.floor,6,0,3));
      // True window gap in a rectangular test layout that is NOT the pink villa.
      wall.add(box(1.25,2,.14,m.wall,4.625,1,4.5),
        box(1.25,2,.14,m.wall,7.375,1,4.5),box(1.5,.54,.14,m.wall,6,.27,4.5),
        box(1.5,.40,.14,m.wall,6,1.8,4.5));
      const sill=windowMount("other.window","s2",[6,.54,4.5],1.5,"s");
      o.onMount?.(wall,sill);
      // The same unmodified flower asset can be fitted to the new window.
      mounted=installAtMount(wall,sill,facadeWindowFlowers(m,sill));
      o.onMount?.(slab,{kind:"furniture-zone",id:"room.dining.center",position:[6,.10,3.2],yaw:.2});
      return {slab_1f:slab,wall_1f_s:wall};
    },
    furnishings(m,_,context) {
      const f=group("furn_1f",.30), anchor=context.mounts.get("room.dining.center");
      assert(anchor?.support===context.groups.slab_1f);
      // Provider uses the advertised anchor, not the pink villa's dining coordinates.
      const top=box(.7,.06,.7,m.wood,0,.52,0), table=new T.Group();
      table.add(top);
      installAtMount(anchor.support,anchor.mount,table);
      f.updateMatrixWorld(true);f.attach(table);
      return {groups:{furn_1f:f}};
    },
    landscape(m,_,context) {
      assert(context.groups.wall_1f_s);
      const g=group("sample_landscape");
      g.add(box(1.3,.1,1.2,m.lawn,7.8,0,4.6));
      return {groups:{sample_landscape:g}};
    },
    world:m=>({groups:buildExterior(m)}),
    lighting:{
      prepare(root){assert(root.getObjectByName("furn_1f"));prepare++;return {setMix:()=>phaseMix++};},
      bind(root){assert(root.getObjectByName("sample_landscape"));bind++;return ()=>roomMix++;},
    },
  },
});
assert.equal(prepare,1);
assert(detached.groups.slab_1f && detached.groups.furn_1f && detached.groups.sample_landscape);
assert(detached.groups.exterior_neighborhood,"same island provider mounts with the replacement building");
assert(!detached.groups.roof_tea && !detached.groups.courtyard);
assert(mounted.position.distanceTo(new T.Vector3(6,.54,4.5))<1e-8);
const api=detached.bindRoomLighting();
assert.equal(api,detached.bindRoomLighting());
api("night",0);
detached.setPhase("night");
assert.equal(bind,1);assert.equal(roomMix,1);assert(phaseMix>0);
detached.dispose();

// Real villa can toggle furnishings, landscape and island independently instead of
// using a separate fake scene with missing geometry.
for(const [options,present,absent] of [
 [{furnishings:false},["slab_1f","courtyard","exterior_neighborhood"],["furn_1f"]],
 [{landscape:false},["slab_1f","plinth_base","furn_1f","exterior_neighborhood"],["courtyard"]],
 [{world:false},["slab_1f","courtyard","furn_1f"],["exterior_neighborhood"]],
]){
 const v=buildVilla({manualViewAnimation:true,assembly:options});
 for(const key of present)assert(v.groups[key],"absent "+key);
 for(const key of absent)assert(!v.groups[key],"unexpected "+key);
 v.setView("show");v.advanceView(performance.now()+900);v.dispose();
}
console.log("Default layer toggles and an alternate house reuse the same mount API, rendering pipeline and island provider.");
