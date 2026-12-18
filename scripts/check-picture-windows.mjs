import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as THREE from "three";
import {createMaterials} from "../client/src/house/materials.ts";
import {buildCourtyard} from "../client/src/house/courtyard.ts";
import {buildShell} from "../client/src/house/shell.ts";
import {WINDOWS} from "../client/src/house/villaConfig.ts";

export function checkPictureWindows(m,shell){
  const v=(x,y,z)=>new THREE.Vector3(x,y,z);
  for(const [id,name,dir] of [
   ["w1f_s_dining","wall_1f_s","south"],
   ["w2f_w_studio","wall_2f_w","west"],
  ]){
   const w=WINDOWS.find(w=>w.id===id); const g=shell[name];g.updateMatrixWorld(true);
   const hits=(offset,y)=>new THREE.Raycaster(
    dir==="south"?v(w.center+offset,y,3.55):v(-4.17,y,w.center+offset),
    dir==="south"?v(0,0,-1):v(1,0,0),0,.85,
   ).intersectObject(g,true);
   const y=w.sillY+.15; const side=w.width/2-.07;
   for(const dx of [-side,-.32,0,.32,side]){
    for(const level of [y,w.sillY+.50,w.sillY+.95]){
     const hs=hits(dx,level);
     const glazed=hs.filter(h=>h.object.material===m.glass);
     const dressingTrim=o=>dir==="south"&&(o.parent.name==="dressing_garden_window_grid"||o.material===m.curtainPink);
     assert.equal(new Set(glazed.map(h=>h.object)).size,1,id+" single pane");
     assert(hs.every(h=>h.object.material===m.glass||dressingTrim(h.object)),id+" clear opening "+dx+" "+level);
    }
   }
   for(const [offset,Y] of [[0,w.sillY-.07],[w.width/2+.085,y],[0,w.sillY+w.height+.08]]) {
    assert(hits(offset,Y).some(h=>h.object.material===m.wall),id+" surrounding masonry");
   }
   const nearTopEdge=hits(side,w.sillY+w.height-.07);
   assert(nearTopEdge.some(h=>h.object.material===m.wall),id+" has a true shallow arch");
   if(dir==="west"){
     const bars=g.getObjectsByProperty("name","west_studio_mullion");
     assert.equal(bars.length,2);
     for(const side of [-1,1]){
       assert(hits(side*w.width/6,y).some(h=>bars.includes(h.object)));
       assert(hits(side*w.width/6,w.sillY+w.height-.11).some(h=>bars.includes(h.object)));
     }
     for(const [name,n] of [["arch",1],["shutter",2],["roundel",1],["rose",9],["planter",1]]){
       const parts=g.getObjectsByProperty("name","west_studio_"+name);
       assert.equal(parts.length,n);
       assert(parts.every(o=>o.parent.userData.hideWhenCut));
       if(name==="rose")assert(parts.every(o=>new THREE.Box3().setFromObject(o,true).max.y<w.sillY));
     }
   }
   assert(hits(0,w.sillY+w.height-.08).some(h=>h.object.material===m.glass),"opening retained at center top");
  }
  const {courtyard}=buildCourtyard(m,true);
  courtyard.updateMatrixWorld(true);
  const canopy=courtyard.getObjectByName("west_tiled_canopy");
  assert(canopy && canopy.material===m.roof);
  const roofY=(x,z)=>new THREE.Raycaster(v(x,3.30,z),v(0,-1,0),0,1).intersectObject(canopy)[0]?.point.y;
  for(const z of [-2.85,-1.25,-.50,.35]){
    const high=roofY(-3.675,z),low=roofY(-5.15,z);
    assert(high>3 && high<3.15 && low>2.56 && low<2.72 && high-low>.38,"continuous west-draining tiled slope reaches masonry");
  }
  for(const z of [-2.85,-1.25,.35]){
    const atPost=new THREE.Raycaster(v(-4.95,3.2,z),v(0,-1,0),0,.96).intersectObject(courtyard,true);
    assert(atPost[0]?.object===canopy && atPost.filter(hit=>hit.object.material===m.trim).length>=2,"post and carrying beam under slope");
  }
  console.log("Picture windows OK: low sightlines, clear pane, masonry piers and head profiles");
}

if(import.meta.main){
  const m=createMaterials(2);
  checkPictureWindows(m,buildShell(m));
}
