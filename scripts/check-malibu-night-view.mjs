import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {MALIBU_FAR_LIGHTS} from "../client/src/house/malibuRidgeHaze.ts";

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
