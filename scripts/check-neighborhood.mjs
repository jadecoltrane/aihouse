import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import { buildNeighborhood } from "../client/src/house/neighborhood.ts";
import { RIVER, riverShift } from "../client/src/house/riverfront.ts";
import { buildVilla } from "../client/src/house/index.ts";

const world=buildNeighborhood();
assert.equal(world.children.length,1,"props and continuous terrain share a single batch");
const mesh=world.children[0];
assert.equal(mesh.castShadow,false);
assert.equal(mesh.material.vertexColors,true);
assert.equal(mesh.material.isMeshLambertMaterial,true,"one lightweight opaque town material");
const attrs=mesh.geometry.attributes;
assert.equal(attrs.position.count,attrs.color.count);
const tris=mesh.geometry.index.count/3;
assert(tris <= 34000,`bounded surroundings triangle budget: ${tris}`);
assert(attrs.position.count < mesh.geometry.index.count*.81,"indexed exterior keeps vertex upload bounded");
assert(!mesh.material.transparent && !mesh.castShadow,"water and props cost no additional transparency or shadow pass");
assert(attrs.color.array.every(Number.isFinite));
world.updateMatrixWorld(true);
const hits=(x,z)=>new T.Raycaster(new T.Vector3(x,15,z),new T.Vector3(0,-1,0)).intersectObject(mesh,false).map(h=>h.point.y);
const hit=(x,z)=>hits(x,z)[0];
const near=(a,b,e=.001)=>Math.abs(a-b)<e;
for (const x of [-.25,-.19,.55,1.26,1.35]){
  assert(near(hit(x,7.151),.05),`limestone matches existing gate approach at x=${x}`);
}
assert(near(hit(-.61,7.16),.016)&&near(hit(1.56,7.16),.016),"the surrounding ground stays off the gate approach");
for (const z of [7.40,8.36,8.62,9.02])for (const x of [-.18,.55,1.28]){
  assert(near(hit(x,z),.05,.019),"gate stays a clear walkable route");
}
for (const [x,z] of [[-6.7,5.5],[-9,4],[-10.5,7.9],[-14,8],[-17,6.2]]){
  assert(hit(x,z)<.62,"southwest viewing corridor has no tall objects");
}
for (const x of [-4,0,4,7,12]){
  for(const z of [10.60,11.35,12.343])assert(near(hit(x,z),.05,.006),"the cross street is continuous");
  assert(near(hit(x,12.63),.074,.012),"sidewalk meets street beside the shop fronts");
}
for (const [x,z] of [[.40,9.95],[.40,10.56],[.40,10.60],[7.76,10.52],[7.80,-9.5]])
  assert(near(hit(x,z),.05,.008),"gate lane and side road reach the junctions without a barrier");
const {west,east,water,deck,landing0,landing1}=RIVER;
for(const x of [-14.88,-13.39,-12.08,-10.42,-9.50])for(const z of [-20.2,-12.6,-8.9,-4,3.81,6.01,9.86,13.64,19.73]){
  assert(near(hit(x,z),water,.004),`hole through terrain under continuous canal at ${x},${z}`);
}
for(const z of [-10.5,-9.7,-7.1,-4.5,-2.4,-.2,.75,2.5,4.5,6.5,8.34,9.4])
  for(const x of [-8.86,-8.56,-8.22,-7.97])
    assert(near(hit(x,z),deck,.019),`four samples across monotone clear promenade at ${x},${z}`);
assert(near(hit(-9.11,(landing0+landing1)/2),deck),"deck rail opens to jetty");
assert(hit(-9.11,2)>deck+.22,"low white rail protects the continuous quay");
assert(near(hit(-10.61,-.33),deck),"wood pier walks out over river");
assert(hit(-10.5,-1.75)>water+.02 && hit(-10.68,1.03)>water+.02,"separate above-water open boat hulls beside landing");
for(const z of [10.72,11.38,12.21]){
  assert(hit((west+east)/2,z)>.58,"shared front road bridge sits above river");
  assert(near(hit(west-.898,z),.05,.012) && near(hit(east+.898,z),.05,.010),
    "each bridge approach connects to old ashlar street");
}
const crown=(x,z)=>Math.max(...[-.42,0,.42].flatMap(dx=>[-.42,0,.42].map(dz=>hit(x+dx,z+dz)??0)));
for(const [x,z] of [[-16.85,-12.46],[-16.75,-3.67],[-7.81,-13.13],[15.54,-3.60],[-6.29,-16.39]])
  assert(crown(x,z)>1.75,"groves are planted real canopies over ground");
assert(crown(-5.82,17.19)>2.75,"foreground roadside blossom is a real taller canopy");
const trunk=new T.Raycaster(new T.Vector3(-6.30,.84,17.18),new T.Vector3(1,0,0),0,.9).intersectObject(mesh,false);
assert(trunk.length>0 && Math.abs(trunk[0].point.x+5.82)<.10,"foreground shade has a recognizable rooted trunk");
for(const [x,z] of [[23,-12],[28,-4],[32,4],[37,13]]) assert(hit(x,z)>.70,"low hills behind the outer village");
for(const z of [-46,-40,-37,-35.3,-31.1,-29,-26.0,-23,-20,20,25,27.2,31.9,33,35,41,44.5]){
  const bend=riverShift(z);
  for(const f of [.014,.07,.16,.5,.84,.93,.986]){
    const x=west+(east-west)*f+bend;
    assert(near(hits(x,z).find(y=>y<.50),water,.004),`no land or quay clip across water at ${x}, ${z}`);
    assert(near(hit(x,z),water,.004)||((f<.02||f>.98)&&hit(x,z)>1.2),"only tree canopy may overhang very edge of far bank");
  }
  for(const x of [west+bend-.16,east+bend+.16])
    assert(hit(x,z)>water+.09,"land meets each curved water edge");
}
assert(near(riverShift(-19.8),0)&&near(riverShift(19.8),0),"existing near stretch and fixed landmarks are undistorted");
assert(!hits(-12.2,-45).some(y=>near(y,water,.004))&&!hits(-12.2,44).some(y=>near(y,water,.004)),
  "no original straight water surface under the hills at either bend");
assert(near(hit(-6.88,0),.016)&&near(hit(-6.88,6.9),.016),"river structures stay west of original garden/fence");
for (const [x,z] of [[3.63,14.8],[6.71,15.1],[11.01,4.5],[-6.38,-11.2]])assert(hit(x,z)>1.1,"building clusters line the streets");
assert(hit(.55,14.91)<.50,"centre vista stays clear of buildings");

for(const [az,e,d] of [[200,10,28],[180,12,25],[225,12,15],[135,14,17],[90,10,25]]){
  const a=T.MathUtils.degToRad(az), b=T.MathUtils.degToRad(e);
  const eye=new T.Vector3(d*Math.cos(b)*Math.sin(a),3.5+d*Math.sin(b),.6-d*Math.cos(b)*Math.cos(a));
  for(const pt of [[.55,1.2,2.93],[-3.10,1.0,1.03],[2.73,2.85,2.5],[0,5.0,2.05]]){
    const ray=new T.Vector3(...pt).sub(eye);
    const intersections=new T.Raycaster(eye,ray.clone().normalize(),.10,ray.length()-.04).intersectObject(mesh,false);
    assert.equal(intersections.length,0,`town object does not obscure villa from azimuth ${az} at ${pt}`);
  }
}

globalThis.requestAnimationFrame=()=>0;globalThis.cancelAnimationFrame=()=>{};
const v=buildVilla();
assert.equal(v.groups.exterior_neighborhood.children.length,1);
assert.equal(v.group.getObjectByName("sky_dome"),undefined);
assert(v.stats().drawCalls<150 && v.stats().triangles<300000);
v.dispose();
console.log("Neighborhood OK: exact gate connection, walkable cross streets, low clustered town, one opaque Lambert batch;",tris,"triangles;",attrs.position.count,"uploaded vertices.");
