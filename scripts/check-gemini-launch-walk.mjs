import "./canvas-stub.mjs";
import {prepareResidentMotion} from "../client/src/residentWalk.ts";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { buildShell } from "../client/src/house/shell.ts";
import { buildFurniture } from "../client/src/house/furniture.ts";
import { createMaterials } from "../client/src/house/materials.ts";
import { OPENING_ACTOR_STROLL, OPENING_ACTOR_STROLLS } from "../client/src/openingActorPlacement.ts";

const f=buildFurniture(createMaterials(2),{fullCollection:true}).groups;
Object.values(f).forEach(group=>group.updateMatrixWorld(true));
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const box=()=>new THREE.Box3();
const walk=OPENING_ACTOR_STROLLS.find(p=>p.id==="gemini");
assert(walk);
const bytes=fs.readFileSync(new URL(`../assets/models/${walk.id}.glb`,import.meta.url));
const asset=await loader.parseAsync(Uint8Array.from(bytes).buffer,"");
const prepared=prepareResidentMotion(walk.id,asset.animations,asset.scene);
assert(prepared!==asset.animations);
const walking=prepared.find(c=>c.name===walk.clip);
assert(walking);
assert(Math.abs(walking.duration-walk.durationSeconds)<.004,"sample at the real clip cadence");
const root=new THREE.Group();root.rotation.y=walk.yaw;root.add(asset.scene);
const mixer=new THREE.AnimationMixer(asset.scene);
mixer.clipAction(walking).setLoop(THREE.LoopOnce,1).play();
const shell=buildShell(createMaterials(2));
const slab=shell.slab_1f;
slab.updateMatrixWorld(true);
const world=new THREE.Vector3(),ground=new THREE.Vector3(0,-1,0);
const blockers=[];
for(const group of [f.furn_1f,shell.part_1f_int,...Object.entries(shell).filter(([key])=>key.startsWith("wall_1f")).map(([,group])=>group)]){
  group.updateMatrixWorld(true);
  group.traverse(mesh=>{
    if(mesh.isMesh){
      const b=box().setFromObject(mesh,true);
      if(b.max.y>walk.start.y+.065&&b.min.y<walk.start.y+1.2)blockers.push([mesh.name,b]);
    }
  });
}
const begin=new THREE.Vector3(walk.start.x,walk.start.y,walk.start.z);
const end=new THREE.Vector3(walk.end.x,walk.end.y,walk.end.z);
let separation=Infinity;
const sampledY=[];
for(let i=0;i<=96;i++){
  const t=i/96;
  mixer.setTime(Math.min(walking.duration-1e-6,t*walking.duration));
  root.position.lerpVectors(begin,end,t);root.updateMatrixWorld(true);
  asset.scene.traverse(node=>{if(node.isSkinnedMesh){node.skeleton.update();node.computeBoundingBox();}});
  const body=box().setFromObject(root,true);
  sampledY.push(body.min.y);
  for(let j=0;j<=60;j++){const u=j/60,c=OPENING_ACTOR_STROLL;separation=Math.min(separation,Math.hypot(root.position.x-(c.start.x+(c.end.x-c.start.x)*u),root.position.z-(c.start.z+(c.end.z-c.start.z)*u)));}
  assert(body.min.y>=walk.start.y-.045&&body.min.y<walk.start.y+.11,"reasonable verified foot contact "+body.min.y);
  assert(!blockers.some(([,b])=>b.intersectsBox(body)),JSON.stringify(blockers.filter(([,b])=>b.intersectsBox(body)).map(([name])=>name)));
  const hit=new THREE.Raycaster(world.copy(root.position).add(new THREE.Vector3(0,.25,0)),ground).intersectObject(slab,true)[0];
  assert(hit&&Math.abs(hit.point.y-walk.start.y)<.017,"supported by same continuous floor");
}
assert(separation>1.5);
console.log(walk.id,"corrected walk sweep: 97 poses, continuous slab, no obstacles", {separation,minFoot:Math.min(...sampledY),maxFoot:Math.max(...sampledY),angle:walk.yaw});

