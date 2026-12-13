import assert from "node:assert/strict";
import * as T from "three";
import {readFile} from "node:fs/promises";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {prepareResidentMotion} from "../client/src/residentWalk.ts";

globalThis.self ??= globalThis;
const loader=new GLTFLoader().register(()=>({name:"geometry-test-no-textures",loadTexture:()=>Promise.resolve(new T.DataTexture())}));
const rigs=await Promise.all(["chii","gemini","gpt","grok"].map(async member=>{
  const file=await readFile(new URL(`../assets/models/${member}.glb`,import.meta.url));
  const bytes=file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength);
  return [member,await loader.parseAsync(bytes,""),member==="gemini"?await loader.parseAsync(bytes,""):null];
}));
const p=(o,name)=>o.getObjectByName(name).getWorldPosition(new T.Vector3());
const v=(o,i)=>o.getVertexPosition(i,new T.Vector3()).applyMatrix4(o.matrixWorld);
const q=(o,name)=>o.getObjectByName(name).getWorldQuaternion(new T.Quaternion());
function player(scene,clip){
  const m=new T.AnimationMixer(scene),a=m.clipAction(clip).setLoop(T.LoopOnce,1);
  a.clampWhenFinished=true;a.play();
  return { sample:f=>{m.setTime(clip.duration*f);scene.updateMatrixWorld(true);},stop(){a.stop();m.uncacheRoot(scene);} };
}
for(const [member,original,working] of rigs){
  const {scene,animations}=working??original;
  const clips=prepareResidentMotion(member,animations,scene);
  assert.equal(clips===animations,member!=="gemini");
  if(!working)continue;
  const before=original.scene;
  let floorDelta=0,ankleDelta=0,soleMin=1,angleMin=180,rawMin=180;
  const footwear=[];
  before.updateMatrixWorld(true);
  before.traverse(o=>{
    if(!o.isSkinnedMesh||!o.name.startsWith("Body"))return;
    const {skinIndex,skinWeight,position}=o.geometry.attributes;
    for(let i=0;i<position.count;i++){
      if(v(o,i).y>.031)continue;
      let weight=0;
      for(let k=0;k<4;k++){
        const n=o.skeleton.bones[skinIndex.getComponent(i,k)]?.name??"";
        if(/_(Foot|ToeBase)$/.test(n))weight+=skinWeight.getComponent(i,k);
      }
      if(weight>.94)footwear.push([o,scene.getObjectByName(o.name),i]);
    }
  });
  assert(footwear.length>=45);
  for(const source of original.animations){
    const target=clips.find(c=>c.name===source.name);
    assert(target&&target.duration===source.duration);
    const A=player(before,source),B=player(scene,target),walk=source.name==="Walk",steps=walk?240:18;
    for(let i=0;i<=steps;i++){
      A.sample(i/steps);B.sample(i/steps);
      const hipShift=p(scene,"Hip").sub(p(before,"Hip"));
      assert(Math.abs(hipShift.x)<1e-6&&Math.abs(hipShift.z)<1e-6&&hipShift.y>=-1e-6&&hipShift.y<=.0101);
      for(const name of ["Outer_Skirt","Hair_and_Cat_Ears"]){
        const x=before.getObjectByName(name),y=scene.getObjectByName(name);
        for(let k=0;k<x.geometry.attributes.position.count;k+=walk?4:14){
          assert(v(x,k).add(hipShift).distanceTo(v(y,k))<1e-6,`${source.name}: ${name} shape changed`);
        }
      }
      for(const side of ["L","R"]){
        const names=["Thigh","Calf","Foot"].map(x=>side+"_"+x);
        const chain=o=>names.map(n=>p(o,n)),a=chain(before),b=chain(scene);
        for(let k=0;k<2;k++)assert(Math.abs(a[k].distanceTo(a[k+1])-b[k].distanceTo(b[k+1]))<1e-6);
        if(walk){
          assert(q(before,names[2]).angleTo(q(scene,names[2]))<.0014);
          ankleDelta=Math.max(ankleDelta,a[2].distanceTo(b[2]));
          const knee=([h,k,f])=>T.MathUtils.radToDeg(k.clone().sub(h).angleTo(f.clone().sub(k)));
          angleMin=Math.min(angleMin,knee(b));rawMin=Math.min(rawMin,knee(a));
        }else for(let k=0;k<3;k++)assert(a[k].distanceTo(b[k])<1e-6);
      }
      if(walk){
        const a=Math.min(...footwear.map(([o,_,k])=>v(o,k).y));
        const b=Math.min(...footwear.map(([_,o,k])=>v(o,k).y));
        floorDelta=Math.max(floorDelta,Math.abs(a-b));soleMin=Math.min(soleMin,b);
      }
    }
    A.stop();B.stop();
  }
  assert(ankleDelta<.00035&&floorDelta<.0004&&soleMin>-.001,
    "published floor-support constraints");
  assert(angleMin>=10&&angleMin<=14&&rawMin>20,"forward extension without a locked knee");
  console.log({member,verifiedClips:clips.length,shoeVertices:footwear.length,rawMin,angleMin,ankleDelta,floorDelta,soleMin});
}
