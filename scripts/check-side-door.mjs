import "./canvas-stub.mjs";
import assert from "node:assert/strict";
import * as T from "three";
import {createMaterials} from "../client/src/house/materials.ts";
import {buildShell} from "../client/src/house/shell.ts";
import {FLOOR_Y, DOOR_H} from "../client/src/house/villaConfig.ts";

const bounds=o=>new T.Box3().setFromObject(o,true);
const m=createMaterials(2,true);
const wall=buildShell(m).wall_1f_w;
wall.updateMatrixWorld(true);
const decor=wall.children.find(c=>c.userData.hideWhenCut);
assert(decor,"west wall keeps its cut decor group");
const headAbs=FLOOR_Y.f1+DOOR_H; // 侧门门头绝对高 2.30

// 1) 门顶壁灯已撤：门头之上、门洞中线附近不再有 lampWarm/brassMatte 件。
const lampParts=[];
decor.traverse(o=>{
  if(!(o instanceof T.Mesh)||(o.material!==m.lampWarm&&o.material!==m.brassMatte))return;
  const b=bounds(o);
  if(b.min.y>headAbs&&b.min.z>-0.62&&b.max.z<-0.38&&b.max.x<-3.66) lampParts.push(o);
});
assert.equal(lampParts.length,0,"no wall lantern above the side door");

// 门区（门洞 z -1.0~0.0、门头以下、外皮以西）的全部网格。
const doorMeshes=[];
decor.traverse(o=>{
  if(!(o instanceof T.Mesh))return;
  const b=bounds(o),c=b.getCenter(new T.Vector3());
  if(c.z>-1.0&&c.z<0.0&&b.max.y<=headAbs+0.1&&b.min.x<-3.58) doorMeshes.push({o,b,c});
});
assert(doorMeshes.length>10,"side door assembly present");

// 2) 门框材质：专用暖奶白 #FFF7ED＋同色自发光 0.04~0.06；门区不再有石材芯板。
assert.equal(m.sideDoorCream.color.getHex(),0xfff7ed,"frame cream is #FFF7ED");
assert.equal(m.sideDoorCream.emissive.getHex(),0xfff7ed,"frame emissive matches its colour");
assert(m.sideDoorCream.emissiveIntensity>=0.04&&m.sideDoorCream.emissiveIntensity<=0.06,
  "frame emissive base sits in 0.04~0.06");
assert(doorMeshes.some(p=>p.o.material===m.sideDoorCream),"cream frame pieces present");
assert(!doorMeshes.some(p=>p.o.material===m.stone),"no dirty stone left in the door leaf");

// 3) 下半门板：浅干枯玫瑰米粉 #E8CFCB（2026-12-14 南法配色替换 #FADBE2），顶边咬入中横档（≥ rel 0.78），破缝已堵。
assert.equal(m.sideDoorPink.color.getHex(),0xe8cfcb,"panel pink is #E8CFCB");
assert(m.sideDoorPink.emissiveIntensity>=0.04&&m.sideDoorPink.emissiveIntensity<=0.06,
  "panel emissive base sits in 0.04~0.06");
const panel=doorMeshes.find(p=>p.o.material===m.sideDoorPink);
assert(panel,"pink lower panel present");
assert(panel.b.max.y>=FLOOR_Y.f1+0.78,"panel top reaches the mid rail, seam closed");

// 4) 格栅竖棂改细（z 向厚度 ≤0.02），仍是奶白。
const muntin=doorMeshes.find(p=>p.o.material===m.sideDoorCream
  &&(p.b.max.y-p.b.min.y)>0.9&&(p.b.max.z-p.b.min.z)<=0.02&&Math.abs(p.c.z+0.5)<0.01);
assert(muntin,"slim centre muntin present");

// 5) 珍珠白把手（主人 2026-12-14 定：门不用香槟金）：材质 #FFFDF9、无金属感；
//    位置 z=-0.85、rel y=0.92，凸出门扇外表面（x<-3.63）。
assert.equal(m.sideDoorGold.color.getHex(),0xfffdf9,"handle white is #FFFDF9");
assert.equal(m.sideDoorGold.metalness,0,"handle has no metallic finish");
const handle=doorMeshes.filter(p=>p.o.material===m.sideDoorGold);
assert(handle.length>=3,"white backplate, neck and knob present");
assert(handle.some(p=>Math.abs(p.c.z+0.85)<0.02&&Math.abs(p.c.y-(FLOOR_Y.f1+0.92))<0.03&&p.b.min.x<-3.63),
  "knob sits proud of the leaf at the documented spot");

console.log("Side door OK: lantern removed, cream #FFF7ED frame with 0.05 base glow, dried-rose #E8CFCB panel with seam closed, slim muntins, pearl-white #FFFDF9 knob.");
