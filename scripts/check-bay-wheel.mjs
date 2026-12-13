import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
import {bindBayWheel,BAY_WHEEL} from "../client/src/house/bayWheel.ts";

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
