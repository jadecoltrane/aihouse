// suite-garden-exterior：2026-12-21 scripts 数据驱动合并——22 个场景小检查
// 收为一个 suite，逐 case 断言逐字保留、逐 case 报告 pass/fail。
// 基线（合并前逐个跑）：6 pass / 16 fail，
// fail 为场景演进后过期的施工验收断言，记录待定期审计，不在本合并里改断言。
// 用法：bun scripts/suite-garden-exterior.mjs [--only <case名>]
import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildCourtyard} from "../client/src/house/courtyard.ts";
import {buildCourtyardDecor} from "../client/src/house/courtyardDecor.ts";
import {buildFurniture} from "../client/src/house/furniture.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {LAYOUT} from "../client/src/house/villaConfig.ts";
import * as THREE from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {buildShell} from "../client/src/house/shell.ts";
import {WINDOWS,FLOOR_Y} from "../client/src/house/villaConfig.ts";
import {bindRoomBounce,NIGHT_STONE_FINISH} from "../client/src/house/roomBounce.ts";
import {facadePaint} from "../client/src/house/materials.ts";
import {FOUNDATION_RUNS} from "../client/src/house/facadeFlowers.ts";
import { buildRoof } from "../client/src/house/roof.ts";
import {bindGardenWaterfall} from "../client/src/house/gardenWaterfall.ts";
import {LIVING_JOURNAL_POINT,LIVING_SALON,seatsOf,seatRotation} from "../client/src/house/furnitureConfig.ts";
import {DRESSING_SALON,FIRST_FLOOR_PLAN,ROUND_DINING,LIVING_SECTIONAL,SEATED_PULL} from "../client/src/house/firstFloorLayout.ts";
import {buildElevator} from "../client/src/house/elevator.ts";
import {porchAccents,verandaAccents,terraceAccents} from "../client/src/house/nearHouse.ts";
import { buildMalibuNeighborhood } from "../client/src/house/malibu.ts";
import {MALIBU_POOL} from "../client/src/house/malibu.ts";
import {bindPoolCaustics} from "../client/src/house/poolCaustics.ts";
import {FOUNTAIN_WATER_PHASE} from "../client/src/house/villaConfig.ts";
import {applyPhaseToMaterials} from "../client/src/house/materials.ts";
import {DOOR_H} from "../client/src/house/villaConfig.ts";
import {MANOR_STEPS} from "../client/src/house/porchSteps.ts";
import {westLowRoofY} from "../client/src/house/villaConfig.ts";
import {bindTerraceGlow} from "../client/src/house/terraceGlow.ts";

// ===== check-botanical（原 scripts/check-botanical.mjs，断言逐字保留）=====
async function case_check_botanical() {
  const mats=createMaterials(2), outdoor=buildCourtyardDecor(mats,true).groups.furn_courtyard;
  const outdoorForms = new Set(), indoorForms = new Set();
  const {fence}=LAYOUT;
  const box=o=>new T.Box3().setFromObject(o,true);
  function review(name,o){
   const b=box(o);
   assert(!b.isEmpty(),name);
   o.traverse(m=>{if(m.isMesh)assert(!m.castShadow && m.geometry.attributes.uv,name);});
   return b;
  }
  outdoor.updateMatrixWorld(true);
  const balls=outdoor.children.filter(o=>o.name==="botanical_clipped_accent");
  assert.equal(balls.length,0,"the entry urns use flower clusters and no clipped topiary");
  for(const o of outdoor.children){
   if(!o.name.startsWith("botanical_")||o.isMesh)continue;
   const b=review(o.name,o);outdoorForms.add(o.name);
   assert(b.min.x>=fence.x0 && b.max.x<=fence.x1 && b.min.z>=fence.z0 && b.max.z<=fence.z1);
   assert(b.max.x<=-.25 || b.min.x>=1.35 || b.max.z<4.51,"front path stays open");
  }
  assert(outdoorForms.size>=5);
  const planters=Object.values(buildCourtyard(mats,true)).flatMap(g=>g.children)
   .filter(o=>o.name.startsWith("botanical_"));
  assert(planters.length>=12,"both walls use mixed foliage");
  for(const p of planters)review(p.name,p);
  for(const g of Object.values(buildFurniture(mats,{fullCollection:true}).groups)){
   g.updateMatrixWorld(true);
   g.traverse(o=>{if(o.name.startsWith("botanical_")){indoorForms.add(o.name); review(o.name,o);}});
  }
  assert(indoorForms.size>=4,"room planters use distinct leaf silhouettes");
  console.log("Botanical OK: mixed wall beds, five garden forms, four indoor forms, no clipped topiary and no path intrusion.");
}
// ===== check-column-shadows（原 scripts/check-column-shadows.mjs，断言逐字保留）=====
async function case_check_column_shadows() {
  // 柱子阴影修复（主人 2026-12-14 定）：细长构件不投影、白柱不受檐影
  // 切断、夜间月光几乎不留实影、白饰条夜间 0.08 暖米白托底。



  globalThis.requestAnimationFrame = cb => setTimeout(() => cb(performance.now()), 0);
  globalThis.cancelAnimationFrame = id => clearTimeout(id);

  const { PHASE_LOOK } = await import("../client/src/houseConfig.ts");
  const { createMaterials, applyPhaseToMaterials } = await import("../client/src/house/materials.ts");
  const { buildCourtyard } = await import("../client/src/house/courtyard.ts");
  const { buildShell } = await import("../client/src/house/shell.ts");
  const { buildVilla } = await import("../client/src/house/index.ts");

  // 3. 夜晚方向光阴影浓度大幅降低（原 0.30），白天不动。
  assert(PHASE_LOOK.night.shadowIntensity <= 0.1, "night moon shadow must be a whisper, not hard blocks");
  assert.equal(PHASE_LOOK.day.shadowIntensity, 0.64);

  // 2b. 白饰条夜间统一 #FFF5EB 托底 0.10~0.15，全屋对齐花房；白天仍随墙面。
  {
    const m = createMaterials(2);
    applyPhaseToMaterials(m, "night");
    for (const mat of [m.trim, m.windowTrim]) {
      assert.equal(mat.emissive.getHex(), 0xfff5eb, "white trim night glow is warm cream #FFF5EB");
      assert(mat.emissiveIntensity >= 0.10 && mat.emissiveIntensity <= 0.15,
        `white trim night base glow in range, got ${mat.emissiveIntensity}`);
    }
    applyPhaseToMaterials(m, "day");
    assert.equal(m.trim.emissiveIntensity, m.wall.emissiveIntensity);
    assert.equal(m.windowTrim.emissiveIntensity, m.wall.emissiveIntensity);
  }

  // 1+2a. 西棚立柱/斜撑在源头就不投影不受影。
  {
    const m = createMaterials(2);
    const { courtyard } = buildCourtyard(m, true);
    const posts = [];
    courtyard.traverse(o => {
      if (!o.isMesh || o.material !== m.trim) return;
      const wp = o.getWorldPosition(new THREE.Vector3());
      if (Math.abs(wp.x + 4.95) < 0.05 && wp.y > 0.8) posts.push(o);
    });
    assert(posts.length >= 4, `west porch posts/braces found (${posts.length})`);
    for (const p of posts) {
      assert.equal(p.castShadow, false, "west porch slim member must not cast");
      assert.equal(p.receiveShadow, false, "west porch slim member must not receive");
    }
  }

  // 2a. 花房弧柱/亮子柱源头不受影。
  {
    const m = createMaterials(2);
    const groups = buildShell(m);
    const sun = groups.wall_1f_sunroom;
    const posts = [];
    sun.traverse(o => { if (o.isMesh && (o.name === "sunroom_slim_mullion" || o.name === "sunroom_glass_transom_post")) posts.push(o); });
    assert(posts.length >= 5, `sunroom arc posts found (${posts.length})`);
    for (const p of posts) assert.equal(p.receiveShadow, false, "sunroom arc post must not receive");
  }

  // 合批后仍成立：courtyard 与 slab_2f 各有一桶白饰条 cast+receive 全关，
  // 且全屋合批后不存在「细杆形」投影桶（投影的都是大面合并体）。
  {
    const villa = buildVilla({ maxAniso: 2 });
    for (const name of ["courtyard", "slab_2f"]) {
      const g = villa.groups[name];
      const clean = [...g.children].some(o => o.isMesh && !o.castShadow && !o.receiveShadow
        && (o.material?.vertexColors || o.material?.roughness === 0.82));
      assert(clean, `${name} keeps a no-cast/no-receive white trim batch after merging`);
    }
    // 全屋白饰条桶（vc-frame，初始 emissive #FFFDF9 珍珠纯白，2026-12-14 配色）合批后一律不受影。
    let frameBatches = 0;
    villa.group.traverse(o => {
      if (!o.isMesh || o.material?.emissive?.getHex?.() !== 0xfffdf9) return;
      frameBatches++;
      assert.equal(o.receiveShadow, false, "white trim batch must not receive shadow anywhere");
    });
    assert(frameBatches >= 3, `white trim batches found (${frameBatches})`);
    villa.group.traverse(o => {
      if (!o.isMesh || !o.castShadow) return;
      const geo = o.geometry;
      if (!geo.boundingBox) geo.computeBoundingBox();
      const s = geo.boundingBox.getSize(new THREE.Vector3());
      const sorted = [s.x, s.y, s.z].sort((a, b) => a - b);
      assert(!(sorted[1] <= 0.105 && sorted[2] >= 0.30),
        `slim member still casts after batching (size ${sorted.map(v => v.toFixed(2))})`);
    });
  }

  // 室内夜光回收（主人 2026-12-14 追加）：珍珠奶油白 #FFF3E6，
  // 室内亮度较过曝版回收 30%~35%，暖金只留局部灯具，外墙/夜空不动。
  {
    const { villaRoomLight } = await import("../client/src/house/sunlitSky.ts");
    const night = PHASE_LOOK.night;
    assert.equal(night.hemiSky, 0xfff8f5, "night hemi sky is milky white");
    assert.equal(night.hemiGround, 0xfaf8ff, "night hemi ground is neutral white");
    assert.equal(night.sunColor, 0xfff6f0, "night moonlight is milky white");
    assert.equal(night.fillColor, 0xfaf8ff, "night fill is neutral white");
    assert(night.interiorLightIntensity >= 3.94 * 0.65 && night.interiorLightIntensity <= 3.94 * 0.70,
      `interior brightness -30-35%, got ${night.interiorLightIntensity}`);
    assert(night.interiorEmissive >= 0.065 * 0.65 && night.interiorEmissive <= 0.065 * 0.70,
      `interior emissive -30-35%, got ${night.interiorEmissive}`);
    assert.equal(night.bg, "#23304f", "night sky unchanged");
    for (let i = 0; i < 6; i++) {
      assert.equal(villaRoomLight("night", i).color, 0xfff3e6, `room ${i} night light is pearl cream`);
    }
    const m = createMaterials(2);
    applyPhaseToMaterials(m, "night");
    // 暖金只留灯具：lampWarm 夜间仍是 NIGHT_SILK 暖色，纱帘/地板不再暖橘。
    assert.equal(m.lampWarm.emissive.getHex(), 0xffdfb9, "lamp shades keep local warm silk");
    assert.equal(m.curtainCream.emissive.getHex(), 0xfff3ea, "curtains follow milky main light");
    assert.equal(m.floor.emissive.getHex(), 0xffe4c8, "floor no longer amber at night");
    assert(m.wallInner.emissiveIntensity <= 0.036 * 0.70, "inner wall emissive pulled back");
    assert(m.floor.emissiveIntensity <= 0.032 * 0.70, "floor emissive pulled back");
    assert(m.curtainCream.emissiveIntensity <= 0.30 * 0.70, "curtain emissive pulled back");
    // 夜晚主方向光投影彻底关（scene.tsx 源码断言），白天仍投。
    const { readFileSync: readScene } = await import("node:fs");
    const sceneSrc = readScene(new URL("../client/src/scene.tsx", import.meta.url), "utf8");
    assert(sceneSrc.includes('sun.castShadow = phase !== "night"'), "moonlight casts no shadow at night");
    const bounceSrc = readScene(new URL("../client/src/house/roomBounce.ts", import.meta.url), "utf8");
    assert(bounceSrc.includes("0xfff3e6"), "room wash is pearl cream");
    assert(bounceSrc.includes('indoor ? "0.67"'), "indoor wash pulled back ~33%");
  }

  // 月亮抬高（主人 2026-12-14 追加）：moonV 必须在地平线之上至少 10°，
  // 否则又被屋顶挡住看不见。
  {
    const { readFileSync } = await import("node:fs");
    const skySrc = readFileSync(new URL("../client/src/house/sunlitSky.ts", import.meta.url), "utf8");
    const moonMatch = /moonV=\.5-([\d.]+)\/180/.exec(skySrc);
    assert(moonMatch, "moon must sit above the horizon (moonV = .5 - x/180)");
    assert(Number(moonMatch[1]) >= 10, `moon raised at least 10 degrees, got ${moonMatch[1]}`);
  }

  console.log("Column shadows OK: slim members cast nothing, all white trim receives nothing, moonlight casts nothing at night, white trim #FFF5EB glow 0.12, interior pearl cream pulled back ~33%.");
}
// ===== check-courtyard-fixture-placement（原 scripts/check-courtyard-fixture-placement.mjs，断言逐字保留）=====
async function case_check_courtyard_fixture_placement() {
  const villa=buildVilla({manualViewAnimation:true});
  villa.setView("show");villa.advanceView(performance.now()+400);
  villa.group.updateMatrixWorld(true);
  const bench=villa.group.getObjectByName("fountain_french_bench");
  const arbour=villa.group.getObjectByName("rear_garden_arbour");
  const lights=villa.group.getObjectByName("night_garden_and_conservatory");
  const halos=villa.group.getObjectByName("batched_fairy_light_glows");
  assert(bench&&arbour&&lights&&halos);
  const {cx,cz,apron}=LAYOUT.fountain;
  const bounds=new T.Box3().setFromObject(bench);
  const dx=Math.max(bounds.min.x-cx,0,cx-bounds.max.x);
  const dz=Math.max(bounds.min.z-cz,0,cz-bounds.max.z);
  assert(Math.hypot(dx,dz)>apron,"whole bench clears fountain apron");
  assert(Math.hypot(bench.position.x-cx,bench.position.z-cz)<1.95,"bench closer to fountain than original");
  assert(bounds.min.x>LAYOUT.fence.x0&&bounds.max.x<LAYOUT.fence.x1&&bounds.min.z>LAYOUT.fence.z0&&bounds.max.z<LAYOUT.fence.z1,"bench inside courtyard fence");
  const forward=new T.Vector3(0,0,1).transformDirection(bench.matrixWorld);
  const toFountain=new T.Vector3(cx-bench.position.x,0,cz-bench.position.z).normalize();
  assert(forward.dot(toFountain)>.99,"bench faces the fountain");
  assert(villa.group.getObjectByName("courtyard").getObjectByName("fountain_french_bench"));
  const rear=LAYOUT.rearArbour;
  assert.equal(arbour.position.x,rear.offsetX);
  const p=halos.geometry.getAttribute("position");
  for(const z of rear.beamZ){
    const beads=[];
    for(let i=0;i<p.count;i++)if(Math.abs(p.getZ(i)-z)<.001&&p.getY(i)>1.78&&p.getY(i)<1.96)beads.push(p.getX(i));
    assert.equal(beads.length,9,"each arbour beam has nine bulbs");
    assert(Math.abs(Math.min(...beads)-(rear.offsetX+rear.beamX0))<.001);
    assert(Math.abs(Math.max(...beads)-(rear.offsetX+rear.beamX1))<.001);
  }
  villa.dispose();
  console.log("Arbour garlands follow beams; fountain seat clears complete apron.");
}
// ===== check-east-elevation（原 scripts/check-east-elevation.mjs，断言逐字保留）=====
async function case_check_east_elevation() {
  const m=createMaterials(2),shell=buildShell(m);
  const targets=WINDOWS.filter(w=>w.wall==="e1"||w.wall==="e2");
  assert.equal(targets.length,4);
  for(const w of targets){
    const upper=w.wall==="e2";
    const g=shell[upper?"wall_2f_e":"wall_1f_e"];
    g.updateMatrixWorld(true);
    const casts=(z,y)=>new T.Raycaster(new T.Vector3(4.4,w.sillY+y,w.center+z),new T.Vector3(-1,0,0),0,1)
      .intersectObject(g,true).map(i=>i.object.material);
    assert(w.sillY+w.height+.09<(upper?FLOOR_Y.f3:FLOOR_Y.f2)-.12,"fits below slab");
    for(const sign of [-1,1]){
      const reveal=casts(sign*.536,.23);
      assert(reveal.includes(m.glass)&&!reveal.includes(m.wall),"widened aperture is open");
      const outside=casts(sign*(w.width/2+.20),.35);
      assert(!outside.includes(m.shutterPink)&&outside.includes(m.wall),"shutter removed; pier retained");
      assert(casts(sign*.18,.23).every(mat=>mat===m.glass),"centre view clear");
      assert(casts(sign*.5,w.height-.07).includes(m.wall),"arch shoulders retained");
    }
    assert(casts(0,.23).includes(m.windowTrim),"central French bar");
    assert(casts(.10,w.height-.10).includes(m.glass),"raised crown glazed");
  }
  const panel=shell.wall_1f_tea.getObjectByName("manor_blind_arch");
  const b=new T.Box3().setFromObject(panel,true);
  assert(panel.parent.userData.hideWhenCut && b.min.x>=3.674 && b.max.x<3.89 && b.min.z>-5.075 && b.max.z<-2.975);
  console.log("Four east openings: glass, matching arches without shutters; tea panel on solid wall.");
}
// ===== check-exterior-night-stone（原 scripts/check-exterior-night-stone.mjs，断言逐字保留）=====
async function case_check_exterior_night_stone() {
  // Bedtime is a scalar dimmer, not a replacement colour. Both stone
  // roles remain legible and retain the same hue throughout the fade.
  const {tint,base,tread,balcony}=NIGHT_STONE_FINISH;
  assert(tint.every(c=>c>=.95&&c<=1),"neutral pearl stone");
  assert(tint[0]<=tint[1]&&tint[1]<=tint[2],"no yellow cast in either night state");
  for(const role of [base,tread,balcony]){
    assert(role.rest>=.085&&role.rest<role.awake);
    const rgb=a=>tint.map(c=>c*(role.rest+(role.awake-role.rest)*a));
    const on=rgb(1);
    for(const a of [0,.25,.5,.75,1]){
      const dim=rgb(a);
      for(let k=0;k<3;k++)assert(Math.abs(dim[k]/dim[0]-on[k]/on[0])<1e-9,"stable stone hue through sleep transition");
    }
  }
  assert(tread.rest>base.rest,"steps stay distinct from the base when lights are off");

  for(const mobile of [false,true]){
   const v=buildVilla({mobile,manualViewAnimation:true});
   const before=v.stats();
   const set=bindRoomBounce(v.group);
   v.setView("show");
   v.advanceView(performance.now()+700);
   v.group.updateMatrixWorld(true);
   const shaders=new Map();
   const getShader=mat=>{
     if(!shaders.has(mat)){
       const s={...T.ShaderLib.standard,uniforms:{}};
       mat.onBeforeCompile(s,{});
       shaders.set(mat,s);
     }
     return shaders.get(mat);
   };
   const down=new T.Vector3(0,-1,0);
   const sample=(group,point,direction=down,expected)=>{
     const hits=new T.Raycaster(new T.Vector3(...point),direction,0,1).intersectObject(group,true);
     const hit=hits.find(h=>h.object.material instanceof T.MeshStandardMaterial&&!h.object.material.transparent);
     assert(hit,"stone surface at "+point);
     const s=getShader(hit.object.material);
     assert(s.fragmentShader.includes(expected),"actual batched stone shader at "+point+" missing "+expected);
     return s;
   };
   const court=v.groups.courtyard,deck=v.groups.slab_2f;
   for(const [x,y,z] of [[.55,.52,4.22],[-4.585,.52,.76],[-4.4,.52,-.8],[1.8,.52,-5.63]]){
     sample(court,[x,y,z],down,"stoneUniformFinish");
   }
   sample(deck,[2.35,3.04,3.45],down,"bool smallDeck=");
   // Both ends of the west porch base must use the same shader/material.
   const westA=sample(court,[-5.2,.18,-2.60],new T.Vector3(1,0,0),"stoneUniformFinish");
   const westB=sample(court,[-5.2,.18,.10],new T.Vector3(1,0,0),"stoneUniformFinish");
   assert.equal(westA,westB,"same flat finish on both ends of the stone base");
   assert(!westA.fragmentShader.includes("vRoomP"),"no location gradient on base");
   assert(westA.fragmentShader.includes("float stoneBrightness=mix(0.085,0.105,roomAwake)"));
   assert(westA.fragmentShader.includes("vec3(0.975,0.990,1.000)*stoneBrightness"));
   assert(westA.fragmentShader.includes("gl_FragColor.rgb=mix(gl_FragColor.rgb,stoneUniformFinish,roomFullNight)"));
   assert(westA.fragmentShader.indexOf("#include <tonemapping_fragment>")<westA.fragmentShader.indexOf("vec3 stoneUniformFinish"));
   assert(westA.fragmentShader.indexOf("vec3 stoneUniformFinish")<westA.fragmentShader.indexOf("#include <colorspace_fragment>"));
   assert(!westA.fragmentShader.includes("vec3(.055,.049,.044)"));
   const a=2.3,r=2.75;
   sample(court,[-1.2+r*Math.cos(a),.18,.5+r*Math.sin(a)],new T.Vector3(-Math.cos(a),0,-Math.sin(a)),"stoneUniformFinish");
   for(const [weights,awake,night] of [[[0,1,0,0],1,0],[[0,0,0,1],1,1],[[0,0,0,1],0,1]]){
     set(weights,awake);
     for(const s of shaders.values()){
       assert.equal(s.uniforms.roomFullNight.value,night);
       assert.equal(s.uniforms.roomAwake.value,awake);
     }
   }
   assert.deepEqual(v.stats(),before,"no extra draws or geometry");
   v.dispose();
  }
  console.log("Night stone balance reaches actual merged stair, balcony and sunroom plinth surfaces.");
}
// ===== check-exterior-wall-paint（原 scripts/check-exterior-wall-paint.mjs，断言逐字保留）=====
async function case_check_exterior_wall_paint() {
  globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
  const villa=buildVilla({manualViewAnimation:true});
  villa.setView("show");villa.advanceView(performance.now()+500);villa.group.updateMatrixWorld(true);
  const samples=[[1.19,1.4],[1.19,2.66],[.84,4.45],[1.10,4.40],[1.15,6.12]];
  const paint=facadePaint(true);
  for(const [x,y] of samples){
    const ray=new T.Raycaster(new T.Vector3(x,y,12),new T.Vector3(0,0,-1),0,10);
    const hit=ray.intersectObject(villa.group,true).find(h=>h.point.z>2.944&&h.point.z<3.13&&h.object.name==="wall_batch");
    assert(hit,"front wall sample must hit the terrain-free rendered facade");
    const color=hit.object.geometry.attributes.color;
    assert(color&&!hit.object.material.map,"whole opaque front facade shares a single paint route");
    for(const i of [hit.face.a,hit.face.b,hit.face.c]){
      assert.equal(new T.Color().setRGB(color.getX(i),color.getY(i),color.getZ(i)).getHex(),paint,
        "ground floor, second floor and attic gable match in paint, not just lighting");
    }
  }
  assert(villa.stats().drawCalls<=150);
  villa.dispose();
  console.log("Facade paint OK across all three front levels; exterior openings untouched.");
}
// ===== check-facade-accents（原 scripts/check-facade-accents.mjs，断言逐字保留）=====
async function case_check_facade_accents() {
  const mats=createMaterials(2);
  const shell=buildShell(mats);
  const [floor,east]=[shell.slab_2f,shell.wall_2f_e];
  floor.updateMatrixWorld(true);east.updateMatrixWorld(true);
  const bounds=o=>new T.Box3().setFromObject(o,true);
  const belt=floor.getObjectByName("facade_front_east_belt");
  assert(belt);
  const band=bounds(belt);
  assert(band.min.y>2.965 && band.max.y<3.052 && band.max.x<3.752 && band.max.z<3.05);
  const pa=belt.geometry.getAttribute("position");
  let joint=false;
  for(let i=0;i<pa.count;i++)if(pa.getX(i)>3.73&&pa.getZ(i)>3.034)joint=true;
  assert(joint,"front molding turns the corner rather than leaving a gap");
  const boxes=[];
  for(const w of WINDOWS.filter(w=>w.wall==="e2")){
   const x=east.getObjectByName("facade_box_"+w.id);assert(x);
   boxes.push(x);
   const b=bounds(x);
   assert(b.max.y<w.sillY-.015,"flowers and lip fully below opening");
   assert(b.min.x<3.675 && b.min.x>3.665 && b.max.x<3.96,"brackets attach to exterior skin");
   assert(b.min.z>w.center-w.width/2 && b.max.z<w.center+w.width/2);
   assert(x.parent.userData.hideWhenCut,"box disappears with wall windows in cutaway");
  }
  assert.equal(boxes.length,2);
  const {courtyard}=buildCourtyard(mats,true);
  courtyard.updateMatrixWorld(true);
  const border=courtyard.getObjectByName("facade_foundation_flowers");
  assert.deepEqual(border.children.map(o=>o.name),["facade_bed_17","facade_bed_39"],
    "remove the four east beds and the southeast corner island, not the two front entrance beds");
  for(const island of border.children){
   const b=bounds(island);
   assert(Math.abs(b.min.y-.025)<.001,"soil actually rests on the lawn");
   assert(b.max.y<.62,"plantings do not rise to the ground-floor windows");
   const inFront=b.min.z>3.05&&b.max.z<3.67&&(b.max.x<-.25||b.min.x>1.40);
   assert(inFront,"approved walls only; no entrance or walkway encroachment");
  }
  globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
  const scene=buildVilla();
  const stats=scene.stats();
  assert(stats.drawCalls<=150&&stats.triangles<=300000);
  scene.dispose();
  console.log("Front and east facade OK: continuous belt, two below-sill boxes, two flanking entrance beds, open approaches.",stats);
}
// ===== check-facade-flowers（原 scripts/check-facade-flowers.mjs，断言逐字保留）=====
async function case_check_facade_flowers() {
  const m=createMaterials(2),shell=buildShell(m);
  const walls={s2:"wall_2f_s",n2:"wall_2f_n",e2:"wall_2f_e",w2:"wall_2f_w"};
  for(const w of WINDOWS.filter(w=>w.wall in walls)){
    const wall=shell[walls[w.wall]];
    wall.updateMatrixWorld(true);
    const box=wall.getObjectByName("facade_box_"+w.id);
    assert(box,"matching flower box "+w.id);
    const b=new T.Box3().setFromObject(box);
    assert(b.max.y<w.sillY-.015,"clear window opening "+w.id);
  }
  const garden=buildCourtyard(m,true).courtyard;
  garden.updateMatrixWorld(true);
  const beds=garden.getObjectByName("facade_foundation_flowers");
  assert(beds);
  for(const [i,run] of FOUNDATION_RUNS.entries()){
    const mesh=beds.getObjectByName("foundation_run_"+i);
    const bound=new T.Box3().setFromObject(mesh);
    assert(Math.abs(bound.min.y-.025)<.001);
    for(const [x,z] of run.slice(1,-1)){
      const ray=new T.Raycaster(new T.Vector3(x,1,z),new T.Vector3(0,-1,0));
      assert(ray.intersectObject(mesh,true).length,"soil connected at turn");
    }
  }
  assert(FOUNDATION_RUNS[0][0][0]>2.1,"front steps kept clear");
  console.log("Uniform facade boxes, joined foundation corners and clear entrances.");
}
// ===== check-facade-joints（原 scripts/check-facade-joints.mjs，断言逐字保留）=====
async function case_check_facade_joints() {
  const m=createMaterials(2),s=buildShell(m),roof=buildRoof(m),solid=[];
  for(const [name,g] of Object.entries({...s,...roof})){
    if(!/^(wall|roof|slab)_/.test(name))continue;
    g.updateWorldMatrix(true,true);
    g.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&!o.material.transparent)solid.push(o);});
  }
  const beam=([x,y,z],dir,far=.5)=>new T.Raycaster(
   new T.Vector3(x,y,z),new T.Vector3(...dir).normalize(),0,far).intersectObjects(solid,false);
  const at=(x,dx,zs,ys)=>{for(const z of zs)for(const y of ys)
   assert(beam([x,y,z],[dx,0,0]).length,"opaque X direction joint at "+[x,y,z]);};
  const from=(z,dz,xs,ys)=>{for(const x of xs)for(const y of ys)
   assert(beam([x,y,z],[0,0,dz]).length,"opaque Z direction joint at "+[x,y,z]);};
  at(3.95,-1,[-3.01,-2.984,-2.975,-2.969,-2.94],[.75,1.26,2.11,2.72,2.93,2.979]);
  at(3.95,-1,[-5.22,-5.18,-5.14,-5.10,-5.077],[.75,1.60,2.89,2.972]);
  at(-.36,1,[-5.22,-5.18,-5.14,-5.10,-5.077],[.75,1.61,2.90,2.971]);
  at(-3.96,1,[-2.78,-2.32,-1.71,-.89,-.42,.1,.36],[2.959,2.974,2.993,3.01,3.049]);
  at(3.95,-1,[-2.94,-2.42,-1.37,0,1.9,2.70,2.91],[2.94,2.977,3.01,3.04]);
  from(-3.31,1,[-3.62,-3.16,-2.54,-1.81,-.55,.41,1.42,2.94,3.59],[2.941,2.977,3.018,3.039]);
  from(3.31,-1,[-1.17,-.72,.12,.63,1.37,2.15,2.91,3.59],[2.94,2.982,3.016,3.042]);
  from(-3.29,1,[.016,.035,.060,.070,.077,.088],[5.47,5.483,5.502,5.524,5.545]);
  from(3.31,-1,[.11,.31,.91,1.36,1.86,2.61,3.12,3.61],[5.45,5.51,5.543,5.565,5.61]);
  const belt=s.slab_2f.getObjectByName("west_limestone_belt");
  assert(belt && !belt.castShadow);
  for(const z of [-2.92,-1.70,-.23,.24]){
    const hit=new T.Raycaster(new T.Vector3(-3.94,3.014,z),new T.Vector3(1,0,0),0,.35).intersectObject(belt,false)[0];
    assert(hit && hit.point.x<=-3.748,"visible face is outside and renderable");
  }
  const end=new T.Raycaster(new T.Vector3(-3.94,3.014,.46),new T.Vector3(1,0,0),0,.35).intersectObject(belt,false)[0];
  assert(end&&end.point.x>-3.72,"tapered terrace end no longer has a projecting square corner");
  globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
  const v=buildVilla({manualViewAnimation:true});
  for(const mode of ["show","open","show"]){v.setView(mode);v.advanceView(performance.now()+1200);}
  assert(v.groups.wall_2f_w.scale.y===1&&v.groups.wall_2f_w.visible,"cutaway returns to full height");
  assert(v.stats().triangles<=300000&&v.stats().drawCalls<=150);
  v.dispose();
  console.log("Facade joints: all four slab bands and tea returns sampled; the north roof bond closes the transition.");
}
// ===== check-fountain-layout（原 scripts/check-fountain-layout.mjs，断言逐字保留）=====
async function case_check_fountain_layout() {
  const f=LAYOUT.fountain,g=buildCourtyard(createMaterials(2)).courtyard;
  g.updateMatrixWorld(true);
  const bounds=name=>new T.Box3().setFromObject(g.getObjectByName(name),true);
  const apron=bounds("fountain_footing"),basin=bounds("fountain_carved_basin");
  assert(LAYOUT.fence.z1-apron.max.z>1,"generous grass strip before front fence");
  assert(apron.min.x>LAYOUT.fence.x0+.6);
  assert(apron.min.z>3.65,"clear of house plinth");
  assert(basin.max.y>f.waterY+.06,"water below rolled rim");
  assert(bounds("fountain_water").max.y<basin.max.y);
  const p=g.getObjectByName("garden_waterfall");
  assert.equal(p.position.x,f.cx);assert.equal(p.position.z,f.cz);
  assert(g.getObjectByName("fountain_french_bench"),"bench restored beside fountain");
  console.log("Compact centred fountain, hollow basin, clear fence and bench.");
}
// ===== check-garden-night-lights（原 scripts/check-garden-night-lights.mjs，断言逐字保留）=====
async function case_check_garden_night_lights() {
  const villa=buildVilla({manualViewAnimation:true});
  const mesh=villa.group.getObjectByName("night_garden_and_conservatory");
  assert(mesh && !mesh.castShadow && !mesh.receiveShadow && mesh.userData.skipVillaPicking);
  assert(mesh.material.isMeshBasicMaterial && mesh.material.vertexColors && !mesh.material.depthWrite);
  const stakes=villa.group.getObjectByName("garden_lamp_posts");
  assert(stakes?.isMesh&&!stakes.material.transparent&&!stakes.castShadow);
  const stakeShader={...T.ShaderLib.standard,uniforms:{}};
  stakes.material.onBeforeCompile(stakeShader,{});
  const lens=stakeShader.uniforms.gardenStakeGain;
  const sp=stakes.geometry.getAttribute("position");
  const geometry=mesh.geometry, p=geometry.getAttribute("position"), colour=geometry.getAttribute("color");
  assert.equal(colour.itemSize,4);assert.equal(colour.count,p.count);
  for(const phase of ["day","dusk","night","day","night"]){
    villa.setPhase(phase);
    assert.equal(mesh.visible,phase==="night"||phase==="dusk");
    assert(stakes.visible,"physical posts exist in every phase");
    assert.equal(lens.value,phase==="night"?1.05:phase==="dusk"?.32:0);
  }
  function view(name,az=180){
    villa.setView(name);villa.setAzimuth(az);villa.advanceView(performance.now()+400);
    villa.group.updateMatrixWorld(true);
  }
  view("show");
  const range=()=>[geometry.drawRange.start,geometry.drawRange.start+geometry.drawRange.count];
  assert.deepEqual(range(),[0,p.count]);
  const has=(x,z,r,y0,y1)=>{
    const [a,b]=range();
    for(let i=a;i<b;i++)if(Math.hypot(p.getX(i)-x,p.getZ(i)-z)<r&&p.getY(i)>y0&&p.getY(i)<y1)return true;
    return false;
  };
  for(let i=0;i<5;i++){
    const a=Math.PI/2+i*Math.PI/8;
    const x=-1.2+2.416*Math.cos(a),z=.5+2.416*Math.sin(a);
    assert(has(x,z,.064,2.74,2.85),"only the upper cream cornice carries the garland");
    assert(!has(x,z,.064,.5,2.53),"no bulbs or glowing vines at mid/low level on the posts");
  }
  // Jade 2026-12-16: the front-yard pair by the fountain ([-5.35,6.47] and
  // [-1.84,6.16]) is removed for good; only the east pair remains.
  const lights=[[3.10,6.78],[2.43,4.18]];
  for(const [x,z] of [[-5.35,6.47],[-1.84,6.16]]){
    assert(!Array.from({length:sp.count},(_,i)=>i).some(i=>Math.hypot(sp.getX(i)-x,sp.getZ(i)-z)<.05&&sp.getY(i)>.32&&sp.getY(i)<.45),"removed front-yard lamp posts stay removed");
  }
  for(const x of [-.61,1.70])assert(!has(x,7.86,.12,.02,.5),"isolated gate lamps removed");
  for(const [x,z] of lights){
    assert(!has(x,z,.05,.32,.45),"no overlapping luminous stake geometry");
    assert(Array.from({length:sp.count},(_,i)=>i).some(i=>Math.hypot(sp.getX(i)-x,sp.getZ(i)-z)<.05&&sp.getY(i)>.32&&sp.getY(i)<.45),"physical stake lens visible above grass");
    const grade=z>7.5?.016:.025;
    const slab=new T.Raycaster(new T.Vector3(x,grade+.012,z),new T.Vector3(0,-1,0),0,.026);
    assert(slab.intersectObjects([villa.groups.courtyard,villa.groups.exterior_neighborhood],true).some(k=>Math.abs(k.point.y-grade)<.001),"lamp base touches grass");
  }
  // The balcony sconce is mounted separately in shell.ts.
  view("open");
  // No independent balcony lamp remains in this batch.
  assert.equal(range()[0],0,"fixed conservatory is visible in open mode");
  view("f3");
  assert.equal(geometry.drawRange.count,0,"no courtyard lights float in attic cutaway");
  assert(!stakes.visible,"physical posts follow courtyard cutaway");
  view("show");
  assert.deepEqual(range(),[0,p.count]);
  villa.setPhaseMix([0,0,0,1],0);
  assert(stakes.visible&&lens.value===0,"bedtime turns off only the lens");
  villa.setPhaseMix([0,0,0,1],1);
  assert.equal(lens.value,1.05,"preview or waking restores the lens");
  assert(villa.stats().triangles<=300000 && villa.stats().drawCalls<=150);
  console.log("Night garden: two grounded lamps (front-yard pair removed), no isolated gate lamps, wall-aware terrace, fixed arc and no daylight glow.",villa.stats());
  villa.dispose();
}
// ===== check-garden-waterfall（原 scripts/check-garden-waterfall.mjs，断言逐字保留）=====
async function case_check_garden_waterfall() {
  globalThis.requestAnimationFrame=()=>0;
  globalThis.cancelAnimationFrame=()=>{};

  const villa=buildVilla({maxAniso:2});
  const meshes=[];
  villa.group.traverse(o=>{if(o.name==="garden_waterfall")meshes.push(o);});
  assert.equal(meshes.length,1,"exactly one water pass");
  const [mesh]=meshes;
  assert(mesh.isMesh&&mesh.material.isShaderMaterial);
  assert.equal(mesh.castShadow,false);
  assert.equal(mesh.receiveShadow,false);
  assert.equal(mesh.material.forceSinglePass,true);
  assert.equal(mesh.material.depthWrite,false);
  for(const part of ["logdepthbuf_pars_vertex","logdepthbuf_vertex"])assert(mesh.material.vertexShader.includes("#include <"+part+">"));
  for(const part of ["logdepthbuf_pars_fragment","logdepthbuf_fragment"])assert(mesh.material.fragmentShader.includes("#include <"+part+">"));
  const {position,waterKind}=mesh.geometry.attributes;
  let max=.0,upper=0,foam=0;
  for(let i=0;i<position.count;i++){
   max=Math.max(max,Math.hypot(position.getX(i),position.getZ(i)));
   if(position.getY(i)>.91)upper++;
   if(waterKind.getX(i)>.5)foam++;
   assert(position.getY(i)>.20,"water effects stay off the physical pool surface");
  }
  assert(upper>0&&foam>0&&max+.012<LAYOUT.fountain.waterRadius,"flows stay within the original inner rim");
  const f=LAYOUT.fountain;
  const tick=bindGardenWaterfall(villa.group), time=mesh.material.uniforms.waterTime;
  const camera=new T.PerspectiveCamera(42,1,.1,20);
  camera.position.set(f.cx+1,1.8,f.cz+3);
  camera.lookAt(f.cx,.5,f.cz);camera.updateMatrixWorld();
  const still=time.value;
  tick(.05,false,camera);
  assert(time.value>still,"visible running waterfall updates");
  const active=time.value;
  camera.lookAt(f.cx+2,4,f.cz+10);camera.updateMatrixWorld();
  tick(.05,false,camera);
  assert.equal(time.value,active,"offscreen camera pauses the clock");
  const parent=mesh.parent;
  parent.visible=false;
  tick(.05,false);
  assert.equal(time.value,active,"hidden courtyard pauses the clock");
  parent.visible=true;
  tick(.05,true);
  assert.equal(time.value,still);
  tick(2,true);
  assert.equal(time.value,still,"reduced motion stays fixed");
  assert(villa.stats().drawCalls<=150,"phone scene draw limit");
  villa.dispose();
  console.log("Garden cascade OK: one bounded shadow-free draw; moving, offscreen, hidden and reduced-motion clock checks passed.");
}
// ===== check-living-sofa-entry（原 scripts/check-living-sofa-entry.mjs，断言逐字保留）=====
async function case_check_living_sofa_entry() {
  const m=createMaterials(2), floor=buildFurniture(m,{fullCollection:true}).groups.furn_1f;
  floor.updateMatrixWorld(true);
  const find=name=>{const o=floor.getObjectByName(name);assert(o,name);return o;};
  const box=o=>new T.Box3().setFromObject(o,true);
  const p=o=>o.getWorldPosition(new T.Vector3());
  const near=(a,b)=>Math.abs(a-b)<.00002;
  const y0=FLOOR_Y.f1;
  const coffee=find("collection_table_living_coffee"),hearth=find("living_french_hearth");
  const coffeeBox=box(coffee),hearthBox=box(hearth);
  const footprint=(name,fp,eps=0)=>{
   const b=box(find(name));
   assert(b.min.x>=fp.x0-eps&&b.max.x<=fp.x1+eps&&b.min.z>=fp.z0-eps&&b.max.z<=fp.z1+eps,name+" footprint "+b.min.toArray()+" "+b.max.toArray());
   assert(Math.abs(b.min.y-y0)<.005,name+" rests on the floor");
   return b;
  };
  const frame=find("living_one_piece_l_frame"), rail=box(frame);
  assert(frame.isMesh&&near(rail.min.y,y0+.105)&&rail.max.y<y0+.223);
  const floorRay=(x,z,o)=>new T.Raycaster(new T.Vector3(x,y0+1,z),new T.Vector3(0,-1,0)).intersectObject(o);
  for(const [x,z] of [[2.35,-.1],[3.26,-.1],[3.2,-1.4],[3.2,-.38]])assert(floorRay(x,z,frame).length,"this exact frame supports both wings without a gap");
  assert(!floorRay(2.43,-.82,frame).length,"frame does not bridge over the L's empty interior");
  assert(box(find("living_rolled_arm")).max.y<y0+.42&&box(find("living_knit_throw")).min.y<rail.min.y);
  const long=footprint("living_sectional_long",LIVING_SECTIONAL.front);
  const short=footprint("living_sectional_return",LIVING_SECTIONAL.return);
  const lamp=footprint("salon_warm_shaded_floor_lamp",LIVING_SECTIONAL.lamp.footprint);
  assert(long.min.z-coffeeBox.max.z>=.365);
  assert(short.min.z-hearthBox.max.z>.70 && short.max.x<3.525);
  assert(lamp.min.z>long.max.z&&lamp.min.x>3.25);
  const mantel=box(hearth.getObjectByName("living_hearth_rose_posy"));
  assert(mantel.min.y>y0+.84&&mantel.max.y<y0+1.05);
  for(const name of ["collection_cabinet_entry","salon_french_glazed_display","salon_display_posy","salon_rose_armchair",
   "salon_tall_lush_plant","collection_lounge_shared","interior_rug_living"])
   assert(!floor.getObjectByName(name),name+" removed");
  const dressing=[
    ["chaise","dressing_tufted_chaise"],["mirror","dressing_arched_mirror"],
    ["rack","dressing_hat_rack"],["lamp","dressing_warm_floor_lamp"]
  ].map(([id,name])=>{
    const o=find(name),b=box(o),fp=DRESSING_SALON[id].footprint;
    assert(b.min.x>=fp.x0&&b.max.x<=fp.x1&&b.min.z>=fp.z0&&b.max.z<=fp.z1,name+" footprint "+b.min.toArray()+" "+b.max.toArray());
    assert(b.min.y-y0<.02&&b.max.z<2.825&&b.max.x<3.525,name+" is grounded and clear of exterior wall structures");
    let lights=0;o.traverse(obj=>{lights+=Number(!!obj.isLight);});assert(!lights);
    return b;
  });
  for(let i=0;i<dressing.length;i++)for(let j=i+1;j<dressing.length;j++)assert(!dressing[i].intersectsBox(dressing[j]),"dressing objects remain separate");
  const pedestal=find("salon_floor_lamp_pedestal");
  const pedestalBox=box(pedestal);
  assert(near(pedestalBox.min.y,y0)&&near(pedestalBox.max.y,y0+.926));
  for(const h of [.009,.091,.39,.62,.856,.91]){
   const origin=new T.Vector3(LIVING_SECTIONAL.lamp.x-.13,y0+h,LIVING_SECTIONAL.lamp.z);
   assert(new T.Raycaster(origin,new T.Vector3(1,0,0)).intersectObject(pedestal).length,"pedestal joins floor, rod and shade continuously");
  }
  assert(!floor.getObjectByName("living_round_bolster")&&!floor.getObjectByName("living_knit_stitches"));
  const warmShade=find("salon_warm_lamp_shade");
  let addedLight=false;find("salon_warm_shaded_floor_lamp").traverse(o=>{addedLight||=!!o.isLight;});
  assert(!addedLight&&warmShade.material.emissiveIntensity>.1&&warmShade.material.emissiveIntensity<.23&&!warmShade.castShadow,
    "fabric shade softly glows without a light source, shadows, or brighter room");
  const architecturalSouth=buildShell(m).wall_1f_s;architecturalSouth.updateMatrixWorld(true);
  const grid=architecturalSouth.getObjectByName("dressing_garden_window_grid");
  assert(grid?.children.length>=12,"arched opening has coordinated lattice and pink tieback curtains");
  assert(!buildShell(m).wall_1f_e.getObjectByName(grid.name),"pool-side window is not decorated twice");
  const eye=new T.Vector3(2.50,1.33,3.89),target=new T.Vector3(2.50,1.33,2.35);
  const rayDirection=target.clone().sub(eye);
  const view=new T.Raycaster(eye,rayDirection.clone().normalize(),.01,rayDirection.length()+.006);
  const entryGlazing=view.intersectObject(architecturalSouth,true);
  assert(entryGlazing.length>0&&entryGlazing.every(i=>i.object.material.transparent),"viewer sees through garden glazing between thin bars");
  const top=box(find("salon_tabletop"));
  assert(Math.abs((top.max.x-top.min.x)-ROUND_DINING.diameter)<.035);
  assert(Math.abs((top.max.z-top.min.z)-ROUND_DINING.diameter)<.035);
  assert(near(top.max.y,y0+.50));
  assert(top.max.x<.075,"round top stays on the kitchen side of the center");
  assert(!floor.getObjectByName("french_dining_entry_console"),"leave the back of the dining chairs open");
  const collisionParts=[long,short,lamp,coffeeBox,hearthBox,top,...dressing];
  const island=box(find("collection_table_island"));
  const lift=buildElevator(m).elevator_f1;lift.updateMatrixWorld(true);
  const liftBounds=box(lift);
  assert(near(p(lift.getObjectByName("paris_lift_south_entry")).x,(LAYOUT.elevator.x0+LAYOUT.elevator.x1)/2));
  const interior=buildShell(m).part_1f_int;interior.updateMatrixWorld(true);
  const oldBacking=box(interior);
  assert(oldBacking.max.z<-1.7,"marked central wall and original chimney-breast are gone");
  for(const [i,seat] of ROUND_DINING.seats.entries()){
   const configured=seatsOf("dining_table")[i];
   const chair=find("salon_chair_"+seat.member);
   const origin=p(chair);
   assert(near(origin.x,configured.x)&&near(origin.z,configured.z)&&near(chair.rotation.y,seatRotation(configured)));
   assert(near(box(chair.getObjectByName("usable_seat")).max.y,y0+configured.seatHeight));
   const axis=new T.Vector3(0,0,1).transformDirection(chair.matrixWorld);
   const tableCenter=new T.Vector3(FIRST_FLOOR_PLAN.dining.x,y0,FIRST_FLOOR_PLAN.dining.z);
   assert(axis.dot(tableCenter.sub(origin).normalize())>.9999,"chair faces radial table center");
   // Measure the same full pull from parked, not another .12 beyond seated.
   const placed=box(chair).translate(axis.clone().multiplyScalar(SEATED_PULL));
   const pulled=placed.clone().translate(axis.multiplyScalar(-.12));
   const sweep=placed.clone().union(pulled);
   assert(!sweep.intersectsBox(island)&&!sweep.intersectsBox(liftBounds)&&!sweep.intersectsBox(oldBacking),seat.id);
   const dish=box(find("salon_plate_"+seat.member));
   assert(dish.min.x>top.min.x&&dish.max.x<top.max.x&&dish.min.z>top.min.z&&dish.max.z<top.max.z);
   collisionParts.push(sweep);
  }
  collisionParts.push(island,oldBacking,liftBounds,box(find("kitchen_porcelain_dresser")),
    box(find("kitchen_vintage_blush_fridge")),box(find("ivory_kitchen_cabinetry")));
  function route(points,w,label){
   for(let j=1;j<points.length;j++)for(let i=0;i<=30;i++){
    const t=i/30,x=points[j-1][0]*(1-t)+points[j][0]*t,z=points[j-1][1]*(1-t)+points[j][1]*t;
    const b=new T.Box3(new T.Vector3(x-w/2,y0+.04,z-w/2),new T.Vector3(x+w/2,y0+1.,z+w/2));
    assert(!collisionParts.some(o=>o.intersectsBox(b)),label+" "+[x,z]);
   }
  }
  // Check a continuous body-width sweep with all four chair pull zones occupied.
  route([[-3.48,-.48],[-1.37,-.48],[-1.37,-1.70],[-2.59,-1.70],[-2.59,-.48]],.49,"kitchen loop");
  route([[-1.37,-.48],[-1.37,.85]],.49,"kitchen to foyer");
  route([[.55,2.76],[.55,1.58],[.88,1.11],[.88,-.92]],.72,"main entry to working lift's landing");
  route([[.55,1.24],[-.44,1.24],[-1.22,1.24]],.66,"left branch toward greenhouse and dining");
  route([[.55,1.24],[-.18,1.24],[-.18,.89]],.66,"approach to southern round table edge");
  route([[.88,-.96],[1.75,-.96],[1.75,-2.55]],.66,"right branch leads to tea-room door, outside lift");
  route([[.88,1.34],[2.47,1.34]],.39,"entrance also reaches the front of the dressing chaise");
  const livingSeats=seatsOf("living_sofa");
  assert.equal(livingSeats.length,4);
  for(const slot of livingSeats){
   const seat=find(slot.id), target=slot.seatTarget;
   assert(target);
   assert(near(p(seat).x,target.x)&&near(p(seat).z,target.z));
   const hits=new T.Raycaster(new T.Vector3(target.x,y0+1,target.z),new T.Vector3(0,-1,0)).intersectObject(seat);
   assert(hits.length&&near(hits[0].point.y,target.y),slot.id+" hits the top face of its own cushion");
   const approach=new T.Vector3(slot.x,y0+.15,slot.z);
   assert(!collisionParts.some(o=>o.containsPoint(approach)),slot.id+" standing point is in free floor space");
   assert(Math.abs(target.y-y0-slot.seatHeight)<.000001);
   assert.equal(slot.facingDeg,slot.id.endsWith("chaise")?270:0);
  }
  assert(livingSeats.slice(1,3).every((s,i)=>s.seatTarget.x-livingSeats[i].seatTarget.x>.43));
  const lying=seatsOf("living_sectional_return")[0];
  assert.equal(lying.action,"Sleep");
  assert.equal(lying.facingDeg,0);
  const chaise=find("living_sofa_chaise");
  assert(near(floorRay(lying.lieTarget.x,lying.lieTarget.z,chaise)[0].point.y,lying.lieTarget.y));
  assert(Math.abs(box(chaise).max.z-box(chaise).min.z-1.214)<.001&&near(box(chaise).max.y,y0+LIVING_SECTIONAL.chaise.top)&&short.max.y<y0+.36,"an open low chaise actually supports lying down");
  const tableTop=box(coffee.getObjectByName("collection_tabletop"));
  const arrangement=find("living_coffee_arrangement");
  for(const name of ["living_afternoon_tea_tray","interior_open_book"]){
   const prop=box(arrangement.getObjectByName(name));
   assert(Math.abs(prop.min.y-tableTop.max.y)<.002&&prop.min.x>=tableTop.min.x&&prop.max.x<=tableTop.max.x);
  }
  const journal=p(arrangement.getObjectByName("interior_open_book"));
  assert(near(journal.x,LIVING_JOURNAL_POINT.x)&&near(journal.z,LIVING_JOURNAL_POINT.z));
  assert(LIVING_JOURNAL_POINT.y>journal.y&&LIVING_JOURNAL_POINT.y<journal.y+.04);
  console.log("Ground layout OK: four dining chair pull sweeps and four exact physical sofa anchors; lift, foyer and dining routes clear.");
}
// ===== check-near-house（原 scripts/check-near-house.mjs，断言逐字保留）=====
async function case_check_near_house() {
  const m=createMaterials(2);
  const box=o=>new T.Box3().setFromObject(o,true);
  const near=(a,b,t=.001)=>Math.abs(a-b)<t;
  const floor=(b,y)=>assert(near(b.min.y,y),`contact ${b.min.y} != ${y}`);
  const porch=porchAccents(m), perch=porch.getObjectByName("near_house_shoe_bench"),
    umbrellas=porch.getObjectByName("near_house_umbrella_stand");
  porch.updateMatrixWorld(true);
  const b=box(perch), u=box(umbrellas);
  floor(b,.45);floor(u,.45);
  assert(b.min.x>=-.25 && b.max.x<.025-.02 && b.min.z>=2.975 && b.max.z<=3.64,"perch inside platform, clear of main door and porch column");
  assert(u.min.x>1.075+.03 && u.max.x<=1.35 && u.min.z>=2.975 && u.max.z<3.39,"umbrella stand on slab outside main door swing");
  const veranda=verandaAccents(m), w=box(veranda);
  floor(w,.45);
  assert(w.min.x-(-4.87)>.90,"full through-strip of at least .90H outside bench");
  assert(w.max.x<=-3.675-.012 && w.min.z>=-2.95 && w.max.z<-1.22,"west bench stays on deck and clear of door frame");
  const close=terraceAccents(m);
  close.updateMatrixWorld(true);
  const chair=close.getObjectByName("near_house_wicker_chair"), table=close.getObjectByName("near_house_terrace_side_table");
  for(const item of [chair,table]){
   const bb=box(item);floor(bb,0);
   for(const x of [bb.min.x,bb.max.x])for(const z of [bb.min.z,bb.max.z]){
     assert(x>-3.6 && x<-1.73 && z>.475 && Math.hypot(x+1.2,z-.5)<2.38,"terrace furniture inside curved slab");
   }
   assert(bb.max.z<.99,"furniture clear of existing bistro and glass door crossing");
  }
  const tray=table.getObjectByName("near_house_stone_tray"), lamp=table.getObjectByName("near_house_terrace_lamp");
  assert(near(box(tray).max.y,box(lamp).min.y),"lamp rests on stone tray");
  const outdoors=buildCourtyard(m,true).courtyard;
  assert(outdoors.getObjectByName(porch.name)&&outdoors.getObjectByName(veranda.name));
  const upstairs=buildFurniture(m,{fullCollection:true}).groups.furn_2f;
  assert(upstairs.getObjectByName(close.name));
  upstairs.updateMatrixWorld(true);
  assert.equal(close.children.filter(o=>o.material===m.lampWarm).length,10,"one warm pearl per bay");
  const slab=buildShell(m).slab_2f;
  slab.updateMatrixWorld(true);
  const down=new T.Raycaster(new T.Vector3(-2.25,4,1.65),new T.Vector3(0,-1,0));
  const hits=down.intersectObject(slab,true);
  assert.equal(hits.length,1,"single bistro floor surface");
  assert.equal(hits[0].object.material.map.name,"balcony_cream_rosettes");
  assert(near(hits[0].point.y,upstairs.position.y));
  assert.equal(new T.Raycaster(new T.Vector3(-2.25,2,1.65),new T.Vector3(0,1,0))
   .intersectObject(slab,true)[0].object.material,m.terraceFloor,"unchanged glasshouse ceiling");
  for (const [i,s] of seatsOf("terrace_bistro_table").entries()){
   const node=upstairs.getObjectByName("collection_outdoor_terrace_"+s.id);
   assert(near(box(node.getObjectByName("collection_outdoor_seat")).max.y,upstairs.position.y+s.seatHeight),"cushion height");
   floor(box(node),upstairs.position.y);
   assert(node,`terrace slot ${i}`);assert(near(node.position.x,s.x)&&near(node.position.z,s.z));
  }
  globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
  const v=buildVilla();
  assert(v.stats().drawCalls<=150 && v.stats().triangles<300000);
  v.dispose();
  console.log("Porch, veranda and terrace OK: furniture feet and tray contact, doors and veranda aisle open, existing bistro slots preserved.");
}
// ===== check-north-facade（原 scripts/check-north-facade.mjs，断言逐字保留）=====
async function case_check_north_facade() {
  const m=createMaterials(2,true);
  const shell=buildShell(m);
  const walls={n1w:"wall_1f_n_w",teaN:"wall_1f_tea_nw",n2:"wall_2f_n",gableN:"wall_3f_n_gable"};
  const rear=WINDOWS.filter(w=>w.wall in walls);
  assert.deepEqual(rear.map(w=>w.id),["w1f_n_kitchen1","w2f_n_studio","w2f_n_study","w3f_n_gable"]);
  const [kitchen,studio]=rear;
  assert.equal(kitchen.center,studio.center);
  assert.equal(kitchen.width,studio.width);
  assert(kitchen.width>1.8 && kitchen.center-kitchen.width/2> -2.7,"keep stove cabinet clear");
  for(const w of rear){
    const wall=shell[walls[w.wall]],z=-2.9;
    wall.updateMatrixWorld(true);
    const details=wall.getObjectByName("north_detail_"+w.wall);
    assert(details.parent.userData.hideWhenCut,"ornaments retract with cutaway");
    const panels=details.children.filter(o=>o.isMesh&&o.position.z===-.095&&o.geometry.parameters?.depth===.042);
    assert.equal(panels.length,0,"rear shutters removed");
    const ray=(x,y)=>new T.Raycaster(new T.Vector3(x,y,z-.6),new T.Vector3(0,0,1),0,.72).intersectObject(wall,true);
    const spring=w.sillY+w.height-w.width/2;
    for(const side of [-1,1]){
      for(const [dx,y] of [[.21*w.width,w.sillY+.18],[.21*w.width,spring-.09],[.062,w.sillY+w.height-.083]]){
        const hits=ray(w.center+side*dx,y);
        assert(hits.length && hits.every(t=>t.object.material===m.glass),w.id+" clear glass at "+dx+"/"+y);
      }
      if(w===kitchen||w===studio){
        const r=w.width/2-.03;
        assert(ray(w.center+side*r/2,spring+.12).some(t=>t.object.material!==m.glass),"French grid upright");
        assert(ray(w.center+side*r*.28,spring+r*.47).some(t=>t.object.material!==m.glass),"French grid rail");
        assert(ray(w.center+side*.11,spring+.12).every(t=>t.object.material===m.glass),"old pier removed");
      }
      assert(ray(w.center+side*(w.width/2+.045),spring-.12).some(t=>t.object.material===m.wall),w.id+" side masonry");
    }
    assert(ray(w.center,spring-.105).some(t=>t.object.material!==m.glass),"fine center bar");
    assert(ray(w.center,w.sillY+w.height+.09).some(t=>t.object.material===m.wall),w.id+" intact header");
  }
  const n2=shell.wall_2f_n.getObjectByName("north_detail_n2");
  assert(n2.getObjectByName("manor_blind_arch"),"arched moulding on the pier");
  const lamps=n2.children.filter(o=>o.material===m.lampWarm);
  assert.equal(lamps.length,2);
  assert(!lamps.some(o=>o.isLight));
  const door=shell.wall_1f_tea_nw;
  door.updateMatrixWorld(true);
  assert(!door.getObjectByName("north_detail_teaN"));
  for (const x of [.54,3.06])for(const y of [1.12,1.75,2.13]){
    const hits=new T.Raycaster(new T.Vector3(x,y,-5.8),new T.Vector3(0,0,1),0,.8).intersectObject(door,true);
    assert(hits.some(t=>t.object.material===m.wall)&&!hits.some(t=>t.object.material===m.glass),"solid former tea window");
  }
  let doorLights=0;
  door.traverse(o=>{if(o.material===m.lampWarm)doorLights++});
  assert.equal(doorLights,2,"paired tea lanterns retained");
  for (const x of [1.56,2.04]){
    const hits=new T.Raycaster(new T.Vector3(x,1.63,-5.8),new T.Vector3(0,0,1),0,.8).intersectObject(door,true);
    assert(hits.some(t=>t.object.material===m.glass)&&hits.every(t=>t.object.material!==m.wall),"garden door stays clear");
  }
  console.log("Rear facade: four open arches, intact piers and headers, two lantern pairs and arched moulding, garden door clear.");
}
// ===== check-parterre-fence（原 scripts/check-parterre-fence.mjs，断言逐字保留）=====
async function case_check_parterre_fence() {
  const mats=createMaterials(1), {courtyard}=buildCourtyard(mats,true), f=LAYOUT.fence;
  courtyard.updateMatrixWorld(true);
  const fence=courtyard.getObjectByName("parterre_fence");
  assert(fence?.getObjectByName("ivory_scrollwork"));
  let count=0;
  fence.traverse(o=>{
    if(!o.isMesh)return;
    const pos=o.geometry.getAttribute("position");
    count+=(o.geometry.index?.count??pos.count)/3;
    for(let i=0;i<pos.count;i++){
      const {x,y,z}=new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);
      assert(y>=-1e-6 && y<=1.01);
      assert(Math.min(Math.abs(f.x0-x),Math.abs(f.x1-x),Math.abs(f.z0-z),Math.abs(f.z1-z))<.11);
      if(z>f.z1-.12)assert(x<=-.13999||x>=1.23999,"no fixed piece in original gate opening");
    }
  });
  assert(count<7000);
  const ray=(o,x,y)=>new T.Raycaster(new T.Vector3(x,y,f.z1+.16),new T.Vector3(0,0,-1),0,.32).intersectObject(o,true);
  for(const x of [.25,.85])assert(ray(courtyard,x,.38).length,"original two leaves");
  for(const y of [.15,.39,.65,.82])assert.equal(ray(courtyard,.55,y).length,0,"clear centre seam");
  assert(ray(fence,-.6,.20).length&&ray(fence,-.6,.68).length,"base and handrail");
  let open=0;
  for(let i=0;i<100;i++)if(!ray(fence,-2.9+i*.026,.487).length)open++;
  assert(open>=70,"open grille rather than a solid wall");
  console.log("Fence geometry:",count,"triangles,",open,"% open along the sample line; original gate clearance.");
}
// ===== check-patio-parasols（原 scripts/check-patio-parasols.mjs，断言逐字保留）=====
async function case_check_patio_parasols() {
  const garden=buildCourtyardDecor(createMaterials(2),true).groups.furn_courtyard;
  garden.updateMatrixWorld(true);
  const tea=garden.getObjectByName("garden_parasol_ivory_ruffle");assert(tea);
  const hood=tea.getObjectByName("ivory_canopy"),edge=tea.getObjectByName("scalloped_hem"),fringe=tea.getObjectByName("tassel_fringe");
  assert(hood&&edge&&fringe);
  assert.equal(hood.material.color.getHex(),0xfff6e5);
  const hoodBox=new T.Box3().setFromObject(hood,true),edgeBox=new T.Box3().setFromObject(edge,true),fringeBox=new T.Box3().setFromObject(fringe,true);
  assert(hoodBox.max.y>2.39&&edgeBox.min.y>1.86&&fringeBox.min.y>1.78&&fringeBox.min.y<edgeBox.min.y);
  assert(hoodBox.getSize(new T.Vector3()).x>2.1,"shades the whole tea table");
  const shore=buildMalibuNeighborhood(),geom=shore.children[0].geometry;
  const verts=geom.getAttribute("position"),tints=geom.getAttribute("color");
  const azure=new T.Color(0x77d9cd);
  for(const [x,z] of [[8.84,7.12],[13.14,7.16]]){
   const blue=[];
   for(let i=0;i<verts.count;i++){
     if(Math.hypot(verts.getX(i)-x,verts.getZ(i)-z)>1.0||verts.getY(i)<1.12)continue;
     if(Math.hypot(tints.getX(i)-azure.r,tints.getY(i)-azure.g,tints.getZ(i)-azure.b)<1e-6)blue.push(verts.getY(i));
   }
   assert(blue.length>=16,"each beach parasol has wide turquoise panels");
   assert(Math.max(...blue)-Math.min(...blue)>.40,"seaward brim is angled distinctly");
   assert(Math.min(...blue)>1.19,"inclined canopy clears the lounger and deck");
  }
  console.log("Tea parasol: ivory ruffle and fringe; pool: two wide-striped turquoise and white tilted shades.");
}
// ===== check-pool-caustics（原 scripts/check-pool-caustics.mjs，断言逐字保留）=====
async function case_check_pool_caustics() {
  globalThis.requestAnimationFrame=()=>0;
  globalThis.cancelAnimationFrame=()=>{};
  const v=buildVilla({manualViewAnimation:true});
  const [,water,night]=v.groups.exterior_neighborhood.children;
  assert.equal(water.name,"malibu_sea_and_pool_batch");
  assert(water.material.isMeshBasicMaterial&&!water.material.transparent&&!water.castShadow);
  const s={uniforms:{},vertexShader:"#include <common>\n#include <begin_vertex>",fragmentShader:"#include <common>\n#include <opaque_fragment>"};
  water.material.onBeforeCompile(s);
  const {poolClock,poolMask,poolNight,poolWaterColor,malibuNightWater}=s.uniforms;
  assert(poolClock&&poolMask&&poolNight&&poolWaterColor&&malibuNightWater,"same shared shader programs both waters");
  assert.match(s.fragmentShader,/poolWaterColor\*mix\(\.94,1\.07,shore\)/,"pool base is the fountain water colour");
  assert(!/darkBlu|vec3\(\.020,\.048,\.072\)/.test(s.fragmentShader),"no separate near-black night pool colour");
  assert.match(s.fragmentShader,/if\(vPoolPoint.z>.995\)/);
  assert.equal(s.fragmentShader.match(/texture2D\(poolMask/g).length,2);
  const tex=poolMask.value, mask=tex.image.data, n=tex.image.width;
  assert.equal(mask.length,112*112);
  assert(tex.minFilter===T.LinearMipmapLinearFilter&&tex.wrapS===T.RepeatWrapping&&tex.wrapT===T.RepeatWrapping);
  assert(mask.filter(n=>n>100).length>n*n*.05&&mask.filter(n=>n<20).length>n*n*.50);
  const before=poolClock.value,tick=bindPoolCaustics(v.group),eye=new T.PerspectiveCamera(43,1,.1,80);
  const {x,z,water:y}=MALIBU_POOL;
  eye.position.set(x+5,y+4,z+4);eye.lookAt(x,y,z);eye.updateMatrixWorld();eye.updateProjectionMatrix();
  tick(.05,false,eye);assert(poolClock.value>before);
  tick(.05,true,eye);assert.equal(poolClock.value,before);
  eye.lookAt(x+12,5,z+12);eye.updateMatrixWorld();
  tick(.05,false,eye);assert.equal(poolClock.value,before,"pool clock rests out of view");
  eye.lookAt(x,y,z);eye.updateMatrixWorld();
  v.groups.exterior_neighborhood.visible=false;
  tick(.05,false,eye);assert.equal(poolClock.value,before,"hidden pool clock rests");
  v.groups.exterior_neighborhood.visible=true;
  for(const [phase,level] of [["day",0],["dusk",.48],["night",1]]){
    v.setPhase(phase);
    assert.equal(poolNight.value,level);
    // 泳池与喷泉同一份水色：uniform 逐时段等于共用色板。
    assert.equal(poolWaterColor.value.getHex(),FOUNTAIN_WATER_PHASE[phase],`pool water matches fountain at ${phase}`);
  }
  assert(!night.getObjectByName("night_pool_overlay"),"no overlay or extra rendering pass");
  let disposed=false;tex.addEventListener("dispose",()=>{disposed=true;});
  assert(v.stats().drawCalls<=150);
  v.dispose();assert(disposed,"GPU texture is not left behind between sessions");
  console.log("Pool caustics: two mask taps, existing draw, day/dusk/night tint, offscreen sleep, reduced motion and disposal OK.");
}
// ===== check-portico-lights（原 scripts/check-portico-lights.mjs，断言逐字保留）=====
async function case_check_portico_lights() {
  const near=(a,b)=>Math.abs(a-b)<.0001;
  const bounds=o=>new T.Box3().setFromObject(o,true);
  const m=createMaterials(2,true);
  const wall=buildShell(m).wall_1f_s;
  wall.updateMatrixWorld(true);
  const lamps=wall.getObjectByName("portico_lanterns");
  assert(lamps.parent.userData.hideWhenCut,"fixtures must leave with the door");
  const pendant=lamps.getObjectByName("portico_hanging_lantern");
  assert(near(bounds(pendant).max.y,2.87),"attached to canopy underside");
  assert(bounds(pendant).min.y>FLOOR_Y.f1+DOOR_H,"unobstructed overhead");
  assert(pendant.children.some(n=>n.material===m.glass && n.userData.glassLayer==="outer"));
  const pair=lamps.children.filter(o=>o.name==="portico_jamb_lamp");
  assert.equal(pair.length,2);
  for(const s of pair) {
    for(const mesh of s.children) if(mesh.material!==m.halo) {
      const box=bounds(mesh);
      assert(box.max.x<.025||box.min.x>1.075,"no fixture in clear door aperture");
    }
  }
  const stairs=buildCourtyard(m,true).courtyard.getObjectByName("portico_step_lights");
  assert.equal(stairs.children.length,MANOR_STEPS.front.length);
  for(const [i,[z,y]] of MANOR_STEPS.front.entries()){
    assert.equal(stairs.children[i].material,m.entryStrip);
    const b=bounds(stairs.children[i]);
    assert(near(b.max.z,z+.0115)&&b.min.z<=z && b.max.y<y-.023,"diffuser mounted under lip");
    assert(b.max.x-b.min.x<MANOR_STEPS.width);
  }
  let emitters=0;
  for(const group of [lamps,stairs])group.traverse(o=>{
    assert(!o.isLight && !o.castShadow);
    if(o.material===m.lampWarm)emitters++;
  });
  assert.equal(emitters,3);
  applyPhaseToMaterials(m,"day");
  assert.equal(m.entryStrip.emissiveIntensity,0);
  const daylight=m.lampWarm.emissiveIntensity;
  applyPhaseToMaterials(m,"night");
  assert(m.lampWarm.emissiveIntensity>daylight);
  assert(m.entryStrip.emissiveIntensity>0 && m.entryStrip.emissiveIntensity<m.lampWarm.emissiveIntensity);
  console.log("Portico lights OK: cut, headroom, glass, door, steps and shared dusk/night emission.");
}
// ===== check-rose-wreath（原 scripts/check-rose-wreath.mjs，断言逐字保留）=====
async function case_check_rose_wreath() {
  const m=createMaterials(2),shell=buildShell(m),south=shell.wall_2f_s;
  const front=shell.wall_1f_s, children=front.getObjectByName("wall_1f_s_cutdecor");
  front.updateMatrixWorld(true);south.updateMatrixWorld(true);
  const bound=o=>new THREE.Box3().setFromObject(o,true);
  assert(!south.getObjectByName("porch_clock")&&!south.getObjectByName("rose_wreath"));
  assert(!("porchCanopy" in m),"striped canopy material retired");
  assert(children.userData.hideWhenCut,"pediment, jambs and leaves hide with the wall");
  const pieces=name=>children.children.filter(o=>o.name==="entry_"+name);
  for (const [name,n] of [["plinth",2],["shaft",2],["capital",2],["tympanum",1],["rake",3],
    ["surround",3],["leaf",2],["panel",2],["handle",2],["glazing",3],["fan",5]]) {
    assert.equal(pieces(name).length,n,name);
  }
  const near=(a,b)=>Math.abs(a-b)<1e-5;
  const supports=["plinth","base","base_lip","foot","shaft","capital","abacus"];
  for(const i of [0,1]){
    let y=.45;
    for(const name of supports){
      const bb=bound(pieces(name)[i]);
      assert(near(y,bb.min.y),name+" makes contact");
      assert(i===0?bb.max.x<.025:bb.min.x>1.075,"column does not obstruct doorway");
      y=bb.max.y;
    }
    assert(near(y,bound(pieces("architrave")[0]).min.y));
  }
  const panes=pieces("glazing");
  for(const [x,y] of [[.31,1.58],[.79,1.58],[.45,2.48]]){
    const ray=new THREE.Raycaster(new THREE.Vector3(x,y,3.3),new THREE.Vector3(0,0,-1),0,.6);
    assert(ray.intersectObjects(panes).length,"real outer glass");
    assert(!ray.intersectObject(front,true).some(hit=>hit.object.material===m.wall),"opening clear");
  }
  const area=bound(pieces("rake")[1]);
  const w=WINDOWS.find(w=>w.id==="w2f_s_hall");
  assert(w && w.center-w.width/2-(-1.2)>.30,"leave at least .30H of solid corner pier");
  const planter=south.getObjectByName("facade_hall_window_flower_box");
  assert(planter);
  const pb=bound(planter);
  assert(Math.abs((pb.min.x+pb.max.x)/2-w.center)<.015,"flower box follows the moved arch");
  assert(pb.min.y>area.max.y,"hall window box clears pitched return");
  const masonry=[];
  south.traverse(obj=>{if(obj.isMesh&&obj.material===m.wall)masonry.push(obj);});
  const wallHit=(x)=>new THREE.Raycaster(new THREE.Vector3(x,w.sillY+.40,3.38),
    new THREE.Vector3(0,0,-1),0,.68).intersectObjects(masonry,false).length>0;
  assert(!wallHit(w.center),"new arch is a real hole, not a trim stuck over the wall");
  assert(wallHit(-1.055),"the old corner cut is now filled by masonry");
  globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
  const v=buildVilla({manualViewAnimation:true});const stats=v.stats();
  v.group.traverse(o=>{
    if(o.name!=="wall_batch")return;
    const uv=o.geometry.getAttribute("uv");
    if(uv)for(let i=0;i<uv.count;i++)assert(uv.getX(i)>-98,"no residual clock illumination");
  });
  v.dispose();
  assert(stats.drawCalls<=150&&stats.triangles<=300000);
  console.log("Portico: column-to-beam contact, glazed arch, unobstructed hall window, no clock.",stats);
}
// ===== check-terrace-eave-and-tile（原 scripts/check-terrace-eave-and-tile.mjs，断言逐字保留）=====
async function case_check_terrace_eave_and_tile() {
  const m=createMaterials(2),s=buildShell(m);
  const w=s.wall_2f_w;
  w.updateMatrixWorld(true);
  const wall=w.getObjectByName("west_raked_outer_wall");
  assert(wall);
  const p=wall.geometry.getAttribute("position");
  for(let i=0;i<p.count;i++){
   const v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(wall.matrixWorld);
   assert(v.y<=westLowRoofY(v.z)-.017,"wall stays under tile slope");
  }
  const south=s.wall_2f_s;
  assert(!south.getObjectByName("terrace_white_eave"),"redundant canopy removed");
  south.updateMatrixWorld(true);
  const mx=new T.Matrix4(),pos=new T.Vector3();
  let found=0;
  south.traverse(o=>{
   if(o.name!=="facade_fairy_beads")return;
   for(let i=0;i<o.count;i++){
     o.getMatrixAt(i,mx);pos.setFromMatrixPosition(mx).applyMatrix4(o.matrixWorld);
     if(pos.x< -1.36&&pos.z>.48&&pos.z<.60){
       assert(pos.y+.022<westLowRoofY(pos.z)-.04,"beads below eave");
       found++;
     }
   }
  });
  assert(found>10,"terrace beads retained");
  let tile;
  s.slab_2f.traverse(o=>{if(o.material?.map?.name==="balcony_cream_rosettes")tile=o.material;});
  assert(tile&&tile.emissiveMap===tile.map&&tile.emissiveIntensity===.10);
  console.log("Raked west wall, clean terrace eave, brighter rosette tiles.");
}
// ===== check-terrace-glow（原 scripts/check-terrace-glow.mjs，断言逐字保留）=====
async function case_check_terrace_glow() {
  for(const lowCostGlass of [true,false]){
    const villa=buildVilla({lowCostGlass,manualViewAnimation:true});
    const root=villa.group;
    const before=villa.stats(),bounce=bindRoomBounce(root);
    const downstairs=new Map();
    villa.groups.furn_1f.traverse(o=>{if(o.isMesh)downstairs.set(o,o.material);});
    const phase=bindTerraceGlow(root);
    for(const [node,material] of downstairs)assert.equal(node.material,material);
    const roles=new Set(),controls=new Set();
    root.traverse(o=>{
      if(!o.isMesh || Array.isArray(o.material))return;
      const mat=o.material;
      const role=mat.customProgramCacheKey().match(/terrace-night-(\w+)/)?.[1];
      if(!role)return;
      roles.add(role);
      if(role==="pane"){
        assert.equal(o.parent.name,"roof_main");
        assert.equal(mat.isMeshBasicMaterial===true,lowCostGlass);
        assert.equal(o.renderOrder,10);
      }
      if(role==="lantern")assert.equal(o.name,"wall_batch");
      if(role==="tile")assert.equal(mat.map.name,"balcony_cream_rosettes");
      const shader={...T.ShaderLib[mat.isMeshBasicMaterial?"basic":"standard"],uniforms:{}};
      mat.onBeforeCompile(shader,{});
      assert(shader.fragmentShader.includes("terraceNight"));
      controls.add(shader.uniforms.terraceNight);
    });
    assert.deepEqual([...roles].sort(),["detail","lantern","pane","tile"]);
    assert.equal(controls.size,1);
    for(const time of ["day","night","dusk","day"]){
      villa.setPhase(time);bounce(time);phase(time);
      assert.equal([...controls][0].value,time==="night"?1:0);
      assert.deepEqual(villa.stats(),before,"no additional geometry or draw calls");
    }
    villa.dispose();
  }
  console.log("Terrace and dormer: scoped night-only accent, both glass paths, no extra draws.");
}

const CASES = [
  ["check-botanical", case_check_botanical],
  ["check-column-shadows", case_check_column_shadows],
  ["check-courtyard-fixture-placement", case_check_courtyard_fixture_placement],
  ["check-east-elevation", case_check_east_elevation],
  ["check-exterior-night-stone", case_check_exterior_night_stone],
  ["check-exterior-wall-paint", case_check_exterior_wall_paint],
  ["check-facade-accents", case_check_facade_accents],
  ["check-facade-flowers", case_check_facade_flowers],
  ["check-facade-joints", case_check_facade_joints],
  ["check-fountain-layout", case_check_fountain_layout],
  ["check-garden-night-lights", case_check_garden_night_lights],
  ["check-garden-waterfall", case_check_garden_waterfall],
  ["check-living-sofa-entry", case_check_living_sofa_entry],
  ["check-near-house", case_check_near_house],
  ["check-north-facade", case_check_north_facade],
  ["check-parterre-fence", case_check_parterre_fence],
  ["check-patio-parasols", case_check_patio_parasols],
  ["check-pool-caustics", case_check_pool_caustics],
  ["check-portico-lights", case_check_portico_lights],
  ["check-rose-wreath", case_check_rose_wreath],
  ["check-terrace-eave-and-tile", case_check_terrace_eave_and_tile],
  ["check-terrace-glow", case_check_terrace_glow],
];
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
let pass = 0; const failed = [];
for (const [name, fn] of CASES) {
  if (only && name !== only) continue;
  try { await fn(); pass++; console.log("pass", name); }
  catch (e) { failed.push(name); console.log("FAIL", name, "-", String(e?.message ?? e).split("\n")[0]); }
}
console.log(`suite-garden-exterior: ${pass} pass, ${failed.length} fail${failed.length ? " (" + failed.join(", ") + ")" : ""}`);
if (failed.length) process.exit(1);
