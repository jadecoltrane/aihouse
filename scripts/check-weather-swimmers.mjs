import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import {createCoastalLifeActors,bindCoastalLife} from "../client/src/house/coastalLife.ts";
import {createWeatherEffects} from "../client/src/house/weatherEffects.ts";
import {buildVilla} from "../client/src/house/index.ts";
import {malibuShore} from "../client/src/house/malibu.ts";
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
