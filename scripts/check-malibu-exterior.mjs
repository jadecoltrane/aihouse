import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import { buildVilla } from "../client/src/house/index.ts";
import { buildMalibuNeighborhood, MALIBU_POOL, malibuShore } from "../client/src/house/malibu.ts";
import { LAYOUT } from "../client/src/house/villaConfig.ts";

const group=buildMalibuNeighborhood();
group.updateMatrixWorld(true);
const [land,water,night]=group.children;
assert.equal(group.children.length,3);
assert.equal(night.name,"malibu_night_accents");
assert(night.material.isMeshBasicMaterial&&!night.visible,"night accents are opt-in, unlit, and opaque");
assert(land.material.isMeshLambertMaterial&&water.material.isMeshBasicMaterial);
assert(group.children.every(m=>m.geometry.index&&m.material.vertexColors&&!m.material.transparent&&!m.castShadow&&m.userData.skipVillaPicking));
const triangles=[land,water].reduce((s,m)=>s+m.geometry.index.count/3,0);
const [laneDay,laneNight]=group.userData.coastalLaneTriangles;
assert(laneDay>0&&laneDay<=4150&&laneNight>0&&laneNight<=1010,"the deeper walk has a separate compact lane budget");
assert(triangles-laneDay<32300,"existing coastal scenery keeps its own geometry budget");

const down=(x,z,mesh=group.children)=>new T.Raycaster(new T.Vector3(x,19,z),new T.Vector3(0,-1,0)).intersectObjects(mesh,false);
const h=(x,z,mesh=[land,water])=>down(x,z,mesh)[0]?.point.y;
const near=(a,b,tol=.0006)=>Math.abs(a-b)<tol;
for (const x of [-.23,.04,.55,1.12,1.33])for(const z of [7.155,7.75,9.1,10.6,11.40])
  assert(near(h(x,z),.05),"existing front gate meets a full-width, obstruction-free path");
for(const z of [7.58,7.9,8.4,9.4])for(const x of [10.06,10.43,11.09])assert(near(h(x,z),.051),"side pool spur remains walkable");
for(const pt of [[-5.85,-4.1],[5.08,2.46],[-4.5,3.65],[.55,6.88]])assert(near(h(...pt,[land]),.016),"exterior floor does not intrude above original courtyard");
assert(MALIBU_POOL.x-MALIBU_POOL.rx*1.075>LAYOUT.fence.x1+1.5,"water and rim leave clearance to the original east fence");
for(const [x,z] of [[10.45,4.10],[9.25,4.27],[10.28,5.1],[11.51,4.67]]){
  assert(near(h(x,z,[water]),MALIBU_POOL.water,.003),"continuous Tiffany-blue pool surface");
  assert(near(h(x,z,[land]),MALIBU_POOL.deck),"no terrace or props intersect sampled water columns");
}
assert(h(13.49,1.80,[land])>1,"supported curved slide is present beside the pool");
assert(h(11.45,3.50,[land])>.30,"flamingo head and curved neck extend above the float");
assert(near(h(-5.81,14.51,[land]),.2855),"sea-view bench seat plane");
assert(near(h(-5.81,13.84,[land]),.050),"bench recess keeps a clear approach");
assert(near(h(13.97,9.63,[land]),.658,.11),"seated patio table is present");
assert(near(h(13.97,8.9,[land]),.3505)&&near(h(13.97,10.36,[land]),.3505),"both poolside bistro seats remain outside walking path");
assert(h(8.75,6.96,[land])>1,"shade parasol stands above striped lounge area");
assert(h(6.51,-6.38,[land])>2,"rear planting rises above its grounded trunk");
for(const [x,z,ymin,ymax] of [
  [67,2,3.7,4.7],[48,-15,.08,.50],[-45,-26,1.80,2.55],[34,-55,1.85,2.70],
]){
  const hill=h(x,z,[land]);
  assert(hill>ymin&&hill<ymax,"opposite coast is a low, receding backdrop rather than a tall mountain wall");
}

for(let i=0;i<48;i++){
  const a=i/48*Math.PI*2, c=Math.cos(a),s=Math.sin(a),r=malibuShore(a);
  for(const out of [-.6,-.2,0,1.6,5,16,36]) {
    const elevations=down((r+out)*c,(r+out)*s,[water]).map(k=>k.point.y);
    assert(elevations.some(y=>near(y,-.141)),`ocean is continuous at direction ${i} offset ${out}`);
  }
  for(const out of [-2.7,-1.18]){
    const y=h((r+out)*c,(r+out)*s,[land]);
    assert(Number.isFinite(y),"land and sandy edge cover the full azimuth");
  }
}
for(const [az,e,d] of [[200,10,28],[180,12,25],[225,12,15],[135,14,17],[90,10,25]]){
  const a=T.MathUtils.degToRad(az), b=T.MathUtils.degToRad(e);
  const eye=new T.Vector3(d*Math.cos(b)*Math.sin(a),3.5+d*Math.sin(b),.6-d*Math.cos(b)*Math.cos(a));
  for(const pt of [[.55,1.2,2.93],[-3.10,1.0,1.03],[2.73,2.85,2.5],[0,5.0,2.05]]){
    const toward=new T.Vector3(...pt).sub(eye);
    const ray=new T.Raycaster(eye,toward.clone().normalize(),.1,toward.length()-.04);
    assert.equal(ray.intersectObject(land,false).length,0,`coastal tall objects do not obscure villa from ${az} at ${pt}`);
  }
}

const coast=buildVilla({manualViewAnimation:true});
const cb=coast.stats();
assert.equal(coast.groups.exterior_neighborhood.userData.style,"malibu","coastal neighborhood is the default");
assert(!coast.group.getObjectByName("neighborhood_static_batch"),"old terrain is not mounted");
assert(cb.triangles<=300000 && cb.drawCalls<=150);
assert.equal(h(MALIBU_POOL.x,MALIBU_POOL.z,[night]),undefined,"no static overlay occludes the animated pool at night");
coast.dispose();
for(const m of group.children){m.geometry.dispose();m.material.dispose();}
console.log("Malibu coast OK:",triangles,"day exterior tris, two daytime opaque batches + optional night;",cb.triangles,"scene tris and",cb.drawCalls,"calls; gate, shoreline, pool and structure checked.");
