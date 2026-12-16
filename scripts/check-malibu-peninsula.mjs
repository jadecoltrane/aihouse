import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {PaintBatch,malibuShore} from "../client/src/house/malibu.ts";
import {addMalibuPeninsula} from "../client/src/house/malibuPeninsula.ts";
import {buildVilla} from "../client/src/house/index.ts";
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
