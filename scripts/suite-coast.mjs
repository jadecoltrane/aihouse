// suite-coast：2026-12-21 scripts 数据驱动合并——16 个场景小检查
// 收为一个 suite，逐 case 断言逐字保留、逐 case 报告 pass/fail。
// 基线（合并前逐个跑）：6 pass / 10 fail，
// fail 为场景演进后过期的施工验收断言，记录待定期审计，不在本合并里改断言。
// 用法：bun scripts/suite-coast.mjs [--only <case名>]
import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {addBayLounge,bindBayFire,BAY_SEATING_ANCHOR} from "../client/src/house/bayLounge.ts";
import {PaintBatch,malibuShore} from "../client/src/house/malibu.ts";
import {nearIslandWalk} from "../client/src/house/islandWalk.ts";
import {buildVilla} from "../client/src/house/index.ts";
import {bindBayWheel,BAY_WHEEL} from "../client/src/house/bayWheel.ts";
import { coastalGroundHeight } from "../client/src/house/coastalLife.ts";
import {ROSE_POINT} from "../client/src/house/malibuRoseWalk.ts";
import {bridgePoint} from "../client/src/house/malibuSeaBridge.ts";
import {bindCoastalLife} from "../client/src/house/coastalLife.ts";
import {VIEW_CAMERA} from "../client/src/house/villaConfig.ts";
import { CAMERA_CONFIG, VIEW_CAMERA as VIEW_CAMERA__check_coastal_visitor_instances, coastCamera } from "../client/src/houseConfig.ts";
import {addIslandWalk,ISLAND_WALK,WALK_LENGTH,sampleIslandWalk,GARDEN_LINKS} from "../client/src/house/islandWalk.ts";
import {addVillageHomes} from "../client/src/house/malibuVillageHomes.ts";
import {BreathingLights} from "../client/src/house/breathingLights.ts";
import { buildMalibuNeighborhood, MALIBU_POOL } from "../client/src/house/malibu.ts";
import { LAYOUT } from "../client/src/house/villaConfig.ts";
import {addVillageShops,SHOP_PLAZA} from "../client/src/house/malibuVillageShops.ts";
import {MALIBU_FAR_LIGHTS} from "../client/src/house/malibuRidgeHaze.ts";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {buildShell} from "../client/src/house/shell.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {FLOOR_Y} from "../client/src/house/villaConfig.ts";
import {addMalibuCabriolet,MALIBU_CABRIOLET as car} from "../client/src/house/malibuCabriolet.ts";
import {MALIBU_TERRACE_PARTY} from "../client/src/house/malibuTerraceParty.ts";
import {addMalibuPeninsula} from "../client/src/house/malibuPeninsula.ts";
import {addRoseWalk} from "../client/src/house/malibuRoseWalk.ts";
import {MALIBU_WEST_DOCK as pier} from "../client/src/house/malibuSceneryWestDock.ts";
import {MALIBU_LIGHTHOUSE as beacon} from "../client/src/house/malibuSceneryHills.ts";
import {BAY_WHEEL_PLAZA as plaza,bayPlazaPoint} from "../client/src/house/bayWheelPlaza.ts";
import {FLOOR_VIEW_LABELS} from "../client/src/houseConfig.ts";
import {MALIBU_VILLAGE_PIER as M} from "../client/src/house/malibuVillagePier.ts";
import {BOARDWALK} from "../client/src/house/malibuVillageHomes.ts";

// ===== check-bay-lounge（原 scripts/check-bay-lounge.mjs，断言逐字保留）=====
async function case_check_bay_lounge() {
  const land=new PaintBatch(), lights=new PaintBatch();
  addBayLounge(land,lights);
  const tris=(land.p.length+lights.p.length)/9;
  assert(tris<=750);
  for(const {p} of [land,lights])for(let j=0;j<p.length;j+=3){
    const x=p[j],z=p[j+2];
    const swing=x>14.6&&x<20.1&&z>-11.2&&z<-7.6;
    const seating=x>8.8&&x<12.9&&z>-17&&z<-12.8;
    assert(swing||seating,"separate swing and left-side seating footprints");
    assert(Math.hypot(x,z)<malibuShore(Math.atan2(z,x)),"all lounge geometry stays inland");
    assert(p[j+1]<2.15);
  }
  const villa=buildVilla({manualViewAnimation:true});
  const group=villa.groups.exterior_neighborhood;
  group.updateMatrixWorld(true);
  const [earth,,night]=group.children;
  assert(group.children.length>=3,"existing coast batches remain present");
  const down=(x,z,mesh)=>new T.Raycaster(new T.Vector3(x,6,z),new T.Vector3(0,-1,0))
    .intersectObject(mesh)[0]?.point.y;
  assert(down(18.82,-9.71,earth)>2);
  assert(down(18.72,-9.65,earth)<.54,"no roof over swing");
  const {x,z}=BAY_SEATING_ANCHOR, yaw=-.62;
  const moved=(dx,dz)=>[x+dx*Math.cos(yaw)+dz*Math.sin(yaw),z-dx*Math.sin(yaw)+dz*Math.cos(yaw)];
  for(const dx of [-.766,.766])assert(down(...moved(dx,1.21),earth)>.20,"relocated canvas seat");
  assert(down(...moved(0,1.302),earth)>.32,"table follows chairs");
  assert(down(x,z,night)>.64,"campfire follows chairs");
  assert(!nearIslandWalk(x,z,1.4),"seating clears the walkway");
  const shader={uniforms:{},vertexShader:"#include <common>\n#include <begin_vertex>",fragmentShader:"#include <common>\n#include <fog_fragment>"};
  night.material.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/bayFireClock/);
  assert.match(shader.fragmentShader,/vBayLamp/);
  const tick=bindBayFire(villa.group);
  villa.setPhase("night");tick(4,false);assert.equal(shader.uniforms.bayFireClock.value,4);
  tick(7,true);assert.equal(shader.uniforms.bayFireClock.value,0);
  villa.setPhase("day");tick(11,false);assert.equal(shader.uniforms.bayFireClock.value,0);
  villa.dispose();
  console.log("NE shore lounge: occupied strip, clear swing, two canvas seats, campfire and reduced motion OK.",tris);
}
// ===== check-bay-wheel（原 scripts/check-bay-wheel.mjs，断言逐字保留）=====
async function case_check_bay_wheel() {
  const villa=buildVilla({manualViewAnimation:true});
  villa.group.updateMatrixWorld(true);
  const wheel=villa.group.getObjectByName("bay_observation_wheel");
  assert(wheel?.isMesh && wheel.material.isMeshBasicMaterial);
  assert(!wheel.castShadow&&!wheel.receiveShadow&&wheel.userData.skipVillaPicking);
  const {position,wheelPivot,wheelGlowWeight}=wheel.geometry.attributes;
  assert.equal(wheelPivot.count,position.count);
  assert.equal(wheelGlowWeight.count,position.count);
  const gondolas=new Set();
  let litRim=0,litWindows=0,litHub=0;
  for(let i=0;i<wheelPivot.count;i++){
    const x=wheelPivot.getX(i),y=wheelPivot.getY(i);
    const glow=wheelGlowWeight.getX(i);
    if(glow===1){
      assert(Math.abs(Math.hypot(x,y)-BAY_WHEEL.radius)<.0001,"windows share moving cabin pivots");
      litWindows++;
    }else if(glow>0){
      if(Math.hypot(x,y)<.0001)litHub++;
      else {
        assert(Math.abs(Math.hypot(x,y)-BAY_WHEEL.radius)<.1,"rim glow follows the ring");
        litRim++;
      }
    }
    if(Math.hypot(x,y)<1)continue;
    if(Math.abs(y-position.getY(i))>.23)gondolas.add(x+","+y);
  }
  assert.equal(gondolas.size,8,"eight cabins hang below their moving pivots");
  assert(litRim>0&&litWindows>0&&litHub>0);
  assert.equal(wheel.children.length,0,"keep all wheel glow in the original draw");
  const tick=bindBayWheel(villa.group);
  const camera=new T.PerspectiveCamera(40,1,.1,100);
  camera.position.set(0,4,0);
  const aim=(dir)=>{camera.lookAt(wheel.position.x*dir,4,wheel.position.z*dir);camera.updateMatrixWorld()};
  const turn=wheel.userData.wheelTurn;
  const shader={uniforms:{},vertexShader:"#include <begin_vertex>",fragmentShader:"#include <opaque_fragment>"};
  wheel.material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.wheelTurn.value,turn);
  for(const phase of ["day","dusk","night","day"]){
    villa.setPhase(phase);
    assert.equal(shader.uniforms.wheelNight.value,phase==="night"?1:0);
  }
  aim(1);
  for(let i=0;i<10*BAY_WHEEL.period/4;i++)tick(.1,false,camera);
  assert(turn.distanceTo(new T.Vector2(0,1))<.00001,"quarter turn in 11 s");
  const still=turn.clone();
  tick(.1,true,camera);
  assert(turn.equals(still),"reduced motion freezes without snapping");
  aim(-1);
  tick(.1,false,camera);
  assert(turn.equals(still),"no updates out of view");
  aim(1);
  wheel.parent.visible=false;
  tick(.1,false,camera);
  assert(turn.equals(still),"invisible coast pauses");
  wheel.parent.visible=true;
  tick(.1,false,camera);
  assert(!turn.equals(still),"resumes without catching up");
  assert(villa.stats().triangles<=300000&&villa.stats().drawCalls<=150);
  console.log("Bay wheel OK: 8 upright carriages, 44 s/turn, offscreen + reduced motion pauses.",villa.stats());
  villa.dispose();
}
// ===== check-coastal-grounding（原 scripts/check-coastal-grounding.mjs，断言逐字保留）=====
async function case_check_coastal_grounding() {
  const grade=(x,z)=>coastalGroundHeight(x,z,malibuShore);
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12,r=malibuShore(a);
    const at=u=>grade(r*u*Math.cos(a),r*u*Math.sin(a));
    assert(Math.abs(at(.8)-.016)<1e-8,"flat lawn");
    assert(at(.91)<at(.85),"sand slopes toward water");
    assert(Math.abs(at(1)+.156)<1e-8,"shore ends below tide");
  }
  assert(grade(9.6,16.1)>-.106,"relocated south palm is on dry land");
  assert(grade(7.8,19.62)<-.141,"former palm site was offshore");
  console.log("Coastal terrain grade and south palm placement OK");
}
// ===== check-coastal-lane（原 scripts/check-coastal-lane.mjs，断言逐字保留）=====
async function case_check_coastal_lane() {
  // Regression: the coast ends at the circular deck, not an inland lane.
  const villa=buildVilla({manualViewAnimation:true});
  villa.group.updateMatrixWorld(true);
  const [earth,sea,night]=villa.groups.exterior_neighborhood.children;
  const down=new T.Vector3(0,-1,0);
  const h=(mesh,x,z)=>new T.Raycaster(new T.Vector3(x,4,z),down).intersectObject(mesh,false)[0]?.point.y;
  const {x,z,y,r}=ROSE_POINT;
  assert(Math.abs(h(earth,x,z-r+.10)-y)<.004,"last seaward board closes the circular platform");
  assert(h(earth,x,z-r+.052)>y+.43,"seaward guardrail");
  for(const side of [-1,1])for(const dist of [1.65,2,3]){
    assert.equal(h(earth,x+side*dist,z),undefined,"open ocean on both sides");
    assert(Math.abs(h(sea,x+side*dist,z)+.141)<.012);
  }
  assert(new T.Raycaster(new T.Vector3(-5.24,1,-38),new T.Vector3(0,0,-1),0,2).intersectObject(earth,false).length,"one white sail above the open bay");
  for(const [X,Z] of [[-36,-55],[-46,-43],[-7,-29],[0,-33],[-12,-46],[-20,-54],[-22,-68]]){
    assert.equal(h(earth,X,Z),undefined,"no left headlands, village or palm groves");
    assert.equal(h(night,X,Z),undefined,"no lingering lane lights");
  }
  for(const off of [-.37,0,.37]){
    let last;
    for(let i=0;i<=196;i++){
      const [u,v,w]=bridgePoint(i/200,off),height=h(earth,u,w);
      assert(height>=v-.006&&height<v+.6,"bridge is continuous to the landing");
      if(i<189)assert(Math.abs(v-height)<.008,"flush unobstructed bridge deck");
      if(i===0||i===196)assert(height>v,"each end anchors in the shoreline");
      if(last!==undefined)assert(Math.abs(height-last)<.1,"no high steps or gaps");
      assert(Math.hypot(u-4.55,w+20.72)>2.5,"bridge stays clear of swing");
      last=height;
    }
  }
  // Far end reaches the mainland mountain foot (Jade 2026-12-14): the deck
  // terminates at the addLanding shoreline (z ≈ -78 at x ≈ -16), never
  // mid-sea, and the whole span stays low on the water (peak y ≤ 0.7).
  const [endX,endY,endZ]=bridgePoint(1);
  assert(endZ<=-78&&endZ>=-80,"bridge far end anchors at the mountain foot shoreline");
  assert(Math.abs(endX+16.3)<.01&&Math.abs(endY-.35)<.01,"bridge far end lands at the documented spot");
  let peak=0;
  for(let i=0;i<=200;i++)peak=Math.max(peak,bridgePoint(i/200)[1]);
  assert(peak<=0.7,"bridge stays low on the water, never stands up into the sky");
  for(const side of [-1,1]){
    // Lamp posts sit on bridge segments i % 6 === 3 of 46; sample segment 15.
    const [u,v,w]=bridgePoint(15/46,side*.505,.49);
    assert(h(night,u,w)>v,"both white rails carry night-only lamps");
  }
  for(const Z of [-27.2,-31,-45,-58,-75,-96])for(const X of [-10,x,9]){
    assert(Math.abs(h(sea,X,Z)+.141)<.012,"unbroken open sea");
  }
  assert(villa.stats().triangles<=300000&&villa.stats().drawCalls<=150);
  console.log("Terminal rose deck, clear blue bay and continuous white bridge OK",villa.stats());
  villa.dispose();
}
// ===== check-coastal-update-budget（原 scripts/check-coastal-update-budget.mjs，断言逐字保留）=====
async function case_check_coastal_update_budget() {
  const mk=()=>{
   const villa=buildVilla({mobile:true,lowCostGlass:true,manualViewAnimation:true});
   const host=villa.group.getObjectByName("malibu_coastal_life_actors");
   const state=host.userData.coastalLifeState;
   const selected=[...state.gulls,...state.boats,...state.kayaks,...state.floatSwimmers,...state.lapSwimmers];
   const counters=selected.map(({root})=>{
    const count={n:0},set=root.position.set.bind(root.position);
    root.position.set=(...args)=>{count.n++;return set(...args);};
    return count;
   });
   return {villa,host,state,selected,counters,tick:bindCoastalLife(villa.group)};
  };
  const base=mk(),filtered=mk();
  try {
   const pair=[base,filtered];
   const day=[0,1,0,0];
   for(const {villa} of pair)villa.setPhaseMix(day,1);
   const camera=new T.PerspectiveCamera(35,390/844,.05,142);
   const frustum=new T.Frustum(), matrix=new T.Matrix4();
   const setCamera=(position,target)=>{
    camera.position.set(...position);camera.lookAt(...target);
    camera.updateWorldMatrix(true,false);
    frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   };
   const viewport=(mode)=>{
    const view=VIEW_CAMERA[mode],distance=mode==="coast"?33:12;
    const ang=view.azimuthDeg*Math.PI/180, target=[view.target.x,view.target.y,view.target.z];
    setCamera([target[0]+distance*Math.sin(ang),target[1]+5,target[2]+distance*Math.cos(ang)],target);
   };
   const visible=(o)=>{
    for(let p=o;p;p=p.parent)if(!p.visible)return false;
    return true;
   };
   const posesMatch=(a,b)=>{
    const pose=(root)=>{const arr=[];root.traverse(o=>arr.push([o.position.toArray(),o.rotation.toArray(),o.scale.toArray(),o.visible]));return arr;};
    assert.deepEqual(pose(a.root),pose(b.root));
   };
   const testVisible=()=>{
    base.villa.group.updateMatrixWorld(true);
    let seen=0;
    for(const [i,a] of base.selected.entries()){
     let onCamera=false;
     a.root.traverse(o=>{if(o.isMesh&&visible(o)&&frustum.intersectsObject(o))onCamera=true;});
     if(onCamera){seen++;posesMatch(a,filtered.selected[i]);}
    }
    return seen;
   };
   const total=(item)=>item.counters.reduce((s,c)=>s+c.n,0);
   viewport("f1");
   for(let i=0;i<50;i++){base.tick(.05,false);filtered.tick(.05,false,camera);testVisible();}
   const baseF1=total(base)-base.selected.length, filteredF1=total(filtered)-filtered.selected.length;
   assert(filteredF1<=baseF1*.50,"default narrow villa floor view must skip at least half of offscreen route pose updates");
   let seen=0;
   // Swing the camera between near floors and the panorama while all clocks
   // continue, and test first on-screen frame at each camera/phase change.
   for(let i=0;i<220;i++){
    if(i%7===0)viewport(i%2===0?"f1":"coast");
    if(i%11===0){
     const angle=i*.47;
     setCamera([31*Math.cos(angle),12,31*Math.sin(angle)],[8,0,12]);
    }
    if(i===65||i===125||i===175){
     for(const {host} of pair){
      host.userData.setCoastalWeather(i===65?.65:0,0);
      host.userData.setCoastalPhase(i===125?"night":"day");
     }
    }
    const reduce=i>185&&i<200;
    base.tick(.069,reduce);filtered.tick(.069,reduce,camera);
    seen+=testVisible();
   }
   assert(seen>100,"moving camera/phase fixture must exercise real visible actor poses");
   // Unculling on the next painted frame must recover the exact transform and
   // retain every registered actor. The selected effects don't own visibility.
   base.tick(.05,false);filtered.tick(.05,false);
   for(const [i,a] of base.selected.entries())if(visible(a.root))posesMatch(a,filtered.selected[i]);
   console.log(JSON.stringify({baseF1,filteredF1,seen,baseTotal:total(base),filteredTotal:total(filtered)}));
  } finally {base.villa.dispose();filtered.villa.dispose();}
}
// ===== check-coastal-visitor-instances（原 scripts/check-coastal-visitor-instances.mjs，断言逐字保留）=====
async function case_check_coastal_visitor_instances() {
  const name = "malibu_coastal_life_actors";
  const instanced = "coastal_visitors_instanced";
  const villa = buildVilla({ mobile: true, lowCostGlass: true, manualViewAnimation: true });
  const coast = villa.group.getObjectByName(name);
  assert(coast && typeof coast.userData.bindVisitorInstances === "function");
  const tick = bindCoastalLife(villa.group);
  let bindings;
  const data = new T.Matrix4(), model = new T.Matrix4(), tint = new T.Color();
  const frustum = new T.Frustum(), clip = new T.Matrix4();
  function committedCamera(view, turn = 0) {
    const aspect = 390 / 844;
    const wide = view === "coast" ? coastCamera(aspect) : null;
    const pose = wide ?? VIEW_CAMERA__check_coastal_visitor_instances[view];
    const camera = new T.PerspectiveCamera(pose.fov, aspect, CAMERA_CONFIG.near, wide ? 142 : CAMERA_CONFIG.far);
    // Same portrait fit and compass convention as Scene3D.
    const tan = Math.tan(T.MathUtils.degToRad(CAMERA_CONFIG.fov) / 2);
    const { houseW, houseH, margin, widthCrop } = CAMERA_CONFIG.fit;
    const fit = Math.max((houseH / 2 + margin) / tan, (houseW / 2 + margin) / (tan * aspect) * widthCrop);
    const dist = wide?.distance ?? (view === "show" ? fit * 1.10 : view === "daily" ? fit :
      Math.max(CAMERA_CONFIG.floorFocus.minDistance, fit * CAMERA_CONFIG.floorFocus.distanceScale));
    const target = new T.Vector3(pose.target.x, pose.target.y + (view === "show" || view === "daily" ? .25 : 0), pose.target.z);
    const a = T.MathUtils.degToRad(pose.azimuthDeg + turn), e = T.MathUtils.degToRad(pose.elevationDeg);
    camera.position.set(target.x + dist * Math.cos(e) * Math.sin(a),
      target.y + dist * Math.sin(e), target.z - dist * Math.cos(e) * Math.cos(a));
    camera.lookAt(target);
    camera.updateWorldMatrix(true, false);
    return camera;
  }
  function sceneSnapshot(cam) {
    clip.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    frustum.setFromProjectionMatrix(clip, cam.coordinateSystem, cam.reversedDepth);
    const world = { draws: 0, triangles: 0 };
    const coastTotals = { draws: 0, triangles: 0 };
    const meshes = new Map();
    function walk(object, isCoast) {
      if (!object.visible) return;
      isCoast ||= object === coast;
      if (object instanceof T.Mesh && object.layers.test(cam.layers) &&
        (!object.frustumCulled || frustum.intersectsObject(object))) {
        const g = object.geometry, instances = object instanceof T.InstancedMesh ? object.count : 1;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        const drawGroups = Array.isArray(object.material) ? g.groups : [{start: 0, count: g.index?.count ?? g.attributes.position.count, materialIndex: 0}];
        for (const group of drawGroups) {
          const mat = materials[group.materialIndex ?? 0];
          if (!mat?.visible || !instances) continue;
          const pass = mat.transparent && mat.side === T.DoubleSide && !mat.forceSinglePass ? 2 : 1;
          world.draws += pass;
          world.triangles += (group.count / 3) * instances * pass;
          if (!isCoast) continue;
          coastTotals.draws += pass;
          coastTotals.triangles += (group.count / 3) * instances * pass;
          const {metadata,uuid,name,color,userData,...shader}=mat.toJSON();
          const key = `${g.uuid}/${JSON.stringify(shader)}/${group.start}/${group.count}`;
          let values = meshes.get(key);
          if (!values) meshes.set(key, values = []);
          for (let i = 0; i < instances; i++) {
            tint.setRGB(1,1,1);
            if (object instanceof T.InstancedMesh) {
              if(object.instanceColor) object.getColorAt(i,tint);
              object.getMatrixAt(i, data);
              model.multiplyMatrices(object.matrixWorld, data);
            } else model.copy(object.matrixWorld);
            if(mat.color) tint.multiply(mat.color);
            values.push([...model.toArray(),tint.r,tint.g,tint.b]);
          }
        }
      }
      for (const child of object.children) walk(child, isCoast);
    }
    walk(villa.group, false);
    return { world, coastTotals, meshes };
  }
  function compare(a, b, label) {
    assert.deepEqual([...a.meshes.keys()].sort(), [...b.meshes.keys()].sort(), label + " geometry/material shader states");
    assert.equal(a.world.triangles, b.world.triangles, label + " triangles");
    assert.equal(a.coastTotals.triangles, b.coastTotals.triangles, label + " coastal triangles");
    for (const [key, old] of a.meshes) {
      const next = [...b.meshes.get(key)];
      assert.equal(next.length, old.length, label + " visible instances");
      for (const x of old) {
        const where = next.findIndex(y => y.every((v, i) => Math.abs(v - x[i]) <= (i<16?3e-6:2e-7)));
        assert.notEqual(where, -1, label + " instance world transform and linear color");
        next.splice(where, 1);
      }
    }
  }
  const records = [];
  try {
    for (const [label, phase, rain, awake, view, turn] of [
      ["daily/day", "day", 0, 1, "daily", 0],
      ["coast/day", "day", 0, 1, "coast", 0],
      ["coast/rain turned", "day", .8, 1, "coast", 70],
      ["show/night", "night", 0, 1, "show", 0],
      ["coast/night", "night", 0, 1, "coast", 0],
      ["coast/asleep", "night", 0, 0, "coast", 0],
      ["coast/day returned", "day", 0, 1, "coast", 0],
    ]) {
      const cam = committedCamera(view, turn);
      villa.setView(view);
      villa.advanceView(performance.now() + 1000);
      villa.setPhaseMix({ day: [0,1,0,0], night: [0,0,0,1] }[phase], awake);
      coast.userData.setCoastalWeather(rain, 0);
      for (let i = 0; i < 21; i++) tick(.06, false);
      villa.group.updateWorldMatrix(true, true);
      const before = sceneSnapshot(cam);
      bindings = coast.userData.bindVisitorInstances(false);
      bindings.prepare(cam, true);
      const prior = sceneSnapshot(cam);
      bindings.dispose();
      bindings = coast.userData.bindVisitorInstances();
      bindings.prepare(cam, true);
      const after = sceneSnapshot(cam);
      compare(before, prior, label+" exact-material");
      compare(before, after, label+" per-instance tint");
      assert(after.world.draws <= prior.world.draws, label + " tint consolidation avoids extra draws");
      assert(after.world.draws <= before.world.draws, label + " avoids extra draws");
      records.push({ label, scene: [before.world.draws, prior.world.draws, after.world.draws], coastalActors: [before.coastTotals.draws, prior.coastTotals.draws, after.coastTotals.draws] });
      bindings.dispose();
    }
    assert(records.some(x => x.scene[0] - x.scene[1] >= 20), "existing rigid instancing regression");
    assert(records.some(x => x.scene[1] - x.scene[2] >= 8), "tint path saves at least eight further visible draw submissions");
    bindings.dispose();
    assert(!coast.getObjectByName(instanced), "dispose removes instance objects");
    coast.traverse(o => assert(o.layers.mask !== 0, "desktop/source render layers restored"));
    console.log("Exact mesh/material and transformed-instance equivalence; camera-visible main-pass draw estimates:", JSON.stringify(records));
  } finally {
    bindings?.dispose();
    villa.dispose();
  }
}
// ===== check-island-walk-continuity（原 scripts/check-island-walk-continuity.mjs，断言逐字保留）=====
async function case_check_island_walk_continuity() {
  const land=new PaintBatch(),night=new PaintBatch();
  addIslandWalk(land,malibuShore);
  addVillageHomes(land,night,()=>.016,new BreathingLights(night.p));
  const mesh=land.mesh("walk_test",true);
  mesh.updateMatrixWorld(true);
  const height=(x,z)=>new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0)).intersectObject(mesh,false)[0]?.point.y;
  for(let d=0;d<WALK_LENGTH;d+=.075)for(const lane of [-.25,0,.25]){
   const {x,y,z}=sampleIslandWalk(d,lane),h=height(x,z);
   assert(Number.isFinite(h)&&Math.abs(h-y)<.025,"walk stays on pavement at "+d+" lane "+lane);
  }
  for(const [a,b,c,d] of GARDEN_LINKS)for(let i=1;i<20;i++)for(const v of [.12,.5,.88]){
   const u=i/20,pt=a.map((x,k)=>(1-u)*(x+(b[k]-x)*v)+u*(c[k]+(d[k]-c[k])*v));
   assert(Math.abs(height(pt[0],pt[2])-pt[1])<.005,"continuous gate or pool connector");
  }
  for(let i=0;i<ISLAND_WALK.length;i++){
   const a=ISLAND_WALK[i],b=ISLAND_WALK[(i+1)%ISLAND_WALK.length];
   assert(Math.hypot(a[0]-b[0],a[2]-b[2])>.0001);
  }
  mesh.geometry.dispose();mesh.material.dispose();
  console.log("Closed walking loop, continuous garden branches and shared north promenade.");
}
// ===== check-malibu-exterior（原 scripts/check-malibu-exterior.mjs，断言逐字保留）=====
async function case_check_malibu_exterior() {
  const group=buildMalibuNeighborhood();
  group.updateMatrixWorld(true);
  const [land,water,night]=group.children;
  assert.equal(group.children.length,3);
  assert.equal(night.name,"malibu_night_accents");
  assert(night.material.isMeshBasicMaterial&&!night.visible,"night accents are opt-in, unlit, and opaque");
  assert(land.material.isMeshLambertMaterial&&water.material.isMeshBasicMaterial);
  assert(group.children.every(m=>m.geometry.index&&m.material.vertexColors&&!m.material.transparent&&!m.castShadow&&m.userData.skipVillaPicking));
  const triangles=[land,water].reduce((s,m)=>s+m.geometry.index.count/3,0);
  assert(triangles<32300,"existing coastal scenery keeps its own geometry budget");

  const down=(x,z,mesh=group.children)=>new T.Raycaster(new T.Vector3(x,19,z),new T.Vector3(0,-1,0)).intersectObjects(mesh,false);
  const h=(x,z,mesh=[land,water])=>down(x,z,mesh)[0]?.point.y;
  const near=(a,b,tol=.0006)=>Math.abs(a-b)<tol;
  for (const x of [.10,.55,1.00])for(const z of [7.155,7.75,9.1,10.6,11.40])
    assert(near(h(x,z),.049,.003),"front gate meets a continuous stone path");
  for(const z of [7.58,7.9,8.4,9.4])for(const x of [10.06,10.43,11.09]){
    const y=.080+(.049-.080)*(z-7.52)/(10.13-7.52);
    assert(near(h(x,z),y,.004),"pool spur blends into avenue");
  }
  for(const pt of [[-5.85,-4.1],[5.08,2.46],[-4.5,3.65],[.55,6.88]])assert(near(h(...pt,[land]),.016),"exterior floor does not intrude above original courtyard");
  assert(MALIBU_POOL.x-MALIBU_POOL.rx*1.075>LAYOUT.fence.x1+1.5,"water and rim leave clearance to the original east fence");
  for(const [x,z] of [[10.45,4.10],[9.25,4.27],[10.28,5.1],[11.51,4.67]]){
    assert(near(h(x,z,[water]),MALIBU_POOL.water,.003),"continuous Tiffany-blue pool surface");
    assert(near(h(x,z,[land]),MALIBU_POOL.deck),"no terrace or props intersect sampled water columns");
  }
  assert(h(13.49,1.80,[land])>1,"supported curved slide is present beside the pool");
  assert(h(11.45,3.50,[land])>.30,"flamingo head and curved neck extend above the float");
  assert(near(h(-5.81,14.51,[land]),.2855),"sea-view bench seat plane");
  assert(near(h(-5.81,13.84,[land]),.050),"bench recess keeps a clear approach");
  assert(near(h(13.97,9.63,[land]),.658,.11),"seated patio table is present");
  assert(near(h(13.97,8.9,[land]),.3505)&&near(h(13.97,10.36,[land]),.3505),"both poolside bistro seats remain outside walking path");
  assert(h(8.75,6.96,[land])>1,"shade parasol stands above striped lounge area");
  for(const [x,z] of [[7.35,-7.15],[10.15,-7.35],[11.15,-11.15]])
    assert(h(x,z,[land])>2,"camera-side palms were nudged outward, lowered, and still rise above their grounded trunks");
  for(const [x,z,ymin,ymax] of [
    [67,2,3.7,4.7],[48,-15,.08,.50],[-45,-26,1.80,2.55],[34,-55,1.85,2.70],
  ]){
    const hill=h(x,z,[land]);
    assert(hill>ymin&&hill<ymax,"opposite coast is a low, receding backdrop rather than a tall mountain wall");
  }

  for(let i=0;i<48;i++){
    const a=i/48*Math.PI*2, c=Math.cos(a),s=Math.sin(a),r=malibuShore(a);
    for(const out of [-.6,-.2,0,1.6,5,16,36]) {
      const elevations=down((r+out)*c,(r+out)*s,[water]).map(k=>k.point.y);
      assert(elevations.some(y=>near(y,-.141)),`ocean is continuous at direction ${i} offset ${out}`);
    }
    for(const out of [-2.7,-1.18]){
      const y=h((r+out)*c,(r+out)*s,[land]);
      assert(Number.isFinite(y),"land and sandy edge cover the full azimuth");
    }
  }
  for(const [az,e,d] of [[200,10,28],[180,12,25],[225,12,15],[135,14,17],[90,10,25]]){
    const a=T.MathUtils.degToRad(az), b=T.MathUtils.degToRad(e);
    const eye=new T.Vector3(d*Math.cos(b)*Math.sin(a),3.5+d*Math.sin(b),.6-d*Math.cos(b)*Math.cos(a));
    for(const pt of [[.55,1.2,2.93],[-3.10,1.0,1.03],[2.73,2.85,2.5],[0,5.0,2.05]]){
      const toward=new T.Vector3(...pt).sub(eye);
      const ray=new T.Raycaster(eye,toward.clone().normalize(),.1,toward.length()-.04);
      assert.equal(ray.intersectObject(land,false).length,0,`coastal tall objects do not obscure villa from ${az} at ${pt}`);
    }
  }

  const coast=buildVilla({manualViewAnimation:true});
  const cb=coast.stats();
  assert.equal(coast.groups.exterior_neighborhood.userData.style,"malibu","coastal neighborhood is the default");
  assert(!coast.group.getObjectByName("neighborhood_static_batch"),"old terrain is not mounted");
  assert(cb.triangles<=300000 && cb.drawCalls<=150);
  assert.equal(h(MALIBU_POOL.x,MALIBU_POOL.z,[night]),undefined,"no static overlay occludes the animated pool at night");
  coast.dispose();
  for(const m of group.children){m.geometry.dispose();m.material.dispose();}
  console.log("Malibu coast OK:",triangles,"day exterior tris, two daytime opaque batches + optional night;",cb.triangles,"scene tris and",cb.drawCalls,"calls; gate, shoreline, pool and structure checked.");
}
// ===== check-malibu-foodtruck（原 scripts/check-malibu-foodtruck.mjs，断言逐字保留）=====
async function case_check_malibu_foodtruck() {
  const {x,z,wheelBase}=SHOP_PLAZA.truck;
  assert.deepEqual([x,z,wheelBase],[-1.54,13.45,1.62],"original parking bay");
  const day=new PaintBatch(),night=new PaintBatch();
  addVillageShops(day,night);
  const body=day.mesh("shops",true),lamps=night.mesh("accents",false);
  const surface=(m,u,v)=>new T.Raycaster(new T.Vector3(x+u,3,z+v),new T.Vector3(0,-1,0))
    .intersectObject(m,false)[0]?.point.y;
  const windowZ=(m,u,h)=>new T.Raycaster(new T.Vector3(x+u,h,z-1),new T.Vector3(0,0,1),0,1)
    .intersectObject(m,false)[0]?.point.z-z;
  assert(surface(body,-.32,0)>1.93&&surface(body,-.32,0)<1.97,"roof badge");
  for(let i=0;i<13;i++)assert(surface(body,-.32+(i-6)*.111,-.743)>1.32,"seamless canopy");
  assert(surface(body,-.32,-.87)===undefined,"no canopy overshoot");
  for(const side of [-1,1])for(const axle of [-1,1]){
    const u=-.02+axle*wheelBase/2;
    const wheel=new T.Raycaster(new T.Vector3(x+u,.249,z+side),new T.Vector3(0,0,-side))
      .intersectObject(body,false)[0];
    assert(Math.abs(wheel.point.z-z)>.55,"outward-facing wheel trim");
  }
  assert(windowZ(body,-.752,.951)<-.675,"cupcake sits in front of window");
  assert(windowZ(lamps,-.23,1.121)<-.504,"lit counter");
  assert(windowZ(lamps,-.32,1.737)<-.058,"heart sign");
  console.log("Food truck: original bay, canopy, four wheels, display and night sign OK");
}
// ===== check-malibu-night-view（原 scripts/check-malibu-night-view.mjs，断言逐字保留）=====
async function case_check_malibu_night_view() {
  globalThis.requestAnimationFrame=()=>0;
  globalThis.cancelAnimationFrame=()=>{};
  const villa=buildVilla({manualViewAnimation:true});
  villa.group.updateMatrixWorld(true);
  const [land,water,night]=villa.groups.exterior_neighborhood.children;
  const heights=land.geometry.getAttribute("position"), mask=land.geometry.getAttribute("bayRidge");
  assert.equal(heights.count,mask.count);
  let tinted=0,foyer=0;
  for(let i=0;i<mask.count;i++){
    const x=heights.getX(i),z=heights.getZ(i),t=mask.getX(i);
    if(t>0)tinted++;
    if(Math.hypot(x,z)<22){assert.equal(t,0,"main villa and near coast do not receive distant tint");foyer++;}
  }
  assert(tinted>400&&foyer>1000,"shade applies selectively to distant ridges");
  const shader={uniforms:{},vertexShader:"#include <common>\n#include <begin_vertex>",fragmentShader:"#include <common>\n#include <opaque_fragment>"};
  land.material.onBeforeCompile(shader);
  assert(/vBayGround/.test(shader.vertexShader)&&/outgoingLight = mix/.test(shader.fragmentShader));
  const haze=shader.uniforms.bayHazeStrength;
  villa.setPhase("day");
  assert.equal(haze.value,0);assert(!night.visible);
  villa.setPhase("night");
  assert(haze.value>.5&&night.visible);
  const ray=(x,z,mesh)=>new T.Raycaster(new T.Vector3(x,18,z),new T.Vector3(0,-1,0)).intersectObject(mesh,false)[0]?.point.y;
  let lit=0;
  for(const [x,z] of MALIBU_FAR_LIGHTS){
    const terrain=ray(x,z,land),lamp=ray(x,z,night);
    if(lamp!==undefined){assert(lamp>terrain+.07&&lamp<terrain+.26,"far dots are embedded beside land, not suspended");lit++;}
  }
  assert(lit>=8,"several distant shore groups are lit");
  assert.equal(water.material.color.r,.115,"ocean keeps its separately controlled existing night shade");
  villa.setPhase("day");assert.equal(haze.value,0);assert(!night.visible);
  for(const [az,el,d] of [[0,2,18],[10.5,3,22],[18,9,24],[350,1,20],[180,3,22],[190,3,22],[205,8,23],[220,6,21],[230,18,18],[270,5,20],[90,5,20]]){
    const a=az*Math.PI/180,b=el*Math.PI/180;
    const eye=new T.Vector3(d*Math.cos(b)*Math.sin(a),3.6+d*Math.sin(b),-d*Math.cos(b)*Math.cos(a));
    for(const y of [1.02,1.30,1.79,2.21,3.60,4.20,5.85,6.32])for(const x of [-2.35,-1.52,-.78,0,.78,1.52,2.35]){
      const aim=new T.Vector3(x,y,y>5?-.15:-.70),dir=aim.sub(eye);
      assert(!new T.Raycaster(eye,dir.clone().normalize(),.05,dir.length()-.02).intersectObject(land,false).length,
       `exterior vegetation doesn't hide any floor from ${az}, elevation ${el}`);
    }
  }
  assert(villa.stats().triangles<=300000&&villa.stats().drawCalls<=150,"unchanged render-pass budget");
  console.log("Bay night and cutaway sightlines OK: selectively lifted ridges, grounded shore lights and unobstructed low views",villa.stats());
  villa.dispose();
}
// ===== check-malibu-night-water（原 scripts/check-malibu-night-water.mjs，断言逐字保留）=====
async function case_check_malibu_night_water() {
  globalThis.requestAnimationFrame=()=>0;
  globalThis.cancelAnimationFrame=()=>{};
  const villa=buildVilla({manualViewAnimation:true});
  const [,sea,night]=villa.groups.exterior_neighborhood.children;
  const shader={uniforms:{},vertexShader:"#include <common>\n#include <begin_vertex>",fragmentShader:"#include <common>\n#include <opaque_fragment>"};
  sea.material.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/smoothstep\(-0\.137, -0\.120, position.y\)/);
  assert.match(shader.fragmentShader,/vMalibuSea\*malibuNightWater/);
  // Clean sea (Jade 2026-12-20): no wave-like texture in the shader, and the
  // baked foam/glint geometry and shore reflections are gone for good.
  for(const banned of ["continuousRipple","foam","swell","baySolar"])
    assert(!shader.fragmentShader.includes(banned),`sea shader must not contain ${banned}`);
  // Moonlight is one silver band (Jade 2026-12-20), widened and
  // strengthened 2026-12-21 so it visibly spreads: the broad
  // pow(align,5.) lobe washed the near sea grey-white and must not return.
  assert.match(shader.fragmentShader,/pow\(align,60\.\)\*\.55\+pow\(align,16\.\)\*\.16/);
  assert(!shader.fragmentShader.includes("pow(align,5.)"),"broad moonlight lobe must not return");
  // Romantic dusk sea (Jade 2026-12-21): brightness kept, hues softened
  // to low-saturation grey-blue/misty violet under the purple-pink sky,
  // fresnel horizon reflection and horizontally elongated cream/gold-
  // pink glints inside the moon band.
  assert.match(shader.fragmentShader,/vec3\(0\.020,0\.055,0\.125\)/);
  assert.match(shader.fragmentShader,/vec3\(0\.050,0\.195,0\.300\)/);
  assert.match(shader.fragmentShader,/sheen\*vec3\(\.40,\.32,\.19\)\+glint\*\.48\*vec3\(1\.,\.76,\.64\)/);
  assert.match(shader.fragmentShader,/pow\(align,200\.\)/);
  assert.match(shader.fragmentShader,/float fres=pow\(1\.-max\(dot\(-ray/);
  for(const [phase,strength,scale] of [["day",0,1],["dusk",.18,.64],["night",1,null]]){
    villa.setPhase(phase);
    assert.equal(shader.uniforms.malibuNightWater.value,strength);
    if(scale!==null)assert.equal(sea.material.color.r,scale,"do not change the raised pool's phase scale");
    else assert.equal(sea.material.color.getHex(),0x547599,"night pool scale tint retained");
    assert.equal(night.visible,phase!=="day");
  }
  villa.dispose();
  console.log("Clean night sea in the existing opaque draw; no wave texture, pool scale unchanged.");
}
// ===== check-malibu-party（原 scripts/check-malibu-party.mjs，断言逐字保留）=====
async function case_check_malibu_party() {
  const box=o=>new T.Box3().setFromObject(o,true);
  const near=(a,b,t=.0008)=>Math.abs(a-b)<t;
  const mats=createMaterials(2,true);
  const floor=buildFurniture(mats,{fullCollection:true}).groups.furn_2f;
  floor.updateMatrixWorld(true);
  const find=name=>{const o=floor.getObjectByName(name);assert(o,name);return o;};
  const cart=box(find("malibu_gold_pastry_trolley"));
  assert(near(cart.min.y,FLOOR_Y.f2),"party cart wheels meet the terrace");
  assert(cart.max.x< -3.01 && cart.min.z>.50 && cart.max.z<.72,"cart uses the outer wall corner");
  for(const name of ["near_house_wicker_chair","near_house_terrace_side_table","collection_table_terrace","viewing_terrace_tea"]){
    assert(!cart.intersectsBox(box(find(name))),"existing terrace station remains clear: "+name);
  }
  const heart=find("malibu_terrace_heart_fixture");
  const at=heart.getWorldPosition(new T.Vector3());
  const {angle,cx,cz,railRadius}=MALIBU_TERRACE_PARTY.heart;
  const normal=new T.Vector3(Math.cos(angle),0,Math.sin(angle));
  assert(near(at.x,cx+railRadius*normal.x)&&near(at.z,cz+railRadius*normal.z),"heart uses actual rail curve");
  const slab=buildShell(mats).slab_2f;
  slab.updateMatrixWorld(true);
  const railRay=new T.Raycaster(at.clone().addScaledVector(normal,.19),normal.clone().negate(),0,.39);
  assert(railRay.intersectObject(slab,true).some(h=>Math.abs(h.distance-.19)<.04),"heart anchors on the rendered railing");
  let sourceLight=false;
  find("malibu_terrace_party").traverse(o=>{sourceLight ||= !!o.isLight;});
  assert(!sourceLight);
  const batch=new PaintBatch();addMalibuCabriolet(batch);
  const model=batch.mesh("test_car",true);
  const ray=(x,z)=>new T.Raycaster(new T.Vector3(x,7,z),new T.Vector3(0,-1,0)).intersectObject(model,false);
  for(const px of [-.25,.15,1.31])for(const pz of [7.19,8.27,9.4,10.7])assert(!ray(px,pz).length,"gate lane clear");
  for(const px of [2.53,3.1,3.63,4.47,4.77])assert(!ray(px,10.151).length,"seaside road clear");
  for(const dz of [-.133,.133])assert(near(ray(car.x+.073,car.z+dz)[0]?.point.y,car.grade+.305,.009),"open seats, no roof");
  model.geometry.dispose();model.material.dispose();
  const villa=buildVilla({manualViewAnimation:true});
  assert.equal(villa.groups.exterior_neighborhood.userData.style,"malibu");
  const stats=villa.stats();
  assert(stats.triangles<=300000&&stats.drawCalls<=150,"party additions stay in approved static budget");
  console.log("Malibu party details OK: true rail mounting, supported trolley, planted road car, clear routes and no additional draw batch.",stats);
  villa.dispose();
}
// ===== check-malibu-peninsula（原 scripts/check-malibu-peninsula.mjs，断言逐字保留）=====
async function case_check_malibu_peninsula() {
  const villa=buildVilla({manualViewAnimation:true});
  villa.group.updateMatrixWorld(true);
  const [ground,water]=villa.groups.exterior_neighborhood.children;
  const y=(x,z,mesh=ground)=>new T.Raycaster(new T.Vector3(x,18,z),new T.Vector3(0,-1,0))
    .intersectObject(mesh,false)[0]?.point.y;
  const survey=[[-12.50,.12],[-13.45,.45],[-14.10,.83],[-15.9,1.51],[-18.2,2.12],
    [-20.6,2.47],[-22.0,1.32],[-23.25,.87]];
  let last;
  for(let i=1;i<survey.length;i++){
    const [a,xa]=survey[i-1], [b,xb]=survey[i];
    for(let j=0;j<20;j++){
      const z=T.MathUtils.lerp(a,b,j/20),x=T.MathUtils.lerp(xa,xb,j/20);
      const h=y(x,z);
      assert(h>=.014&&h<.85,`route stays above water, outside of hills at ${z}: ${h}`);
      if(last!==undefined)assert(Math.abs(h-last)<.10,"continuous climb, not steps or gaps");
      for(const offset of [-.25,.25])assert(Math.abs(y(x+offset,z)-h)<.015,"a flat, full walking strip");
      last=h;
    }
  }
  // No raised paved ribbon on the previous road axis; the centre and
  // the verges now live on one continuous green surface.
  for(const [z,x] of survey.slice(4,6)){
    const hits=new T.Raycaster(new T.Vector3(x,18,z),new T.Vector3(0,-1,0))
      .intersectObject(ground,false);
    const tint=ground.geometry.getAttribute("color");
    const {a,b,c}=hits[0].face;
    for(const i of [a,b,c])assert(tint.getY(i)>tint.getX(i),"old sand road replaced by grassy ground");
  }
  // The beach tapers down under the deck. Both side edges still cross tide.
  // Survey only sand, not the flower lanterns and low shrubs above it.
  const transition=new PaintBatch();
  addMalibuPeninsula(transition,malibuShore);
  let overlap=0;
  for(let i=0;i<transition.p.length;i+=3){
    const [x,y,z]=transition.p.slice(i,i+3);
    if(Math.hypot(x,z)/malibuShore(Math.atan2(z,x))<.85){
      assert(y<=.016,"old peninsula surface does not protrude through inland grass");
      overlap++;
    }
  }
  assert(overlap>0,"transition includes original overlap");
  const batch=new PaintBatch();
  addMalibuPeninsula(batch);
  const shore=batch.mesh("shore",true);
  for(const [z,l,r] of [[-20.6,-3.10,9.04],[-22.85,-3.02,6.80]]){
    for(const [edge,dir] of [[l,1],[r,-1]]){
      const ys=Array.from({length:42},(_,j)=>y(edge+dir*(j*.04-.17),z,shore)).filter(Number.isFinite);
      assert(ys.some(q=>q<-.141)&&ys.some(q=>q>0),"wet profile runs from submerged to dry");
      for(let j=1;j<ys.length;j++)assert(Math.abs(ys[j]-ys[j-1])<.048,"no shoreline cliff");
    }
  }
  shore.geometry.dispose();shore.material.dispose();
  for(const p of [[-9,-21],[14,-26],[-10.4,-26],[13,-33]]){
    assert(y(...p)===undefined || y(...p)<-.12, "shore remains open on both sides of the neck");
    assert(Math.abs(y(...p,water)+.141)<.012,"open seawater on both sides");
  }
  for(const [x,z] of [[1,-23.47],[2.87,-22.88]]){
    const hit=new T.Raycaster(new T.Vector3(x,4,z),new T.Vector3(0,-1,0)).intersectObject(ground,false)[0];
    const color=ground.geometry.getAttribute("color");
    assert(color.getX(hit.face.a)>color.getY(hit.face.a),"the end of the headland is pale sand");
  }
  assert(villa.stats().triangles<=300000&&villa.stats().drawCalls<=150,"no new draw pass; original cap honored");
  villa.dispose();
  console.log("Malibu is a connected peninsula: continuous grade from the coastal walk to the rose deck approach, both sides open to sea.");
}
// ===== check-malibu-rose-walk（原 scripts/check-malibu-rose-walk.mjs，断言逐字保留）=====
async function case_check_malibu_rose_walk() {
  const land=new PaintBatch(),night=new PaintBatch();
  addRoseWalk(land,night,(x,z)=>coastalGroundHeight(x,z,malibuShore));
  // The only remaining night accents belong to the lookout itself.
  for(let i=2;i<night.p.length;i+=3)assert(night.p[i]<-23.9,"no lanterns on the approach");
  assert(land.p.length/9<=1150 && (land.p.length+night.p.length)/9<=1360);
  const walk=land.mesh("promenade",true);
  const down=new T.Vector3(0,-1,0);
  const height=(x,z,start=1.4)=>new T.Raycaster(new T.Vector3(x,start,z),down).intersectObject(walk,false)[0]?.point.y;
  const spine=[[.408,-12.5],[.75,-14.12],[1.21,-16.06],[.51,-18.12],[-.19,-20.22],
    [.035,-21.26],[-.127,-22.2],[-.79,-23.11],[-.94,-23.7],[-1.30,-24.17],[-1.30,-25.60]];
  for(const lateral of [-.35,0,.35]){
    let previous;
    for(let i=1;i<spine.length;i++){
      const [x,z]=spine[i-1],[u,v]=spine[i];
      for(let j=0;j<24;j++){
        const y=height(x+(u-x)*j/24+lateral,z+(v-z)*j/24);
        assert(y>.02&&y<.12,"walk stays clear beneath arch");
        if(previous!==undefined)assert(Math.abs(y-previous)<.01,"no steps or gaps");
        previous=y;
      }
    }
  }
  const {x,z,y}=ROSE_POINT;
  assert(height(x,z+1.295,3)>2,"rose arch over entrance");
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12;
    assert(Math.abs(height(x+1.30*Math.cos(a),z+1.30*Math.sin(a))-y)<.001,"open deck");
  }
  walk.geometry.dispose();
  walk.material.dispose();
  console.log("Continuous walk, open deck and arch; triangles day/night accents:",land.p.length/9,night.p.length/9);
}
// ===== check-malibu-scenery（原 scripts/check-malibu-scenery.mjs，断言逐字保留）=====
async function case_check_malibu_scenery() {
  globalThis.requestAnimationFrame=()=>0;
  globalThis.cancelAnimationFrame=()=>{};
  const villa=buildVilla({manualViewAnimation:true});
  villa.setView("coast");
  villa.advanceView(performance.now()+450);
  villa.group.updateMatrixWorld(true);
  assert.equal(FLOOR_VIEW_LABELS.coast,"海滨全景");
  assert(villa.groups.roof_main.visible,"coastal camera preserves full house shell");
  const [ground,sea,night]=villa.groups.exterior_neighborhood.children;
  const ray=(x,z,m)=>new T.Raycaster(new T.Vector3(x,20,z),new T.Vector3(0,-1,0)).intersectObject(m,false);
  const h=(x,z,m=ground)=>ray(x,z,m)[0]?.point.y;
  const c=Math.cos(pier.angle),s=Math.sin(pier.angle),r=malibuShore(pier.angle)-pier.landBack;
  const at=(u,v,y=0)=>[(u+r)*c-v*s,y,(u+r)*s+v*c];
  for(const u of [1.7,2.75,4.56])for(const v of [-.31,0,.31]){
    const [x,,z]=at(u,v);
    assert(h(x,z)>.05,"front-facing west pier has a walkable board surface");
  }
  assert(Math.abs(h(...pier.walkStart)-.05)<.012,"west path starts flush at existing overlook");
  for(const [x,z] of pier.sails){
    assert(ray(x,z,sea).some(k=>Math.abs(k.point.y+.141)<.002),"far sails float on existing sea");
  }
  for(const [x,z] of [[-9.65,2.54],[12.67,-4.20]])
    assert(h(x,z)<.70,"near island no longer contains cottages");
  // Former hamlet coordinates expose only continuous terrain. Check around
  // each former center too: no walls or roofs left over between the probes.
  for(const [x,z] of [[60.4,-40.1],[64.4,-38.9],[62.7,-47.6],[31,-47.2],[37.2,-49.6],[33.3,-53.7],[53.7,-22.9],[48.5,-21.6],[53.4,-10.2],[55.7,-4.0]]){
   for(const [dx,dz] of [[0,0],[.27,0],[-.24,.16],[.21,-.19]]){
    const hits=ray(x+dx,z+dz,ground);
    assert(hits.length&&hits[0].point.y-hits.at(-1).point.y<.40,"only the far slope remains at former cottage sites");
   }
  }
  const wheel=ground.getObjectByName("bay_observation_wheel");
  assert(wheel?.isMesh,"the existing wheel remains in its batched land group");
  const atPlaza=(u,v)=>{const [x,,z]=bayPlazaPoint(u,0,v);return h(x,z);};
  const close=(a,b,t=.012)=>Math.abs(a-b)<t;
  assert(close(wheel.position.y,plaza.y+3.14),"wheel feet rest on the new plaza");
  for(const u of [-1.12,1.12])for(const v of [-.31,.31])
    assert(close(atPlaza(u,v),plaza.y),"each support actually meets the ivory paving");
  assert(atPlaza(0,plaza.archDistance)>plaza.y+1.7,"a freestanding arch marks the boarding path");
  assert(close(atPlaza(1.17,plaza.archDistance),plaza.y),"the boarding arch is not a roof");
  for(const [i,v] of [.57,.97,1.37,1.77].entries())
    assert(close(atPlaza(0,v),plaza.y+.545-i*.13625),"four low, walkable boarding treads");
  assert(atPlaza(5.2,0)>-.137&&atPlaza(6.77,0)===undefined,
    "the cream plaza has a graded sand skirt and open water beyond it");
  for(const [x,z] of [[-35,-26],[-44.5,-7.1],[-37.8,-24.65]])
    assert(!h(x,z), "no old dirt mounds or triangular vegetation remain around the wheel");
  for(const v of [4.224,4.85,5.55,6.32,7.24])
    for(const u of [-.37,0,.37])
      assert(close(atPlaza(u,v),plaza.y+.013,.035),"the villa-facing dock spans sand and water");
  const [wx,,wz]=bayPlazaPoint(0,0,plaza.dockEnd+.35);
  assert(ray(wx,wz,sea).some(k=>Math.abs(k.point.y+.141)<.005),"open approach from the ocean to the pier");
  const [lx,,lz]=bayPlazaPoint(-.69,0,7.08);
  assert(h(lx,lz,night)>plaza.y+.35,"seaward dock lamp has emissive geometry");
  assert.equal(ground.geometry.attributes.bayWheelWash.count,ground.geometry.attributes.position.count,
    "night wash is a per-vertex palette, not another light or batch");
  const beaconTop=h(beacon.x,beacon.z);
  assert(beaconTop>3.6&&beaconTop<15,"the striped beacon stands on a real distal slope");
  for(const aspect of [1.42,.523]){
    const p=coastCamera(aspect),a=p.azimuthDeg*Math.PI/180,e=p.elevationDeg*Math.PI/180;
    const t=new T.Vector3(p.target.x,p.target.y,p.target.z);
    const cam=new T.PerspectiveCamera(p.fov,aspect,.5,100);
    cam.position.copy(t).add(new T.Vector3(p.distance*Math.cos(e)*Math.sin(a),p.distance*Math.sin(e),
       -p.distance*Math.cos(e)*Math.cos(a)));
    cam.lookAt(t);cam.updateMatrixWorld();
    for(const pt of [at(3.0,0,.14),[0,7.98,0],[10.45,.1,4.1]]){
      const v=new T.Vector3(...pt).project(cam);
      assert(Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))<1,"new vista frames harbor, villa, pool");
    }
  }
  assert(!night.visible,"decorative lights do not render during clear day");
  villa.setPhase("night");
  assert(night.visible,"landmark and harbor glow share the single nighttime batch");
  assert(villa.stats().triangles<=300000&&villa.stats().drawCalls<=150,"keeps the accepted static cap");
  console.log("Malibu scenery OK: western pier and sails, open distant hills and ivory wheel island, stairs and dock, grounded beacon and an independent coastal camera.");
  villa.dispose();
}
// ===== check-malibu-village（原 scripts/check-malibu-village.mjs，断言逐字保留）=====
async function case_check_malibu_village() {
  globalThis.requestAnimationFrame=()=>0;
  globalThis.cancelAnimationFrame=()=>{};
  const villa=buildVilla({manualViewAnimation:true});
  villa.group.updateMatrixWorld(true);
  const [land,sea,night]=villa.groups.exterior_neighborhood.children;
  const hit=(x,z,meshes=[land])=>new T.Raycaster(new T.Vector3(x,22,z),new T.Vector3(0,-1,0))
    .intersectObjects(meshes,false);
  const h=(x,z,meshes)=>hit(x,z,meshes)[0]?.point.y;
  const near=(a,b,t=.007)=>Math.abs(a-b)<t;
  const r=malibuShore(M.angle)-M.landBack,c=Math.cos(M.angle),s=Math.sin(M.angle);
  const p=(u,v)=>[(r+u)*c-v*s,(r+u)*s+v*c];
  for(const u of [.18,.55,1.25,2.51,3.77,4.99,5.84,6.53,7.01])for(const v of [-.5,0,.5]){
    assert(near(h(...p(u,v)),.08+.11*Math.min(1,u/1.18)),"pier deck remains clear and reaches its landing");
  }
  for(const [x,z] of [[14.88,11.123],[16.89,11.20],[18.3,11.35],p(-.65,0)])
    assert(near(h(x,z),.056),"promenade joins pier");
  assert(h(...p(5.35,2.39))>.70 && h(...p(5.35,2.39))<.85,"moored yacht sits alongside the deck");
  assert(near(h(...p(4.64,2.41)),1.322),"striped canopy shades the aft lounge");
  assert(near(h(...p(6.34,2.55)),.399),"foredeck sun pads stay below the bridge");
  assert(near(h(...p(5.35,1.76)),.28,.014),"pier-side boarding gap remains free of rails");
  assert(near(h(...p(6.92,2.39),[sea]),-.141),"yacht has water under its bow");
  for(const k of ["ice","surf","truck"]){
    const {x,z}=SHOP_PLAZA[k];
    assert(h(x,z)>.6 && h(x,z)<2.6,"retail features stay human scale");
  }
  for(const [x,z] of [[-4.45,13.5],[-4.41,15.40],[.55,9.5],[8.4,10.7]]){
    const pathY=h(x,z);
    assert(pathY>.03&&pathY<.066,"original walking paths stay clear past shops");
  }
  for(const [x,z] of [[-6.15,-12.40],[4.35,-12.58],[-1.82,-14.04]]){
    assert(h(x,z)<.86,"no pavilion or opaque shed obscures the bay");
  }
  // Raycast from standing height so palm fronds high above do not count as obstructions.
  const walkHeight=(x,z)=>new T.Raycaster(new T.Vector3(x,2,z),new T.Vector3(0,-1,0))
    .intersectObject(land,false)[0]?.point.y;
  for(let i=0;i<BOARDWALK.length;i++){
    const [x,z]=BOARDWALK[i],a=BOARDWALK[Math.max(0,i-1)],b=BOARDWALK[Math.min(i+1,BOARDWALK.length-1)];
    const dx=b[0]-a[0],dz=b[1]-a[1],n=Math.hypot(dx,dz);
    const at=(d)=>[x+dz*d/n,z-dx*d/n];
    assert(near(walkHeight(...at(.468)),.562,.005),"low white rail post is seated");
    assert(near(walkHeight(...at(.361)),.078,.005),"no ground-light fixture on the seaward paving");
    if(i<BOARDWALK.length-1)for(const w of [-.27,0,.22]){
      const [px,pz]=at(w);
      assert(near(walkHeight(px+.35*(b[0]-x),pz+.35*(b[1]-z)),.078),"boardwalk has a clear continuous deck");
    }
  }
  const pos=night.geometry.getAttribute("position");
  for(const [x,z] of [[-7.95,-12.41],[-4.54,-14.14],[6.37,-13.47]]){
    let bulbs=0;
    for(let i=0;i<pos.count;i++){
      if(Math.hypot(pos.getX(i)-x,pos.getZ(i)-z)<.56 && pos.getY(i)>.3)bulbs++;
    }
    assert(bulbs>=15*5,"each rear palm has an amber spiral");
    assert(h(x,z)>1,"palms reach above the shrubs");
  }
  assert(near(h(7.15,-8.95),.039,.012)&&near(h(10.87,-.30),.039,.012),"coastal boardwalk joins the pool side");
  villa.setPhase("night");
  assert(night.visible && h(...p(1.05,-.77),[night])>.47,"light accents reach the pier at night");
  villa.setPhase("day");assert(!night.visible,"accent batch not rendered by day");
  assert(villa.stats().triangles<=300000&&villa.stats().drawCalls<=150,"no extra draw batch and static cap respected");
  console.log("Village OK: pier/promenade/boat on water, lighthouse, shops, open timber walk and lit palms, clear old routes, phase toggle",villa.stats());
  villa.dispose();
}

const CASES = [
  ["check-bay-lounge", case_check_bay_lounge],
  ["check-bay-wheel", case_check_bay_wheel],
  ["check-coastal-grounding", case_check_coastal_grounding],
  ["check-coastal-lane", case_check_coastal_lane],
  ["check-coastal-update-budget", case_check_coastal_update_budget],
  ["check-coastal-visitor-instances", case_check_coastal_visitor_instances],
  ["check-island-walk-continuity", case_check_island_walk_continuity],
  ["check-malibu-exterior", case_check_malibu_exterior],
  ["check-malibu-foodtruck", case_check_malibu_foodtruck],
  ["check-malibu-night-view", case_check_malibu_night_view],
  ["check-malibu-night-water", case_check_malibu_night_water],
  ["check-malibu-party", case_check_malibu_party],
  ["check-malibu-peninsula", case_check_malibu_peninsula],
  ["check-malibu-rose-walk", case_check_malibu_rose_walk],
  ["check-malibu-scenery", case_check_malibu_scenery],
  ["check-malibu-village", case_check_malibu_village],
];
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
let pass = 0; const failed = [];
for (const [name, fn] of CASES) {
  if (only && name !== only) continue;
  try { await fn(); pass++; console.log("pass", name); }
  catch (e) { failed.push(name); console.log("FAIL", name, "-", String(e?.message ?? e).split("\n")[0]); }
}
console.log(`suite-coast: ${pass} pass, ${failed.length} fail${failed.length ? " (" + failed.join(", ") + ")" : ""}`);
if (failed.length) process.exit(1);
