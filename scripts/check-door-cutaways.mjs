import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {buildVilla} from "../client/src/house/index.ts";

const v=buildVilla({manualViewAnimation:true});
const batches=v.group.children.filter(o=>o.userData.wallRanges);
const doors=[
  // supporting wall, ray axis, plane, probe offsets across opening, azimuth
  ["wall_1f_s","z",2.90,[.15,.32,.55,.78,.95],180],
  ["wall_1f_w","x",-3.60,[-.85,-.69,-.5,-.2],270],
  ["wall_1f_n_e","z",-2.90,[1.74,2.26],0],
  ["wall_1f_tea_nw","z",-5.15,[1.43,1.75,1.86,2.15],0],
  ["wall_2f_s","z",2.90,[1.98,2.305,2.35,2.395,2.71],180],
  ["wall_2f_s","x",-1.20,[1.31,1.58,1.65,1.72,1.99],180],
];
const finish=ms=>{v.advanceView(performance.now()+ms);v.group.updateMatrixWorld(true)};
for(const [key,axis,plane,offsets,az] of doors){
  const wall=v.groups[key],targets=[wall,...batches];
  function hit(s,h){
    const y=wall.position.y+h*wall.scale.y;
    const p=axis==="z"?new T.Vector3(s,y,plane):new T.Vector3(plane,y,s);
    const d=axis==="z"?new T.Vector3(0,0,1):new T.Vector3(1,0,0);
    for(const sign of [-1,1]){
      const ray=new T.Raycaster(p.clone().addScaledVector(d,-sign*.19),d.clone().multiplyScalar(sign),0,.38);
      if(ray.intersectObjects(targets,true).some(({object})=>{
        for(let n=object;n;n=n.parent)if(!n.visible)return false;
        return true;
      }))return true;
    }
    return false;
  }
  const full=()=>{
    v.setView("show");finish(600);
    assert(wall.visible&&wall.scale.y===1&&wall.userData.sinkAmount===0);
    assert(hit(offsets[0],2.38),key+" full door head");
    assert(hit(offsets[0],1.12),key+" full leaf");
  };
  full();
  v.setView("open");v.setAzimuth(az);
  // 墙面统一整页下沉收起（不压扁）：过渡中保持形状下沉平滑淡出，
  // 到底隐藏，门洞完全让开；升回后完整几何恢复。
  finish(10);
  assert(wall.visible&&wall.scale.y===1&&wall.userData.sinkAmount>0,key+" must sink as one rigid page, never shrink");
  finish(600);
  assert(!wall.visible&&wall.scale.y===1&&wall.userData.sinkAmount===1,key+" hidden after sinking");
  for(const s of offsets)for(const h of [.17,.95,1.32,1.83,2.16,2.38,2.50]){
    assert(!hit(s,h),key+" blocked at "+[axis,s,h]);
  }
  if(axis==="x"&&plane===-1.2)assert(!hit(.625,.95)&&!hit(2.675,.95),"fixed terrace glass sinks with the whole south page");
  full();
}
console.log("All six exterior openings clear after whole-page sink; shape preserved, full geometry returns.");
v.dispose();
