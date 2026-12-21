// suite-interior：2026-12-21 scripts 数据驱动合并——22 个场景小检查
// 收为一个 suite，逐 case 断言逐字保留、逐 case 报告 pass/fail。
// 基线（合并前逐个跑）：7 pass / 15 fail，
// fail 为场景演进后过期的施工验收断言，记录待定期审计，不在本合并里改断言。
// 用法：bun scripts/suite-interior.mjs [--only <case名>]
import "./canvas-stub.mjs";
import './canvas-stub.mjs';
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {buildVilla} from "../client/src/house/index.ts";
import {PIANO_NOOK} from "../client/src/house/pianoLayout.ts";
import {FURNITURE_CATALOG,seatsOf,seatRotation} from "../client/src/house/furnitureConfig.ts";
import {FLOOR_Y} from "../client/src/house/villaConfig.ts";
import {collectionBed,createCollection} from "../client/src/house/collectionPieces.ts";
import {WINDOWS} from "../client/src/house/villaConfig.ts";
import {KITCHEN_LAYOUT} from "../client/src/house/kitchenLayout.ts";
import { FLOOR_FINISH,floorFinishUv,isKitchenFinish } from "../client/src/house/floorFinishes.ts";
import { ATTIC_BATH_FLOOR,isAtticBathFloor } from "../client/src/house/atticBathFinish.ts";
import {LIVING_SECTIONAL} from "../client/src/house/firstFloorLayout.ts";
import {buildCourtyardDecor} from "../client/src/house/courtyardDecor.ts";
import {buildCourtyard} from "../client/src/house/courtyard.ts";
import {strict as assert__check_individual_beds} from "node:assert";
import {Box3,Vector3} from "three";
import {addTieBackCurtains} from "../client/src/house/materials.ts";
import {bindIndoorLife,TEA_STEAM_NAME} from "../client/src/house/indoorLife.ts";
import {LIVING_HEARTH,HEARTH_FLAME_NAME} from "../client/src/house/livingHearth.ts";
import {buildShell} from "../client/src/house/shell.ts";
import {LAYOUT} from "../client/src/house/villaConfig.ts";
import {applyPhaseToMaterials} from "../client/src/house/materials.ts";
import { buildElevator } from "../client/src/house/elevator.ts";
import { buildSalonDining,SALON_DINING } from "../client/src/house/salonDining.ts";
import {F2_WARDROBE} from "../client/src/house/secondFloorWardrobe.ts";
import { STUDIO_BOARD } from "../client/src/house/sharedStudioBoard.ts";
import {DOOR_H} from "../client/src/house/villaConfig.ts";
import {buildStudioStudy,STUDIO_STUDY} from "../client/src/house/studioDesign.ts";
import {createTabletopFinishes} from "../client/src/house/tabletopFinishes.ts";

// ===== check-baby-grand（原 scripts/check-baby-grand.mjs，断言逐字保留）=====
async function case_check_baby_grand() {
  globalThis.requestAnimationFrame=()=>0;
  globalThis.cancelAnimationFrame=()=>{};
  const box=o=>new T.Box3().setFromObject(o,true);
  const furniture=buildFurniture(createMaterials(2),{fullCollection:true}).groups;
  for(const floor of Object.values(furniture))floor.updateMatrixWorld(true);
  const find=(f,name)=>{
   const g=furniture["furn_"+f+"f"].getObjectByName(name);
   assert(g,name+" must exist in full collection");
   g.traverse(o=>{assert(!o.isLight&&!o.castShadow,name+" must remain a static, unlit prop");});
   return g;
  };
  const supports=(b,p)=>p.min.x>=b.min.x-1e-6&&p.max.x<=b.max.x+1e-6&&p.min.z>=b.min.z-1e-6&&p.max.z<=b.max.z+1e-6;
  const floorPlan=(box,r)=>supports({min:{x:r.x0,z:r.z0},max:{x:r.x1,z:r.z1}},box);
  const before=(a,b)=>a.max.x < b.min.x - 1e-6;
  const piano=find(2,"interior_french_baby_grand"), bench=find(2,"interior_piano_bench");
  const p=box(piano), s=box(bench);
  assert(floorPlan(p,PIANO_NOOK.bodyBounds),"the baby grand stays in the east study footprint");
  assert(floorPlan(s,PIANO_NOOK.benchBounds),"the bench stays in the east study footprint");
  assert(Math.abs(p.min.y-FLOOR_Y.f2)<1e-5 && Math.abs(s.min.y-FLOOR_Y.f2)<1e-4,"both grounded on the second story floor");
  assert(3.525-p.max.x>=.09,"piano clears the east window sill");
  assert(s.min.x-1.38>=.48 && s.max.z<=-1.35,"preserve at least .48H between lift lobby and nearest piano furniture");
  assert(before(s,p) && p.max.z<-.98 && s.max.z< -1.30,"playable bench gap and clear bedroom entrance");
  assert.equal(piano.children.filter(o=>o.name==="piano_ivory_key").length,37);
  const lyre=piano.getObjectByName("piano_ornate_pedal_lyre");
  const pedals=lyre.children.filter(o=>o.name==="piano_pedal");
  assert.equal(pedals.length,3);
  assert(PIANO_NOOK.scale>=1.20&&PIANO_NOOK.scale<=1.25);
  const pedalYs=[];
  pedals.forEach((o,i)=>{
   const anchor=lyre.getObjectByName("piano_pedal_target_"+i).getWorldPosition(new T.Vector3());
   const c=PIANO_NOOK.pedals[i], px=box(o);
   assert(anchor.distanceTo(new T.Vector3(c.x,c.y,c.z))<1e-6 && supports(px,{min:anchor,max:anchor}));
   assert(Math.abs(px.max.y-anchor.y)<1e-6);
   pedalYs.push(px.min.y);
  });
  assert(pedalYs.every(y=>y>FLOOR_Y.f2),"all three pedals clear the floor and remain physically pressable");
  assert(!furniture.furn_2f.getObjectByName("study_low_cream_storage"));
  assert(!FURNITURE_CATALOG.some(o=>o.id==="study_bookcase"));
  assert.equal(piano.children.filter(o=>o.name==="piano_string").length,17);
  assert(piano.children.some(o=>o.name==="piano_dark_key"));
  assert(piano.getObjectByName("piano_gold_lid_prop") && piano.getObjectByName("piano_score"));
  const slot=seatsOf("study_baby_grand")[0];
  const cushion=box(bench.getObjectByName("piano_bench_blush_cushion"));
  const keyboard=piano.getObjectByName("piano_keyboard_target").getWorldPosition(new T.Vector3());
  assert(keyboard.distanceTo(new T.Vector3(slot.interactTarget.x,slot.interactTarget.y,slot.interactTarget.z))<1e-6);
  const seat=new T.Vector3(slot.seatTarget.x,slot.seatTarget.y,slot.seatTarget.z);
  const fromBench=keyboard.clone().sub(seat).setY(0).normalize();
  const facing=new T.Vector3(0,0,1).applyAxisAngle(new T.Vector3(0,1,0),seatRotation(slot));
  assert(fromBench.dot(facing)>.999,"slot faces the actual keyboard");
  assert(Math.abs(cushion.max.y-seat.y)<1e-5 && supports(cushion,{min:seat,max:seat}),"slot sits at cushion center");
  const blockers=FURNITURE_CATALOG.filter(o=>o.blocking&&o.floor===2);
  for(let i=0;i<=20;i++){
   // From the lift exit's clear east-side lane into the piano approach; keep a .10H radius lane.
   const t=i/20, x=1.55+(slot.x-1.55)*t,z=-1.27+(slot.z+1.27)*t;
   assert(!blockers.some(({footprint:r})=>x+.10>r.x0&&x-.10<r.x1&&z+.10>r.z0&&z-.10<r.z1),"piano route stays clear");
  }
  const rug=box(find(2,"interior_piano_cream_rug"));
  assert(rug.min.y>=FLOOR_Y.f2-1e-6&&rug.max.y<=FLOOR_Y.f2+.008,"flat rug doesn't block walking");
  assert(find(2,"interior_piano_floor_lamp").getObjectByName("piano_lamp_pleated_ivory_shade"));
  console.log({liftGap:s.min.x-1.38,windowGap:3.525-p.max.x});
  const scene=buildVilla();
  assert(scene.stats().drawCalls<=150 && scene.stats().triangles<=300000,"baby grand leaves room in default scene draw budget");
  scene.dispose();
  console.log("Baby grand: cabinet, keys, three pedals, flush rug, actual seat/keyboard targets, clear route, and static budget checked.");
}
// ===== check-bed-posts-and-depth（原 scripts/check-bed-posts-and-depth.mjs，断言逐字保留）=====
async function case_check_bed_posts_and_depth() {
  const p=createCollection([],[]);
  const bed=collectionBed(p,0,0,0,"gpt",true);
  bed.updateMatrixWorld(true);
  const bounds=o=>new T.Box3().setFromObject(o,true);
  const foot=bed.getObjectByName("bed_foot_gpt");
  const head=bed.getObjectByName("bed_head_gpt");
  assert(foot&&head);
  assert(bounds(foot).max.y<=.405,"yellow bed has no tall foot posts");
  assert(bounds(head).max.y<=.635,"head posts align with the curved rail");
  const sleep=bounds(bed.getObjectByName("collection_sleep_surface"));
  assert(Math.abs(sleep.max.y-.360)<1e-6,"sleep height unchanged");
  for(const mobile of [false,true]){
   const v=buildVilla({mobile,manualViewAnimation:true});
   let walls=0;
   v.group.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    const mats=Array.isArray(o.material)?o.material:[o.material];
    for(const m of mats){
      if(m.vertexColors&&m.roughness===.82&&m.polygonOffset&&m.polygonOffsetFactor===1&&m.polygonOffsetUnits===1)walls++;
      if(m.transparent){assert(!o.castShadow,"transparent geometry never casts shadows");}
    }
   });
   assert(walls>0,"wall depth offset survives batching");
   v.dispose();
  }
  console.log("Low yellow bed posts, preserved sleep surface and wall depth offset.");
}
// ===== check-bedroom-door-cut（原 scripts/check-bedroom-door-cut.mjs，断言逐字保留）=====
async function case_check_bedroom_door_cut() {
  globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
  const v=buildVilla({manualViewAnimation:true});
  const wall=v.groups.part_2f_int;
  assert(wall.getObjectByName("study_halfwall_cutaway"),"unrelated short screen retained");
  const batches=v.group.children.filter(o=>o.userData.wallRanges);
  for(const mode of ["show","f2","open"]){
    v.setView(mode);v.advanceView(performance.now()+450);v.group.updateMatrixWorld(true);
    for(const z of [-.18,.40,.96,1.53,2.3,2.70]) for(const h of [.085,.42,.85,2.42]){
      const ray=new T.Raycaster(new T.Vector3(1.24,FLOOR_Y.f2+h,z),new T.Vector3(1,0,0),0,.31);
      const hits=ray.intersectObjects([wall,...batches],true).filter(hit=>{
        for(let o=hit.object;o;o=o.parent)if(!o.visible)return false;
        return true;
      });
      assert.equal(hits.length,0,`retired bedroom partition still hits in ${mode}, ${z}/${h}`);
    }
  }
  console.log("2F bedroom passage is permanently open; short study screen retained.");
  v.dispose();
}
// ===== check-cozy-rooms（原 scripts/check-cozy-rooms.mjs，断言逐字保留）=====
async function case_check_cozy_rooms() {
  globalThis.requestAnimationFrame=()=>0;
  globalThis.cancelAnimationFrame=()=>{};
  const {groups}=buildFurniture(createMaterials(2),{fullCollection:true});
  const {furn_2f:studio,furn_3f:attic}=groups;
  for(const g of [studio,attic])g.updateMatrixWorld(true);
  const box=o=>new T.Box3().setFromObject(o,true);
  const named=(root,name)=>{
   const node=root.getObjectByName(name);
   assert(node,name);return node;
  };
  const cases=["studio_compact_arch_shelf","studio_low_cream_storage"].map(n=>named(studio,n));
  let displayed=0;
  for(const g of cases)g.traverse(m=>{if(m.name==="quiet_display_book")displayed++;});
  assert.equal(displayed,11);
  assert(!studio.getObjectByName("study_low_cream_storage"),"old piano-side beige cabinet removed");
  const outer=box(cases[0]), lows=cases.slice(1).map(box);
  assert([outer,...lows].every(b=>Math.abs(b.min.y-FLOOR_Y.f2)<1e-5),"all cabinetry sits on the floor");
  const northWindows=WINDOWS.filter(w=>w.wall==="n2");
  for(const b of [outer,lows[0]])for(const w of northWindows){
   if(b.max.x<=w.center-w.width/2 || b.min.x>=w.center+w.width/2)continue;
   assert(b.max.y<w.sillY,"new furniture must stay below the actual window opening");
  }
  assert(outer.max.y<FLOOR_Y.f2+1.24 && lows.every(b=>b.max.y<FLOOR_Y.f2+.48));
  assert(named(studio,"interior_french_baby_grand"));assert(named(studio,"interior_piano_bench"));
  const bench=named(attic,"attic_window_bench");
  assert.equal(bench.parent,attic,"the window bench can't vanish with a cutaway wall");
  const b=box(bench);
  assert(b.min.z>=2.40 && b.max.z<2.79 && b.min.x>=1.44 && b.max.x<=2.31);
  assert(named(attic,"attic_vintage_telescope"));
  const rug=named(attic,"attic_single_pile_rug"),r=box(rug);
  assert(r.min.y>=FLOOR_Y.f3 && r.max.y<=FLOOR_Y.f3+.016 && r.max.z<b.min.z);
  assert(r.min.x>1.0 && r.max.x<2.70 && r.max.z-r.min.z>1.99);
  for(const i of [0,1]){
   const p=box(named(attic,"attic_floor_cushion_"+i));
   assert(Math.abs(p.min.y-r.max.y)<.002 && p.min.x>=r.min.x && p.max.x<=r.max.x && p.min.z>=r.min.z && p.max.z<=r.max.z);
  }
  for(const who of ["gpt","grok"]){
   const lamp=named(attic,"attic_bedside_lamp_"+who),b=box(lamp);
   lamp.traverse(o=>{
     assert(!o.isLight&&!o.castShadow);
     if(o.isMesh)assert.equal(o.material.emissive?.getHex()??0,0);
   });
   assert(Math.abs(b.min.y-FLOOR_Y.f3-.412)<.0001 && b.max.y<FLOOR_Y.f3+.600);
  }
  for(const who of ["gpt","grok"]){
   const bed=named(attic,"collection_bed_"+who);
   assert(Math.abs(box(named(bed,"collection_sleep_surface")).max.y-FLOOR_Y.f3-.36)<1e-5);
  }
  const scene=buildVilla();assert(scene.stats().drawCalls<=150);scene.dispose();
  console.log("Cozy rooms OK: airy 2F shelf groups, no blocked windows, warm unlit 3F shades, supported round-window vignettes and recessed rug and unchanged beds.");
}
// ===== check-floor-finishes（原 scripts/check-floor-finishes.mjs，断言逐字保留）=====
async function case_check_floor_finishes() {
  globalThis.requestAnimationFrame=()=>0;
  globalThis.cancelAnimationFrame=()=>{};
  const villa=buildVilla({maxAniso:2});
  villa.group.updateMatrixWorld(true);
  const down=(floor,x,z,dy=.8)=>{
    const cast=new T.Raycaster(new T.Vector3(x,FLOOR_Y[floor]+dy,z),new T.Vector3(0,-1,0));
    return cast.intersectObject(villa.groups["slab_"+floor.at(1)+"f"],true);
  };
  function surface(f,x,z,tex){
    const uu=down(f,x,z).filter(o=>Math.abs(o.point.y-FLOOR_Y[f])<1e-5 && o.object.material.map?.name===tex);
    assert.equal(uu.length,1,`${f} ${x},${z} has exactly one original finished top surface`);
    const [u,v]=floorFinishUv(x,z);
    assert(Math.abs(uu[0].uv.x-u)<1e-6 && Math.abs(uu[0].uv.y-v)<1e-6);
    assert.equal(uu[0].object.material.emissive.getHex(),0);
    return uu[0].object.material.map;
  }
  const ground="villa_partitioned_ground_floors", upper="villa_greige_wide_oak";
  const seam=FLOOR_FINISH.kitchenX;
  const a=surface("f1",seam-.02,-1.92,ground); // kitchen side of existing threshold
  const b=surface("f1",seam+.02,-1.92,ground); // dining side, same projected atlas
  assert.equal(a,b);
  for(const {x0,x1,z0,z1} of [
    KITCHEN_LAYOUT.counter,KITCHEN_LAYOUT.fridge.footprint,KITCHEN_LAYOUT.island.footprint,
  ]){
    for(const x of [x0,x1])for(const z of [z0,z1])assert(isKitchenFinish(x,z),[x,z]);
  }
  for(const [x,z] of [[-.5,-1.5],[-1.25,-1.1],[-1.34,-.63],[-.39,-.21],[-.889,-.709],[-2.7,-.54]])
    assert(!isKitchenFinish(x,z),[x,z]); // dining chair pull area stays parquet
  assert(FLOOR_FINISH.kitchenBorder<=.035);
  surface("f1",-1.82,.58,ground); // sunroom; keep its arc geometry
  surface("f1",2.5,1.48,ground); // dining/living
  surface("f1",1.93,-4.04,ground); // tea extension shares world projection
  surface("f2",-1.8,-1.89,upper);
  surface("f2",1.5,-2.15,upper);
  const attic="villa_greige_oak_with_attic_bath";
  const atticMap=surface("f3",1.5,-2.15,attic); // oak aisle on the same east slab
  assert.equal(surface("f3",2.63,-2.24,attic),atticMap); // tub on the same original slab
  assert.equal(surface("f3",3.26,-1.44,attic),atticMap); // bath vanity on tile
  assert(atticMap.image.width<.32*a.image.width,"only a narrow crop of the upper atlas is added");
  for(const [x,z] of [[2.63,-2.24],[3.255,-1.43],[1.88,-.89]])assert(isAtticBathFloor(x,z),[x,z]);
  for(const [x,z] of [[1.50,-1.40],[1.75,-1.42],[2.60,-.82],[1.78,-.846],[3.49,-1.28]])assert(!isAtticBathFloor(x,z),[x,z]);
  assert(ATTIC_BATH_FLOOR.border<.025);
  surface("f3",.88,-1.25,upper); // tile seam around the existing aperture
  for(const f of ["f2","f3"])assert.equal(down(f,.91,-1.97).length,0,`${f} keeps the physical lift hole`);
  const terrace=down("f2",-2.05,1.37).find(o=>Math.abs(o.point.y-FLOOR_Y.f2)<1e-5);
  assert(terrace?.object.material.map && terrace.object.material.map.name!==upper,"exterior terrace keeps its own tiles");
  assert(villa.stats().drawCalls<=150);
  villa.dispose();
  console.log("Floor finishes OK: exact top-face UVs, one surface, unchanged slab heights and lift apertures, terrace kept separate.");
}
// ===== check-full-collection（原 scripts/check-full-collection.mjs，断言逐字保留）=====
async function case_check_full_collection() {
  const m=createMaterials(2), g=buildFurniture(m,{fullCollection:true}).groups;
  for(const x of Object.values(g))x.updateMatrixWorld(true);
  const box=n=>new T.Box3().setFromObject(n,true);
  const approx=(a,b)=>assert(Math.abs(a-b)<.00005,`${a} vs ${b}`);
  const find=(floor,name)=>{const n=g["furn_"+floor+"f"].getObjectByName(name);assert(n,name);return n;};
  const beds=[[2,"chii",.707],[2,"gemini",.610],[3,"gpt",.610],[3,"grok",.610]];
  for(const [floor,member,max] of beds){
   const bed=find(floor,"collection_bed_"+member),b=box(bed);
   approx(b.min.y,g["furn_"+floor+"f"].position.y);
   approx(box(bed.getObjectByName("collection_sleep_surface")).max.y,b.min.y+.36);
   assert(b.max.y-b.min.y<max+.016,"low headboards below 0.65 window / 0.67 knee wall");
   assert(b.max.x-b.min.x<1.09 && b.max.z-b.min.z<.69,"beds stay inside unchanged footprint");
  }
  for(const [floor,name,support] of [
   [1,"collection_table_island",.58],[1,"collection_table_living_coffee",.283],
   [1,"sunroom_preserved_afternoon_tea",.422],[1,"collection_table_tea",.28],
   [2,"collection_table_terrace_reading",.360],[2,"collection_table_terrace",.538],
  ]){
   const table=find(floor,name);
   const base=g["furn_"+floor+"f"].position.y+(name==="collection_table_terrace_reading"?.003:0);
   approx(box(table).min.y,base);
   approx(box(table.getObjectByName("collection_tabletop")).max.y,base+support);
  }
  assert(!g.furn_1f.getObjectByName("collection_cabinet_entry"),"keep the new foyer uncluttered");
  const tea=box(find(1,"collection_cabinet_tea"));
  assert(tea.min.x>=3.02&&tea.max.x<=3.50&&tea.min.z>=-4.45&&tea.max.z<=-3.55);
  for(const [id,fp] of [["long",LIVING_SECTIONAL.front],["return",LIVING_SECTIONAL.return]]){
   const sb=box(find(1,"living_sectional_"+id));
   assert(sb.min.x>=fp.x0&&sb.max.x<=fp.x1&&sb.min.z>=fp.z0&&sb.max.z<=fp.z1);
  }
  assert(g.furn_1f.getObjectByName("salon_dining_review"),"keep approved dining furniture");
  assert(g.furn_2f.getObjectByName("studio_study_design"),"keep approved workstations");
  const garden=buildCourtyardDecor(m,true).groups.furn_courtyard;garden.updateMatrixWorld(true);
  const gardenTop=garden.getObjectByName("collection_garden_table");assert(gardenTop);
  const down=(x,z)=>new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0)).intersectObject(gardenTop);
  assert(!down(3.35,5.55).length&&down(3.38+.02,5.55).length,"umbrella passes through a true aperture");
  for(const member of ["chii","gemini","gpt","grok"]){
   const chair=garden.getObjectByName("collection_outdoor_garden_"+member);assert(chair);
   approx(box(chair.getObjectByName("collection_outdoor_seat")).max.y,.35);
  }
  assert(Object.values(buildCourtyard(m,true)).some(g=>g.getObjectByName("collection_garden_bench")));
  globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
  // The app calls buildVilla without a furniture override.
  const all=buildVilla();
  const reference=buildVilla({furniturePreview:{fullCollection:true}});
  const legacy=buildVilla({furniturePreview:{}});
  const stats=all.stats();assert(stats.drawCalls<=150&&stats.triangles<=300000);
  assert.deepEqual(stats,reference.stats(),"default scene must match the approved full collection");
  assert.notDeepEqual(stats,legacy.stats(),"default scene must not silently fall back to legacy furniture");
  for(const key of ["furn_1f","furn_2f","furn_3f"]){
   for(const prop of ["min","max"]){
    const actual=box(all.groups[key])[prop], expected=box(reference.groups[key])[prop];
    assert(actual.distanceTo(expected)<.00001,key+" default furniture bounds");
   }
  }
  all.dispose();reference.dispose();legacy.dispose();
  console.log("Full collection OK: bed and seat levels, kitchen/tea clearances, fixed table anchors, umbrella opening and scene budget.",stats);
}
// ===== check-individual-beds（原 scripts/check-individual-beds.mjs，断言逐字保留）=====
async function case_check_individual_beds() {
  const materials=[],textures=[];
  const p=createCollection(materials,textures);
  const names=["chii","gemini","gpt","grok"];
  const head=["chii_carved_shell","gemini_high_sunrise","gpt_linen_oval_pad","grok_outer_lancet"];
  const foot=["chii_scalloped_apron","gemini_foot_slats","gpt_low_oak_foot","grok_trefoil_foot"];
  const close=(a,b)=>assert__check_individual_beds(Math.abs(a-b)<5e-6,`${a} differs from ${b}`);
  const mapMaterials=new Set(),atlasQuadrants=new Set();
  for(const [i,kind] of names.entries()){
   const bed=collectionBed(p,0,0,0,kind,kind!=="chii");
   bed.updateMatrixWorld(true);
   assert__check_individual_beds(bed.getObjectByName(head[i]),kind+" unique construction");
   assert__check_individual_beds(bed.getObjectByName(foot[i]),kind+" unique foot detail");
   const a=new Box3().setFromObject(bed,true);
   close(a.min.y,0);
   assert__check_individual_beds(a.min.x>=-.34 && a.max.x<=.34 && a.min.z>=-.515 && a.max.z<=.529,kind+" within original envelope");
   assert__check_individual_beds(a.max.y<=(kind==="chii"?.707:.610)+1e-6,kind+" below original headboard limit");
   const s=bed.getObjectByName("collection_sleep_surface"), b=new Box3().setFromObject(s,true);
   close(b.max.y,.360);close(b.min.y,.330);
   close(b.getSize(new Vector3()).x,.592);close(b.getSize(new Vector3()).z,.711);
   close(b.getCenter(new Vector3()).x,0);close(b.getCenter(new Vector3()).z,.087);
   const uv=s.geometry.getAttribute("uv");
   const quadrant=[Number(uv.getX(0)>.5),Number(uv.getY(0)>.5)].join("");
   for(let n=1;n<uv.count;n++)assert__check_individual_beds.equal([Number(uv.getX(n)>.5),Number(uv.getY(n)>.5)].join(""),quadrant);
   atlasQuadrants.add(quadrant);mapMaterials.add(s.material);
  }
  assert__check_individual_beds.equal(atlasQuadrants.size,4,"each member gets a separate print");
  assert__check_individual_beds.equal(mapMaterials.size,1,"one atlas keeps batching");
  assert__check_individual_beds.equal(textures.length,2,"one shared textile plus one shared bed atlas for disposal");
  console.log("All four bed silhouettes and quilt UVs distinct; exact sleep surface preserved.");
}
// ===== check-indoor-life（原 scripts/check-indoor-life.mjs，断言逐字保留）=====
async function case_check_indoor_life() {
  globalThis.requestAnimationFrame=()=>0;
  globalThis.cancelAnimationFrame=()=>{};
  const house=buildVilla();
  const life=bindIndoorLife(house.group);
  const steam=house.group.getObjectByName(TEA_STEAM_NAME);
  assert(life.teaSteam && steam?.isMesh);
  assert.equal(steam.parent,house.groups.furn_1f);
  assert.equal(steam.visible,false);
  assert.equal(steam.frustumCulled,true);
  assert(Math.abs(steam.position.y-.338)<1e-6 && steam.position.x===1.23 && steam.position.z===-3.87);
  assert(!steam.castShadow && !steam.receiveShadow && !steam.material.depthWrite);
  assert.equal(steam.geometry.getIndex().count,12,"one four-triangle draw");
  const mats=new Set();
  let count=0;
  house.group.traverse(o=>{
    const a=o.geometry?.getAttribute("curtainMotion");
    if(!a)return;
    count++;
    assert.equal(a.count,o.geometry.getAttribute("position").count,"attributes survived batching");
    assert(o.material.transparent && !o.castShadow && !o.receiveShadow);
    for(let i=0;i<a.count;i++){
      assert(a.getX(i)>=0 && a.getX(i)<=1);
      assert(Math.abs(a.getZ(i))+Math.abs(a.getW(i))===1,"normal only along one facade axis");
    }
    mats.add(o.material);
  });
  assert(count>0 && count===life.curtainBatches);
  for(const m of mats){
    const shader={uniforms:{},vertexShader:"\n#include <begin_vertex>\n"};
    m.onBeforeCompile(shader,{});
    life.update(2.73,false);
    assert.equal(shader.uniforms.uCurtainClock.value,2.73);
    assert.equal(shader.uniforms.uCurtainAmount.value,.086);
    assert.match(shader.vertexShader,/along\s*\*/,"breeze must also read from the front");
    assert.match(shader.vertexShader,/- outward/,"billow only into the room");
    assert(steam.visible);
    assert.equal(steam.material.uniforms.uTeaTime.value,2.73);
    life.update(5,true);
    assert.equal(shader.uniforms.uCurtainAmount.value,0);
    assert(!steam.visible);
  }
  // Check both free edges of every tied panel. The bound covers every phase
  // (including unsampled extrema), not just our still-camera captures.
  const fabric=createMaterials();
  for(const {width:w,height:h} of WINDOWS.filter(w=>!w.picture && w.type==="B")){
    const group=new T.Group();
    addTieBackCurtains(group,fabric,0,0,0,w,h,"s");
    const sheets=group.children[0].children.filter(o=>o.geometry.getAttribute("curtainMotion"));
    assert.equal(sheets.length,2);
    for(const sheet of sheets){
      const p=sheet.geometry.getAttribute("position"), motion=sheet.geometry.getAttribute("curtainMotion");
      assert(sheet.material.forceSinglePass && sheet.geometry.hasAttribute("color"));
      let rail=0, tie=0, hem=0;
      for(let i=0;i<p.count;i++){
        const y=p.getY(i), a=motion.getX(i);
        if(Math.abs(y-h/2-.02)<1e-5){rail++;assert(a<1e-5);}
        if(Math.abs(y+h*.14)<1e-5){tie++;assert(a<1e-5);}
        if(Math.abs(y+h/2-.04)<1e-5){hem++;assert(a>.999);}
        assert(p.getZ(i)+sheet.position.z<=-.09999,"cloth never reaches glazing");
        assert(Math.abs(p.getX(i))-.086*.83*a>w*.25,"center half stays clear at peak swing");
      }
      assert(rail>=2 && tie>=2 && hem>=2,"both edges supported at each anchor");
    }
  }
  assert(house.stats().drawCalls<=150);
  house.dispose();
  console.log("Indoor life OK: batched curtains, anchored/cullable single-draw steam and static reduced-motion state.");
}
// ===== check-kitchen-ivory（原 scripts/check-kitchen-ivory.mjs，断言逐字保留）=====
async function case_check_kitchen_ivory() {
  const g=buildFurniture(createMaterials(2),{fullCollection:true}).groups.furn_1f;
  g.updateMatrixWorld(true);
  const find=name=>{const m=g.getObjectByName(name);assert(m,name);return m;};
  const box=o=>new T.Box3().setFromObject(o,true);
  const relative=y=>y-FLOOR_Y.f1;
  const grounded=o=>assert(Math.abs(relative(box(o).min.y))<.015,o.name+" must sit on the floor");
  const covers=(b,x,z)=>b.min.x<x&&x<b.max.x&&b.min.z<z&&z<b.max.z;
  const bounds=(id,name)=>{
   const r=FURNITURE_CATALOG.find(o=>o.id===id).footprint;
   const b=box(find(name));
   assert(b.min.x>=r.x0-.0001&&b.max.x<=r.x1+.0001&&b.min.z>=r.z0-.015&&b.max.z<=r.z1+.0001,id+" declared footprint");
  };
  const fixtures=find("ivory_kitchen_cabinetry"),fridge=find("kitchen_vintage_blush_fridge"),island=find("collection_table_island");
  for(const o of [fixtures,fridge,island])grounded(o);
  bounds("kitchen_counter_n","ivory_kitchen_cabinetry");
  bounds("kitchen_counter_n","kitchen_french_enamel_range");
  bounds("kitchen_fridge","kitchen_vintage_blush_fridge");
  bounds("kitchen_island","collection_table_island");
  const hood=find("kitchen_curved_plaster_hood");
  assert.equal(hood.parent.userData.hideWithWall,"wall_1f_n_w");
  assert.equal(fridge.parent.name,"furn_1f","freestanding fridge stays visible");
  assert(box(hood).max.x< -2.72 && box(hood).min.z< -2.82,"wall fitted and clear of kitchen windows");
  const lens=find("stove_hood_light");
  assert.equal(lens.userData.mountSupport,hood.parent.userData.hideWithWall);
  assert(Math.abs(box(lens).max.y-1.795)<.002);
  const counterTop=g.children.filter(o=>o.name==="kitchen_honed_worktop");
  assert.equal(counterTop.length,3);
  const top=island.getObjectByName("collection_tabletop");
  for(const w of [...counterTop,top])assert.equal(w.userData.topFinish,"honed-cream");
  const islandTop=box(top);
  for(const name of ["kitchen_island_tiered_dessert_stand","kitchen_island_pale_fruit_bowl"]){
   const b=box(find(name));assert(Math.abs(b.min.y-islandTop.max.y)<1e-5);
   assert(covers(islandTop,b.min.x,b.min.z)&&covers(islandTop,b.max.x,b.max.z));
  }
  const basin=box(find("kitchen_sink_well")),faucet=box(find("kitchen_gooseneck"));
  assert(basin.max.y<box(find("kitchen_apron_sink")).max.y&&basin.max.y<faucet.min.y);
  for(const mesh of [hood,fixtures,fridge,island])mesh.traverse(m=>assert(!m.isLight&&!m.castShadow));
  const names=new Map([
   ["kitchen_stove_slot","kitchen_stove_target"],["kitchen_sink_slot","kitchen_sink_target"],
   ["kitchen_fridge_slot","kitchen_fridge_target"],["kitchen_island_slot","kitchen_island_target"],
  ]);
  const blocking=FURNITURE_CATALOG.filter(item=>item.floor===1&&item.blocking);
  const roomy=(x,z,r=.1)=>blocking.every(({footprint:f})=>!(x+r>f.x0&&x-r<f.x1&&z+r>f.z0&&z-r<f.z1));
  for(const item of blocking)for(const slot of item.slots){
   if(!names.has(slot.id))continue;
   const target=find(names.get(slot.id)).getWorldPosition(new T.Vector3());
   assert(target.distanceTo(new T.Vector3(slot.interactTarget.x,slot.interactTarget.y,slot.interactTarget.z))<1e-8);
   assert(roomy(slot.x,slot.z),slot.id+" approach is clear");
  }
  // From the west door to the stove + sink aisle, beside (not through) the island.
  for(let i=0;i<=20;i++){
   const x=-2.62,z=-.96-i*.05;
   assert(roomy(x,z), "west door to stove aisle");
  }
  console.log("Ivory kitchen: preserved window and side-door clearance, floor contacts, island details, reachable anchors and no extra lights.");
}
// ===== check-living-hearth（原 scripts/check-living-hearth.mjs，断言逐字保留）=====
async function case_check_living_hearth() {
  globalThis.requestAnimationFrame=()=>0;
  globalThis.cancelAnimationFrame=()=>{};
  const {groups}=buildFurniture(createMaterials(2),{fullCollection:true});
  const ground=groups.furn_1f;
  ground.updateMatrixWorld(true);
  const hearth=ground.getObjectByName("living_french_hearth"),front=hearth.getObjectByName("hearth_archivolt");
  const logs=hearth.children.filter(o=>o.name==="hearth_detail_log"),flame=hearth.getObjectByName(HEARTH_FLAME_NAME);
  assert.equal(logs.length,2);
  assert(hearth.parent===ground,"mantel is a 1F floor fixture, not a flattened cutaway wall");
  const bounds=o=>new T.Box3().setFromObject(o,true);
  const a=bounds(hearth),c=bounds(ground.getObjectByName("collection_table_living_coffee"));
  assert(Math.abs(a.min.y-FLOOR_Y.f1)<1e-6&&a.max.z<LIVING_HEARTH.frontLimit);
  assert(!a.intersectsBox(c),"does not occupy the current or private trial table footprint");
  const wall=buildShell(createMaterials(2)).part_1f_int;
  wall.updateMatrixWorld(true);
  const partitionRay=new T.Raycaster(new T.Vector3(-.6,FLOOR_Y.f1+.36,.84),new T.Vector3(0,0,-1),0,.6);
  assert.equal(partitionRay.intersectObject(wall,true).length,0,"first marked divider stays removed");
  partitionRay.far=1.8;
  assert.equal(partitionRay.intersectObject(wall,true).length,0,"former fireplace backing is removed, not just hidden by cutaway");
  const kitchenRay=new T.Raycaster(new T.Vector3(.30,FLOOR_Y.f1+.36,-2.13),new T.Vector3(-1,0,0),0,1);
  assert(kitchenRay.intersectObject(wall,true).length>0,"retain the separate partition by the kitchen cabinets");
  assert(a.min.x>2.53 && a.max.x<3.525 && a.min.z>-2.84,"hearth fits east of tea doorway against original north wall");
  assert((flame.geometry.index?.count??0)===6&&!flame.material.depthWrite);
  assert(flame.material.transparent&&flame.material.depthTest);
  assert(flame.material.vertexShader.includes("#include <logdepthbuf_vertex>"));
  assert(flame.material.fragmentShader.includes("#include <logdepthbuf_fragment>"));
  assert(hearth.getObjectByName("hearth_recess_back").material.color.r>.45,"firebox is warm stone, not soot-black");
  assert(hearth.children.filter(o=>o.name==="hearth_stone_joint").length===4,"warm stone detail inside the recess");
  hearth.traverse(o=>{
   if(o.isMesh){assert(!o.castShadow);}
   assert(!o.isLight);
  });
  const eye=new T.Vector3(LIVING_HEARTH.x,FLOOR_Y.f1+.35,-.24);
  const beam=new T.Raycaster(eye,new T.Vector3(0,0,-1));
  const hit=beam.intersectObject(hearth,true).find(({object})=>object!==flame);
  assert.equal(hit.object.name,"hearth_recess_back","look through an actual hole into the firebox");
  assert(bounds(front).max.z-hit.point.z>.10,"authentic recessed backing depth");
  const villa=buildVilla();
  const actual= villa.group.getObjectByName(HEARTH_FLAME_NAME);
  assert(actual,"shader survives the static material batches");
  const clock=bindIndoorLife(villa.group);
  clock.update(1.72,false);
  assert.equal(actual.material.uniforms.uHearthTime.value,1.72);
  clock.update(6.33,true);
  assert.equal(actual.material.uniforms.uHearthTime.value,.42,"reduced motion holds a flame still");
  assert(actual.visible,"static flame still visible with reduced motion");
  assert(villa.stats().drawCalls<=150);
  villa.dispose();
  console.log("Hearth OK: authentic .10H+ recess, ash logs, one two-triangle pass, reduced motion and table clearances.");
}
// ===== check-night-door-shutters（原 scripts/check-night-door-shutters.mjs，断言逐字保留）=====
async function case_check_night_door_shutters() {
  const m=createMaterials(2),s=buildShell(m);
  const doors=[m.entryDoorPanel,m.entryDoorField,m.sideDoorPink,m.sideDoorCream,m.sideDoorGold];
  for(const mat of doors)assert(mat.userData.keepPhaseMaterial,"phase material survives mobile batching");
  assert.equal(s.wall_1f_s.getObjectByName("entry_leaf").material,m.entryDoorPanel);
  assert.equal(s.wall_1f_s.getObjectByName("entry_field").material,m.entryDoorField);
  const all=[...doors,m.shutterBody,m.shutterSlat,m.shutterPink];
  applyPhaseToMaterials(m,"day");
  const day=all.map(x=>[x.color.getHex(),x.emissiveIntensity]);
  applyPhaseToMaterials(m,"night");
  assert(m.entryDoorPanel.emissiveIntensity>m.shutterBody.emissiveIntensity);
  assert(m.sideDoorPink.emissiveIntensity>m.shutterSlat.emissiveIntensity);
  assert(m.shutterBody.emissiveIntensity<.09&&m.shutterSlat.emissiveIntensity<.09);
  assert(m.entryDoorPanel.emissiveIntensity<=.25);
  assert.equal(m.shutterPink.emissiveIntensity,.20,"flower finish unchanged");
  applyPhaseToMaterials(m,"day");
  assert.deepEqual(all.map(x=>[x.color.getHex(),x.emissiveIntensity]),day);
  console.log("Door night fill, subdued shutters, preserved daylight and phase-aware materials.");
}
// ===== check-paris-lift（原 scripts/check-paris-lift.mjs，断言逐字保留）=====
async function case_check_paris_lift() {
  const mats = createMaterials();
  const G = buildElevator(mats);
  const shaft = G.elevator_shaft, el = LAYOUT.elevator;
  shaft.updateMatrixWorld(true);
  const b = new T.Box3().setFromObject(shaft, true);
  const eps = .00001;
  assert(b.min.x >= el.x0 - .055 - eps && b.max.x <= el.x1 + .055 + eps);
  assert(b.min.z >= el.z0 - .055 - eps && b.max.z <= el.z1 + .055 + eps);
  assert(Math.abs(b.min.y - FLOOR_Y.f1) < eps && b.max.y <= 7.15 + eps);
  assert.equal(shaft.userData.neverCut, true);
  assert.equal(mats.elevatorTrim.metalness, 0);
  assert(mats.elevatorTrim.roughness >= .8);
  assert.equal(mats.elevatorTrim.color.getHex(),0xf5ede5,"primary silhouette stays cream, not dark");
  assert(G.elevator_f3.getObjectByName("paris_lift_rounded_cornice"));

  for (const n of [1, 2, 3]) {
    const f = G["elevator_f" + n];
    const attic = n === 3;
    assert.equal(f.parent, shaft);
    assert.equal(f.position.y, FLOOR_Y["f" + n]);
    assert.equal(f.userData.segment, true);
    const opening = f.getObjectByName(attic ? "paris_lift_east_entry" : "paris_lift_south_entry");
    assert(opening);
    assert.equal(opening.userData.openingWidth, attic ? .75 : .7);
    assert.equal(opening.userData.openingHeight, attic ? 1.5 : 1.85);
    assert.equal(opening.rotation.y, attic ? Math.PI / 2 : 0);
    assert.equal(opening.getWorldPosition(new T.Vector3())[attic ? "x" : "z"], (attic ? el.x1 : el.z1) + .008);
    assert(opening.getObjectByName("paris_lift_shallow_arch"),"upper frame has a visible segmental curve");
    assert(opening.getObjectByName("paris_lift_floor_plaque"));
    assert.equal(opening.children.filter(o=>o.name==="paris_lift_rose_inset").length,2);
    f.traverse(o=>{
      if (o.name==="paris_lift_painted_post" || o.name==="paris_lift_cream_center_stile") assert.equal(o.material,mats.elevatorTrim);
    });
    let glazing = 0;
    f.traverse(o => {
      if (!o.isMesh) return;
      assert.equal(o.castShadow, false);
      if (o.material !== mats.glassElevator) return;
      glazing++;
      assert.equal(o.renderOrder, 12);
      assert.equal(o.material.transparent, true);
      assert.equal(o.material.depthWrite, false);
    });
    assert.equal(glazing, 4);
  }
  const callbacks=new Map();
  let handle=0, now=performance.now();
  globalThis.requestAnimationFrame = fn => { callbacks.set(++handle,fn); return handle; };
  globalThis.cancelAnimationFrame = id => callbacks.delete(id);
  function step(){
    now += 1000;
    const pending=[...callbacks.values()];
    callbacks.clear();
    pending.forEach(fn=>fn(now));
  }
  const v = buildVilla();
  for (const [view, expected] of [["open",[1,2,3]],["f1",[1]],["f2",[2]],["f3",[3]],["living",[1]],["studio",[2]]]){
    v.setView(view);
    step();
    assert.deepEqual([1,2,3].filter(n=>v.groups["elevator_f"+n].visible),expected,view);
  }
  assert(v.stats().drawCalls <= 150);
  v.dispose();
  console.log("Paris lift OK: original three levels and openings, shaft inside original envelope, transparent glazing, shadow-safe and cutaway visibility checked.");
}
// ===== check-salon-dining（原 scripts/check-salon-dining.mjs，断言逐字保留）=====
async function case_check_salon_dining() {
  const { group }=buildSalonDining();
  group.updateMatrixWorld(true);
  const box=o=>new T.Box3().setFromObject(o,true);
  const table=group.getObjectByName("salon_tabletop");
  const b=box(table);const near=(a,b)=>Math.abs(a-b)<.00003;
  assert(near(b.max.y,.50)&&b.min.x>=2.08&&b.max.x<=2.93&&b.min.z>=-.85&&b.max.z<=.55);
  assert(.451-.28>.17,"knee room above the 0.28 seat, before action fitting");
  const obstacles=[{x0:b.min.x,x1:b.max.x,z0:b.min.z,z1:b.max.z}];
  // Retain the original rectangular approval fixture, including its own
  // archived furniture footprints. The round preview has a dedicated audit.
  const excludes=new Set(["dining_table","living_sofa","living_sectional_return","living_coffee_table","living_console","dining_sideboard"]);
  const data=FURNITURE_CATALOG.filter(x=>x.floor===1&&x.blocking&&!excludes.has(x.id)&&!x.id.startsWith("salon_")&&!x.id.startsWith("dressing_"));
  obstacles.push(...data.map(x=>x.footprint),
   {x0:-.54,x1:.76,z0:-.10,z1:.50},{x0:-.34,x1:.56,z0:.90,z1:1.40},
   {x0:1.28,x1:1.78,z0:2.52,z1:2.79},{x0:2.6,x1:3.49,z0:-2.79,z1:-2.225});
  const chairs=[];
  let smallest=100;
  for(const chair of SALON_DINING.chairs){
    const c=group.getObjectByName("salon_chair_"+chair.key);
    const bb=box(c);
    assert(near(bb.min.y,0) && near(box(c.getObjectByName("usable_seat")).max.y,.28));
    const plate=group.getObjectByName("salon_plate_"+chair.key), pb=box(plate);
    assert(near(pb.min.y,.508),"plate clears the tabletop (was coplanar at .50 and flickered)");
    const tableRay=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
    for (let i=0;i<24;i++){
      const theta=i*Math.PI/12;
      tableRay.ray.origin.set(plate.position.x+.095*Math.cos(theta),.54,plate.position.z+.095*Math.sin(theta));
      assert(tableRay.intersectObject(table).length,"plate must remain within the real shaped board");
    }
    const pull=chair.face===90?-.12:.12;
    const moved={x0:bb.min.x+Math.min(0,pull),x1:bb.max.x+Math.max(0,pull),z0:bb.min.z,z1:bb.max.z};
    assert(moved.x1 <= 3.525 - .045,"east wall clearance reserve");
    for(const o of obstacles)assert(moved.x0>=o.x1||moved.x1<=o.x0||moved.z0>=o.z1||moved.z1<=o.z0,"chair sweep overlaps furniture");
    chairs.push(moved);
    if(pull>0)smallest=Math.min(smallest,3.525-moved.x1);
  }
  // A conservative plan envelope tests the living-room route with all four
  // pull zones occupied. This is not a character skeleton or a runtime path.
  const os=[...obstacles,...chairs];
  function path(radius){
   const cursor=[[2.20,1.90]];
   const seen=new Set();
   while(cursor.length){
     const [x,z]=cursor.shift();
     if (x>=1.65&&x<=2.35&&z<-2.72)return true;
     for (const [dx,dz] of [[.05,0],[-.05,0],[0,.05],[0,-.05]]) {
      const u=+(x+dx).toFixed(2),v=+(z+dz).toFixed(2),k=`${u},${v}`;
      if(seen.has(k)||u<-.1||u>3.525-radius||v>2.825-radius||v<-2.83)continue;
      seen.add(k);
      if(os.some(o=>Math.hypot(Math.max(o.x0-u,0,u-o.x1),Math.max(o.z0-v,0,v-o.z1))<radius))continue;
      cursor.push([u,v]);
     }
   }
   return false;
  }
  assert(path(.13),"keep a 0.26H nominal route to the tea door even with chair pull zones");
  globalThis.requestAnimationFrame=()=>0;
  globalThis.cancelAnimationFrame=()=>{};
  const villa=buildVilla({furniturePreview:{salonDining:true}});const stats=villa.stats();villa.dispose();
  assert(stats.drawCalls<=150 && stats.triangles<=300000);
  console.log(`Salon dining OK: 0.50H top, four 0.28H chairs, 0.12H pull, east wall reserve ${smallest.toFixed(3)}H, 0.26H plan envelope, ${stats.drawCalls} estimated calls.`);
}
// ===== check-second-floor-layout（原 scripts/check-second-floor-layout.mjs，断言逐字保留）=====
async function case_check_second_floor_layout() {
  const g=buildFurniture(createMaterials(2),{fullCollection:true}).groups.furn_2f;
  g.updateMatrixWorld(true);
  const box=o=>new T.Box3().setFromObject(o,true);
  const get=n=>{const o=g.getObjectByName(n);assert(o,n);return o};
  const bounds=n=>box(get(n));
  const eq=(a,b)=>assert(Math.abs(a-b)<1e-5,a+' vs '+b);
  const [work,read,twin]=['workroom','terrace_lounge','twin'].map(n=>bounds('interior_rug_'+n));
  assert(twin.min.x>read.max.x);
  assert(Math.abs((read.max.x-read.min.x)-(read.max.z-read.min.z))<.015);
  assert(work.max.x<read.min.x);
  for(const id of ['chii','gemini']){
   const bed=bounds('collection_bed_'+id);eq(bed.min.y,3);
   assert(twin.min.z<bed.min.z && twin.max.z>bed.max.z && twin.max.x<=bed.min.x && bed.min.x-twin.max.x<.01);
  }
  const members=['chii','gemini','gpt','grok'];
  seatsOf('studio_work_table').forEach((s,i)=>{
   const chair=get('studio_chair_'+members[i]),v=chair.getWorldPosition(new T.Vector3());
   eq(v.x,s.x);eq(v.z,s.z);eq(v.y,work.max.y);eq(box(chair.getObjectByName('studio_seat')).max.y,s.y+s.seatHeight);
   const b=box(chair);
   assert(b.min.x>=work.min.x&&b.max.x<=work.max.x);
   assert(i>1?b.max.z+[.28,.251][i-2]<=work.max.z:b.min.z-[.451,.423][i]>=work.min.z);
  });
  for(const name of ['collection_lounge_chii','collection_lounge_gpt','collection_table_terrace_reading'])eq(bounds(name).min.y,read.max.y);
  for (const [name,x0,x1,z0,z1] of [['lift',.42,1.38,-1.29,-.51],['lift turn',-.35,1.26,-.51,.185],['corridor',-.68,.17,.18,1.88],['terrace approach',-1.20,.17,.85,1.69],['bedroom turn',-.68,1.26,1.80,2.46],['bedroom',1.35,1.85,1.85,2.75],['balcony',1.85,2.85,2.325,2.9]]){
   const free=new T.Box3(new T.Vector3(x0,3.01,z0),new T.Vector3(x1,4.82,z1));
   g.traverse(o=>{if(o.isMesh)assert(!free.intersectsBox(box(o)),name+' blocked: '+o.name+' / '+o.parent.name);});
  }
  for(const [id,name] of [["studio_reading_chair","chii"],["study_armchair","gpt"]]){
   const [slot]=seatsOf(id), chair=get("collection_lounge_"+name), cushion=chair.getObjectByName("collection_lounge_seat");
   const b=box(cushion), center=b.getCenter(new T.Vector3());
   eq(center.x,slot.seatTarget.x);eq(center.z,slot.seatTarget.z);eq(b.max.y,slot.seatTarget.y);
   const approach=new T.Vector3(slot.x,slot.y+.08,slot.z);
   const facing=slot.facingDeg*Math.PI/180;
   const direction=chair.getWorldDirection(new T.Vector3());
   eq(direction.x,Math.sin(facing));eq(direction.z,-Math.cos(facing));
   assert(!box(chair).containsPoint(approach));
  }
  for(const [id,name] of [["bed_a1","chii"],["bed_a2","gemini"]]){
   const [slot]=seatsOf(id), bed=get("collection_bed_"+name);
   const target=slot.lieTarget;
   const b=box(bed.getObjectByName("collection_sleep_surface")), center=b.getCenter(new T.Vector3());
   eq(target.x,center.x);eq(target.y,b.max.y);eq(target.z,center.z);
   const hit=new T.Raycaster(new T.Vector3(target.x,4,target.z),new T.Vector3(0,-1,0))
     .intersectObject(bed.getObjectByName("collection_sleep_surface"))[0];
   eq(hit.point.y,target.y);
   assert(slot.x<box(bed).min.x);
  }
  const wardrobe=bounds("second_floor_french_wardrobe");
  const {footprint:f}=F2_WARDROBE;
  assert(wardrobe.max.z<=2.825&&wardrobe.min.z>=2.53,"a shallow cabinet just inside the striped wall");
  assert(wardrobe.min.x>.18&&wardrobe.max.x<1.79,"between the hall window trim and balcony arch trim");
  assert(wardrobe.min.x>=f.x0-1e-5&&wardrobe.max.x<=f.x1+1e-5&&wardrobe.min.z>=f.z0-1e-5&&wardrobe.max.z<=f.z1+1e-5);
  eq(wardrobe.min.y,3);
  for(const [id,name] of [["studio_reading_chair","chii"],["study_armchair","gpt"],["bed_a1","chii"],["bed_a2","gemini"]]){
   const meshName=id.startsWith("bed")?"collection_bed_"+name:"collection_lounge_"+name;
   assert(!wardrobe.intersectsBox(bounds(meshName)),meshName);
  }
  const cfg=FURNITURE_CATALOG.find(o=>o.id==="second_floor_french_wardrobe");
  assert(cfg.blocking && cfg.footprint===f && cfg.slots.length===0);
  // A doll-width corridor from the south turn of the central aisle to the balcony,
   // plus its westward continuation toward the terrace door.
  const paths=[
    [[.20,1.90],[.50,2.14],[1.05,2.25],[1.67,2.25],[2.35,2.31],[2.35,2.825]],
    [[.50,2.14],[-.27,2.14],[-.66,1.70],[-1.20,1.65]],
  ];
  const boxes=[];
  g.traverse(o=>{if(o.isMesh){const b=box(o);if(b.max.y>3.04)boxes.push([o,b]);}});
  for(const path of paths)for(let i=1;i<path.length;i++)for(let n=0;n<=40;n++){
   const [ax,az]=path[i-1],[bx,bz]=path[i],t=n/40;
   const x=ax+(bx-ax)*t,z=az+(bz-az)*t;
   for(const [o,b] of boxes){
     const dx=Math.max(b.min.x-x,0,x-b.max.x),dz=Math.max(b.min.z-z,0,z-b.max.z);
     assert(Math.hypot(dx,dz)>=.24,`${o.name}/${o.parent.name} at ${x},${z} crosses .48H path`);
   }
  }
  console.log('2F: clear lift, hallway, terrace approach and open bedroom; individual seat and sleep surfaces aligned.');
}
// ===== check-shared-studio-board（原 scripts/check-shared-studio-board.mjs，断言逐字保留）=====
async function case_check_shared_studio_board() {
  const m=createMaterials(2);
  const shell=buildShell(m);
  const floor=buildFurniture(m,{fullCollection:true}).groups.furn_2f;
  floor.updateMatrixWorld(true);
  const mount=floor.getObjectByName("studio_wall_frame"),board=mount?.getObjectByName("studio_shared_whiteboard");
  assert(board && mount.userData.hideWithWall==="wall_2f_s");
  assert.equal(mount.children.length,1,"no hidden corkboard behind the new board");
  const box=new T.Box3().setFromObject(board,true), size=box.getSize(new T.Vector3());
  assert(size.x>.76*1.60 && size.y>.52*1.60,"significantly larger than the cork board");
  assert(box.max.x<-1.24 && box.min.x>-3.52,"no trim or opening encroachment");
  assert(box.min.z>.20 && box.max.z<.335,"attached to the inner wall, not in the walkway");
  const wall=shell.wall_2f_s;
  wall.updateMatrixWorld(true);
  for(const x of [box.min.x+.02,box.max.x-.02]){
    const centerY=(box.min.y+box.max.y)*.5;
    const hit=new T.Raycaster(new T.Vector3(x,centerY,.20),new T.Vector3(0,0,1),0,.22)
      .intersectObject(wall,true).some(hit=>Math.abs(hit.point.z-.325)<.006);
    assert(hit,"the larger board still mounts flush to the solid studio wall");
  }
  for(const tint of ["pink","yellow","mint","lavender","ink","berry","blue"]){
    const layer=board.getObjectByName("whiteboard_layer_"+tint);
    assert(layer && !layer.castShadow);
    const normals=layer.geometry.getAttribute("normal");
    for(let i=0;i<normals.count;i++)assert(normals.getZ(i)>.99,"artwork faces the studio");
  }
  console.log("Shared studio board OK: 1.27 × .86, seven art layers, on solid wall and cutaway-linked.");
}
// ===== check-side-door（原 scripts/check-side-door.mjs，断言逐字保留）=====
async function case_check_side_door() {
  const bounds=o=>new T.Box3().setFromObject(o,true);
  const m=createMaterials(2,true);
  const wall=buildShell(m).wall_1f_w;
  wall.updateMatrixWorld(true);
  const decor=wall.children.find(c=>c.userData.hideWhenCut);
  assert(decor,"west wall keeps its cut decor group");
  const headAbs=FLOOR_Y.f1+DOOR_H; // 侧门门头绝对高 2.30

  // 1) 门顶壁灯已撤：门头之上、门洞中线附近不再有 lampWarm/brassMatte 件。
  const lampParts=[];
  decor.traverse(o=>{
    if(!(o instanceof T.Mesh)||(o.material!==m.lampWarm&&o.material!==m.brassMatte))return;
    const b=bounds(o);
    if(b.min.y>headAbs&&b.min.z>-0.62&&b.max.z<-0.38&&b.max.x<-3.66) lampParts.push(o);
  });
  assert.equal(lampParts.length,0,"no wall lantern above the side door");

  // 门区（门洞 z -1.0~0.0、门头以下、外皮以西）的全部网格。
  const doorMeshes=[];
  decor.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    const b=bounds(o),c=b.getCenter(new T.Vector3());
    if(c.z>-1.0&&c.z<0.0&&b.max.y<=headAbs+0.1&&b.min.x<-3.58) doorMeshes.push({o,b,c});
  });
  assert(doorMeshes.length>10,"side door assembly present");

  // 2) 门框材质：专用暖奶白 #FFF7ED＋同色自发光 0.04~0.06；门区不再有石材芯板。
  assert.equal(m.sideDoorCream.color.getHex(),0xfff7ed,"frame cream is #FFF7ED");
  assert.equal(m.sideDoorCream.emissive.getHex(),0xfff7ed,"frame emissive matches its colour");
  assert(m.sideDoorCream.emissiveIntensity>=0.04&&m.sideDoorCream.emissiveIntensity<=0.06,
    "frame emissive base sits in 0.04~0.06");
  assert(doorMeshes.some(p=>p.o.material===m.sideDoorCream),"cream frame pieces present");
  assert(!doorMeshes.some(p=>p.o.material===m.stone),"no dirty stone left in the door leaf");

  // 3) 下半门板：浅干枯玫瑰米粉 #E8CFCB（2026-12-14 南法配色替换 #FADBE2），顶边咬入中横档（≥ rel 0.78），破缝已堵。
  assert.equal(m.sideDoorPink.color.getHex(),0xe8cfcb,"panel pink is #E8CFCB");
  assert(m.sideDoorPink.emissiveIntensity>=0.04&&m.sideDoorPink.emissiveIntensity<=0.06,
    "panel emissive base sits in 0.04~0.06");
  const panel=doorMeshes.find(p=>p.o.material===m.sideDoorPink);
  assert(panel,"pink lower panel present");
  assert(panel.b.max.y>=FLOOR_Y.f1+0.78,"panel top reaches the mid rail, seam closed");

  // 4) 格栅竖棂改细（z 向厚度 ≤0.02），仍是奶白。
  const muntin=doorMeshes.find(p=>p.o.material===m.sideDoorCream
    &&(p.b.max.y-p.b.min.y)>0.9&&(p.b.max.z-p.b.min.z)<=0.02&&Math.abs(p.c.z+0.5)<0.01);
  assert(muntin,"slim centre muntin present");

  // 5) 珍珠白把手（主人 2026-12-14 定：门不用香槟金）：材质 #FFFDF9、无金属感；
  //    位置 z=-0.85、rel y=0.92，凸出门扇外表面（x<-3.63）。
  assert.equal(m.sideDoorGold.color.getHex(),0xfffdf9,"handle white is #FFFDF9");
  assert.equal(m.sideDoorGold.metalness,0,"handle has no metallic finish");
  const handle=doorMeshes.filter(p=>p.o.material===m.sideDoorGold);
  assert(handle.length>=3,"white backplate, neck and knob present");
  assert(handle.some(p=>Math.abs(p.c.z+0.85)<0.02&&Math.abs(p.c.y-(FLOOR_Y.f1+0.92))<0.03&&p.b.min.x<-3.63),
    "knob sits proud of the leaf at the documented spot");

  console.log("Side door OK: lantern removed, cream #FFF7ED frame with 0.05 base glow, dried-rose #E8CFCB panel with seam closed, slim muntins, pearl-white #FFFDF9 knob.");
}
// ===== check-spectator-view（原 scripts/check-spectator-view.mjs，断言逐字保留）=====
async function case_check_spectator_view() {
  globalThis.requestAnimationFrame=()=>0;
  globalThis.cancelAnimationFrame=()=>{};
  const villa=buildVilla({manualViewAnimation:true});
  const screen=villa.groups.part_2f_int.getObjectByName("study_halfwall_cutaway");
  assert(screen?.children.length,"only short study divider gets a new visibility state");
  const show=(mode)=>{
   villa.setView(mode);
   villa.advanceView(performance.now()+550);
   villa.group.updateMatrixWorld(true);
  };
  show("show");
  assert(screen.visible);
  const full=new T.Box3().setFromObject(screen,true);
  assert(Math.abs(full.max.y-full.min.y-1.1)<.00002,"original full-height partition");
  for(const mode of ["daily","open","f2"]){show(mode);assert(!screen.visible,mode);}
  show("show");assert(screen.visible,"toggle restores partition");
  const box=o=>new T.Box3().setFromObject(o,true);
  const mats=createMaterials(2,true);
  const f=buildFurniture(mats,{fullCollection:true}).groups.furn_2f;
  const table=f.getObjectByName("collection_table_terrace").getObjectByName("collection_tabletop");
  const tea=f.getObjectByName("viewing_terrace_tea");
  f.updateMatrixWorld(true);
  const a=box(tea),b=box(table);
  assert(Math.abs(a.min.y-b.max.y)<.00002,"tea set sits directly on the existing bistro top");
  for(const x of [a.min.x,a.max.x])for(const z of [a.min.z,a.max.z])
   assert(new T.Raycaster(new T.Vector3(x,4,z),new T.Vector3(0,-1,0)).intersectObject(table).length>0,
    "tea set footprint inside dining surface");
  const courtyard=buildCourtyard(mats,true).courtyard;
  const bench=courtyard.getObjectByName("collection_garden_bench");
  const book=bench.getObjectByName("viewing_garden_reading_book");
  courtyard.updateMatrixWorld(true);
  assert(Math.abs(box(book).min.y-.434)<.00002,"book rests on existing bench cushion");
  assert(box(book).min.x>bench.position.x+.38,"book keeps center seating free");
  const water=villa.group.getObjectByName("malibu_sea_and_pool_batch").material;
  const glow=villa.group.getObjectByName("malibu_night_accents");
  assert(glow&&!glow.visible,"no coastal accent draw at initialization");
  villa.setPhase("night");assert(water.color.r<.15&&glow.visible,"water darkens but accent lighting switches on");
  villa.setPhase("day");assert.equal(water.color.r,1,"daylight water color restored");assert(!glow.visible,"night accents do not add daytime draw work");
  const stats=villa.stats();
  assert(stats.drawCalls<=150&&stats.triangles<=300000);
  console.log("Spectator view OK: cut-only short partition, exact full-view geometry and existing supported terrace/yard props.",stats);
  villa.dispose();
}
// ===== check-studio-study（原 scripts/check-studio-study.mjs，断言逐字保留）=====
async function case_check_studio_study() {
  const {group}=buildStudioStudy();group.updateMatrixWorld(true);
  const bounds=o=>new T.Box3().setFromObject(o,true);
  const t=bounds(group.getObjectByName("studio_writing_surface"));
  const eq=(a,b)=>Math.abs(a-b)<1e-5;
  assert(eq(t.max.y,.52)&&eq(t.min.x,-2.55)&&eq(t.max.x,-.75)&&eq(t.min.z,-1.55)&&eq(t.max.z,-.65));
  const prior=[...FURNITURE_CATALOG].filter(o=>o.floor===2&&o.id!=="studio_work_table"&&o.blocking).map(o=>o.id==="studio_pouf" ? {...o.footprint,z0:STUDIO_STUDY.poufZ-.18,z1:STUDIO_STUDY.poufZ+.18} : o.footprint);
  prior.push({x0:t.min.x,x1:t.max.x,z0:t.min.z,z1:t.max.z});
  const floors=buildFurniture(createMaterials(2),{salonDining:true,studioDesign:true}).groups;
  floors.furn_2f.updateMatrixWorld(true);
  for(const c of STUDIO_STUDY.stations){
   const chair=group.getObjectByName("studio_chair_"+c.id);
   const b=bounds(chair);
   assert(eq(b.min.y,0)&&eq(bounds(chair.getObjectByName("studio_seat")).max.y,.28));
   const p=c.face===180?-.12:.12;
   const sweep={x0:b.min.x,x1:b.max.x,z0:b.min.z+Math.min(0,p),z1:b.max.z+Math.max(0,p)};
   for(const o of prior)assert(sweep.x1<=o.x0||sweep.x0>=o.x1||sweep.z0>=o.z1||sweep.z1<=o.z0,JSON.stringify({chair:c.id,o,sweep}));
   const laptop=bounds(floors.furn_2f.getObjectByName("studio_laptop_"+c.id));
   const mat=bounds(floors.furn_2f.getObjectByName("studio_mat_"+c.id));
   assert(eq(laptop.min.y,mat.max.y)&&laptop.min.z>=mat.min.z&&laptop.max.z<=mat.max.z,"laptop supported on the mat");
   const dist=Math.abs(c.z-c.laptopZ);
   assert(eq(dist,.40),"desk center-to-laptop is closer than legacy 0.52H");
   assert(laptop.max.y<3.75,"laptop does not intrude on the observed upper sightline");
  }
  globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
  const villa=buildVilla({furniturePreview:{salonDining:true,studioDesign:true}});
  const stats=villa.stats();villa.dispose();
  assert(stats.drawCalls<=150&&stats.triangles<=300000);
  console.log(`Studio OK: four 0.28H chairs, 0.52H desk, 0.12H pull sweeps, laptops supported and centers 0.12H nearer; ${stats.drawCalls} estimated draw calls.`);
}
// ===== check-sunroom-frame（原 scripts/check-sunroom-frame.mjs，断言逐字保留）=====
async function case_check_sunroom_frame() {
  const mats=createMaterials(2);
  const g=buildShell(mats).wall_1f_sunroom;
  g.updateMatrixWorld(true);
  assert(!g.getObjectByName("sunroom_end_post_sheers"));
  const mullions=[];g.traverse(o=>{if(o.name==="sunroom_slim_mullion")mullions.push(o);});
  assert.equal(mullions.length,5);
  const cornice=g.getObjectByName("sunroom_ivory_relief_cornice");
  const arch=[];g.traverse(o=>{if(o.name==="sunroom_french_arch")arch.push(o);});
  const glass=g.getObjectByName("sunroom_clear_arc");
  assert.equal(arch.length,4);
  assert(cornice&&glass.material.transparent);
  const box=o=>new T.Box3().setFromObject(o,true);
  assert(box(cornice).max.y>=FLOOR_Y.f2-.12&&box(cornice).max.y<FLOOR_Y.f2-.07,
    "cornice meets underside instead of puncturing terrace");
  for(const o of [...arch,glass,...mullions]){
    assert(box(o).max.y<FLOOR_Y.f2-.10,"all frames and glass stop below terrace flooring");
  }
  globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
  const v=buildVilla({manualViewAnimation:true});
  v.setView("show");v.advanceView(performance.now()+1500);assert(v.groups.courtyard.visible);
  v.setView("f2");v.advanceView(performance.now()+1500);assert(!v.groups.courtyard.visible,"new frame follows existing cutaway");
  v.dispose();
  // Sunroom frame is one material with the other columns (Jade 2026-12-20):
  // mullions, capitals, foot, cornice, arches and keystones all windowTrim.
  g.traverse(o=>{if(o.isMesh&&o.name.startsWith("sunroom_")&&o.name!=="sunroom_clear_arc")
    assert.equal(o.material,mats.windowTrim,o.name+" must share the column material");});
  console.log("Four French arches and continuous cornice finish against the deck; cutaway preserved.");
}
// ===== check-sunroom-ledge（原 scripts/check-sunroom-ledge.mjs，断言逐字保留）=====
async function case_check_sunroom_ledge() {
  const m=createMaterials(2),shell=buildShell(m),court=buildCourtyard(m);
  const base=court.plinth_base,wall=shell.wall_1f_sunroom;
  base.updateMatrixWorld(true);wall.updateMatrixWorld(true);
  const garden=base.getObjectByName("sunroom_ledge_flowers");
  assert(garden,"planting attached to original plinth");
  const soil=garden.getObjectByName("sunroom_ledge_soil");
  const bb=new T.Box3().setFromObject(garden);
  assert(bb.min.x> -3.76,"planting stays inside the original west plinth edge");
  assert(bb.max.z<3.15,"planting stays clear of entry landing");
  assert(Math.abs(new T.Box3().setFromObject(soil).max.y-.350)<1e-5);
  const edge=garden.getObjectByName("sunroom_ledge_edging");assert(edge&&edge.material===m.exteriorStoneTread);
  assert(base.getObjectByName("villa_plinth_top").material===m.exteriorStoneTread);
  assert(m.exteriorStoneBase.color.equals(m.exteriorStoneTread.color),"stone roles share the daylight albedo");
  const {cx,cz}=LAYOUT.sunroom;
  const hit=(r,a,objects)=>new T.Raycaster(new T.Vector3(cx+r*Math.cos(a),2,cz+r*Math.sin(a)),new T.Vector3(0,-1,0)).intersectObjects(objects,true);
  for(const a of [1.61,1.7,1.9,2.15,2.4,2.65,2.8,3.0,3.10]){
   assert(hit(2.47,a,[soil]).length,"soil follows full arc including both straight returns");
   assert.equal(hit(2.82,a,[base,wall]).length,0,"no additional outer stone layer");
  }
  court.courtyard.updateMatrixWorld(true);
  const stair=court.courtyard.getObjectByName("west_south_joined_stair");
  assert(stair);
  const sb=new T.Box3().setFromObject(stair,true);
  assert(sb.min.x>=-5.05&&sb.max.x>=-3.765&&sb.max.x<=-3.75,"stair fits porch and meets flower-room plinth");
  assert(sb.max.z<=1.0,"no protruding south cheek or oversized toe");
  for(const x of [-4.98,-4.39,-3.79]){
    for(const z of [.57,.73,.89]){
      const ray=new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0));
      assert(ray.intersectObject(stair,true).length,"solid stair across entire width");
    }
  }
  console.log("Continuous sunroom flower bed, matched stone top, joined west stair, no extra stone layer.");
}
// ===== check-tabletop-finishes（原 scripts/check-tabletop-finishes.mjs，断言逐字保留）=====
async function case_check_tabletop_finishes() {
  const atlas="villa_refined_tabletop_atlas";
  const materials=[],textures=[];
  const material=createTabletopFinishes(materials,textures);
  function assertUnchanged(build){
    const vertices=o=>{
      const arr=[];
      o.group.updateMatrixWorld(true);
      o.group.traverse(node=>{
        if(node.isMesh)arr.push({
          name:node.name,
          matrix:node.matrixWorld.elements,
          position:node.geometry.attributes.position.array,
          normal:node.geometry.attributes.normal.array,
          index:node.geometry.index?.array,
        });
      });
      return arr;
    };
    assert.deepEqual(vertices(build(material)),vertices(build()));
  }
  assertUnchanged(buildSalonDining);
  assertUnchanged(buildStudioStudy);
  const furniture=buildFurniture(createMaterials(2),{fullCollection:true});
  const {furn_1f:f1,furn_2f:f2}=furniture.groups;
  f1.updateMatrixWorld(true);f2.updateMatrixWorld(true);
  const tops=[
   [f1,"salon_tabletop",null,"french-ivory"],
   [f1,"collection_table_island","collection_tabletop","honed-cream"],
   [f1,"collection_table_living_coffee","collection_tabletop","limestone"],
   [f1,"collection_table_sunroom","collection_tabletop","opal"],
   [f1,"collection_table_tea","collection_tabletop","porcelain"],
   [f1,"collection_cabinet_tea","collection_cabinet_top","honed-cream"],
   [f2,"studio_writing_surface",null,"satin-ash"],
   [f2,"collection_table_study","collection_tabletop","porcelain"],
  ];
  const maps=new Set();
  for(const [floor,owner,child,finish] of tops){
   const g=floor.getObjectByName(owner), mesh=child?g?.getObjectByName(child):g;
   assert(mesh?.isMesh,owner);
   assert.equal(mesh.userData.topFinish,finish);
   assert.equal(mesh.material.map.name,atlas);
   maps.add(mesh.material.map);
  }
  const counters=f1.children.filter(o=>o.name==="kitchen_honed_worktop");
  assert.equal(counters.length,3);
  for(const o of counters){
   assert.equal(o.userData.topFinish,"honed-cream");
   maps.add(o.material.map);
   assert(Math.abs(new T.Box3().setFromObject(o).max.y-1.07)<1e-6,"previous kitchen counter height");
  }
  assert.equal(maps.size,1,"independent finishes must use the same atlas and batch");
  assert.equal(furniture.extraTextures.filter(t=>t.name===atlas).length,1,"texture owned by Villa disposal");
  console.log("Surfaces OK: six distinct finishes, one atlas; positions, transforms, indices and normals of every dining/studio fixture mesh unchanged.");
}
// ===== check-tearoom-corner（原 scripts/check-tearoom-corner.mjs，断言逐字保留）=====
async function case_check_tearoom_corner() {
  globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
  const v=buildVilla({manualViewAnimation:true});
  function finish(mode){
   v.setView(mode);v.advanceView(performance.now()+550);v.group.updateMatrixWorld(true);
  }
  for(const view of ["show","daily"]){
   finish(view);
   for(const z of [-3.04,-2.94,-2.90,-2.86,-2.78])for(const y of [1.10,1.8,2.38]){
    const beam=new T.Raycaster(new T.Vector3(3.40,y,z),new T.Vector3(1,0,0),0,.30);
    const hit=beam.intersectObject(v.group,true).find(o=>o.object.name==="wall_batch");
    assert(hit&&Math.abs(hit.point.x-3.525)<.001,`continuous east corner at ${view} ${z}, ${y}`);
   }
  }
  v.dispose();
  console.log("Tearoom joins the existing east wall in both full and daily cutaway views.");
}

const CASES = [
  ["check-baby-grand", case_check_baby_grand],
  ["check-bed-posts-and-depth", case_check_bed_posts_and_depth],
  ["check-bedroom-door-cut", case_check_bedroom_door_cut],
  ["check-cozy-rooms", case_check_cozy_rooms],
  ["check-floor-finishes", case_check_floor_finishes],
  ["check-full-collection", case_check_full_collection],
  ["check-individual-beds", case_check_individual_beds],
  ["check-indoor-life", case_check_indoor_life],
  ["check-kitchen-ivory", case_check_kitchen_ivory],
  ["check-living-hearth", case_check_living_hearth],
  ["check-night-door-shutters", case_check_night_door_shutters],
  ["check-paris-lift", case_check_paris_lift],
  ["check-salon-dining", case_check_salon_dining],
  ["check-second-floor-layout", case_check_second_floor_layout],
  ["check-shared-studio-board", case_check_shared_studio_board],
  ["check-side-door", case_check_side_door],
  ["check-spectator-view", case_check_spectator_view],
  ["check-studio-study", case_check_studio_study],
  ["check-sunroom-frame", case_check_sunroom_frame],
  ["check-sunroom-ledge", case_check_sunroom_ledge],
  ["check-tabletop-finishes", case_check_tabletop_finishes],
  ["check-tearoom-corner", case_check_tearoom_corner],
];
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
let pass = 0; const failed = [];
for (const [name, fn] of CASES) {
  if (only && name !== only) continue;
  try { await fn(); pass++; console.log("pass", name); }
  catch (e) { failed.push(name); console.log("FAIL", name, "-", String(e?.message ?? e).split("\n")[0]); }
}
console.log(`suite-interior: ${pass} pass, ${failed.length} fail${failed.length ? " (" + failed.join(", ") + ")" : ""}`);
if (failed.length) process.exit(1);
