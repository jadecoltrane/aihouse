// suite-scene-misc：2026-12-21 scripts 数据驱动合并——9 个场景小检查
// 收为一个 suite，逐 case 断言逐字保留、逐 case 报告 pass/fail。
// 基线（合并前逐个跑）：8 pass / 1 fail，
// fail 为场景演进后过期的施工验收断言，记录待定期审计，不在本合并里改断言。
// 用法：bun scripts/suite-scene-misc.mjs [--only <case名>]
import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {createFurniturePrimitives} from "../client/src/house/furniturePrimitives.ts";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {FLOOR_Y} from "../client/src/house/villaConfig.ts";
import {buildManorSteps,MANOR_STEPS} from "../client/src/house/porchSteps.ts";
import {buildCourtyardDecor} from "../client/src/house/courtyardDecor.ts";
import {BoxGeometry, Mesh, MeshBasicMaterial} from "three";
import {FURNITURE_CATALOG} from "../client/src/house/furnitureConfig.ts";
import {captureSpatialScene} from "./check-spatial-reality.mjs";
import {checkAccessReservations, checkTeaDoorSweep} from "./spatial-interactions.mjs";
import {readFileSync} from "node:fs";
import {Group} from "three";
import {createSpatialSlots} from "../client/src/house/spatialSlots.ts";
import {auditLegacySpatial,makeLegacyBaseline} from "./spatial-legacy.mjs";
import { checkSpatialClaims, checkSpatialRoutes } from "./check-spatial-reality.mjs";
import {buildShell} from "../client/src/house/shell.ts";
import {bindRoomBounce} from "../client/src/house/roomBounce.ts";
import {createCoastalLifeActors,bindCoastalLife} from "../client/src/house/coastalLife.ts";
import {createWeatherEffects} from "../client/src/house/weatherEffects.ts";
import {malibuShore} from "../client/src/house/malibu.ts";

// ===== check-daily-cutaway（原 scripts/check-daily-cutaway.mjs，断言逐字保留）=====
async function case_check_daily_cutaway() {
  for(const mobile of [true,false]){
    const v=buildVilla({mobile,lowCostGlass:mobile,manualViewAnimation:true});
    const side=v.groups.wall_1f_tea;
    const ray=(x,y,z,dx,dy,dz,far)=>{
      const probe=new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(dx,dy,dz),0,far);
      const meshes=[];
      v.group.traverseVisible(o=>{if(o.isMesh && o.material.visible)meshes.push(o)});
      return probe.intersectObjects(meshes,false).length>0;
    };
    function check(az,closed){
      v.setAzimuth(az);
      v.advanceView(performance.now()+500);v.group.updateMatrixWorld(true);
      assert.equal(side.visible,closed);
      assert.equal(v.groups.roof_tea.visible,closed,"tea roof returns with the tea walls at the back");
      // Left (east) wall page + roof slope + knee sink and fade as one
      // rigid page when entering the house (never flattened: scale stays
      // 1, no pink slab over 2F), hide at the bottom, and rise back to
      // their authored place from the south and in show view.
      for(const name of ["wall_1f_e","wall_2f_e","wall_3f_e_knee","roof_main_e"]){
        const g=v.groups[name];
        assert(g,`${name} stays a controlled group`);
        assert.equal(g.scale.y,1,`${name} keeps its shape, never flattened`);
        if(closed){
          assert(g.visible,`${name} visible when the house is closed up`);
          assert.equal(g.userData.sinkAmount,0,`${name} back at its authored place`);
          assert(Math.abs(g.position.y-g.userData.baseY)<1e-6,`${name} restored to baseY`);
        }else{
          assert(!g.visible,`${name} hidden after sinking and fading out in daily`);
          assert.equal(g.userData.sinkAmount,1,`${name} sunk all the way in daily`);
          assert(Math.abs(g.position.y-(g.userData.baseY-1.15))<1e-6,`${name} sunk 1.15m keeping shape, got y ${g.position.y}`);
        }
      }
      // Actual batched draw ranges, including the mobile wall and furnishing indices.
      assert.equal(ray(4.15,1.46,-4,-1,0,0,.74),closed,"tea room arch wall");
      assert.equal(ray(3.26,1.4,-4,0,-1,0,.55),true,"tea chest");
      assert(ray(-3.21,2.5,-1.325,0,-1,0,1.38),"fridge stays");
      assert.equal(ray(-2.17,1.5,-2.5,0,-1,0,.75),true,"kitchen run");
      assert.equal(ray(-.63,4,-2.61,0,-1,0,.68),true,"studio window chest");
      assert.equal(ray(2.55,6.3,-2.24,0,-1,0,.7),true,"attic tub");
      assert(ray(1.1,1,-4,0,-1,0,.34),"tea table remains");
      assert(ray(-1.94,1.4,-1.06,0,-1,0,.49),"island remains");
    }
    const glazing=v.group.getObjectByName("sunroom_daily_glazing");
    const porch=v.group.getObjectByName("near_house_porched_entry");
    assert(glazing&&porch,"independent open-view groups survive batching");
    v.setPhase("night");v.setView("daily");
    assert(glazing.visible&&porch.visible,"normal daily mode retains all three fittings");
    v.setPhase("day");assert(glazing.visible&&porch.visible,"phase cannot hide daily fittings");
    check(10.5,false);
    // Small direction reversals at the boundary must not strobe mounted objects.
    check(124,false);check(126,false);check(129,true);check(124,true);
    check(180,true);check(40,false);
    v.setView("show");check(10.5,true);
    assert(glazing.visible&&porch.visible,"complete facade restored in show");
    v.setView("open");v.advanceView(performance.now()+500);
    assert(!glazing.visible&&!porch.visible,"only fully open mode hides the glazing, shoe bench and umbrella stand");
    v.setPhase("night");assert(!glazing.visible&&!porch.visible,"phase cannot re-show open-view fittings");
    v.setPhase("day");assert(!glazing.visible&&!porch.visible);
    v.setView("daily");v.advanceView(performance.now()+500);
    assert(glazing.visible&&porch.visible,"returning to normal restores fittings");
    v.dispose();
  }
  console.log("Daily cutaway: tea wall disappears and returns, low and freestanding furniture stays.");
}
// ===== check-furniture-primitives（原 scripts/check-furniture-primitives.mjs，断言逐字保留）=====
async function case_check_furniture_primitives() {
  const shapes = createFurniturePrimitives();
  const cream = new T.MeshStandardMaterial({color:0xfff4e7});
  const brass = new T.MeshStandardMaterial({color:0xe2d5e1});
  const seat = shapes.box(.36,.04,.36,cream,0,.23,0,false);
  const shell = shapes.box(.36,.04,.36,brass,1,2,3,true);
  assert.notEqual(seat,shell);
  assert.equal(seat.geometry,shell.geometry);
  assert.equal(seat.material,cream);
  assert.equal(shell.material,brass);
  assert.deepEqual(seat.position.toArray(),[0,.23,0]);
  assert.deepEqual(shell.position.toArray(),[1,2,3]);
  assert.deepEqual([seat.castShadow,seat.receiveShadow,shell.castShadow,shell.receiveShadow],
    [false,true,true,true]);
  assert.notEqual(seat.geometry,shapes.box(.37,.04,.36,cream).geometry);
  assert.notEqual(seat.geometry,createFurniturePrimitives().box(.36,.04,.36,cream).geometry);

  const leg = shapes.cyl(.018,.014,.21,cream,0,.105,0,7);
  const leg2 = shapes.cyl(.018,.014,.21,brass,1,.105,0,7);
  assert.equal(leg.geometry,leg2.geometry);
  assert.notEqual(leg.geometry,shapes.cyl(.018,.014,.21,cream,0,.105,0,8).geometry);
  assert.equal(shapes.sphere(.1,8,6),shapes.sphere(.1,8,6));
  assert.notEqual(shapes.sphere(.1,8,6),shapes.sphere(.1,8,7));
  assert.equal(shapes.torus(.14,.02,8,18),shapes.torus(.14,.02,8,18));
  assert.notEqual(shapes.torus(.14,.02,8,18),shapes.torus(.14,.021,8,18));

  function sameAttributes(pool,stock){
    assert.deepEqual(pool.groups,stock.groups);
    assert.deepEqual(pool.index.array,stock.index.array);
    for (const key of Object.keys(stock.attributes)){
      assert.deepEqual(pool.attributes[key].array,stock.attributes[key].array);
    }
    stock.dispose();
  }
  sameAttributes(seat.geometry,new T.BoxGeometry(.36,.04,.36));
  sameAttributes(leg.geometry,new T.CylinderGeometry(.018,.014,.21,7));

  const furn=buildFurniture(createMaterials(2),{fullCollection:true});
  const gears = new Map();
  for (const group of Object.values(furn.groups)){
    group.traverse(o=>{
      if(o.isMesh)gears.set(o.geometry,(gears.get(o.geometry)??0)+1);
    });
  }
  const hits=[...gears.values()].reduce((n,x)=>n+x-1,0);
  assert(hits>=250,"production builder should share hundreds of repeated primitive allocations");
  console.log(`Furniture primitives: exact stock geometry, independent transforms/materials, isolated lifecycle; ${hits} reused references in the full furniture collection.`);
  for (const g of [seat.geometry,leg.geometry,...gears.keys()])g.dispose();
  for (const m of [cream,brass,...furn.extraMaterials])m.dispose();
  for (const texture of furn.extraTextures)texture.dispose();
}
// ===== check-interior-accents（原 scripts/check-interior-accents.mjs，断言逐字保留）=====
async function case_check_interior_accents() {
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
  const supports=(b,p)=>p.min.x>=b.min.x-1e-6&&p.max.x<=b.max.x+1e-6&&p.min.z>=b.min.z-1e-6&&p.max.z<=b.max.z;
  // The foyer key dish was retired when the entry was converted to the dressing salon.
  for(const [floor,name,cabinet] of [[2,"interior_landing_letters","landing"]]){
   const bounds=box(find(floor,name)),top=furniture["furn_"+floor+"f"].getObjectByName("collection_cabinet_"+cabinet).getObjectByName("collection_cabinet_top");
   const t=box(top);
   assert(supports(t,bounds) && Math.abs(bounds.min.y-t.max.y)<1e-5,name+" stays on its actual supporting cabinet");
  }
  assert(!furniture.furn_3f.getObjectByName("interior_attic_reading_props"),"deleted reading corner has no floating shelf props");
  const scene=buildVilla();
  assert(scene.stats().drawCalls<=150,"default scene draw budget not exceeded");
  scene.dispose();
  console.log("Interior accents OK: supported landing and attic props, static drawing budget.");
}
// ===== check-manor-steps（原 scripts/check-manor-steps.mjs，断言逐字保留）=====
async function case_check_manor_steps() {
  const m=createMaterials(2),g=buildManorSteps(m);
  g.updateMatrixWorld(true);
  const top=(x,z)=>new T.Raycaster(new T.Vector3(x,2,z),new T.Vector3(0,-1,0)).intersectObject(g,true)[0]?.point.y;
  for(const x of [-.41,.55,1.52]){
    for(const [z,y] of [[3.76,.45],[4.075,.3375],[4.23,.225],[4.44,.1125]])
      assert(Math.abs(top(x,z)-y)<.00002,"unobstructed level treads");
  }
  for(const x of [-.26,1.36]){
    for(const dx of [-.18,.18])for(const z of [3.585,3.945]){
      assert(Math.abs(top(x+dx,z)-.45)<.00002,"each column base corner is fully supported");
    }
  }
  const flowers=g.children.filter(o=>o.name==="manor_hydrangea_urn");
  assert.equal(flowers.length,2);
  for(const [i,f] of flowers.entries()){
   const b=new T.Box3().setFromObject(f,true);
   assert(Math.abs(b.min.y-.38)<1e-5&&b.max.y>1.04);
   assert(i?b.min.x>1.66:b.max.x<-.55,"urns leave ample width at foot of stairs");
  }
  for(const group of Object.values(buildCourtyardDecor(m,true).groups))
    assert(!group.getObjectByName("botanical_clipped_accent"));
  assert(Math.abs(MANOR_STEPS.front[3][0]-4.51)<.007,"lower step lines up with unchanged central path");
  console.log("Manor steps: flush threshold and tread heights, grounded symmetrical urns, clear approach.");
}
// ===== check-spatial-interactions（原 scripts/check-spatial-interactions.mjs，断言逐字保留）=====
async function case_check_spatial_interactions() {
  assert.deepEqual(checkAccessReservations(),[]);
  const bad=structuredClone(FURNITURE_CATALOG);
  const piano=bad.flatMap(x=>x.slots).find(s=>s.id==="study_piano_slot");
  bad.push({id:"inserted_cabinet",floor:2,blocking:true,footprint:{x0:piano.x-.1,x1:piano.x+.1,z0:piano.z-.1,z1:piano.z+.1},slots:[]});
  bad.find(x=>x.id==="dining_table").slots[0].seatHeight=.34;
  assert(checkAccessReservations(bad).some(x=>x.startsWith("CLEARANCE study_piano_slot")));
  assert(checkAccessReservations(bad).some(x=>x.startsWith("DIMENSION dining_")));
  const villa=buildVilla({manualViewAnimation:true,onSpatialSnapshot(root,groups,slots){
    assert.deepEqual(checkTeaDoorSweep(root,groups,captureSpatialScene(root,groups,slots)),[]);
    const inWay=new Mesh(new BoxGeometry(.15,.66,.15),new MeshBasicMaterial());
    inWay.name="inserted_door_obstruction";
    inWay.position.set(1.63,.5,-2.67);
    groups.furn_1f.add(inWay);
    try {
      root.updateMatrixWorld(true);
      const issues=checkTeaDoorSweep(root,groups,captureSpatialScene(root,groups,slots));
      assert(issues.some(x=>x.startsWith("DOOR_SWEEP")&&x.includes("inserted_door_obstruction")),issues.join("\n"));
    } finally {
      inWay.removeFromParent();inWay.geometry.dispose();inWay.material.dispose();
    }
  }});
  villa.dispose();
  console.log("Spatial interaction fixtures: real door swing, piano access and authored 0.28 m dining seats verified.");
}
// ===== check-spatial-legacy-fixtures（原 scripts/check-spatial-legacy-fixtures.mjs，断言逐字保留）=====
async function case_check_spatial_legacy_fixtures() {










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
}
// ===== check-spatial-reality-fixtures（原 scripts/check-spatial-reality-fixtures.mjs，断言逐字保留）=====
async function case_check_spatial_reality_fixtures() {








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
}
// ===== check-villa-finish-layers（原 scripts/check-villa-finish-layers.mjs，断言逐字保留）=====
async function case_check_villa_finish_layers() {
  const m=createMaterials();
  const full=buildShell(m), plain=buildShell(m,{facadeTrim:false});
  for(const [g,name] of [
   ["slab_2f","facade_front_east_belt"], ["slab_2f","west_limestone_belt"],
   ["wall_2f_n","upper_cornice_north"], ["wall_2f_s","upper_cornice_front"],
   ["wall_2f_e","upper_cornice_east"],
  ]) {
    assert(full[g].getObjectByName(name), "dressed scene missing " + name);
    assert(!plain[g].getObjectByName(name), "structural scene acquired " + name);
  }
  const spans=(g)=>g.children.filter(x=>x.isMesh && x.material===m.wall)
    .map(x=>[x.position.toArray(),x.geometry.attributes.position.count]);
  for(const name of ["wall_2f_n","wall_2f_s","wall_2f_e","wall_3f_n_gable","roof_tea"])
    assert.deepEqual(spans(plain[name]),spans(full[name]),"shell unchanged: "+name);

  function wallMaterials(v) {
    const mats=new Set();
    v.group.traverse(o=>{
      if(o.isMesh && o.material.userData?.interiorWallFinish) mats.add(o.material);
    });
    assert(mats.size,"interior wall material survives batching");
    return mats;
  }
  const normal=buildVilla({manualViewAnimation:true});
  for(const mat of wallMaterials(normal)) assert.equal(mat.map.name,"villa_indoor_wallpaper");
  normal.dispose();
  const bare=buildVilla({architecturePreview:true,mobile:true,manualViewAnimation:true});
  for(const mat of wallMaterials(bare)) assert.equal(mat.map,null);
  assert(bare.groups.roof_main && bare.groups.plinth_base);
  bare.dispose();

  const customMap=new T.DataTexture(new Uint8Array([230,215,221,255]),1,1);
  customMap.name="test_custom_finish";
  let released=0;
  customMap.addEventListener("dispose",()=>released++);
  const custom=buildVilla({wallCovering:{createTexture:()=>customMap},manualViewAnimation:true,mobile:true});
  const apply=bindRoomBounce(custom.group);
  const mats=wallMaterials(custom);
  for(const mat of mats){
    assert.equal(mat.map,customMap);
    const shader={...T.ShaderLib.standard,uniforms:{}};
    mat.onBeforeCompile(shader,{});
    assert(shader.uniforms.roomAwake,"custom finishes retain the room's lighting controls");
    apply([0,0,0,1],0);
    assert.equal(shader.uniforms.roomAwake.value,0);
  }
  custom.dispose();
  assert.equal(released,1,"the imported wall finish is owned by this villa");
  console.log("Paint, wallpaper, mouldings and shell layers remain independent in the normal builder.");
}
// ===== check-weather-swimmers（原 scripts/check-weather-swimmers.mjs，断言逐字保留）=====
async function case_check_weather_swimmers() {
  const host=createCoastalLifeActors();
  const swimmers=host.getObjectByName("coastal_beach_swimmers");
  assert(swimmers&&swimmers.children.length===6);
  const phase=host.userData.setCoastalPhase,weather=host.userData.setCoastalWeather;
  const rigs=[...host.userData.coastalLifeState.strollers.map(s=>s.rig),...host.userData.coastalLifeState.ferry.guests.map(s=>s.rig)];
  assert.equal(rigs.length,8);
  for(const rig of rigs){
   assert(rig.umbrella.isMesh&&rig.umbrella.parent===rig.bodyGroup);
   assert(!rig.umbrella.visible&&!rig.umbrella.castShadow&&!rig.umbrella.receiveShadow);
   assert(rig.umbrella.geometry.getAttribute("color"));
  }
  phase("day");weather(0,0);assert(swimmers.visible);
  weather(.32,0);assert(!swimmers.visible);
  assert(rigs.every(r=>r.umbrella.visible&&r.armL.rotation.x===-1.25));
  phase("night");phase("day");assert(!swimmers.visible,"daytime changes cannot reopen wet swimming");
  const tick=bindCoastalLife(host);
  const before=swimmers.children.map(o=>o.position.clone());
  tick(.1,false);
  assert(rigs.every(r=>r.umbrella.visible&&r.armL.rotation.x===-1.25));
  assert(swimmers.children.every((o,i)=>o.position.equals(before[i])),"hidden swimmers stop updating");
  weather(.06,0);assert(!swimmers.visible);
  weather(0,0);assert(swimmers.visible);assert(rigs.every(r=>!r.umbrella.visible));
  weather(0,.35);assert(!swimmers.visible);
  phase("night");weather(0,0);assert(!swimmers.visible);
  phase("day");assert(swimmers.visible);
  for(const mobile of [false,true]){
   const fx=createWeatherEffects(mobile);
   const rain=fx.group.getObjectByName("weather_rain_batch"),snow=fx.group.getObjectByName("weather_snow_batch");
   assert.equal(fx.group.children.length,2);
   assert.equal(rain.geometry.getAttribute("position").count,(mobile?1000:2000)*2);
   assert.equal(snow.geometry.getAttribute("position").count,mobile?460:900);
   assert(rain.material.vertexShader.includes(".37+seed.x*.21"));
   assert(snow.material.vertexShader.includes("2.25*pixelRatio"));
   fx.tick(1,{cloud:1,rain:.32,snow:0,wind:.3,mist:0},1,2,true);
   assert(rain.visible&&!snow.visible);
   fx.tick(2,{cloud:1,rain:0,snow:.35,wind:.2,mist:0},1,2,true);
   assert(!rain.visible&&snow.visible);
   fx.dispose();
  }
  // Verify the moving umbrella mesh survives the villa's actual static batching.
  for(const mobile of [true,false]){
   const v=buildVilla({mobile,manualViewAnimation:true});
   const coast=v.group.getObjectByName("malibu_coastal_life_actors");
   assert(coast);
   const state=coast.userData.coastalLifeState;
   const walkers=[...state.strollers.map(s=>s.rig),...state.ferry.guests.map(s=>s.rig)];
   coast.userData.setCoastalPhase("day");coast.userData.setCoastalWeather(.78,0);
   for(const rig of walkers){
     assert(rig.umbrella.parent===rig.bodyGroup&&rig.umbrella.visible);
     assert(v.group.getObjectById(rig.umbrella.id),"rain umbrella remains in actual scene");
   }
   coast.userData.setCoastalWeather(0,0);
   assert(walkers.every(r=>!r.umbrella.visible));
   // Regression (Jade 2026-12-16 rain flicker): phase-mix snapshots taken on a
   // clear startup must not re-show swimmers after rain hides them, however
   // often the environment re-applies the same day weights.
   const swimGroup=coast.getObjectByName("coastal_beach_swimmers");
   v.setPhaseMix([0,1,0,0],1);
   coast.userData.setCoastalWeather(.32,0);
   assert(!swimGroup.visible);
   v.setPhaseMix([0,1,0,0],1);
   assert(!swimGroup.visible,"phase mix cannot reopen wet swimming");
   v.setPhaseMix([0,.999,0,.001],1);
   assert(!swimGroup.visible,"phase drift cannot reopen wet swimming");
   coast.userData.setCoastalWeather(0,0);
   assert(swimGroup.visible);
   // Rain also clears outdoor tables, picnic/cafe guests and kayaks;
   // the spread tables stay clear of the stall and each other.
   const tables=coast.getObjectByName("coastal_outdoor_tables");
   const dayPeak=coast.getObjectByName("coastal_day_peak_life");
   assert(tables&&dayPeak&&tables.visible&&dayPeak.visible);
   const tops=tables.children.filter(o=>o.geometry?.type==="CylinderGeometry"&&o.position.y>.3);
   assert.equal(tops.length,2);
   assert(Math.hypot(tops[0].position.x-tops[1].position.x,tops[0].position.z-tops[1].position.z)>4,"tables spread apart");
   for(const t of tops)assert(Math.hypot(t.position.x-9.3,t.position.z-13.5)>2.4,"table clear of stall");
   coast.userData.setCoastalWeather(.32,0);
   assert(!tables.visible&&!dayPeak.visible,"rain clears outdoor tables and guests");
   assert(state.kayaks.every(k=>!k.root.visible),"rain clears kayaks");
   v.setPhaseMix([0,1,0,0],1);
   assert(!tables.visible&&!dayPeak.visible,"phase mix cannot reopen rainy outdoor scene");
   coast.userData.setCoastalWeather(0,0);
   assert(tables.visible&&dayPeak.visible);
   v.dispose();
  }
  // Kayak loops must stay in the water for the whole ellipse.
  for(const k of host.userData.coastalLifeState.kayaks){
   for(let i=0;i<72;i++){
    const a=i/72*Math.PI*2,x=k.cx+Math.cos(a)*k.rx,z=k.cz+Math.sin(a)*k.rz;
    assert(Math.hypot(x,z)/malibuShore(Math.atan2(z,x))>1.03,"kayak path stays seaward of shoreline");
   }
  }
  console.log("Larger precipitation, weather-aware swimmers, and rain umbrellas on moving visitors.");
}

const CASES = [
  ["check-daily-cutaway", case_check_daily_cutaway],
  ["check-furniture-primitives", case_check_furniture_primitives],
  ["check-interior-accents", case_check_interior_accents],
  ["check-manor-steps", case_check_manor_steps],
  ["check-spatial-interactions", case_check_spatial_interactions],
  ["check-spatial-legacy-fixtures", case_check_spatial_legacy_fixtures],
  ["check-spatial-reality-fixtures", case_check_spatial_reality_fixtures],
  ["check-villa-finish-layers", case_check_villa_finish_layers],
  ["check-weather-swimmers", case_check_weather_swimmers],
];
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
let pass = 0; const failed = [];
for (const [name, fn] of CASES) {
  if (only && name !== only) continue;
  try { await fn(); pass++; console.log("pass", name); }
  catch (e) { failed.push(name); console.log("FAIL", name, "-", String(e?.message ?? e).split("\n")[0]); }
}
console.log(`suite-scene-misc: ${pass} pass, ${failed.length} fail${failed.length ? " (" + failed.join(", ") + ")" : ""}`);
if (failed.length) process.exit(1);
