import * as THREE from "three";
import type { Materials } from "./materials";
import { LAYOUT } from "./villaConfig";

// Both atlases use the same world-space scale. The room joins sit on the
// existing partition/threshold center lines, not on separate floor overlays.
const X0 = -4.25, Z0 = -5.35, SPAN = 8.5;
const SIZE = 1024;
export const FLOOR_FINISH = {
  kitchenX: -.4,
  kitchenSouth: .5,
  sunroomX: LAYOUT.sunroom.cx,
  sunroomNorth: LAYOUT.sunroom.cz,
  teaNorth: -2.9,
} as const;

type Palette = readonly string[];
const oak: Palette = ["#d5c0ad", "#dbc6b4", "#ceb8a6", "#d7bfaf", "#dfc9b7"];
const broadOak: Palette = ["#d8c6b9", "#ddccbe", "#d3c0b4", "#d9c6ba", "#e2d0c2"];
const limestone: Palette = ["#e1d4c6", "#e2d6ca", "#ded1c4", "#e8dace", "#ebded2"];
const teaStone: Palette = ["#e3d0c5", "#e6d6cc", "#ddc9be", "#e3d1c2", "#e8d4c8"];
type Kind = "parquet" | "check" | "flags" | "tea" | "boards";
type Zone = { type: Kind; x0: number; x1: number; z0: number; z1: number };
const groundZones: Zone[] = [
  { type: "check", x0: X0, x1: FLOOR_FINISH.kitchenX, z0: FLOOR_FINISH.teaNorth, z1: FLOOR_FINISH.kitchenSouth },
  { type: "flags", x0: X0, x1: FLOOR_FINISH.sunroomX, z0: FLOOR_FINISH.sunroomNorth, z1: Z0 + SPAN },
  { type: "tea", x0: X0, x1: X0 + SPAN, z0: Z0, z1: FLOOR_FINISH.teaNorth },
];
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
  } else if (kind === "check") {
    const d=.285;
    g.fillStyle=sunny?"#e3c7bd":"#d5b8af";g.fillRect(X0,Z0,SPAN,SPAN);
    const chalk=sunny?["#faf2e8","#fdf6ee","#f9f0e9"]:["#f2e4d5","#f4e6db","#f0e2d6"];
    const rose=sunny?["#efb9ca","#f5c5d2","#f2bfce"]:["#e4c1c7","#ebc8ca","#e8c4c8"];
    for(let ix=-17;ix<=16;ix++)for(let iz=-12;iz<=2;iz++){
      const n=variant(ix,iz,3);
      g.fillStyle=(mod(ix+iz,2)===0?chalk:rose)[n]!;
      g.fillRect(FLOOR_FINISH.kitchenX+ix*d+.006,FLOOR_FINISH.kitchenSouth+iz*d+.006,d-.012,d-.012);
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
  if(!upper)for(const zone of groundZones)paintRegion(g,zone,()=>drawFloor(zone.type,g,m.sunlitLook));
  g.setTransform(1,0,0,1,0,0);
  // Untextured slab edges and undersides remain quiet cream. The strip is
  // outside all slab XZ footprint UVs, with clearance for texture filtering.
  g.fillStyle="#eee3d7";g.fillRect(0,0,SIZE,14);
  const texture=new THREE.CanvasTexture(canvas);
  texture.name=upper?"villa_greige_wide_oak":"villa_partitioned_ground_floors";
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=m.floor.map!.anisotropy;
  m.textures.push(texture);
  const mat=new THREE.MeshStandardMaterial({ map:texture, roughness: .91 });
  mat.name=texture.name;
  return mat;
}

export function createFloorFinishes(m: Materials) {
  return { ground: floorMap(m,false), upper: floorMap(m,true) };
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
    }else uv.setXY(i,.5,1 - 7/SIZE);
  }
  uv.needsUpdate=true;
  mesh.material=material;
  return mesh;
}
