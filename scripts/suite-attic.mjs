// suite-attic：2026-12-21 scripts 数据驱动合并——5 个场景小检查
// 收为一个 suite，逐 case 断言逐字保留、逐 case 报告 pass/fail。
// 基线（合并前逐个跑）：1 pass / 4 fail，
// fail 为场景演进后过期的施工验收断言，记录待定期审计，不在本合并里改断言。
// 用法：bun scripts/suite-attic.mjs [--only <case名>]
import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {FURNITURE_CATALOG} from "../client/src/house/furnitureConfig.ts";
import {FLOOR_Y,LAYOUT} from "../client/src/house/villaConfig.ts";
import {ATTIC_BATH_LAYOUT as bath,ATTIC_BATH_CONTACTS as contacts} from "../client/src/house/atticBathLayout.ts";
import {buildVilla} from "../client/src/house/index.ts";
import {collectionBed,createCollection} from "../client/src/house/collectionPieces.ts";
import {ATTIC_BEDROOM} from "../client/src/house/atticBedroomLayout.ts";
import {seatsOf} from "../client/src/house/furnitureConfig.ts";
import {ROUND_WINDOWS} from "../client/src/house/villaConfig.ts";
import {awakeLighting} from "../client/src/house/continuousEnvironment.ts";

// ===== check-attic-bath（原 scripts/check-attic-bath.mjs，断言逐字保留）=====
async function case_check_attic_bath() {
  const attic=buildFurniture(createMaterials(2),{fullCollection:true}).groups.furn_3f;
  attic.updateMatrixWorld(true);
  function get(name){const node=attic.getObjectByName(name);assert(node,name);return node;}
  const bounds=name=>new T.Box3().setFromObject(get(name),true);
  const obstacles=FURNITURE_CATALOG.filter(o=>o.floor===3&&o.blocking);
  for(const name of ["attic_bubble_tub","attic_bath_washbasin","attic_bath_towel_rack","attic_bath_privacy_screen"]){
   const node=get(name),b=bounds(name),r=obstacles.find(o=>o.id===name).footprint;
   assert(b.min.x>=r.x0-.00001&&b.max.x<=r.x1+.00001&&b.min.z>=r.z0-.00001&&b.max.z<=r.z1+.00001,
     name+" fits its navigation footprint "+JSON.stringify([b.min.x,b.max.x,b.min.z,b.max.z]));
   assert(b.min.x>=1.77&&b.max.x<=3.52501&&b.min.z>=-2.785&&b.max.z<=-.845,"bath objects align with wet flooring");
   node.traverse(o=>{
    assert(!o.isLight,"no new real lights");
    if(!o.isMesh)return;
    const attr=o.geometry.getAttribute("position"),v=new T.Vector3();
    for(let i=0;i<attr.count;i++){
     v.fromBufferAttribute(attr,i).applyMatrix4(o.matrixWorld);
     assert(v.y>=FLOOR_Y.f3-.00005,"no geometry sinks into the attic floor");
     const roofSlope=(LAYOUT.ridgeY-LAYOUT.eaveY)/(LAYOUT.gable3f.x1-LAYOUT.ridgeX);
     assert(v.y <= LAYOUT.eaveY+(LAYOUT.gable3f.x1-v.x)*roofSlope-.055, name+" clears the roof skin "+v.toArray());
    }
   });
  }
  for(const old of ["attic_ivory_wardrobe","attic_french_vanity","attic_plant_lift","interior_attic_reading_props","collection_lounge_grok"]){
   assert(!attic.getObjectByName(old)&&!obstacles.some(o=>o.id===old));
  }
  const pane=get("attic_bath_fluted_translucent_pane");
  assert(pane.material.transparent&&pane.material.forceSinglePass&&pane.material.opacity===.44);
  assert(pane.material.userData.atticScreenLight,"privacy glass has separate night correction");
  const shader={...T.ShaderLib.standard,uniforms:{}};
  pane.material.onBeforeCompile(shader,{});
  assert(shader.fragmentShader.includes("atticScreenNight")&&shader.fragmentShader.includes("vec3 pearl="));
  const privacy=bounds("attic_bath_privacy_screen"),sink=bounds("attic_bath_washbasin"),rack=bounds("attic_bath_towel_rack"),tub=bounds("attic_bubble_tub");
  assert(privacy.min.x>=1.77&&privacy.max.x<1.85&&pane.material.normalMap,"single sheet with subtle flutes, along left edge");
  assert(Math.abs(sink.max.x-3.525)<1e-5&&Math.abs(rack.max.x-3.525)<1e-5,"sink and towel fittings snug against the actual east wall");
  assert(rack.min.x-tub.max.x>.35&&!rack.intersectsBox(sink),"towel rack independent of tub and sink");
  const faucet=get("attic_tub_faucet_deck").getWorldPosition(new T.Vector3());
  assert(Math.abs(faucet.z-bath.tub.z)<1e-5&&faucet.x>bath.tub.x+.46,"end-rim centered faucet");
  const mat=bounds("attic_cloud_bath_mat");
  assert(mat.max.x<sink.min.x&&mat.min.z>tub.max.z&&Math.abs((mat.min.x+mat.max.x)*.5-bath.tub.x)<.035,"mat centered in front of the tub, not below furniture");
  const hitBody=(name,point,direction=new T.Vector3(0,-1,0))=>{
   const xyz=new T.Vector3(point.x,point.y,point.z);
   const r=new T.Raycaster(xyz.clone().addScaledVector(direction,-.035),direction);
   const hit=r.intersectObject(get(name))[0];return hit&&hit.point.distanceTo(xyz);
  };
  const bottom=bounds("attic_tub_contact_floor");
  for(const point of [contacts.tubHipSupport,contacts.tubFeetSupport]){
   const dx=(point.x-bath.tub.x)/((bottom.max.x-bottom.min.x)/2),dz=(point.z-bath.tub.z)/((bottom.max.z-bottom.min.z)/2);
   assert(dx*dx+dz*dz<1&&Math.abs(point.y-bottom.max.y)<1e-5,"hips and feet stand on the rendered enamel bowl floor");
  }
  const hand=hitBody("attic_tub_rolled_enamel",contacts.tubHandOnRim);
  assert(typeof hand==="number"&&hand<.02,"hand anchor aligns with the existing rim");
  assert(contacts.tubApproach.x>=mat.min.x&&contacts.tubApproach.x<=mat.max.x&&contacts.tubApproach.z>=mat.min.z&&contacts.tubApproach.z<=mat.max.z);

  assert(get("attic_bath_arched_mirror")&&get("attic_bath_candle")&&get("attic_bath_salts"));
  const hit=(f,x,z)=>Math.hypot(Math.max(f.x0-x,0,x-f.x1),Math.max(f.z0-z,0,z-f.z1))<.24;
  for(const trail of [
   [[.90,-1.30],[.90,-.61],[1.875,-.54],[2.26,-1.19],[2.55,-1.44],[contacts.washApproach.x,contacts.washApproach.z]],
   [[.90,-1.30],[.90,-.61],[1.875,-.54],[2.26,-1.19],[2.51,-1.49],[contacts.tubApproach.x,contacts.tubApproach.z]],
  ]){
   for(let j=1;j<trail.length;j++)for(let k=0;k<=50;k++){
    const t=k/50, a=trail[j-1], b=trail[j], x=a[0]+t*(b[0]-a[0]),z=a[1]+t*(b[1]-a[1]);
    assert(!hit(LAYOUT.elevator,x,z)||j===1&&z>=-1.31,"lift landing only");
    for(const item of obstacles)assert(!hit(item.footprint,x,z),item.id+" blocks .48H passage "+[x,z]);
   }
  }
  globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
  const villa=buildVilla(),stats=villa.stats();villa.dispose();
  assert(stats.drawCalls<=150&&stats.triangles<=300000,JSON.stringify(stats));
  console.log("Attic bath: valid footprint/roof clearance, single-pass fluted screen and clear .48H lift/washbasin/bath paths.",stats);
}
// ===== check-attic-refresh（原 scripts/check-attic-refresh.mjs，断言逐字保留）=====
async function case_check_attic_refresh() {
  const {groups}=buildFurniture(createMaterials(2),{fullCollection:true});
  const attic=groups.furn_3f;
  attic.updateMatrixWorld(true);
  const bbox=o=>new T.Box3().setFromObject(o,true);
  const rim=ROUND_WINDOWS[0], star=attic.getObjectByName("attic_warm_star_chain");
  assert(star.isInstancedMesh && star.count===18);
  assert.equal(star.parent.userData.hideWithWall,"wall_3f_s_gable");
  const matrix=new T.Matrix4();
  for(let i=0;i<star.count;i++){
   star.getMatrixAt(i,matrix);
   const v=new T.Vector3().setFromMatrixPosition(matrix);
   assert(Math.hypot(v.x-rim.center,v.y+FLOOR_Y.f3-rim.y)>rim.r+.06);
   assert(v.z<2.79);
  }
  attic.traverse(o=>{
   assert(!o.isLight,"decor must not create extra light passes");
   if(o.name.startsWith("interior_rug_")) assert.fail("old scattered rug left in attic");
  });
  const obstacles=FURNITURE_CATALOG.filter(x=>x.floor===3&&x.blocking);
  const hit=(r,x,z)=>{
   const dx=Math.max(r.x0-x,0,x-r.x1),dz=Math.max(r.z0-z,0,z-r.z1);
   return Math.hypot(dx,dz)<.24;
  };
  const points=[[.90,-1.30],[.90,-.61],[1.875,-.54],[1.875,.61],[1.88,.92],
   [2.12,1.08],[2.17,1.13],[2.31,1.31],[2.18,1.96],[2.02,2.12],[1.875,2.12]];
  for(let j=0;j<points.length-1;j++)for(let i=0;i<=30;i++){
   const t=i/30,a=points[j],b=points[j+1],x=a[0]+t*(b[0]-a[0]),z=a[1]+t*(b[1]-a[1]);
   assert(!hit(LAYOUT.elevator,x,z)||j===0&&z>=-1.31,"walk must only touch the lift at landing");
   for(const o of obstacles)assert(!hit(o.footprint,x,z),o.id+" obstructs the .48H walking diameter");
  }
  assert(!attic.getObjectByName("attic_plant_lift"));
  for(const [who,x,rot] of [["gpt",.87,Math.PI/2],["grok",2.93,-Math.PI/2]]){
   const local=attic.getObjectByName("collection_bed_"+who);
   const baseline=collectionBed(createCollection([]),x,.6,rot,who,true);
   assert.deepEqual(local.position.toArray(),baseline.position.toArray());
   assert.equal(local.rotation.y,baseline.rotation.y);
   baseline.updateMatrixWorld(true);
   const baselineBox=bbox(baseline), changed=bbox(local);
   assert(changed.min.x>=baselineBox.min.x-.015 && changed.max.x<=baselineBox.max.x+.015);
   assert(changed.min.z>=baselineBox.min.z-.015 && changed.max.z<=baselineBox.max.z+.015);
   assert(changed.max.y<=FLOOR_Y.f3+.61001);
   assert(local.getObjectByName("attic_princess_carved_head") && local.getObjectByName("attic_princess_carved_foot"));
   const [sleep]=seatsOf(who==="gpt"?"bed_b1":"bed_b2");
   const surface=local.getObjectByName("collection_sleep_surface");
   const {x:xx,y,z}=sleep.lieTarget;
   const hit=new T.Raycaster(new T.Vector3(xx,y+.4,z),new T.Vector3(0,-1,0)).intersectObject(surface)[0];
   assert(hit&&Math.abs(hit.point.y-y)<1e-6 && sleep.bedHeight===.36);
   assert(!obstacles.filter(o=>!o.id.startsWith("bed_b")).some(o=>(sleep.x>o.footprint.x0 && sleep.x<o.footprint.x1 && sleep.z>o.footprint.z0 && sleep.z<o.footprint.z1)));
  }
  const rug=bbox(attic.getObjectByName("attic_single_pile_rug")), table=attic.getObjectByName("attic_cloud_tea_table");
  const top=table.getObjectByName("attic_cloud_tabletop");
  for(const item of [table,...ATTIC_BEDROOM.cushions.map((_,i)=>attic.getObjectByName("attic_floor_cushion_"+i))]){
   const b=bbox(item);
   assert(Math.abs(b.min.y-rug.max.y)<1e-5);
   assert(b.min.x>rug.min.x && b.max.x<rug.max.x && b.min.z>rug.min.z && b.max.z<rug.max.z);
  }
  for(const item of ["attic_cloud_tea","attic_cloud_cookies","attic_cloud_teapot"]){
   const o=table.getObjectByName(item), v=o.getWorldPosition(new T.Vector3());
   const ray=new T.Raycaster(new T.Vector3(v.x,v.y+.1,v.z),new T.Vector3(0,-1,0));
   assert(Math.abs(ray.intersectObject(top)[0].point.y-v.y)<1e-5,item+" rests on actual cloud top");
  }
  globalThis.requestAnimationFrame=()=>0;
  globalThis.cancelAnimationFrame=()=>{};
  const villa=buildVilla();
  assert(villa.stats().drawCalls<=150);
  villa.setView("f3");villa.setAzimuth(0);villa.advanceView(performance.now()+1000);
  const liveStar=villa.group.getObjectByName("attic_stars_wall_mount");
  assert(liveStar.visible,"north-facing view sees the intact south window stars");
  villa.setAzimuth(180);villa.advanceView(performance.now()+1000);
  assert(!liveStar.visible,"cut south wall must not leave floating stars");
  villa.dispose();
  console.log("Attic OK: keyed wall-cut star visibility, restored beds on identical sleep roots, 0 new light passes, clear lift path, radius .24H walk.");
}
// ===== check-attic-screen-light（原 scripts/check-attic-screen-light.mjs，断言逐字保留）=====
async function case_check_attic_screen_light() {
  for(const mobile of [false,true]){
   const v=buildVilla({mobile,manualViewAnimation:true});
   const mats=new Set();
   v.group.traverse(o=>{
     if(o.isMesh&&!Array.isArray(o.material)&&o.material.userData.atticScreenLight)mats.add(o.material);
   });
   assert(mats.size>0,"privacy glass material survives batching");
   for(const [w,awake,night] of [[[0,1,0,0],1,0],[[0,0,1,0],1,.55],[[0,0,0,1],1,1],[[0,0,0,1],0,1]]){
     v.setPhaseMix(w,awake);
     for(const mat of mats){
       const control=mat.userData.atticScreenLight;
       assert.equal(control.night.value,night);assert.equal(control.awake.value,awake);
       assert.equal(mat.opacity,.44);
       const shader={...T.ShaderLib.standard,uniforms:{}};
       mat.onBeforeCompile(shader,{});
       assert.equal(shader.uniforms.atticScreenNight.value,night);
       assert.equal(shader.uniforms.atticScreenAwake.value,awake);
     }
   }
   v.dispose();
  }
  assert.equal(awakeLighting(23),0);
  assert.equal(awakeLighting(6),0);
  assert.equal(awakeLighting(6+1/60),1);
  assert(Math.abs(awakeLighting(23-6/3600)-.5)<1e-8);
  console.log("Privacy glass day/night and bedtime controls; original clock unchanged.");
}
// ===== check-attic-wardrobe（原 scripts/check-attic-wardrobe.mjs，断言逐字保留）=====
async function case_check_attic_wardrobe() {
  const g=buildFurniture(createMaterials(2),{fullCollection:true}).groups.furn_3f;
  g.updateMatrixWorld(true);
  const get=name=>{const item=g.getObjectByName(name);assert(item,name);return item};
  const bounds=name=>new T.Box3().setFromObject(get(name),true);
  const id="attic_pink_bed_wardrobe",wardrobe=get(id),b=bounds(id);
  const item=FURNITURE_CATALOG.find(o=>o.id===id),f=item.footprint;
  assert(Math.abs(b.min.y-FLOOR_Y.f3)<1e-5&&b.max.y<=FLOOR_Y.f3+.771);
  assert(b.min.x>=f.x0-.0001&&b.max.x<=f.x1+.0001&&b.min.z>=f.z0-.0001&&b.max.z<=f.z1+.0001);
  assert(b.min.x>ROUND_WINDOWS[0].center+ROUND_WINDOWS[0].r+.45);
  for(const name of ["collection_bed_grok","collection_cabinet_nightstand_b2","attic_bubble_tub","attic_bath_privacy_screen"]){
   assert(!bounds(name).intersectsBox(b),name);
  }
  const scope=FURNITURE_CATALOG.find(o=>o.id==="attic_telescope");
  assert(scope.footprint.x1+.47<=b.min.x+1e-4);
  const counts={doors:0,carved:0,pulls:0,legs:0};
  wardrobe.traverse(o=>{
   if(o.isMesh){
    for(const [key,name] of [["doors","door"],["carved","carved_panel"],["pulls","champagne_pull"],["legs","short_leg"]]){
     if(o.name==="french_wardrobe_"+name)counts[key]++;
    }
    const p=o.geometry.getAttribute("position"),v=new T.Vector3();
    for(let i=0;i<p.count;i++){
     v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);
     const slope=(LAYOUT.ridgeY-LAYOUT.eaveY)/(LAYOUT.gable3f.x1-LAYOUT.ridgeX);
     assert(v.y<=LAYOUT.eaveY+(LAYOUT.gable3f.x1-v.x)*slope-.07,"wardrobe stays beneath sloping roof");
    }
   }
  });
  assert.deepEqual(counts,{doors:2,carved:2,pulls:2,legs:4});
  const hit=(f,x,z)=>Math.hypot(Math.max(f.x0-x,0,x-f.x1),Math.max(f.z0-z,0,z-f.z1))<.24;
  const trail=[[.90,-1.30],[.90,-.61],[1.875,-.54],[1.875,.61],[1.88,.92],
   [2.12,1.08],[2.17,1.13],[2.31,1.31],[2.18,1.96],[2.02,2.12],[1.875,2.12]];
  for(let j=1;j<trail.length;j++)for(let k=0;k<=50;k++){
   const t=k/50,a=trail[j-1],b=trail[j],x=a[0]+t*(b[0]-a[0]),z=a[1]+t*(b[1]-a[1]);
   for(const item of FURNITURE_CATALOG.filter(o=>o.floor===3&&o.blocking))
    assert(!hit(item.footprint,x,z),item.id+" blocks .48H lift-to-window path");
  }
  globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
  const villa=buildVilla(),stats=villa.stats();villa.dispose();
  assert(stats.drawCalls<=150&&stats.triangles<=300000,JSON.stringify(stats));
  console.log("3F wardrobe: grounded, sane roof and window clearances, access preserved from lift.",stats);
}
// ===== check-attic-window-nook（原 scripts/check-attic-window-nook.mjs，断言逐字保留）=====
async function case_check_attic_window_nook() {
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
}

const CASES = [
  ["check-attic-bath", case_check_attic_bath],
  ["check-attic-refresh", case_check_attic_refresh],
  ["check-attic-screen-light", case_check_attic_screen_light],
  ["check-attic-wardrobe", case_check_attic_wardrobe],
  ["check-attic-window-nook", case_check_attic_window_nook],
];
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
let pass = 0; const failed = [];
for (const [name, fn] of CASES) {
  if (only && name !== only) continue;
  try { await fn(); pass++; console.log("pass", name); }
  catch (e) { failed.push(name); console.log("FAIL", name, "-", String(e?.message ?? e).split("\n")[0]); }
}
console.log(`suite-attic: ${pass} pass, ${failed.length} fail${failed.length ? " (" + failed.join(", ") + ")" : ""}`);
if (failed.length) process.exit(1);
