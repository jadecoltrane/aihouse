import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { buildShell } from "../client/src/house/shell.ts";
import { buildFurniture } from "../client/src/house/furniture.ts";
import { createMaterials } from "../client/src/house/materials.ts";
import { OPENING_ACTOR_PLACEMENTS, OPENING_ACTOR_STROLL, openingActorIntent, openingMotionFit } from "../client/src/openingActorPlacement.ts";

const f=buildFurniture(createMaterials(2),{fullCollection:true}).groups;
Object.values(f).forEach(group=>group.updateMatrixWorld(true));
globalThis.self=globalThis;
globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}});
const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const box=()=>new THREE.Box3();
const used=new Set();
for(const entry of OPENING_ACTOR_PLACEMENTS){
  assert(!used.has(entry.id),entry.id);used.add(entry.id);
  const file=fs.readFileSync(new URL(`../assets/models/${entry.id}.glb`,import.meta.url));
  const data=await loader.parseAsync(Uint8Array.from(file).buffer,"");
  const actor=new THREE.Group();actor.position.set(entry.x,entry.y,entry.z);actor.rotation.y=entry.yaw;actor.add(data.scene);
  const contact=box(),vertices=[];
  data.scene.traverse(node=>{if(node.isMesh)vertices.push(node);});
  const clips=entry.clips.map(name=>data.animations.find(clip=>clip.name===name));
  assert(clips.every(Boolean),entry.id+" clip manifest");
  assert(clips.every(clip=>clip.duration>0),entry.id+" non-empty clip");
  const mixer=new THREE.AnimationMixer(data.scene);
  for(const clip of clips){
    mixer.stopAllAction();mixer.clipAction(clip).reset().play();
    const bounds=box();
    for(let n=0;n<=12;n++){
      mixer.setTime(clip.duration*n/13);
      actor.updateMatrixWorld(true);
      for(const node of vertices){
        if(node.isSkinnedMesh){node.skeleton.update();node.computeBoundingBox();}
      }
      bounds.union(box().setFromObject(actor,true));
    }
    contact.union(bounds);
    assert(contact.min.y>=entry.y-.075 && contact.min.y<=entry.y+.18,entry.id+" close to planned standing/sitting plane "+contact.min.y);
  }
  const candidates=[];
  f["furn_"+entry.floor[1]+"f"].traverse(node=>{
    if(!node.isMesh)return;
    const b=box().setFromObject(node,true);
    if(b.max.y<entry.y+.040||b.max.y<b.min.y||!b.intersectsBox(contact))return;
    candidates.push([node.name||node.parent.name,b.min.toArray(),b.max.toArray()]);
  });
  if(entry.id==="gpt"){
    assert(candidates.every(([name])=>name.startsWith("studio_")), "No props outside GPT's chair/desk contact zone");
  }else{
    assert(Math.abs(contact.min.y-entry.y)<.001,"Standing feet should align with floor");
    assert.deepEqual(candidates,[],entry.id+" at a clear standing station, not clipping furniture");
  }
  console.log(entry.id,entry.clips,contact.min.toArray(),contact.max.toArray());
}
const walk=OPENING_ACTOR_STROLL;
const bytes=fs.readFileSync(new URL(`../assets/models/${walk.id}.glb`,import.meta.url));
const asset=await loader.parseAsync(Uint8Array.from(bytes).buffer,"");
const walking=asset.animations.find(c=>c.name===walk.clip);
assert(Math.abs(walking.duration-walk.durationSeconds)<.004,"sample at the real clip cadence");
const root=new THREE.Group();root.rotation.y=walk.yaw;root.add(asset.scene);
const mixer=new THREE.AnimationMixer(asset.scene);
mixer.clipAction(walking).setLoop(THREE.LoopOnce,1).play();
const shell=buildShell(createMaterials(2));
const slab=shell.slab_1f;
slab.updateMatrixWorld(true);
const world=new THREE.Vector3(),ground=new THREE.Vector3(0,-1,0);
const blockers=[];
for(const group of [f.furn_1f,shell.part_1f_int]){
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
for(let i=0;i<=60;i++){
  const t=i/60;
  mixer.setTime(Math.min(walking.duration-1e-6,t*walking.duration));
  root.position.lerpVectors(begin,end,t);root.updateMatrixWorld(true);
  asset.scene.traverse(node=>{if(node.isSkinnedMesh){node.skeleton.update();node.computeBoundingBox();}});
  const body=box().setFromObject(root,true);
  assert(body.min.y>=walk.start.y-.045&&body.min.y<walk.start.y+.11,"reasonable verified foot contact "+body.min.y);
  assert(!blockers.some(([,b])=>b.intersectsBox(body)),JSON.stringify(blockers.filter(([,b])=>b.intersectsBox(body)).map(([name])=>name)));
  const hit=new THREE.Raycaster(world.copy(root.position).add(new THREE.Vector3(0,.25,0)),ground).intersectObject(slab,true)[0];
  assert(hit&&Math.abs(hit.point.y-walk.start.y)<.017,"supported by same continuous floor");
}
console.log(walk.id,"walk sweep: 61 poses, continuous slab, no obstacles");
assert.equal(used.size,4);
assert.equal(openingActorIntent("grok").mode,"routine");
const move={actorId:"grok",requestId:"new",destinationId:"studio"};
assert.equal(openingActorIntent("grok",move,"old").mode,"awaiting-route");
assert.equal(openingActorIntent("grok",move,"new").mode,"explicit");
assert.equal(openingActorIntent("gpt",move,"new").mode,"routine");

const contact={x:0,y:.45,z:1,seatTarget:{x:0,y:.75,z:.5},lieTarget:{x:0,y:.81,z:.5}};
assert.deepEqual(openingMotionFit("Walk"),{state:"navigation",clip:"Walk"});
assert.equal(openingMotionFit("Bath",contact).because,"no-source-clip");
assert.equal(openingMotionFit("Sleep",contact).contact.kind,"lie");
assert.equal(openingMotionFit("Sit",contact).contact.kind,"seat");
assert.equal(openingMotionFit("Eat",contact).because,"missing-contact");
assert.equal(openingMotionFit("Eat",{...contact,interactTarget:{x:0,y:.95,z:0}}).contact.kind,"meal");
