import * as THREE from "three";
import { floorFinishUv } from "./floorFinishes";
import type { Materials } from "./materials";

/** Surveyed inside the converted washroom. Coordinates are in 1H world units. */
export const ATTIC_BATH_FLOOR={
  x0:1.44,x1:3.48,z0:-2.785,z1:-.845,chamfer:.10,tile:.275,border:.023,
} as const;

export function isAtticBathFloor(x:number,z:number){
  const {x0,x1,z0,z1,chamfer}=ATTIC_BATH_FLOOR;
  return x>=x0 && x<=x1 && z>=z0 && z<=z1 && (x-x0)+(z1-z)>=chamfer;
}

function contour(g:CanvasRenderingContext2D,inset=0){
  const {x0,x1,z0,z1,chamfer}=ATTIC_BATH_FLOOR;
  const corner=chamfer+inset*(Math.SQRT2-1);
  g.beginPath();
  g.moveTo(x0+inset,z0+inset);
  g.lineTo(x1-inset,z0+inset);
  g.lineTo(x1-inset,z1-inset);
  g.lineTo(x0+corner,z1-inset);
  g.lineTo(x0+inset,z1-corner);
  g.closePath();
}

/**
 * Copy just the eastern slab's RGB pixels from the existing upper-floor atlas.
 * The copied oak retains the original texel grid. No geometry overlay, gloss
 * pass or light; the shape is painted only in the bathroom clip above.
 */
export function atticBathFinish(m:Materials,upper:THREE.MeshStandardMaterial){
  const source=upper.map!.image as HTMLCanvasElement;
  const width=source.width,height=source.height;
  const [left,top]=floorFinishUv(1.37,-2.825);
  const [right,bottom]=floorFinishUv(3.525,2.825);
  const cx=Math.floor(left*width)-9, cy=Math.floor((1-top)*height)-9;
  const w=Math.ceil(right*width)-cx+9,h=Math.ceil((1-bottom)*height)-cy+9;
  const c=document.createElement("canvas");c.width=w;c.height=h;
  const g=c.getContext("2d")!;
  g.drawImage(source,cx,cy,w,h,0,0,w,h);
  g.fillStyle="#eee3d7";g.fillRect(0,0,w,5); // safe apron for underside UVs clamped to atlas top

  const [u,v]=floorFinishUv(0,0), [u1,v1]=floorFinishUv(1,1);
  g.setTransform((u1-u)*width,0,0,(v-v1)*height,u*width-cx,(1-v)*height-cy);
  g.save();contour(g);g.clip?.();
  const {x0,x1,z0,z1,tile:d,border}=ATTIC_BATH_FLOOR;
  const ivories=m.sunlitLook?["#f8f0e4","#fcf3e9","#f6ede0","#f9f1e7"]:["#f4e9dc","#f8ede1","#f0e3d5","#f4e8dc"];
  g.fillStyle=m.sunlitLook?"#e6d8c9":"#deccbb";g.fillRect(x0,z0,x1-x0,z1-z0);
  for(let ix=0,x=x0;x<x1;ix++,x=x0+ix*d)for(let iz=0,z=z0;z<z1;iz++,z=z0+iz*d){
    const h=(Math.imul(ix+17,73471)^Math.imul(iz+32,53227))>>>0;
    g.fillStyle=ivories[h%ivories.length]!;
    g.fillRect(x+.0045,z+.0045,d-.009,d-.009);
    if(h%7===0)continue;
    g.save();g.translate(x+d/2,z+d/2);g.scale(h%2===0?-1:1,1);g.rotate((h%9-4)*.11);
    g.beginPath();
    if(h%3===0){
      g.moveTo(-d*.35,d*.23);g.bezierCurveTo(-d*.19,d*.16,-d*.13,-d*.1,d*.02,-d*.04);
      g.bezierCurveTo(d*.17,.01,d*.26,-d*.23,d*.34,-d*.26);
    }else{
      g.moveTo(-d*.33,-d*.12);g.bezierCurveTo(-d*.10,-d*.24,-d*.02,d*.12,d*.16,d*.05);
      g.bezierCurveTo(d*.23,d*.01,d*.25,d*.16,d*.37,d*.17);
    }
    g.strokeStyle="rgba(159,133,115,.066)";g.lineWidth=.018;g.stroke();
    g.strokeStyle="rgba(159,133,115,.12)";g.lineWidth=.004;g.stroke();g.restore();
  }
  contour(g,border*.5);g.lineWidth=border;g.lineJoin="miter";
  g.strokeStyle=m.sunlitLook?"#ddd0d6":"#cfc1c8";g.stroke();
  g.lineWidth=.006;g.strokeStyle=m.sunlitLook?"#ece2e7":"#dfd4da";g.stroke();g.restore();

  const map=new THREE.CanvasTexture(c);map.name="villa_greige_oak_with_attic_bath";
  map.colorSpace=upper.map!.colorSpace;map.anisotropy=upper.map!.anisotropy;
  map.repeat.set(width/w,height/h);
  map.offset.set(-cx/w,(cy+h-height)/h);
  m.textures.push(map);
  const finish=upper.clone();finish.name=map.name;finish.map=map;
  return finish;
}
