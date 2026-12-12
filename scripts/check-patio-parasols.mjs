import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import { createMaterials } from "../client/src/house/materials.ts";
import { buildCourtyardDecor } from "../client/src/house/courtyardDecor.ts";
import { buildMalibuNeighborhood } from "../client/src/house/malibu.ts";
const garden=buildCourtyardDecor(createMaterials(2),true).groups.furn_courtyard;
garden.updateMatrixWorld(true);
const tea=garden.getObjectByName("garden_parasol_ivory_ruffle");assert(tea);
const hood=tea.getObjectByName("ivory_canopy"),edge=tea.getObjectByName("scalloped_hem"),fringe=tea.getObjectByName("tassel_fringe");
assert(hood&&edge&&fringe);
assert.equal(hood.material.color.getHex(),0xfff6e5);
const hoodBox=new T.Box3().setFromObject(hood,true),edgeBox=new T.Box3().setFromObject(edge,true),fringeBox=new T.Box3().setFromObject(fringe,true);
assert(hoodBox.max.y>2.39&&edgeBox.min.y>1.86&&fringeBox.min.y>1.78&&fringeBox.min.y<edgeBox.min.y);
assert(hoodBox.getSize(new T.Vector3()).x>2.1,"shades the whole tea table");
const shore=buildMalibuNeighborhood(),geom=shore.children[0].geometry;
const verts=geom.getAttribute("position"),tints=geom.getAttribute("color");
const azure=new T.Color(0x77d9cd);
for(const [x,z] of [[8.84,7.12],[13.14,7.16]]){
 const blue=[];
 for(let i=0;i<verts.count;i++){
   if(Math.hypot(verts.getX(i)-x,verts.getZ(i)-z)>1.0||verts.getY(i)<1.12)continue;
   if(Math.hypot(tints.getX(i)-azure.r,tints.getY(i)-azure.g,tints.getZ(i)-azure.b)<1e-6)blue.push(verts.getY(i));
 }
 assert(blue.length>=16,"each beach parasol has wide turquoise panels");
 assert(Math.max(...blue)-Math.min(...blue)>.40,"seaward brim is angled distinctly");
 assert(Math.min(...blue)>1.19,"inclined canopy clears the lounger and deck");
}
console.log("Tea parasol: ivory ruffle and fringe; pool: two wide-striped turquoise and white tilted shades.");
