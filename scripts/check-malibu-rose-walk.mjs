import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {PaintBatch,malibuShore} from "../client/src/house/malibu.ts";
import {coastalGroundHeight} from "../client/src/house/coastalLife.ts";
import {addRoseWalk,ROSE_POINT} from "../client/src/house/malibuRoseWalk.ts";

const land=new PaintBatch(),night=new PaintBatch();
addRoseWalk(land,night,(x,z)=>coastalGroundHeight(x,z,malibuShore));
// The only remaining night accents belong to the lookout itself.
for(let i=2;i<night.p.length;i+=3)assert(night.p[i]<-23.9,"no lanterns on the approach");
assert(land.p.length/9<=1150 && (land.p.length+night.p.length)/9<=1360);
const walk=land.mesh("promenade",true);
const down=new T.Vector3(0,-1,0);
const height=(x,z,start=1.4)=>new T.Raycaster(new T.Vector3(x,start,z),down).intersectObject(walk,false)[0]?.point.y;
const spine=[[.408,-12.5],[.75,-14.12],[1.21,-16.06],[.51,-18.12],[-.19,-20.22],
  [.035,-21.26],[-.127,-22.2],[-.79,-23.11],[-.94,-23.7],[-1.30,-24.17],[-1.30,-25.60]];
for(const lateral of [-.35,0,.35]){
  let previous;
  for(let i=1;i<spine.length;i++){
    const [x,z]=spine[i-1],[u,v]=spine[i];
    for(let j=0;j<24;j++){
      const y=height(x+(u-x)*j/24+lateral,z+(v-z)*j/24);
      assert(y>.02&&y<.12,"walk stays clear beneath arch");
      if(previous!==undefined)assert(Math.abs(y-previous)<.01,"no steps or gaps");
      previous=y;
    }
  }
}
const {x,z,y}=ROSE_POINT;
assert(height(x,z+1.295,3)>2,"rose arch over entrance");
for(let i=0;i<24;i++){
  const a=i*Math.PI/12;
  assert(Math.abs(height(x+1.30*Math.cos(a),z+1.30*Math.sin(a))-y)<.001,"open deck");
}
walk.geometry.dispose();
walk.material.dispose();
console.log("Continuous walk, open deck and arch; triangles day/night accents:",land.p.length/9,night.p.length/9);
