import assert from "node:assert/strict";
import * as T from "three";
import { PaintBatch, buildMalibuNeighborhood, malibuShore } from "../client/src/house/malibu.ts";
import { BAY_BOATS, addBayBoats } from "../client/src/house/malibuBayBoats.ts";
const tide=-.141;
const land=new PaintBatch(),foam=new PaintBatch(),lit=new PaintBatch();
addBayBoats(land,foam,lit,tide);
assert((land.p.length+foam.p.length+lit.p.length)/9<=500);
const group=buildMalibuNeighborhood();group.updateMatrixWorld(true);
assert.equal(group.children.length,3);
const [ground,water,night]=group.children;
const ray=(m,x,z,y=4)=>new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(0,-1,0)).intersectObject(m,false);
assert(BAY_BOATS.some(b=>b.x<0)&&BAY_BOATS.some(b=>b.x>0));
for(const {x,z,angle,scale,kind} of BAY_BOATS){
  assert(z<-19&&Math.hypot(x,z)>malibuShore(Math.atan2(z,x))+2.4);
  for(const u of [-1.45,-1,-.6,0,.6,1,1.45])for(const v of [-.9,-.27,0,.27,.9]){
    const X=x+scale*(u*Math.cos(angle)-v*Math.sin(angle)), Z=z+scale*(u*Math.sin(angle)+v*Math.cos(angle));
    assert(ray(water,X,Z).some(h=>Math.abs(h.point.y-tide)<.0001),"continuous ocean below both hulls");
    assert(!ray(ground,X,Z).some(h=>h.point.y>tide-.01&&h.point.y<tide+.04),"no sand at waterline");
    if(Math.abs(v)>.8||Math.abs(u)>1.4)assert(!ray(ground,X,Z).length,"offshore clearance");
  }
  const ys=land.p.filter((_,i)=>i%3===1&&Math.abs(land.p[i-1]-x)<2);
  assert(Math.min(...ys)<tide&&Math.max(...ys)>tide+.7,"hull straddles tide");
  assert(ray(ground,x,z)[0].point.y>tide+(kind==="launch"?.69:.25),"boat mounted");
  const L=Math.hypot(x,z),d=.58*scale;
  assert(ray(night,x-d*x/L,z-d*z/L).some(i=>Math.abs(i.point.y-tide-.009)<.0001),"upward reflection visible");
  assert(lit.p.some((v,i)=>i%3===1&&Math.abs(lit.p[i-1]-x)<2&&v>.35),"night beacon");
}
console.log("Rear coves OK: 2 boats, clear sea and glints, 3 coastal batches;",(land.p.length+foam.p.length+lit.p.length)/9,"triangles");
