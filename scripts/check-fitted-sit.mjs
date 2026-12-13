import assert from "node:assert/strict";
import * as T from "three";
import {readFile} from "node:fs/promises";
import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";
import {MeshoptDecoder} from "three/addons/libs/meshopt_decoder.module.js";
import {fittedSeatWindow,GEMINI_DINING_SIT as fit} from "../client/src/fittedSeatClips.ts";
import {ROUND_DINING} from "../client/src/house/firstFloorLayout.ts";

globalThis.self??=globalThis;
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  .register(()=>({name:"fitted-sit-no-textures",loadTexture:()=>Promise.resolve(new T.DataTexture())}));
const file=await readFile(new URL("../"+fit.model,import.meta.url));
const {scene,animations}=await loader.parseAsync(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),"");
assert.equal(ROUND_DINING.seats.find(s=>s.member===fit.member).id,fit.slot);
assert.equal(fittedSeatWindow("gemini","living_sofa_m",animations),undefined);
assert.equal(fittedSeatWindow("grok",fit.slot,animations),undefined);
const selection=fittedSeatWindow(fit.member,fit.slot,animations);assert(selection);
assert(Math.abs(selection.to-selection.from-1.8)<1e-9);
const pull=scene.getObjectByName("Pull");assert(pull);
const stage=scene.getObjectByName("Promenade");assert(stage);
const animator=new T.AnimationMixer(scene),clips=name=>animations.find(c=>c.name===name);
const a=animator.clipAction(clips(selection.clip)).setLoop(T.LoopOnce,1);
a.clampWhenFinished=true;a.play();a.time=selection.from;animator.update(0);
assert(Math.abs(pull.position.z+selection.initialChairPull)<.001,"chair starts in an externally confirmed pulled pose");
assert(Math.abs(stage.position.z+selection.initialChairPull)<.001,"actor stands at the authored entry, not an arbitrary Idle root");
let finished=0;animator.addEventListener("finished",e=>{if(e.action===a)finished++;});
for(let i=0;i<181;i++)animator.update(.010);
assert.equal(finished,1);assert(Math.abs(pull.position.z)<.0001);
scene.updateMatrixWorld(true);
const skinned=[];scene.traverse(n=>{if(n.isSkinnedMesh)skinned.push(n);});
function capture(){return skinned.map(n=>{
 n.skeleton.update();
 return Array.from({length:n.geometry.attributes.position.count},(_,i)=>n.getVertexPosition(i,new T.Vector3()).applyMatrix4(n.matrixWorld));
});}
const end=capture();a.stop();animator.clipAction(clips(selection.idle)).reset().play();animator.update(0);scene.updateMatrixWorld(true);
const start=capture();
let dev=0; for(const [i,mesh] of end.entries())for(const [j,p] of mesh.entries())dev=Math.max(dev,p.distanceTo(start[i][j]));
assert(dev<1e-5,"seated loop matches transition endpoint without a pose snap");
console.log("Verified Gemini own dining chair only: a fixed 1.80s stand-to-seat transition joins the original seated loop.",dev);
