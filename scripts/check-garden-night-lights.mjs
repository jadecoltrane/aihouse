import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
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
