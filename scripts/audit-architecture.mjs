import "./canvas-stub.mjs";
import * as T from "three";
import {buildShell} from "../client/src/house/shell.ts";
import {buildRoof} from "../client/src/house/roof.ts";
import {createMaterials} from "../client/src/house/materials.ts";
import {nearbyPairs, projectedOverlap} from "./triangle-overlap.mjs";
const m=createMaterials(2);const mats=new Map(Object.entries(m).map(([k,v])=>[v,k]));
const roots={...buildShell(m),...buildRoof(m)}; const tris=[];
for(const [name,g] of Object.entries(roots)){
  g.updateWorldMatrix(true,false);
  g.children.forEach((o,i)=>{
    if(o.isMesh&&!o.isInstancedMesh) get(o,name+'/'+i);
    else if(o.userData.hideWhenCut) o.children.forEach((c,j)=>{if(c.isMesh&&!c.isInstancedMesh)get(c,name+'/'+i+'.'+j);});
  });
}
function get(o,key){
  o.updateWorldMatrix(true,false);
  const g=o.geometry,index=g.index,p=g.attributes.position; const mat=mats.get(o.material)||o.material.name||o.id;
  key+=':'+mat;
  for(let i=0;i<(index?.count||p.count);i+=3){
    const pts=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(p,index?index.getX(i+j):i+j).applyMatrix4(o.matrixWorld));
    const t=new T.Triangle(...pts); if(t.getArea()<1e-7) continue;
    tris.push({pts,n:t.getNormal(new T.Vector3()),c:t.getMidpoint(new T.Vector3()),box:new T.Box3().setFromPoints(pts).expandByScalar(.0005),key,mat});
  }
}
const overlaps=new Map();
for(const [a,b,d] of nearbyPairs(tris,.0009)){
  if (a.n.dot(b.n)<.99998 || a.pts.some(p=>Math.abs(b.n.dot(p)-b.n.dot(b.c))>.0009)) continue;
  const area=projectedOverlap(a.pts,b.pts,b.n);if(area<.00001)continue;
  const k=[a.key,b.key].sort().join(' ↔ '), prev=overlaps.get(k);
  overlaps.set(k,{area:(prev?.area||0)+area,d:d.toFixed(6), normal:a.n.toArray().map(c=>c.toFixed(1)),point:a.c.toArray().map(c=>c.toFixed(3))});
}
for(const [k,v] of [...overlaps].sort((a,b)=>b[1].area-a[1].area))if(v.area>.0002)console.log(k,JSON.stringify(v));

// High-area co-planar surface pairs in these specific joints are not valid
// structural contacts. Leave 0.002 H² tolerance for tiny buried intersections.
for (const [key, {area}] of overlaps) {
  if (/roof_main|roof_west_low|roof_orangerie|wall_1f_tea_nw|wall_2f_s\//.test(key) && area > .002) {
    throw Error(`Overlapping architecture faces: ${key} (${area.toFixed(5)} H²)`);
  }
}
console.log("Architecture joint depth audit OK");
