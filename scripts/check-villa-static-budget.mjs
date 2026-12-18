import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseArgs} from "node:util";
import {buildVilla} from "../client/src/house/index.ts";

import * as T from "three";
import {bindMobileCoastFrustum} from "../client/src/house/coastFrustum.ts";
import {CAMERA_CONFIG, VIEW_CAMERA, coastCamera} from "../client/src/houseConfig.ts";

const metrics=["drawCalls","triangles"];
const modes=["desktop","mobile"];
export function compareVillaBudget(budget, mode, stats, strict=false) {
  const target=budget?.goal, baseline=budget?.knownOverageBaseline?.[mode];
  if(budget?.schema!==1||!modes.includes(mode)||metrics.some(k=>[target?.[k],baseline?.[k],stats?.[k]]
    .some(n=>!Number.isInteger(n)||n<0))) throw Error("Invalid villa static budget or counts");
  return metrics.map(k=>({
    metric:k, actual:stats[k], goal:target[k], baseline:baseline[k],
    // Values already below the goal must stay within the goal. Values
    // over it must not rise above the audited revision in ordinary scene work.
    limit:strict?target[k]:Math.max(target[k],baseline[k]),
  })).map(row=>({...row,overGoal:row.actual>row.goal,passed:row.actual<=row.limit}));
}


function checkCoastFrustum(villa){
  const land=villa.group.getObjectByName("malibu_coastal_static_batch");
  assert(land?.isMesh,"the named land draw still exists");
  const geometry=land.geometry, all=geometry.index.array.slice(), pos=geometry.getAttribute("position");
  const authoredAttributes={...geometry.attributes};
  const originalStats=villa.stats();
  const trim=bindMobileCoastFrustum(land);
  assert(trim,"mobile coast has a cell index");
  const target=new T.Vector3(), bound=new T.Box3();
  const clip=new T.Matrix4(), frustum=new T.Frustum();
  const corners=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
  const triangle=new T.Triangle(...corners), plane=new T.Plane(), observer=new T.Vector3();
  const aspect=390/844;
  const cameras=[
    ["whole house", VIEW_CAMERA.daily, 21],
    ["full coast", coastCamera(aspect), 42],
    ["opposite orbit", {...VIEW_CAMERA.daily,azimuthDeg:VIEW_CAMERA.daily.azimuthDeg+180}, 21],
    ["room", {target:{x:0,y:1.6,z:0}, azimuthDeg:60,elevationDeg:16},5],
  ];
  let near;
  for(const [label, view, radius] of cameras){
    const camera=new T.PerspectiveCamera(view.fov??CAMERA_CONFIG.fov,aspect,.05,142);
    target.set(view.target.x,view.target.y,view.target.z);
    camera.position.setFromSphericalCoords(radius, T.MathUtils.degToRad(90-view.elevationDeg),
      T.MathUtils.degToRad(view.azimuthDeg)).add(target);
    camera.lookAt(target);
    trim(camera,true,false);
    const coarse=geometry.drawRange.count;
    trim(camera,true,true);
    observer.copy(camera.position).applyMatrix4(land.matrixWorld.clone().invert());
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(land.matrixWorld);
    frustum.setFromProjectionMatrix(clip);
    const {count}=geometry.drawRange,out=geometry.index.array;
    let cursor=0;
    for(let i=0;i<all.length;i+=3){
      if(cursor<count&&out[cursor]===all[i]&&out[cursor+1]===all[i+1]&&out[cursor+2]===all[i+2]){
        cursor+=3;continue;
      }
      bound.makeEmpty();
      for(let k=0;k<3;k++){
        corners[k].fromBufferAttribute(pos,all[i+k]);
        bound.expandByPoint(corners[k]);
      }
      triangle.getPlane(plane);
      const outside=frustum.planes.some(p=>corners.every(v=>p.distanceToPoint(v)<-1e-5));
      assert(!frustum.intersectsBox(bound)||outside||plane.distanceToPoint(observer)<-1e-5,
        `No potentially visible front-facing triangle may be omitted (${label}: ${i/3})`);
    }
    assert.equal(cursor,count,"visible indices preserve the authored triangle order");
    assert(count>0&&count<=all.length,"real camera packet count");
    assert(count<=coarse,"settled culling cannot add triangles versus orbit");
    console.log(`Mobile coast ${label}: full ${all.length/3}, orbit ${coarse/3}, settled ${count/3} triangles; one land draw`);
    if(label==="room")near=camera;
  }
  assert(geometry.drawRange.count<all.length*.9,"room view should cut a meaningful amount of coast work");
  const last=geometry.index.version;
  trim(near); assert.equal(geometry.index.version,last,"static camera causes no index upload");
  trim(near,false);
  assert.deepEqual(geometry.index.array,all,"switching out of mobile restores every triangle in original order");
  assert.deepEqual(geometry.attributes,authoredAttributes,"vertex and shader attributes are byte-identical");
  assert.deepEqual(villa.stats(),originalStats,"authored whole-scene draw calls and topology are unchanged");
}

function main() {
  const {values}=parseArgs({options:{strict:{type:"boolean"}}});
  const budget=JSON.parse(readFileSync(new URL("../.aihouse/villa-static-budget.json",import.meta.url),"utf8"));
  assert(/^[a-f0-9]{40}$/.test(budget.measuredFrom),"The existing overage must point to an examined repository revision");
  const fake={...budget.knownOverageBaseline.mobile};
  fake.drawCalls=Math.max(fake.drawCalls,budget.goal.drawCalls)+1;
  assert(compareVillaBudget(budget,"mobile",fake).some(m=>!m.passed),"Gate must detect a real regression");
  const failures=[];
  for(const mode of modes){
    const mobile=mode==="mobile",villa=buildVilla({mobile,lowCostGlass:mobile,manualViewAnimation:true});
    try {
      for(const phase of ["day","night"]){
        villa.setPhase(phase);
        const result=compareVillaBudget(budget,mode,villa.stats(),values.strict);
        for(const row of result){
          const detail=`${mode}/${phase} ${row.metric}: ${row.actual} (original goal ${row.goal}, known baseline ${row.baseline})`;
          if(!row.passed) failures.push(detail);
          else if(row.overGoal) console.warn("KNOWN OVER BUDGET: "+detail);
          else console.log("IN BUDGET: "+detail);
        }
      }
      if(mobile)checkCoastFrustum(villa);
    } finally {villa.dispose();}
  }
  if(failures.length){
    for(const detail of failures)console.error("VILLA STAT BUDGET FAILURE: "+detail);
    process.exitCode=1;
  }
}
if(import.meta.main)main();
