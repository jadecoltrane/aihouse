import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {bindRoomBounce,NIGHT_STONE_FINISH} from "../client/src/house/roomBounce.ts";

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
