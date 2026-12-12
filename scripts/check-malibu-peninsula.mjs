import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";
const villa=buildVilla({manualViewAnimation:true});
villa.group.updateMatrixWorld(true);
const [ground,water]=villa.groups.exterior_neighborhood.children;
const y=(x,z,mesh=ground)=>new T.Raycaster(new T.Vector3(x,18,z),new T.Vector3(0,-1,0))
  .intersectObject(mesh,false)[0]?.point.y;
const survey=[[-12.50,.12],[-13.45,.45],[-14.10,.83],[-15.9,1.51],[-18.2,2.12],
  [-20.6,2.47],[-23.5,2.52],[-26.5,2.24],[-30,1.28],[-33.7,-.25],[-37.7,.92],
  [-42.4,2.66],[-48.4,3.28],[-57,6.8],[-73,12.4]];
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
for(const [z,x] of survey.slice(4)){
  const hits=new T.Raycaster(new T.Vector3(x,18,z),new T.Vector3(0,-1,0))
    .intersectObject(ground,false);
  const tint=ground.geometry.getAttribute("color");
  const {a,b,c}=hits[0].face;
  for(const i of [a,b,c])assert(tint.getY(i)>tint.getX(i),"old sand road replaced by grassy ground");
}
// On both sides of the farther mainland the beach must descend all the
// way through sea level, never end as a floating edge, even as hills rise.
for(const [z,l,r] of [[-23.5,-3.2,8],[-30,-5.8,10.1],[-37.7,-11.6,15.9]]){
  for(const [edge,dir] of [[l,1],[r,-1]]){
    const ys=Array.from({length:42},(_,j)=>y(edge+dir*(j*.04-.17),z)).filter(Number.isFinite);
    assert(ys.some(q=>q<-.141)&&ys.some(q=>q>0),"wet profile runs from submerged to dry");
    for(let j=1;j<ys.length;j++)assert(Math.abs(ys[j]-ys[j-1])<.048,"no shoreline cliff");
  }
}
for(const p of [[-9,-21],[14,-26],[-10.4,-26],[13,-33]]){
  assert(y(...p)===undefined || y(...p)<-.12, "shore remains open on both sides of the neck");
  assert(Math.abs(y(...p,water)+.141)<.012,"open seawater on both sides");
}
assert(villa.stats().triangles<=300000&&villa.stats().drawCalls<=150,"no new draw pass; original cap honored");
villa.dispose();
console.log("Malibu is a connected peninsula: continuous grade from the open pavilions to the mainland, both sides open to sea.");
