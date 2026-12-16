import * as THREE from "three";
import type { Materials } from "./materials";
import { LAYOUT } from "./villaConfig";
import { DRESSING_SALON, FIRST_FLOOR_PLAN, LIVING_SECTIONAL } from "./firstFloorLayout";

// Both atlases use the same world-space scale. The room joins sit on the
// existing partition/threshold center lines, not on separate floor overlays.
const X0 = -4.25, Z0 = -5.35, SPAN = 8.5;
const SIZE = 1024;
export const FLOOR_FINISH = {
  // At the right, the join steps back to the island edge, not the dining zone.
  kitchenX: -.49,
  kitchenIslandX: -1.28,
  kitchenStepZ: -1.59,
  kitchenSouth: -.665,
  kitchenTile: .309,
  kitchenBorder: .032,
  sunroomX: LAYOUT.sunroom.cx,
  sunroomNorth: LAYOUT.sunroom.cz,
  teaNorth: -2.9,
} as const;

type Palette = readonly string[];
const oak: Palette = ["#d5c0ad", "#dbc6b4", "#ceb8a6", "#d7bfaf", "#dfc9b7"];
const broadOak: Palette = ["#d8c6b9", "#ddccbe", "#d3c0b4", "#d9c6ba", "#e2d0c2"];
const limestone: Palette = ["#e1d4c6", "#e2d6ca", "#ded1c4", "#e8dace", "#ebded2"];
const teaStone: Palette = ["#e3d0c5", "#e6d6cc", "#ddc9be", "#e3d1c2", "#e8d4c8"];
type Kind = "parquet" | "flags" | "tea" | "boards";
type Zone = { type: Kind; x0: number; x1: number; z0: number; z1: number };
const groundZones: Zone[] = [
  { type: "flags", x0: X0, x1: FLOOR_FINISH.sunroomX, z0: FLOOR_FINISH.sunroomNorth, z1: Z0 + SPAN },
  { type: "tea", x0: X0, x1: X0 + SPAN, z0: Z0, z1: FLOOR_FINISH.teaNorth },
];

export const F1_INLAID_RUGS = {
  dining: {x:FIRST_FLOOR_PLAN.dining.x, z:FIRST_FLOOR_PLAN.dining.z, rx:.96, rz:.965},
  dressing: DRESSING_SALON.rug,
  living: LIVING_SECTIONAL.rug,
  entry: {x:.55, z:2.28, w:.65, d:.47},
} as const;

/** Walkable cabinet/aisle/island zone. Its z step follows the east side of the island. */
export function isKitchenFinish(x:number,z:number){
  const {kitchenX,kitchenIslandX,kitchenStepZ,kitchenSouth,teaNorth}=FLOOR_FINISH;
  return x>=X0 && x<=(z<kitchenStepZ?kitchenX:kitchenIslandX) && z>=teaNorth && z<=kitchenSouth;
}

function paintKitchen(g:CanvasRenderingContext2D,sunny:boolean){
  const {kitchenX, kitchenIslandX, kitchenStepZ, kitchenSouth, teaNorth,
    kitchenTile:d,kitchenBorder}=FLOOR_FINISH;
  g.save();g.beginPath();
  g.moveTo(X0,teaNorth);g.lineTo(kitchenX,teaNorth);g.lineTo(kitchenX,kitchenStepZ);
  g.lineTo(kitchenIslandX,kitchenStepZ);g.lineTo(kitchenIslandX,kitchenSouth);
  g.lineTo(X0,kitchenSouth);g.closePath();g.clip?.();

  const porcelain=sunny?["#faf2e5","#f7eee0","#fcf4e8","#f8f0e4"]:["#f5e9dc","#f1e3d5","#f6ede2","#f3e7db"];
  const seam=.005;
  g.fillStyle=sunny?"#e6d6c5":"#e3d2c3";
  g.fillRect(X0,teaNorth,kitchenX-X0,kitchenSouth-teaNorth);
  for(let ix=-13;ix<=0;ix++)for(let iz=-8;iz<=0;iz++){
    const x=kitchenX+ix*d,z=kitchenSouth+iz*d;
    if(z>=kitchenSouth || x>=kitchenX || (z>=kitchenStepZ&&x>=kitchenIslandX))continue;
    const h=variant(ix,iz,16),flip=h%2===0?-1:1, a=(h%6)*.028;
    g.fillStyle=porcelain[h%porcelain.length]!;
    g.fillRect(x+seam,z+seam,d-2*seam,d-2*seam);

    // A little in-tile variation and some almost blank stones. Hairlines
    // die into a wide pale calcite cloud before they reach the next joint.
    if(h%7===0)continue;
    g.save();g.translate(x+d*.5,z+d*.5);g.scale(flip,1);
    g.rotate((h%5-2)*.14);
    g.beginPath();
    if(h%4===0){
      g.moveTo(-d*.41,-d*(.16+a));
      g.bezierCurveTo(-d*.25,-d*.20,-d*.12,-d*.02,d*.02,-d*.07);
      g.bezierCurveTo(d*.17,-d*.10,d*.27,d*.20,d*.37,d*.21);
    }else if(h%4===1){
      g.moveTo(-d*.30,d*.35);
      g.bezierCurveTo(-d*.17,d*.28,-d*.25,d*.02,-d*.10,-d*.03);
      g.bezierCurveTo(d*.04,-d*.04,d*.05,-d*.17,d*.13,-d*.28);
    }else{
      g.moveTo(-d*.41,d*(.17+a));
      g.bezierCurveTo(-d*.22,d*.18,-d*.15,-d*(.10+a),d*.02,-d*.06);
      g.bezierCurveTo(d*.16,-d*.04,d*.19,-d*(.34-a),d*.31,-d*.29);
    }
    g.strokeStyle="rgba(182,154,134,.058)";g.lineWidth=.019;g.stroke();
    g.strokeStyle="rgba(159,133,115,.104)";g.lineWidth=.004;g.stroke();
    if(h%6===3){
      g.beginPath();g.moveTo(d*.02,-d*.06);g.bezierCurveTo(d*.10,-d*.06,d*.13,d*.06,d*.30,d*.035);
      g.strokeStyle="rgba(175,151,134,.085)";g.lineWidth=.004;g.stroke();
    }
    g.restore();
  }
  // A single matte champagne seam at the parquet interface; no extra floor
  // geometry, bright metal reflection or shadow pass.
  const rim=kitchenBorder*.5;
  g.beginPath();
  g.moveTo(kitchenX-rim,teaNorth);g.lineTo(kitchenX-rim,kitchenStepZ-rim);
  g.lineTo(kitchenIslandX-rim,kitchenStepZ-rim);g.lineTo(kitchenIslandX-rim,kitchenSouth-rim);
  g.lineTo(X0,kitchenSouth-rim);
  g.lineJoin="miter";g.lineWidth=kitchenBorder;
  g.strokeStyle=sunny?"#c4a784":"#bc9d7d";g.stroke();
  g.lineWidth=.007;g.strokeStyle=sunny?"#d7bfa1":"#ceb599";g.stroke();
  g.restore();
}

function paintF1Rugs(g:CanvasRenderingContext2D, sunny:boolean){
  const {dining,dressing,entry,living}=F1_INLAID_RUGS;
  // Inlaid surface textile: footwear and both pull sweeps still meet the original Y=.45 slab.
  g.save();g.translate(dining.x,dining.z);g.scale(dining.rx,dining.rz);
  const ring=(r:number)=>{
    g.beginPath();g.arc(0,0,r,0,Math.PI*2);g.closePath();
  };
  const ivory=sunny?"#faf0e1":"#f1e3d4",edge=sunny?"#d492a7":"#c293a1";
  ring(1);g.fillStyle=ivory;g.fill();g.clip?.();
  // A restrained blush fabric binding, a cream hand-stitch, and a soft woven center.
  g.strokeStyle=edge;g.lineWidth=.035;ring(.980);g.stroke();
  g.strokeStyle=sunny?"#edc1ca":"#dab2ba";g.lineWidth=.011;ring(.937);g.stroke();
  for(let i=0;i<132;i++){
    const t=i*(Math.PI*2/132);
    g.fillStyle=i%2===0?"rgba(255,250,234,.74)":"rgba(180,127,142,.31)";
    g.beginPath();g.arc(.969*Math.cos(t),.969*Math.sin(t),.0045,0,Math.PI*2);g.fill();
  }
  for(let i=0;i<54;i++){
    const y=(i-26.5)*.033,h=Math.sqrt(Math.max(0,.916**2-y*y));
    if(h===0)continue;
    g.fillStyle=i%3===0?"rgba(185,143,129,.11)":"rgba(255,253,242,.24)";
    g.fillRect(-h,y,h*2,.0045);
  }
  g.restore();

  // Fit the pile inside the edge of the sofa, leaving the lift aisle actual parquet.
  const lw=living.x1-living.x0,ld=living.z1-living.z0;
  const lng=(r:number)=>{
    const x=living.x0+r,z=living.z0+r,w=lw-2*r,d=ld-2*r,corner=.060;
    g.beginPath();g.moveTo(x+corner,z);g.lineTo(x+w-corner,z);g.quadraticCurveTo(x+w,z,x+w,z+corner);
    g.lineTo(x+w,z+d-corner);g.quadraticCurveTo(x+w,z+d,x+w-corner,z+d);
    g.lineTo(x+corner,z+d);g.quadraticCurveTo(x,z+d,x,z+d-corner);
    g.lineTo(x,z+corner);g.quadraticCurveTo(x,z,x+corner,z);g.closePath();
  };
  g.save();
  lng(0);g.fillStyle=sunny?"#f9efdf":"#efe1d1";g.fill();g.clip?.();
  for(let i=0;i<95;i++){
    g.fillStyle=i%3===1?"rgba(170,139,113,.084)":"rgba(255,253,245,.22)";
    g.fillRect(living.x0+.035,living.z0+.03+i*(ld-.06)/95,lw-.070,.003);
  }
  lng(.016);g.lineWidth=.018;g.strokeStyle=sunny?"#dca0b0":"#c898a5";g.stroke();g.restore();

  g.save();g.translate(dressing.x,dressing.z);g.rotate?.(dressing.angle);g.scale(dressing.rx,dressing.rz);
  ring(1);g.fillStyle=sunny?"#f9f2e6":"#f0e5d7";g.fill();g.clip?.();
  ring(.972);g.strokeStyle=sunny?"#d5a2b2":"#c295a4";g.lineWidth=.021;g.stroke();
  ring(.921);g.strokeStyle=sunny?"#ebc9d0":"#d8b4bd";g.lineWidth=.008;g.stroke();
  for(let i=0;i<41;i++){
    const z=(i-20)*.042;
    const extent=Math.sqrt(Math.max(0,.902*.902-z*z));
    g.fillStyle=i%3===0?"rgba(170,132,112,.09)":"rgba(255,251,237,.21)";
    g.fillRect(-extent,z,2*extent,.004);
  }
  g.restore();

  // A small old-footprint doormat: ivory pile, blush edging and paired ornamental scallops.
  g.save();g.translate(entry.x,entry.z);g.scale(entry.w/2,entry.d/2);
  const rounded=(x:number,y:number,r:number)=>{
    const a=x-r,b=y-r;
    g.beginPath();g.moveTo(-a,-y);g.lineTo(a,-y);
    g.bezierCurveTo(x,-y,x,-y,x,-b);g.lineTo(x,b);g.bezierCurveTo(x,y,x,y,a,y);
    g.lineTo(-a,y);g.bezierCurveTo(-x,y,-x,y,-x,b);g.lineTo(-x,-b);
    g.bezierCurveTo(-x,-y,-x,-y,-a,-y);g.closePath();
  };
  rounded(1,1,.20);g.fillStyle=edge;g.fill();
  rounded(.934,.918,.17);g.fillStyle=ivory;g.fill();
  g.strokeStyle=sunny?"#d59aad":"#c79aaa";g.lineWidth=.021;
  for(const side of [-1,1]){
    for(let i=0;i<12;i++){
      const x=-.80+i*(1.60/12),w=1.60/12;
      g.beginPath();g.moveTo(x,side*.803);
      g.bezierCurveTo(x+.041,side*.681,x+w-.041,side*.681,x+w,side*.803);g.stroke();
    }
  }
  g.strokeStyle=sunny?"#e6b7c7":"#d8b2bc";g.lineWidth=.011;rounded(.818,.69,.125);g.stroke();
  g.restore();
}

const mod = (n: number, m: number) => (n % m + m) % m;
function variant(a: number, b: number, size: number): number {
  const hash = Math.imul(a, 371497237) ^ Math.imul(b, 668265263);
  return (Math.imul(hash ^ hash >>> 15, 1597334677) >>> 0) % size;
}
export function floorFinishUv(x: number, z: number) {
  return [(x - X0) / SPAN, 1 - (z - Z0) / SPAN] as const;
}

function paintRegion(g: CanvasRenderingContext2D, zone: Zone, draw: () => void) {
  const { x0, x1, z0, z1 } = zone;
  g.save();
  g.beginPath();
  g.moveTo(x0, z0); g.lineTo(x1, z0); g.lineTo(x1, z1); g.lineTo(x0, z1);
  g.closePath();
  // Geometry-only check scripts stub drawing; browsers provide clip().
  g.clip?.();
  draw();
  g.restore();
}

function plank(g: CanvasRenderingContext2D, x: number, z: number, w: number, h: number,
  orientation: "x" | "z", shade: string, grain: number, seam: number) {
  g.fillStyle = shade;
  g.fillRect(x + seam, z + seam, w - 2 * seam, h - 2 * seam);
  // Broad, irregular low-contrast grain looks like wood at the phone scale
  // without fine periodic stripes that can alias.
  for (let i=0; i<3; i++) {
    const v = .15 + i * .26 + ((grain >> (2*i)) & 3) * .022;
    g.strokeStyle = i === 1 ? "rgba(100,80,64,.12)" : "rgba(244,231,209,.18)";
    g.lineWidth = .004;
    g.beginPath();
    if (orientation === "x") {
      g.moveTo(x + w*.10, z + v*h);
      g.bezierCurveTo(x + w*.32, z + (v-.09)*h, x + w*.65, z+(v+.065)*h, x + w*.88, z+v*h);
    } else {
      g.moveTo(x + v*w, z + h*.10);
      g.bezierCurveTo(x + (v-.09)*w, z + h*.32, x + (v+.065)*w, z + h*.65, x + v*w, z + h*.88);
    }
    g.stroke();
  }
}

const sunnyOak: Palette = ["#e5ceb4","#ebd5be","#dec6aa","#e7cfb8","#efdbc5"];
const sunnyBoards: Palette = ["#ead7c1","#f0deca","#e2cdb8","#ecd8c3","#f2e1cc"];
const sunnyFlags: Palette = ["#f1e9db","#f2eadf","#ebe4d7","#f6ede2","#f7f0e6"];
const sunnyTea: Palette = ["#f0dcd4","#f4e1db","#ebd5cd","#f1ded6","#f5e4df"];

function drawFloor(kind: Kind, g: CanvasRenderingContext2D, sunny: boolean) {
  if (kind === "parquet") {
    const cell = .135, rows = 49;
    g.fillStyle = sunny ? "#d1b69c" : "#bea18d";
    g.fillRect(X0,Z0,SPAN,SPAN);
    g.save();
    g.rotate(Math.PI / 4);
    // Each cell belongs to exactly one four-cell plank. Diagonal residues
    // 0–3 are horizontal and 4–7 are perpendicular, i.e. true herringbone.
    for(let i=-rows;i<=rows;i++) for(let j=-rows;j<=rows;j++) {
      const step=mod(i+j,8);
      if(step!==0&&step!==4)continue;
      const n=variant(i,j,oak.length);
      plank(g,i*cell,j*cell,cell*(step===0?4:1),cell*(step===0?1:4),
        step===0?"x":"z",(sunny?sunnyOak:oak)[n]!,variant(i+18,j+9,64),.005);
    }
    g.restore();
  } else if (kind === "boards") {
    g.fillStyle=sunny?"#d3bca9":"#bda89d";g.fillRect(X0,Z0,SPAN,SPAN);
    for(let row=-28;row<=24;row++) for(let col=-5;col<=5;col++) {
      const board = variant(col,row,broadOak.length);
      plank(g,col*1.44+mod(row,3)*.48,row*.28,1.44,.28,"x",(sunny?sunnyBoards:broadOak)[board]!,
        variant(col+3,row+5,64),.0045);
    }
  } else {
    const tileW=kind==="flags"?.55:.47, tileH=kind==="flags"?.375:.47;
    const tone=kind==="flags"?(sunny?sunnyFlags:limestone):(sunny?sunnyTea:teaStone);
    g.fillStyle=kind==="flags"?(sunny?"#d9c9b5":"#c7b7ab"):(sunny?"#dfc8bb":"#ccb8ac");g.fillRect(X0,Z0,SPAN,SPAN);
    for(let i=-9;i<=10;i++)for(let j=-14;j<=10;j++){
      const r=variant(i,j,5);
      const x=i*tileW+(kind==="flags"?mod(j,2)*tileW*.5:0);
      const z=j*tileH+(kind==="flags"?FLOOR_FINISH.sunroomNorth:FLOOR_FINISH.teaNorth);
      g.fillStyle=tone[r]!;g.fillRect(x+.008,z+.008,tileW-.016,tileH-.016);
      // Small, broad subsurface mottling rather than drawn veining.
      g.fillStyle="rgba(255,248,229,.105)";
      g.fillRect(x + .051 + r*.013,z + tileH*.14,tileW*.44,tileH*.09);
      g.fillStyle="rgba(94,82,68,.055)";
      g.fillRect(x + tileW*.48,z + tileH*.65,tileW*.30,tileH*.075);
    }
  }
}

function floorMap(m: Materials, upper: boolean) {
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=SIZE;
  const g=canvas.getContext("2d")!;
  const p=SIZE/SPAN;
  g.setTransform(p,0,0,p,-X0*p,-Z0*p);
  drawFloor(upper?"boards":"parquet",g,m.sunlitLook);
  if(!upper){
    paintKitchen(g,m.sunlitLook);
    for(const zone of groundZones)paintRegion(g,zone,()=>drawFloor(zone.type,g,m.sunlitLook));
    paintF1Rugs(g,m.sunlitLook);
  }
  g.setTransform(1,0,0,1,0,0);
  // Untextured slab edges and undersides stay crisp bright white ceilings.
  g.fillStyle="#fff9f3";g.fillRect(0,0,SIZE,7);
  g.fillStyle="#f5ece4";g.fillRect(0,7,SIZE,7);
  const texture=new THREE.CanvasTexture(canvas);
  texture.name=upper?"villa_greige_wide_oak":"villa_partitioned_ground_floors";
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=m.floor.map!.anisotropy;
  m.textures.push(texture);
  const mat=new THREE.MeshStandardMaterial({ map:texture, roughness: .91 });
  mat.name=texture.name;
  return mat;
}

export type FloorRole = "ground" | "upper" | "attic" | "terrace";
export type FloorCovering = "villa" | "plain" | Partial<Record<FloorRole, THREE.ColorRepresentation>>;

export function createFloorFinishes(m:Materials, covering:FloorCovering="villa") {
  if(covering==="villa") return {ground:floorMap(m,false),upper:floorMap(m,true)};
  const fill=(role:FloorRole,fallback:number)=>{
    const color=typeof covering==="string" ? fallback : covering[role]??fallback;
    const mat=new THREE.MeshStandardMaterial({color,roughness:.91});
    mat.name="villa_floor_finish_"+role;
    return mat;
  };
  return {
    ground:fill("ground",0xe3dbd3),upper:fill("upper",0xe3dbd3),
    attic:fill("attic",0xe3dbd3),terrace:fill("terrace",0xe8e0d7),
  };
}

// Remap only the actual existing slab faces; no extra plane, altered holes or
// changed heights. Shared XZ coordinates keep plank joints continuous over
// separate box pieces around the lift opening.
export function finishSlab(mesh: THREE.Mesh, material: THREE.MeshStandardMaterial) {
  const { position, normal, uv }=mesh.geometry.attributes;
  if(!position||!normal||!uv)throw Error("Floor slab needs position, normal and uv");
  mesh.updateMatrix();
  const normalMatrix=new THREE.Matrix3().getNormalMatrix(mesh.matrix);
  const p=new THREE.Vector3(), n=new THREE.Vector3();
  for(let i=0;i<position.count;i++){
    n.fromBufferAttribute(normal,i).applyNormalMatrix(normalMatrix);
    if(n.y>.9){
      p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrix);
      const [u,v]=floorFinishUv(p.x,p.z);
      uv.setXY(i,u,v);
    }else uv.setXY(i,.5,1 - (n.y<-.9?3.5:10.5)/SIZE);
  }
  uv.needsUpdate=true;
  mesh.material=material;
  return mesh;
}
