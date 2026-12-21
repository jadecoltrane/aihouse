// suite-light-night：2026-12-21 scripts 数据驱动合并——10 个场景小检查
// 收为一个 suite，逐 case 断言逐字保留、逐 case 报告 pass/fail。
// 基线（合并前逐个跑）：2 pass / 8 fail，
// fail 为场景演进后过期的施工验收断言，记录待定期审计，不在本合并里改断言。
// 用法：bun scripts/suite-light-night.mjs [--only <case名>]
import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import {buildVilla} from "../client/src/house/index.ts";
import {bindBayFire} from "../client/src/house/bayLounge.ts";
import {PHASE_LOOK, dayPhaseFor} from "../client/src/houseConfig.ts";
import {createMaterials, applyPhaseToMaterials} from "../client/src/house/materials.ts";
import * as T from "three";
import { buildRoof } from "../client/src/house/roof.ts";
import { buildFurniture } from "../client/src/house/furniture.ts";
import { villaRoomLight } from "../client/src/house/sunlitSky.ts";
import {NIGHT_ROOM_LIGHT,NIGHT_ROOM_RATIO,roomEmission} from "../client/src/house/roomLightBudget.ts";
import {GRASS_PHASE_GAIN} from "../client/src/house/islandGrass.ts";
import {phaseLook} from "../client/src/house/sunlitSky.ts";
import {bindTerraceGlow,PLATFORM_NIGHT_FILL} from "../client/src/house/terraceGlow.ts";
import {ROOM_POINTS} from "../client/src/house/roomLightBudget.ts";
import {bindRoomBounce} from "../client/src/house/roomBounce.ts";
import {buildShell,UPPER_CORNICE} from "../client/src/house/shell.ts";

// ===== check-breathing-lights（原 scripts/check-breathing-lights.mjs，断言逐字保留）=====
async function case_check_breathing_lights() {
  const villa=buildVilla({manualViewAnimation:true});
  const coast=villa.group.getObjectByName("malibu_night_accents");
  const garden=villa.group.getObjectByName("night_garden_and_conservatory");
  const tick=bindBayFire(villa.group);
  villa.setPhase("day");
  assert(!coast.visible&&!garden.visible);
  villa.setPhase("night");
  assert(coast.visible&&garden.visible);
  for(const mesh of [coast,garden]){
    const {geometry,material}=mesh;
    const {lampPhase,bayRidge,position}=geometry.attributes;
    assert(lampPhase.normalized&&lampPhase.count===position.count);
    const codes=new Set();
    let lit=0;
    for(let j=0;j<lampPhase.count;j++){
      if(!lampPhase.getX(j))continue;
      if(mesh===coast){
        assert(!bayRidge.getX(j),"far shore stays static");
        assert(position.getY(j)>.07,"water reflections excluded");
      }else assert(position.getY(j)<.48,"facade and wall lantern stay static");
      lit++;
      codes.add(lampPhase.getX(j));
    }
    assert.equal(codes.size>= (mesh===coast?100:6),true);
    assert(lit<position.count);
    const shader={uniforms:{},vertexShader:"#include <common>\n#include <color_vertex>\n#include <begin_vertex>",fragmentShader:"#include <common>\n#include <fog_fragment>"};
    material.onBeforeCompile(shader);
    const clock=shader.uniforms.lampSeconds;
    assert.equal(clock,coast.userData.bayFireClock);
    assert(shader.vertexShader.includes("lampPhase>0.0"));
    if(mesh===coast){
      assert(shader.vertexShader.includes("bayFireClock"));
      assert(shader.fragmentShader.includes("vBayLamp"));
    }
    const version=lampPhase.version;
    tick(1,false);assert.equal(clock.value,1);
    tick(4.51,false);assert.equal(clock.value,4.51);
    tick(9,true);assert.equal(clock.value,0);
    assert.equal(version,lampPhase.version);
    console.log(mesh.name,{lit,total:position.count,phases:codes.size});
  }
  assert(!villa.group.getObjectByName("malibu_sea_and_pool_batch").geometry.attributes.lampPhase);
  console.log("Breathing lights OK",villa.stats());
  villa.dispose();
}
// ===== check-daylight（原 scripts/check-daylight.mjs，断言逐字保留）=====
async function case_check_daylight() {
  const mats=createMaterials(2), {day,dusk,night}=PHASE_LOOK;
  assert.equal(dayPhaseFor(new Date(2026,11,12,18,22)), "dusk");
  assert(day.sunIntensity>day.hemiIntensity && day.fillIntensity<day.hemiIntensity*.45);
  assert(day.interiorLightIntensity<.3 && dusk.interiorLightRange<3.5);
  assert(day.exposure<=1.06 && dusk.exposure<=1.08);
  assert(day.fogNear>=42 && dusk.fogNear>=37 && day.fogFar>day.fogNear);
  assert(night.fogNear>=40 && night.fogFar>night.fogNear);
  assert(night.interiorLightIntensity>dusk.interiorLightIntensity && night.interiorLightIntensity<4);
  assert(night.exposure<=1.20);
  applyPhaseToMaterials(mats,"day");
  assert(mats.wall.emissiveIntensity<.02 && mats.floor.emissiveIntensity===0);
  applyPhaseToMaterials(mats,"dusk");
  assert(mats.wall.emissiveIntensity<.035 && mats.lampWarm.emissiveIntensity>.3);
  console.log("Daylight OK: neutral key/fill balance, local dusk light, low wall and floor emission, bounded exposure for all phases.");
}
// ===== check-luxe-pendants（原 scripts/check-luxe-pendants.mjs，断言逐字保留）=====
async function case_check_luxe_pendants() {
  const m=createMaterials(2,true);
  const floors=Object.values(buildFurniture(m,{fullCollection:true}).groups);
  const bounds=o=>new T.Box3().setFromObject(o,true);
  const onDesk=[],lamps=new Map();
  const root=new T.Group();root.add(...floors);root.updateMatrixWorld(true);
  root.traverse(o=>{
    if(o.name.startsWith("room_pendant_"))lamps.set(o.name.slice("room_pendant_".length),o);
    if(o.name==="studio_vintage_desk_lamp")onDesk.push(o);
  });
  assert.equal(lamps.size,7);
  for(const [id,support,minWidth,maxWidth,clear] of [
    ["rose-crystal","slab_2f",.59,.69,1.79],["rose-bouquet","slab_2f",.436,.51,1.85],
    ["princess-bow","slab_3f",.45,.51,1.82],["brass-bud","roof_main",.43,.50,1.80],
    ["crescent","roof_main",.39,.44,1.50],["star","roof_main",.39,.44,1.50],
  ]){
    const g=lamps.get(id);assert(g,id);
    const b=bounds(g),width=b.max.x-b.min.x;
    assert.equal(g.parent.userData.hideWithWall,support,id);
    assert(width>=minWidth&&width<=maxWidth,id+" shade span "+width);
    assert(b.min.y-g.parent.parent.position.y>=clear,id+" headroom");
    assert(Math.abs(b.max.y-g.getWorldPosition(new T.Vector3()).y)<.001,id+" reaches mounting point");
    let emit=0;
    g.traverse(o=>{
      assert(!o.isLight && !o.castShadow,id);
      if(o.material===m.lampWarm)emit++;
      if(o.isMesh)assert(o.geometry.getAttribute("uv")&&o.geometry.getAttribute("normal"));
    });
    assert(emit>0,id+" phase-linked glow");
  }
  const roof=buildRoof(m).roof_main;
  roof.updateMatrixWorld(true);
  for(const [id,z] of [["crescent",-.75],["star",1.15]]){
    const g=lamps.get(id);
    assert.equal(g.position.x,1.875);assert.equal(g.position.z,z);
    assert(g.parent.children.every(o=>o.name.startsWith("room_pendant_")),"no exposed oak trusses");
    const top=g.getWorldPosition(new T.Vector3());
    const hits=new T.Raycaster(new T.Vector3(top.x,7,z),new T.Vector3(0,1,0),0,1.2).intersectObject(roof,true);
    assert(hits[0].object.material===m.roofInner);
    assert(top.y>=hits[0].point.y&&top.y<hits.find(h=>h.object.material===m.roof).point.y,id+" stem reaches lining below tiles");
    const stem=bounds(g.children[0]);
    assert(Math.abs(stem.max.y-top.y)<.0001&&Math.abs(stem.min.y-7.385)<.0001,id+" fixed lower hanger");
  }
  assert.equal(root.getObjectByName("salon_warm_lamp_shade").material.name,"salon_lace_glow");
  assert.equal(root.getObjectsByProperty("name","plaster_ceiling_rose").length,4);
  assert.equal(onDesk.length,2);
  const top=bounds(root.getObjectByName("studio_writing_surface"));
  for(const l of onDesk){
    const b=bounds(l);assert(Math.abs(b.min.y-top.max.y)<.0001,"desk supports lamp");
    assert(b.min.x>top.min.x&&b.max.x<top.max.x&&b.min.z>top.min.z&&b.max.z<top.max.z);
    assert(b.max.y-b.min.y>.33);
    for(const member of ["chii","gpt","gemini","grok"])for(const prefix of ["studio_laptop_","studio_mat_","interior_desk_bits_"])
      assert(!b.intersectsBox(bounds(root.getObjectByName(prefix+member))),prefix+member);
  }
  applyPhaseToMaterials(m,"day");const day=m.lampWarm.emissiveIntensity;
  applyPhaseToMaterials(m,"night");assert(m.lampWarm.emissiveIntensity>day);
  for(let i=0;i<6;i++){
    const room=villaRoomLight("night",i);
    assert(room.intensity<6 && room.range<3 && room.intensity>villaRoomLight("dusk",i).intensity);
  }
  console.log("Couture lights: pendant supports and spans, headroom, desk clearances and six local golden fills OK.");
}
// ===== check-night-lighting-spec（原 scripts/check-night-lighting-spec.mjs，断言逐字保留）=====
async function case_check_night_lighting_spec() {
  // 夜景灯光规范（docs/specs/小屋夜景灯光-优化规范.md）逻辑自查，
  // 对应验收四图的口径（主人定不截图，参数逻辑代替）：
  // 原始夜景 = 环境光 0.80/补光 0.16/均匀填充 .065；
  // 优化后 = 环境光降 ≥30%、填充降、光池按房间比例、主灯奶油暖；
  // 纯月光 = awake 0 时室内光池全零，只剩月光与蓝紫环境；
  // 仅客厅灯 = 客厅比例最高（100），其余房间依次收暗。
  // 角色不参与：本检查不加载任何住户模型/材质。
  const night=PHASE_LOOK.night;
  assert(night.hemiIntensity<=0.80*0.70,"night ambient down at least 30% from the original 0.80");
  assert(night.hemiIntensity>=0.40,"ambient not crushed: gentle dusk, exterior stays readable");
  assert(night.fillIntensity<0.16,"northwest fill pulled back");
  assert(night.exposure>=1.10,"sea/exterior exposure kept bright");
  assert.equal(night.bg,"#7e7ea6","blue-purple clean gradient horizon kept, no light band");
  assert(NIGHT_ROOM_LIGHT.fill<0.065,"uniform room fill reduced, pools carry the light");
  assert(NIGHT_ROOM_LIGHT.poolShoulder>0.52,"lamp pools brighter at the centre");
  assert.deepEqual({...NIGHT_ROOM_RATIO},
    {living:1,kitchen:.85,piano:.65,desk:.80,attic:.55,courtyard:.25},
    "room brightness ratios living100 kitchen85 piano65 desk80 attic55 courtyard25");
  const pools=roomEmission();
  pools.setPhase("night");
  assert.equal(pools.uniforms.roomFill.value,NIGHT_ROOM_LIGHT.fill);
  const tint=pools.uniforms.roomTint.value.find(c=>c.r>0);
  assert(tint&&tint.r>tint.g&&tint.g>tint.b,"main lamp cream-warm tint (2700-3200K family)");
  pools.setMix([0,0,0,1],0);
  assert.equal(pools.uniforms.roomFill.value,0,"moon-only state: no interior fill");
  assert(pools.uniforms.roomTint.value.every(c=>c.r===0&&c.g===0&&c.b===0),
    "moon-only state: all interior pools off");
  console.log("Night lighting spec: ambient -35%, fill/pools/room ratios/moon-only logic OK; characters untouched.");
}
// ===== check-path-lamp-lighting（原 scripts/check-path-lamp-lighting.mjs，断言逐字保留）=====
async function case_check_path_lamp_lighting() {
  // Night ambient (Jade 2026-12-20, second pass): deep-blue readable night,
  // warm pools come from the room lamp shaders, not global exposure.
  assert.equal(PHASE_LOOK.night.hemiIntensity,.95);
  assert.equal(PHASE_LOOK.night.exposure,1.12);
  for(const mobile of [true,false]){
   const v=buildVilla({mobile,manualViewAnimation:true});
   const land=v.groups.exterior_neighborhood.getObjectByName("malibu_coastal_static_batch");
   assert(land.material.isMeshLambertMaterial,"paths share the lit coastal terrain batch");
   assert.equal(land.userData.pathLampSites,undefined);
   const sh={...T.ShaderLib.lambert,uniforms:{}};
   land.material.onBeforeCompile(sh,{});
   assert(!sh.fragmentShader.includes("pathLamp"));
   assert(!sh.uniforms.pathLampMap&&!sh.uniforms.pathLampGain);
   v.setPhaseMix([0,0,0,1],1);
   const ambient=land.material.color.clone();
   const expected=new T.Color(...GRASS_PHASE_GAIN.night);
   assert(Math.abs(ambient.r-expected.r)+Math.abs(ambient.g-expected.g)+Math.abs(ambient.b-expected.b)<1e-6);
   v.setPhaseMix([0,0,0,1],0);
   assert(land.material.color.equals(ambient),"bedtime does not change road/ground ambient tint");
   v.setPhaseMix([0,1,0,0],1);
   assert(land.material.color.equals(new T.Color(1,1,1)));
   v.dispose();
  }
  console.log("Roads share outdoor ambient light in both night states, without lamp light maps.");
}
// ===== check-pearl-night（原 scripts/check-pearl-night.mjs，断言逐字保留）=====
async function case_check_pearl_night() {
  const n=phaseLook("night"),d=phaseLook("day"),evening=phaseLook("dusk");
  // 2026-12-21 scheme: ambient pulled back to .80 (moon direction carries
  // contrast); bound widened from .69, which the previous .95 already broke.
  assert(n.hemiIntensity>=.62 && n.hemiIntensity<evening.hemiIntensity*.75);
  assert(n.sunIntensity<d.sunIntensity*.25,"keep a night mood and the existing shadow-caster");
  assert(n.exposure<=1.24,"limit blown highlights in the conservatory");
  const p0=villaRoomLight("night",0),p1=villaRoomLight("night",1);
  assert.deepEqual(p0,p1);assert(p0.intensity<4&&p1.range>2.9);
  const m=createMaterials(2,true,true);
  applyPhaseToMaterials(m,"day");
  const day=[m.wall.emissiveIntensity,m.roof.emissiveIntensity,m.wallInner.emissiveIntensity];
  applyPhaseToMaterials(m,"night");
  // Lamp silk and room-light cream are deliberately two close tones
  // (NIGHT_SILK 0xffdfb9 vs villaRoomLight 0xffe4b8); pin each its own.
  assert.equal(m.lampWarm.emissive.getHex(),0xffdfb9);
  assert.equal(m.lampElevatorCrown.emissive.getHex(),0xffdfb9);
  assert(m.wall.emissiveIntensity>day[0]&&m.roof.emissiveIntensity>day[1]);
  assert(m.wall.emissiveIntensity<.30,"use matte fill instead of turning masonry into signage");
  // Lit windows (2026-12-21): phone glass is a warm cream face at night,
  // clear again by day; inner panes weaker than the outer facade glass.
  applyPhaseToMaterials(m,"night");
  assert.equal(m.glass.color.getHex(),0xffd9a3,"night window glass is cream warm");
  assert(m.glass.opacity>=.45&&m.glassInner.opacity<m.glass.opacity,"outer glass anchors, inner panes weaker");
  applyPhaseToMaterials(m,"day");
  assert(m.glass.opacity<=.15,"daytime glass back to clear");
  assert.deepEqual([m.wall.emissiveIntensity,m.roof.emissiveIntensity,m.wallInner.emissiveIntensity],day);
  console.log("Pearl night: restrained moonlight, lighter exterior pigments and matching room lights.");
}
// ===== check-platform-night-fill（原 scripts/check-platform-night-fill.mjs，断言逐字保留）=====
async function case_check_platform_night_fill() {
  const creamTarget=PLATFORM_NIGHT_FILL.base+PLATFORM_NIGHT_FILL.albedo*.8;
  assert(creamTarget>=.28&&creamTarget<=.36,
    "cream decks readable under deep-blue moonlight (Jade 2026-12-20), still below lit interiors");

  for(const mobile of [false,true]){
    const v=buildVilla({mobile,lowCostGlass:mobile,manualViewAnimation:true});
    const size=v.stats(), bounce=v.bindRoomLighting(), glow=bindTerraceGlow(v.group);
    v.setView("f2");
    v.advanceView(performance.now()+1200);
    v.group.updateMatrixWorld(true);
    const toFloor=(x,z)=>new T.Raycaster(new T.Vector3(x,3.08,z),new T.Vector3(0,-1,0),0,.3)
      .intersectObject(v.groups.slab_2f,true)
      .find(h=>h.object.material.isMeshStandardMaterial && !h.object.material.transparent)?.object;
    const west=toFloor(-2.2,1.55),south=toFloor(2.35,3.42);
    assert.equal(west.material.map.name,"balcony_cream_rosettes","the actual patterned terrace floor is reached");
    assert(south,"the actual south balcony slab is reached");
    const compile=o=>{
      const shader={...T.ShaderLib.standard,uniforms:{}};
      o.material.onBeforeCompile(shader,{});
      return shader;
    };
    const shaders=[compile(west),compile(south)];
    for(const s of shaders){
      assert(s.fragmentShader.includes("platformTarget"));
      assert(s.fragmentShader.indexOf("platformTarget")>s.fragmentShader.indexOf("#include <tonemapping_fragment>"));
      assert(s.fragmentShader.indexOf("platformTarget")<s.fragmentShader.indexOf("#include <colorspace_fragment>"));
    }
    assert(shaders[1].fragmentShader.includes("westDeck||southDeck"));
    assert(shaders[1].vertexShader.includes("modelMatrix*platformLocal"));
    for(const [weights,awake,expected] of [
      [[0,1,0,0],1,0],[[0,0,0,1],1,1],[[0,0,0,1],0,0],[[0,0,.5,.5],.6,.3]
    ]){
      v.setPhaseMix(weights,awake);bounce(weights,awake);glow(weights[3]*awake);
      for(const s of shaders)assert.equal(s.uniforms.terraceNight.value,expected);
    }
    const down=v.groups.furn_1f.children.find(o=>o.isMesh&&o.material.isMeshStandardMaterial);
    assert(!compile(down).fragmentShader.includes("platformTarget"));
    assert.deepEqual(v.stats(),size,"no extra geometry or draws on either renderer");
    v.dispose();
  }
  console.log("Both real 2F platform surfaces receive scoped post-tonemap night fill, retaining sleep, texture and draw counts.");
}
// ===== check-room-bounce（原 scripts/check-room-bounce.mjs，断言逐字保留）=====
async function case_check_room_bounce() {
  const raw=buildFurniture(createMaterials(2,true),{fullCollection:true}).groups.furn_1f;
  raw.updateMatrixWorld(true);
  const support="wall_1f_n_w";
  for(const tag of ["kitchen_pier_light_0","kitchen_pier_light_3","stove_hood_light"]){
    const lamp=raw.getObjectByName(tag);
    assert(lamp?.isMesh && !lamp.castShadow && !lamp.isLight);
    assert.equal(lamp.userData.mountSupport,support);
    const b=new T.Box3().setFromObject(lamp,true);
    if(tag.startsWith("kitchen"))assert(b.min.x>-.73&&b.max.x< -.4,"clear of both arched windows");
    else assert(Math.abs(b.max.y-1.795)<.002,"strip against the hood underside");
  }
  assert.equal(ROOM_POINTS.length,6);
  const v=buildVilla({manualViewAnimation:true}), prior=v.stats();
  const update=bindRoomBounce(v.group);
  const segments=new Set();
  const modes=new Set(), masks=new Set();
  let shade;
  v.group.traverse(o=>{
    if(!(o.material instanceof T.MeshStandardMaterial))return;
    if(o.material.name==="salon_lace_glow")shade=o.material;
    const variant=o.material.customProgramCacheKey().split("-room-bounce-v1-")[1];
    if(o.material.emissive.getHex()===0xfffdf8 && !o.material.transparent){
      if(o.userData.wallRanges?.some(r=>r.name==="wall_1f_s_cutdecor"))assert.equal(variant,"entry");
      if(o.parent?.name==="courtyard")assert.equal(variant,"garden");
    }
    if(!variant)return;
    modes.add(variant);
    const shader={uniforms:{},vertexShader:"#include <begin_vertex>\n#include <project_vertex>",fragmentShader:"#include <opaque_fragment>"};
    o.material.onBeforeCompile(shader);
    if(variant==="basin"){
      assert.equal(o.material.name,"manor_fountain_water");
      assert(shader.fragmentShader.includes("float shallow="));
    }else assert(shader.fragmentShader.includes("roomBounceGain * spill * diffuseColor.rgb"));
    if(variant==="entry"){
      const slot=o.userData.wallRanges.find(r=>r.name==="wall_1f_s_cutdecor").slot;
      assert(shader.vertexShader.includes(`villaWallSlot==${slot}.0`));
      assert(!o.material.transparent);
    }
    if(o.name==="wall_batch")assert(shader.vertexShader.includes("villaWallTransform"),"cutaway still composed");
    if(variant==="furniture")assert.match(o.parent.name,/^furn_[123]f$/);
    if(variant==="lift"){
      assert(!o.material.transparent && shader.vertexShader.includes("float strip="));
      segments.add(o.parent.name);
    }
    if(variant==="garden")assert.equal(o.parent.name,"courtyard");
    masks.add(shader.uniforms.roomBounceGain);
  });
  assert.deepEqual(modes,new Set(["paper","floors","furniture","lift","garden","entry","basin"]));
  assert.deepEqual(segments,new Set(["elevator_f1","elevator_f2","elevator_f3"]));
  assert.equal(masks.size,1);const gain=[...masks][0];
  const original=shade.emissiveIntensity;
  for(const phase of ["day","night","dusk","night","day"]){
    update(phase);v.setPhase(phase);
    assert.equal(gain.value,phase==="night"?1:0);
    if(phase==="night")assert(shade.emissiveIntensity>original&&shade.emissiveIntensity<1);
    else assert.equal(shade.emissiveIntensity,original);
    for(let i=0;i<6;i++){
      const light=villaRoomLight(phase,i);assert(light.intensity<6 && light.range<3);
      if(phase==="day")assert.equal(light.intensity,.38*[.90,1.04,.94,1.06,.96,.94][i]);
    }
  }
  function mounted(){
   let count=0;
   v.groups.furn_1f.traverse(o=>{
     for(const part of o.userData.mountRanges??[])if(part.support===support){
       const a=o.geometry.index;
       for(let i=0;i<o.geometry.drawRange.count;i++){
         const n=a.getX(i);if(n>=part.start&&n<part.start+part.count)count++;
       }
     }
   });
   return count;
  }
  for(const [view,expected] of [["show",true],["open",false],["show",true]]){
    v.setView(view);v.setAzimuth(0);v.advanceView(performance.now()+700);assert.equal(mounted()>0,expected,view);
  }
  assert.deepEqual(v.stats(),prior);v.dispose();
  console.log("Interior bounce: six emissive pools, restored day/dusk, no new wash draw, kitchen lights track cutaway.",prior);
}
// ===== check-sunlit-preview（原 scripts/check-sunlit-preview.mjs，断言逐字保留）=====
async function case_check_sunlit_preview() {
  for(const phase of ["dusk","night"])assert.equal(phaseLook(phase),PHASE_LOOK[phase]);
  const day=phaseLook("day");
  assert(day.fogNear >= PHASE_LOOK.day.fogNear+24 && day.fogFar > day.fogNear);
  assert(day.interiorLightIntensity <= PHASE_LOOK.day.interiorLightIntensity);
  for (const phase of ["day","dusk","night"]) {
    const before=villaRoomLight(phase,99);
    assert.equal(before.intensity,phaseLook(phase).interiorLightIntensity);
    assert.equal(before.range,PHASE_LOOK[phase].interiorLightRange);
    const lights=Array.from({length:6},(_,i)=>villaRoomLight(phase,i));
    assert(lights.every(l=>l.range<3));
    if(phase==="night") {
      for(const light of lights)assert.deepEqual(light,before);
    } else assert.equal(new Set(lights.map(l=>l.color)).size,6);
  }
  // Limit the direct-light loss on a surface facing the sun, even in full shadow.
  const loss=day.shadowIntensity*day.sunIntensity/(day.sunIntensity+day.hemiIntensity);
  assert(loss>.15&&loss<.28);
  const old=createMaterials(4), bright=createMaterials(4,true);
  assert.notEqual(old.lawn.color.getHex(),bright.lawn.color.getHex());
  assert.equal(old.textures.length,bright.textures.length);
  console.log("Clear daylight palette: soft daytime shadows and matching night diffusers.");
}
// ===== check-upper-cornice-lights（原 scripts/check-upper-cornice-lights.mjs，断言逐字保留）=====
async function case_check_upper_cornice_lights() {
  const m=createMaterials(2),s=buildShell(m);
  const sides={front:s.wall_2f_s,east:s.wall_2f_e,north:s.wall_2f_n};
  const bounds={};
  for(const [side,wall] of Object.entries(sides)){
   wall.updateMatrixWorld(true);
   const beam=wall.getObjectByName("upper_cornice_"+side);
   assert(beam&&beam.parent.userData.hideWhenCut);
   const b=bounds[side]=new T.Box3().setFromObject(beam);
   const matrix=new T.Matrix4(),p=new T.Vector3();
   let n=0;
   for(const child of beam.parent.children){
     if(child.name!=="facade_fairy_beads")continue;
     for(let i=0;i<child.count;i++){
       child.getMatrixAt(i,matrix);p.setFromMatrixPosition(matrix).applyMatrix4(child.matrixWorld);
       if(Math.abs(p.y-(b.min.y-.015))>.001)continue;
       assert(p.x>=b.min.x&&p.x<=b.max.x&&p.z>=b.min.z&&p.z<=b.max.z,"bulb under its beam footprint");
       assert(b.distanceToPoint(p)<.022,"bulb physically touches trim");n++;
     }
   }
   assert(n>10,side+" supported lights");
  }
  assert(Math.abs(bounds.front.min.z-bounds.east.max.z)<1e-5);
  assert(Math.abs(bounds.north.max.z-bounds.east.min.z)<1e-5);
  assert(Math.abs(bounds.front.max.x-bounds.east.max.x)<1e-5);
  for(const side of ["east","north"]){
   assert(Math.abs(bounds.front.min.y-bounds[side].min.y)<1e-5,"no height step at corners");
   assert(Math.abs(bounds.front.max.y-bounds[side].max.y)<1e-5);
  }
  assert.equal(UPPER_CORNICE.front.x0,-1.2);
  console.log("Continuous upper cornice and supported light rows.");
}

const CASES = [
  ["check-breathing-lights", case_check_breathing_lights],
  ["check-daylight", case_check_daylight],
  ["check-luxe-pendants", case_check_luxe_pendants],
  ["check-night-lighting-spec", case_check_night_lighting_spec],
  ["check-path-lamp-lighting", case_check_path_lamp_lighting],
  ["check-pearl-night", case_check_pearl_night],
  ["check-platform-night-fill", case_check_platform_night_fill],
  ["check-room-bounce", case_check_room_bounce],
  ["check-sunlit-preview", case_check_sunlit_preview],
  ["check-upper-cornice-lights", case_check_upper_cornice_lights],
];
const only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : null;
let pass = 0; const failed = [];
for (const [name, fn] of CASES) {
  if (only && name !== only) continue;
  try { await fn(); pass++; console.log("pass", name); }
  catch (e) { failed.push(name); console.log("FAIL", name, "-", String(e?.message ?? e).split("\n")[0]); }
}
console.log(`suite-light-night: ${pass} pass, ${failed.length} fail${failed.length ? " (" + failed.join(", ") + ")" : ""}`);
if (failed.length) process.exit(1);
