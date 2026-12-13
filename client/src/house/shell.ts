import {addResidentDoorLeaf} from "./residentDoors";
import { addEntryPortico } from "./entryPortico";
import { addEntryLights } from "./entryLights";
import { roofLace } from "./roofLace";
import { addSunroomFrame } from "./sunroomFrame";
import { facadePanel } from "./facadePanel";
import { dressEast } from "./eastElevation";
import { frontRightBelt } from "./facadeAccents";
import { cornerPilaster, westStoneBelt } from "./facadeJoints";
import { createFloorFinishes, finishSlab } from "./floorFinishes";
import { atticBathFinish } from "./atticBathFinish";
import * as THREE from "three";
import {
  DOOR_H, FLOOR_Y, LAYOUT, RIDGE_Y, ROUND_WINDOWS, WALL_T, WINDOWS, Z_EPS,
} from "./villaConfig";
import {
  cafeTile, archRingMesh, archShape, box, cyl, dressDoorArchInOpening, dressLantern, dressPictureWindow, dressRoundWindow, dressWindow, gableWall, placeOnWall, projectPitchedRoof, splitFaceByLocalNormal, wallWithHoles,
  type Materials,
} from "./materials";
import { dressNorthWindows } from "./northFacade";

export type GroupMap = Record<string, THREE.Group>;

/** 每组：position.y = 本层完成面，子件 y 均为相对值；setView 用 scale.y 压矮。 */
function makeGroup(map: GroupMap, name: string, baseY: number, fullH: number): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  g.position.y = baseY;
  g.userData = { fullH, baseY };
  map[name] = g;
  return g;
}

const rel = (absY: number, baseY: number) => absY - baseY;

/** 压矮墙体时自动隐藏的立面装饰子组（P2-2 防闪：压矮时不再压扁成纸片闪烁）。
 * 压降：同一父组只留一个装饰组（窗饰＋壁灯/招牌/藤蔓共用），同材质件合批；
 * 两组 hide 时机完全一致（同墙同压），合并不改显隐行为。 */
function makeCutDecor(parent: THREE.Group): THREE.Group {
  for (const child of parent.children) {
    if (child instanceof THREE.Group && child.userData.hideWhenCut) return child;
  }
  const dg = new THREE.Group();
  dg.name = `${parent.name}_cutdecor`;
  dg.userData.hideWhenCut = true;
  parent.add(dg);
  return dg;
}

/** Split the physical lintel off a door-opening mesh for the cutaway only.
 * Clip original triangles instead of making new slabs: same texture UVs,
 * opening height and exterior surfaces, no two new coplanar end caps. */
function splitOpeningLintel(mesh: THREE.Mesh, left: number, right: number, decor: THREE.Group) {
  const original = mesh.geometry;
  const src = original.index ? original.toNonIndexed() : original;
  const keys = ["position", "normal", "uv"] as const;
  type Vertex = number[][];
  const posX = (v: Vertex) => v[0]![0]!;
  const clip = (tri: Vertex[], x: number, side: -1 | 1) => {
    const out: Vertex[] = [];
    for (let i = 0; i < tri.length; i++) {
      const a = tri[(i + tri.length - 1) % tri.length]!, b = tri[i]!;
      const ia = (posX(a)-x)*side >= 0, ib = (posX(b)-x)*side >= 0;
      if (ia !== ib) {
        const k = (x-posX(a))/(posX(b)-posX(a));
        out.push(a.map((t,j)=>t.map((n,h)=>n+(b[j]![h]!-n)*k)));
      }
      if (ib) out.push(b);
    }
    return out;
  };
  const size = keys.map(k=>src.getAttribute(k).itemSize);
  const buffers = [[[],[],[]],[[],[],[]]] as number[][][];
  const v=(i:number):Vertex=>keys.map((k,h)=>{
    const a=src.getAttribute(k);
    const vx=a.getX(i);
    const first=k!=="position" ? vx : Math.abs(vx-left)<1e-6 ? left : Math.abs(vx-right)<1e-6 ? right : vx;
    return size[h]===2 ? [first,a.getY(i)] : [first,a.getY(i),a.getZ(i)];
  });
  function save(tri:Vertex[], buffer:number[][]) {
    for(let j=1;j+1<tri.length;j++) {
      const pts=[tri[0]!,tri[j]!,tri[j+1]!];
      const [a,b,c]=pts.map(t=>new THREE.Vector3(t[0]![0],t[0]![1],t[0]![2]));
      if(b!.sub(a!).cross(c!.sub(a!)).lengthSq()<1e-17)continue;
      for(const t of pts)t.forEach((a,k)=>buffer[k]!.push(...a));
    }
  }
  for(let i=0;i<src.getAttribute("position").count;i+=3) {
    const t=[v(i),v(i+1),v(i+2)];
    // Keep the vertical jamb faces on the stationary wall, including
    // triangles exactly on the two clipping planes.
    if(t.every(p=>posX(p)<=left)||t.every(p=>posX(p)>=right)){save(t,buffers[1]!);continue;}
    save(clip(clip(t,left,1),right,-1),buffers[0]!);
    save(clip(t,left,-1),buffers[1]!);
    save(clip(t,right,1),buffers[1]!);
  }
  const geometry=(buf:number[][])=>{
    const g=new THREE.BufferGeometry();
    keys.forEach((k,i)=>g.setAttribute(k,new THREE.Float32BufferAttribute(buf[i]!,size[i]!)));
    g.computeBoundingBox();
    return g;
  };
  const top=mesh.clone();
  top.geometry=geometry(buffers[0]!);
  top.name=decor.parent!.name+"_doorway_lintel";
  mesh.geometry=geometry(buffers[1]!);
  if(src!==original)src.dispose();
  original.dispose();
  decor.add(top);
}

/** 单面门扇玻璃：PlaneGeometry 取代 0.03~0.04 厚盒体，消 4 层自叠闪烁；
 *  rotY=±π/2 时宽沿 z（东西向门）；默认外玻璃 renderOrder=10、不投/不受影。 */
function glassPlane(
  w: number, h: number, mat: THREE.Material,
  x: number, y: number, z: number, rotY = 0,
  order = 10, layer: "outer" | "inner" = "outer",
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  if (rotY) m.rotation.y = rotY;
  m.renderOrder = order;
  m.userData.glassLayer = layer;
  m.castShadow = false;
  m.receiveShadow = false;
  return m;
}

/** 南北墙：shape x = 世界 x - x0，挤出沿 +z；墙中线 zc。若传 innerMat/inwardLocalZ，则室内面精确分拆为香草奶白色。 */
function nsWall(
  g: THREE.Group, x0: number, len: number, zc: number, height: number,
  mat: THREE.Material,
  holes: Parameters<typeof wallWithHoles>[4],
  innerMat?: THREE.Material,
  inwardLocalZ?: 1 | -1,
): THREE.Mesh {
  // 洞口坐标一律用世界坐标传入，此处统一换算为 shape x = 世界 x - x0（P0-1）。
  const local = holes.map((h) => ({
    ...h,
    c0: h.c0 - x0, c1: h.c1 - x0,
    circle: h.circle ? { ...h.circle, cx: h.circle.cx - x0 } : undefined,
  }));
  const m = wallWithHoles(len, height, WALL_T, mat, local);
  m.position.set(x0, 0, zc - WALL_T / 2);
  g.add(m);
  finishWall(g, m, local, innerMat, inwardLocalZ);
  return m;
}

/** 东西墙：shape x 沿 z 递减（旋转后），墙中线 xc，z 从 z1 到 z0。若传 innerMat/inwardLocalZ，则室内面精确分拆为香草奶白色。 */
function ewWall(
  g: THREE.Group, xc: number, z0: number, z1: number, height: number,
  mat: THREE.Material,
  holesWorld: { c: number; w: number; y0: number; y1: number; roundTop?: boolean; archRise?: number }[],
  innerMat?: THREE.Material,
  inwardLocalZ?: 1 | -1,
): THREE.Mesh {
  const len = z1 - z0;
  const holes = holesWorld.map((h) => ({
    c0: z1 - (h.c + h.w / 2), c1: z1 - (h.c - h.w / 2),
    y0: h.y0, y1: h.y1, roundTop: h.roundTop, archRise: h.archRise,
  }));
  const m = wallWithHoles(len, height, WALL_T, mat, holes);
  m.rotation.y = Math.PI / 2;
  m.position.set(xc - WALL_T / 2, 0, z1);
  g.add(m);
  finishWall(g, m, holes, innerMat, inwardLocalZ);
  return m;
}

// Keep each opening clear as soon as its supporting wall starts shrinking.
// Both faces are cut in local coordinates, before the material batches merge.
function finishWall(g:THREE.Group, wall:THREE.Mesh, holes:Parameters<typeof wallWithHoles>[4],
                    innerMat?:THREE.Material, inward?:1|-1) {
  const inner=innerMat && inward ? splitFaceByLocalNormal(wall,0,0,inward,innerMat) : null;
  if(inner)g.add(inner);
  for(const h of holes)if(!h.circle && h.y0===0){
    const decor=makeCutDecor(g);
    decor.userData.minCutScale=1;
    splitOpeningLintel(wall,h.c0,h.c1,decor);
    if(inner)splitOpeningLintel(inner,h.c0,h.c1,decor);
  }
}

function winHoles(
  wall: string, baseY: number,
): { c0: number; c1: number; y0: number; y1: number; roundTop: boolean; archRise?: number }[] {
  // 全屋拱窗：所有窗洞一律真拱顶（洞口包围盒不变，只改顶形）；2F 方窗已全部改为圆拱窗
  return WINDOWS.filter((w) => w.wall === wall).map((w) => ({
    c0: w.center - w.width / 2, c1: w.center + w.width / 2,
    y0: rel(w.sillY, baseY), y1: rel(w.sillY + w.height, baseY),
    roundTop: w.picture?.rise !== 0, archRise: w.picture?.rise,
  }));
}

function winHolesEW(
  wall: string, baseY: number,
): { c: number; w: number; y0: number; y1: number; roundTop: boolean; archRise?: number }[] {
  return WINDOWS.filter((w) => w.wall === wall).map((w) => ({
    c: w.center, w: w.width,
    y0: rel(w.sillY, baseY), y1: rel(w.sillY + w.height, baseY),
    roundTop: w.picture?.rise !== 0, archRise: w.picture?.rise,
  }));
}

/** 珍珠奶油白窄窗套、内凹玻璃、少量百叶和三处花箱；不改已锁定窗洞。 */
function dressWallWindows(
  g: THREE.Group, m: Materials, wall: string, baseY: number,
  facing: "n" | "s" | "e" | "w", zc: number, xc?: number,
) {
  const dg = makeCutDecor(g);
  const alongX = facing === "n" || facing === "s";
  const sign = facing === "s" || facing === "e" ? 1 : -1;
  const curtain: "cream" | "pink" = facing === "s" || facing === "e" ? "pink" : "cream";
  for (const w of WINDOWS.filter((x) => x.wall === wall)) {
    const cy = rel(w.sillY + w.height / 2, baseY);
    const sill = rel(w.sillY, baseY) > 0.15;
    const cx = alongX ? w.center : xc!;
    const cz = alongX ? zc : w.center;
    if (w.picture) {
      dressPictureWindow(dg, m, cx, cy, cz, w.width, w.height, facing, w.picture.rise, w.id==="w1f_s_dining");
    } else {
      const east = wall === "e1" || wall === "e2";
      dressWindow(dg, m, {cx, cy, cz, w:w.width, h:w.height, facing, type:w.type, curtain,
        mullionStyle:east?"cross":"plain", raisedCasing:east, casingSegments:east?6:undefined});
    }
    // 重点 2F 窗底配饱满奶油白木质花箱（薄荷绿枝叶＋粉白小花，底部平整无托架）
    if (sill && w.id === "w2f_s_hall") {
      const fbOut = 0.158; // 盆底坐在窗台板顶，背缘紧贴外墙。
      const planter = new THREE.Group();
      planter.name = "facade_hall_window_flower_box";
      dg.add(planter);
      flowerBox(
        planter, m,
        cx + (alongX ? 0 : sign * fbOut),
        rel(w.sillY + 0.113, baseY),
        cz + (alongX ? sign * fbOut : 0),
        w.width + 0.08, 0.22, 0.18, alongX, sign,
      );
    }
  }
}

/** v17 法式圆润细圆柱竖栏：替代单薄铁丝感方条，用于 2F 阳台护栏。 */
function roundBalusterMesh(
  positions: [number, number, number][], h: number, mat: THREE.Material,
  radius = 0.016,
): THREE.InstancedMesh {
  const geo = new THREE.CylinderGeometry(radius, radius, h, 8);
  const inst = new THREE.InstancedMesh(geo, mat, positions.length);
  const m4 = new THREE.Matrix4();
  positions.forEach((p, i) => {
    m4.makeTranslation(p[0], p[1] + h / 2, p[2]);
    inst.setMatrixAt(i, m4);
  });
  inst.castShadow = false;
  inst.receiveShadow = true;
  return inst;
}

/** 西南花房弧裁剪楼板轮廓：Shape 坐标 (x, -z)，rotation.x=-PI/2 后 z_world=-y_shape。
 *  excludeTerrace=true（仅 2F）：露台片（x -3.6~-1.2、z 0.4~2.9）另挤一片，
 *  此处沿 x=-1.2 / z=0.4 走直线共边，不再走弧；两片共边不重叠、顶面同高。
 *  inset>0（仅 slab_2f）：外缘从墙中线内收至墙内皮（±3.525/±2.825），消外墙顶×楼板顶共面。 */
function arcCutSlabShape(hole?: { x0: number; x1: number; z0: number; z1: number }, excludeTerrace = false, inset = 0): THREE.Shape {
  const s = new THREE.Shape();
  const x0 = -3.6 + inset, x1 = 3.6 - inset, yN = 2.9 - inset, yS = -(2.9 - inset);
  s.moveTo(x0, yN);
  s.lineTo(x1, yN);
  s.lineTo(x1, yS);
  s.lineTo(-1.2, yS);
  if (excludeTerrace) {
    s.lineTo(-1.2, -0.4);
    s.lineTo(x0, -0.4);
  } else {
    s.absarc(-1.2, -0.5, 2.4, -Math.PI / 2, -Math.PI, true);
  }
  s.lineTo(x0, yN);
  if (hole) {
    const p = new THREE.Path();
    p.moveTo(hole.x0, -hole.z0);
    p.lineTo(hole.x1, -hole.z0);
    p.lineTo(hole.x1, -hole.z1);
    p.lineTo(hole.x0, -hole.z1);
    p.closePath();
    s.holes.push(p);
  }
  return s;
}

/** 2F 露台片形状（Shape 坐标 (x, -z)）：x -3.6~-1.2、z 0.4~2.9，
 *  西南角沿花房弧 R=2.4 裁剪；与室内片共边（x=-1.2、z=0.4）不重叠，
 *  同厚 0.12、同顶面 y=3.00，只换面层材质。 */
function terraceSlabShape(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-3.6, -0.4);
  s.lineTo(-1.2, -0.4);
  s.lineTo(-1.2, -2.9);
  s.absarc(-1.2, -0.5, 2.4, -Math.PI / 2, -Math.PI, true);
  s.lineTo(-3.6, -0.4);
  s.closePath();
  return s;
}

function arcCutSlabMesh(shape: THREE.Shape, mat: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false }), mat,
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 3F 山墙五边形：左右延至东西膝墙外皮（x=0.075~3.675，侧高 0.625 严密落入主屋顶坡面，消 3F 四角缺口）。 */
function pentagonGable(
  mat: THREE.Material,
  hole?: { rect?: { c0: number; c1: number; y0: number; y1: number; roundTop?: boolean }; circle?: { cx: number; cy: number; r: number } },
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0.075, 0);
  shape.lineTo(3.675, 0);
  shape.lineTo(3.675, 0.625);
  shape.lineTo(1.875, 2.43);
  shape.lineTo(0.075, 0.625);
  shape.closePath();
  if (hole?.rect) {
    const r = hole.rect;
    const p = new THREE.Path();
    if (r.roundTop) {
      const rad = (r.c1 - r.c0) / 2;
      const cy = r.y1 - rad;
      p.moveTo(r.c0, r.y0);
      p.lineTo(r.c0, cy);
      p.absarc((r.c0 + r.c1) / 2, cy, rad, Math.PI, 0, true);
      p.lineTo(r.c1, r.y0);
      p.closePath();
    } else {
      p.moveTo(r.c0, r.y0);
      p.lineTo(r.c1, r.y0);
      p.lineTo(r.c1, r.y1);
      p.lineTo(r.c0, r.y1);
      p.closePath();
    }
    shape.holes.push(p);
  }
  if (hole?.circle) {
    const c = hole.circle;
    const p = new THREE.Path();
    p.absarc(c.cx, c.cy, c.r, 0, Math.PI * 2, true);
    shape.holes.push(p);
  }
  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, { depth: WALL_T, bevelEnabled: false }), mat,
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** 爬藤粉蔷薇：低面藤条＋实例化花簇＋深灰绿叶（v12 统一叶色 #7d966b），
 * 挂在所爬的墙/露台组下，随墙隐藏。西棚玫瑰藤由 courtyard.ts 另挂在棚柱上。 */
export function roseVine(
  g: THREE.Group, m: Materials,
  vine: [number, number, number, number][],
  flowers: [number, number, number][],
): void {
  // v19 P2-1：枝蔓加粗至 r=0.028 并换深灰绿藤色（m.leaf），每朵花配双侧贴枝绿叶丛，消除花球浮空感
  for (const [x, y, z, len] of vine) {
    const stem = cyl(0.028, 0.032, len, m.leaf, x, y, z, 7);
    stem.castShadow = false;
    g.add(stem);
  }
  const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 6, 4), m.shutterPink, flowers.length);
  const m4 = new THREE.Matrix4();
  flowers.forEach((p, i) => {
    m4.makeTranslation(p[0], p[1], p[2]);
    inst.setMatrixAt(i, m4);
  });
  inst.castShadow = false;
  g.add(inst);
  // 深灰绿叶：每朵花旁配两枚贴枝小叶，连续包裹枝蔓
  const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(0.054, 6, 4), m.leaf, flowers.length * 2);
  flowers.forEach((p, i) => {
    const s = i % 2 ? 1 : -1;
    m4.makeScale(1.15, 0.85, 0.9);
    m4.setPosition(p[0] + 0.05 * s, p[1] - 0.035, p[2] + 0.02 * s);
    leaves.setMatrixAt(i * 2, m4);
    m4.makeScale(0.95, 1.1, 0.9);
    m4.setPosition(p[0] - 0.04 * s, p[1] + 0.03, p[2] - 0.015 * s);
    leaves.setMatrixAt(i * 2 + 1, m4);
  });
  leaves.castShadow = false;
  g.add(leaves);
}

/** 饱满奶油白色木质花箱：厚实鲜奶油白箱体＋顶沿加厚框边＋蓬松薄荷绿枝叶＋少量粉白小花（底部平整无托架，紧贴窗台板）。
 *  courtyard.ts 的茶室外花箱复用（落草坪，cy 以草坪顶 0.025 为底）。 */
export function flowerBox(
  g: THREE.Group, m: Materials,
  cx: number, cy: number, cz: number,
  len: number, h: number, depth: number, alongX: boolean, sign: 1 | -1,
): void {
  const rimH = 0.036;
  const bodyH = h - rimH;
  // 1. 厚实鲜奶油白木质箱体（y: cy-h/2 ~ cy+h/2-rimH）
  g.add(box(
    alongX ? len : depth, bodyH, alongX ? depth : len,
    m.windowTrim, cx, cy - rimH / 2, cz, false,
  ));
  // 2. 顶部外扩木质框沿（与箱体顶面严格衔接不重叠，增厚木质层次）
  g.add(box(
    alongX ? len + 0.045 : depth + 0.036, rimH, alongX ? depth + 0.036 : len + 0.045,
    m.windowTrim, cx, cy + h / 2 - rimH / 2, cz, false,
  ));
  const out=sign*(depth/2+.004);
  const relief=(w:number,height:number,offset:number,y:number,finish:THREE.Material)=>{
    g.add(box(alongX?w:.012,height,alongX?.012:w,finish,
      cx+(alongX?offset:out),cy+y,cz+(alongX?out:offset),false));
  };
  relief(len+.012,.014,0,h/2-rimH-.008,m.brassMatte);
  const flutes=Math.floor(len/.068);
  for(let i=0;i<flutes;i++){
    relief(.030,bodyH-.055,(i-(flutes-1)/2)*.068,-.021,m.windowTrim);
  }
  // 3. 顶沿深色培养土（抬高 0.01 防共面）
  g.add(box(
    alongX ? len - 0.05 : depth - 0.05, 0.02, alongX ? depth - 0.05 : len - 0.05,
    m.walnut, cx, cy + h / 2 + 0.01, cz, false,
  ));
  // 4. 蓬松薄荷绿枝叶丛（双排高低错落舒展，营造丰盈娃娃屋质感）
  const leafCols = Math.max(5, Math.round(len / 0.18));
  const leafPts: [number, number, number, number, number][] = [];
  for (let i = 0; i < leafCols; i++) {
    const k = leafCols === 1 ? 0 : (i / (leafCols - 1) - 0.5) * (len - 0.14);
    const lift = i % 2 === 0 ? 0.068 : 0.048;
    leafPts.push([k, lift, 0.025 * sign, 1.18, 0.82]);
    if (i < leafCols - 1) {
      const k2 = k + ((len - 0.14) / (leafCols - 1)) * 0.5;
      leafPts.push([k2, 0.052, -0.028 * sign, 1.05, 0.76]);
    }
  }
  const leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(0.086, 7, 5), m.mintLeaf, leafPts.length);
  const m4 = new THREE.Matrix4();
  leafPts.forEach(([k, dy, dOut, sAlong, sY], i) => {
    m4.makeScale(alongX ? sAlong : 0.92, sY, alongX ? 0.92 : sAlong);
    if (alongX) m4.setPosition(cx + k, cy + h / 2 + dy, cz + dOut);
    else m4.setPosition(cx + dOut, cy + h / 2 + dy, cz + k);
    leaves.setMatrixAt(i, m4);
  });
  leaves.castShadow = false;
  g.add(leaves);
  // 5. 少量粉白小花自然嵌于薄荷绿枝叶中（柔粉＋鲜奶油白交替，彻底告别窗台碎红点）
  const bloomN = Math.max(9, Math.min(16, Math.round(len / 0.085)));
  const pinkPts: [number, number, number][] = [];
  const whitePts: [number, number, number][] = [];
  for (let i = 0; i < bloomN; i++) {
    const k = bloomN === 1 ? 0 : (i / (bloomN - 1) - 0.5) * (len - 0.22);
    const outOff = (i % 2 === 0 ? 0.038 : -0.012) * sign;
    const yOff = i % 2 === 0 ? 0.118 : 0.094;
    const pt: [number, number, number] = [
      alongX ? cx + k : cx + outOff,
      cy + h / 2 + yOff,
      alongX ? cz + outOff : cz + k,
    ];
    if (i % 2 === 0) pinkPts.push(pt);
    else whitePts.push(pt);
  }
  const addBlooms = (pts: [number, number, number][], mat: THREE.Material) => {
    if (!pts.length) return;
    const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.065, 8, 6), mat, pts.length);
    pts.forEach((p, i) => {
      m4.makeTranslation(p[0], p[1], p[2]);
      inst.setMatrixAt(i, m4);
    });
    inst.castShadow = false;
    g.add(inst);
  };
  addBlooms(pinkPts, m.shutterPink);
  addBlooms(whitePts, m.windowTrim);
  // 6. 前沿垂坠花串：3 串粉白玫瑰顺箱前唇垂下，蓬松不贴箱（浅粉白交替）
  const droopLeaf: [number, number, number][] = [];
  const droopBloom: [number, number, number][] = [];
  for (const k of [-0.26, 0, 0.26]) {
    const kk = k * (len - 0.22);
    for (let j = 0; j < 3; j++) {
      const outOff = sign * (depth / 2 + 0.028 + j * 0.014);
      const pt: [number, number, number] = [
        alongX ? cx + kk : cx + outOff,
        cy + h / 2 - 0.045 - j * 0.078,
        alongX ? cz + outOff : cz + kk,
      ];
      (j === 1 ? droopBloom : droopLeaf).push(pt);
    }
  }
  const addDroop = (pts: [number, number, number][], mat: THREE.Material, r: number) => {
    if (!pts.length) return;
    const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 6, 5), mat, pts.length);
    pts.forEach((p, i) => {
      m4.makeScale(1, 1.18, 1);
      m4.setPosition(p[0], p[1], p[2]);
      inst.setMatrixAt(i, m4);
    });
    inst.castShadow = false;
    g.add(inst);
  };
  addDroop(droopLeaf, m.mintLeaf, 0.05);
  addDroop(droopBloom, m.shutterPink, 0.042);
}

/** Keep both rakes with their cut-dependent gable, not the roof slab. */
// Batched beads and soft planes reuse existing phase-driven emissive and halo materials.
function facadeFairyLine(g: THREE.Group,m: Materials,a:[number,number,number],b:[number,number,number],yaw:number){
  const n=Math.max(2,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/.13)+1);
  const beads=new THREE.InstancedMesh(new THREE.SphereGeometry(.022,6,4),m.lampWarm,n);
  const halos=new THREE.InstancedMesh(new THREE.PlaneGeometry(.17,.17),m.halo,n);
  const matrix=new THREE.Matrix4(), q=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),yaw);
  const scale=new THREE.Vector3(1,1,1);
  for(let i=0;i<n;i++){
    const t=i/(n-1), p=new THREE.Vector3(a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t);
    beads.setMatrixAt(i,matrix.makeTranslation(p.x,p.y,p.z));
    p.x+=Math.sin(yaw)*.027; p.z+=Math.cos(yaw)*.027;
    halos.setMatrixAt(i,matrix.compose(p,q,scale));
  }
  beads.castShadow=false;beads.receiveShadow=false;halos.castShadow=false;halos.receiveShadow=false;
  beads.name="facade_fairy_beads";halos.name="facade_fairy_halos";halos.renderOrder=13;
  beads.userData.skipVillaPicking=true;halos.userData.skipVillaPicking=true;g.add(beads,halos);
}
function gableLace(g: THREE.Group, m: Materials, z: number): void {
  roofLace(g,m,[.15,.742,z],[1.871,2.468,z],false,.066);
  roofLace(g,m,[1.879,2.468,z],[3.6,.742,z],false,.066);
  const out=z+Math.sign(z)*.067, yaw=z>0?0:Math.PI;
  facadeFairyLine(g,m,[.16,.65,out],[1.875,2.37,out],yaw);
  facadeFairyLine(g,m,[1.89,2.35,out],[3.59,.65,out],yaw);
}

export function buildShell(m: Materials): GroupMap {
  const G: GroupMap = {};
  const H = 2.55; // 外墙通高至上层完成面（勘误 B4，废止 2.4）
  const f1 = FLOOR_Y.f1, f2 = FLOOR_Y.f2, f3 = FLOOR_Y.f3;
  const finish = createFloorFinishes(m);

  /* ---------- 1F 楼板（slab_1f）：主楼＋茶室段 ---------- */
  {
    const g = makeGroup(G, "slab_1f", f1 - 0.12, 0.12);
    // 主楼板按西南花房弧 R=2.4 裁剪（圆心 (-1.2,0.5)），不再挑出弧外
    g.add(finishSlab(arcCutSlabMesh(arcCutSlabShape(), m.floor), finish.ground));
    g.add(finishSlab(box(3.6, 0.12, 2.25, m.floor, 1.8, 0.06, -4.025), finish.ground)); // 茶室楼板（v13 镜像东移）
    // 楼板边带（奶油白）：南沿只到弧端 x=-1.20
    // P1-3：边带 z 2.90→2.93（z 2.90~2.96），完全位于主板 z≤2.90 外侧，消 y=0.45 共面
    g.add(box(4.8, 0.12, 0.06, m.trim, 1.2, 0.06, 2.93));
  }

  /* ---------- 2F 楼板（slab_2f）：电梯新洞口，旧洞口实板回填 ---------- */
  {
    const g = makeGroup(G, "slab_2f", f2 - 0.12, 0.12);
    // 主楼板按西南花房弧 R=2.4 裁剪＋电梯洞口 x 0.43~1.37 × z -2.62~-1.33（旧洞口实板回填）；
    // P1-3：室内片外缘内收 0.075 至墙内皮（±3.525/±2.825），电梯洞口四边各外扩 0.02（电梯井道零改动）；
    // 露台片另挤一片（m.terraceFloor）：与室内片同厚同高、共边不重叠，面层换浅奶油大方砖
    g.add(finishSlab(arcCutSlabMesh(arcCutSlabShape({ x0: 0.43, x1: 1.37, z0: -2.62, z1: -1.33 }, true, 0.075), m.floor), finish.upper));
    const terrace=arcCutSlabMesh(terraceSlabShape(),m.windowTrim);
    // The extruded slab is rotated -90° on X, so its local +Z is the walking surface.
    const tiles=splitFaceByLocalNormal(terrace,0,0,1,cafeTile(m));
    if(tiles){tiles.castShadow=true;g.add(tiles);}
    g.add(terrace);
    // Painted cream-ivory curved cornice moulding along the southwest terrace underside & rim
    for (const [cy, cr] of [[0.008, 0.018], [0.112, 0.013]] as const) {
      const corniceGeo = new THREE.TorusGeometry(2.406, cr, 8, 32, Math.PI / 2);
      corniceGeo.rotateX(Math.PI / 2);
      corniceGeo.rotateY(-Math.PI / 2);
      const cornice = new THREE.Mesh(corniceGeo, m.windowTrim);
      cornice.position.set(-1.2, cy, 0.5);
      cornice.castShadow = false;
      cornice.receiveShadow = true;
      g.add(cornice);
    }
    // A single mitred cream moulding on the approved front and east faces.
    g.add(frontRightBelt(m));
    g.add(box(3.67, 0.15, 0.14, m.windowTrim, -1.835, 0.095, -3.035, false));
    // 背面腰线补齐东半段，与西半段同高同厚，整圈拉通（原先只到 x=0 为止）
    g.add(box(3.67, 0.15, 0.14, m.windowTrim, 1.835, 0.095, -3.035, false));
    g.add(westStoneBelt(m));
    // P1-3：2F 卧室 A 南法式门洞（x 1.85~2.85）内加高 0.03 奶油石门槛压条（y 3.00~3.03），
    // 盖住内收后门洞下 1F 南墙顶（组基面 2.88，相对 y 0.135）；
    // 2026-12-11 系统性防闪：原 0.02 厚时顶面距楼板顶仅 0.02（近共面），加厚到 0.03 拉开到 0.03
    g.add(box(1.0, 0.03, 0.15, m.stoneCap, 2.35, 0.135, 2.9, false));
    // 东南法式半圆阳台：洁净瓷白阶梯雕花底座（告别棕色厚底），上层微嵌奶油石踏面，整体融入奶油白立面
    for(let i=0;i<18;i++){
      const a=-Math.PI/2+i*Math.PI/18,b=-Math.PI/2+(i+1)*Math.PI/18;
      facadeFairyLine(g,m,[2.35+.83*Math.sin(a),.035,2.9+.83*Math.cos(a)],[2.35+.83*Math.sin(b),.035,2.9+.83*Math.cos(b)],(a+b)/2);
    }
    const se = new THREE.Mesh(new THREE.CylinderGeometry(0.80, 0.78, 0.082, 24, 1, false, -Math.PI / 2, Math.PI), m.windowTrim);
    se.position.set(2.35, 0.058, 2.9);
    se.castShadow = true; se.receiveShadow = true;
    g.add(se);
    const seCornice = new THREE.Mesh(new THREE.CylinderGeometry(0.825, 0.815, 0.024, 24, 1, false, -Math.PI / 2, Math.PI), m.windowTrim);
    seCornice.position.set(2.35, 0.098, 2.9);
    seCornice.castShadow = false; seCornice.receiveShadow = true;
    g.add(seCornice);
    const seSoffit = new THREE.Mesh(new THREE.CylinderGeometry(0.73, 0.68, 0.036, 24, 1, false, -Math.PI / 2, Math.PI), m.windowTrim);
    seSoffit.position.set(2.35, 0.002, 2.9);
    seSoffit.castShadow = false; seSoffit.receiveShadow = true;
    g.add(seSoffit);
    const sePad = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.008, 24, 1, false, -Math.PI / 2, Math.PI), m.stoneCap);
    sePad.position.set(2.35, 0.111, 2.9);
    sePad.castShadow = false; sePad.receiveShadow = true;
    g.add(sePad);
    // 精致巴黎风弧形护栏：14 根纤细瓷白立柱＋细浅香槟金双横栏＋精致菱形雕花腰带（去掉粗笨椭圆和大粉球）
    const seCount = 14;
    const sePos: [number, number, number][] = [];
    const seMid: [number, number, number][] = [];
    for (let i = 0; i <= seCount; i++) {
      const a = -Math.PI / 2 + (i / seCount) * Math.PI;
      sePos.push([2.35 + 0.78 * Math.sin(a), 0.13, 2.9 + 0.78 * Math.cos(a)]);
      if (i < seCount) {
        const am = -Math.PI / 2 + ((i + 0.5) / seCount) * Math.PI;
        seMid.push([2.35 + 0.78 * Math.sin(am), 0.70, 2.9 + 0.78 * Math.cos(am)]);
      }
    }
    g.add(roundBalusterMesh(sePos, 0.70, m.windowTrim, 0.0115));
    // 立柱中段精致浅金小圆环装饰
    const collarGeo = new THREE.CylinderGeometry(0.016, 0.016, 0.022, 8);
    const collars = new THREE.InstancedMesh(collarGeo, m.gold, sePos.length);
    const cm4 = new THREE.Matrix4();
    sePos.forEach((p, i) => { cm4.makeTranslation(p[0], 0.43, p[2]); collars.setMatrixAt(i, cm4); });
    collars.castShadow = false;
    g.add(collars);
    // 两端贴墙修长法式端柱＋小金顶珠
    for (const x of [1.57, 3.13]) {
      const post = cyl(0.024, 0.026, 0.73, m.windowTrim, x, 0.485, 2.9, 10);
      post.castShadow = false;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), m.gold);
      cap.position.set(x, 0.865, 2.9);
      g.add(post, cap);
    }
    // 纤细雅致瓷白顶扶手＋双细浅香槟金饰线＋底栏
    const seRail = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.026, 10, 32, Math.PI), m.windowTrim);
    seRail.rotation.x = Math.PI / 2;
    seRail.position.set(2.35, 0.835, 2.9);
    seRail.castShadow = false;
    g.add(seRail);
    for (const fy of [0.745, 0.655]) {
      const frieze = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.009, 6, 30, Math.PI), m.gold);
      frieze.rotation.x = Math.PI / 2;
      frieze.position.set(2.35, fy, 2.9);
      frieze.castShadow = false;
      g.add(frieze);
    }
    const seBotRail = new THREE.Mesh(new THREE.TorusGeometry(0.78, 0.018, 8, 28, Math.PI), m.windowTrim);
    seBotRail.rotation.x = Math.PI / 2;
    seBotRail.position.set(2.35, 0.145, 2.9);
    seBotRail.castShadow = false;
    g.add(seBotRail);
    // 顶带精致浅金菱形花饰（纤巧通透，绝不抢眼）
    const diamondGeo = new THREE.OctahedronGeometry(0.024, 0);
    const diamonds = new THREE.InstancedMesh(diamondGeo, m.gold, seMid.length);
    seMid.forEach((p, i) => {
      cm4.makeScale(0.95, 1.35, 0.55);
      cm4.setPosition(p[0], p[1], p[2]);
      diamonds.setMatrixAt(i, cm4);
    });
    diamonds.castShadow = false;
    g.add(diamonds);
    // 瓷白细弧线托边＋精致端托块
    const seBracket = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.016, 8, 28, Math.PI), m.windowTrim);
    seBracket.rotation.x = Math.PI / 2;
    seBracket.position.set(2.35, -0.008, 2.9);
    seBracket.castShadow = false;
    g.add(seBracket);
    for (const x of [1.57, 3.13]) g.add(box(0.048, 0.072, 0.048, m.windowTrim, x, 0.005, 2.9, false));
    // 2F southwest terrace: the same simple white vertical guard as the small balcony.
    const arcPos: [number, number, number][] = [];
    for(const [y,r] of [[.85,.029],[.15,.021]] as const){
      const arc=new THREE.TorusGeometry(2.4,r,6,30,Math.PI/2);
      arc.rotateZ(Math.PI/2).rotateX(Math.PI/2);
      const rail=new THREE.Mesh(arc,m.windowTrim);
      rail.position.set(-1.2,y,.5);g.add(rail);
    }
    // Use fine bars in the former medallion bays and retain the original footprint.
    for(let i=1;i<20;i++){
      const a=Math.PI/2+i*Math.PI/40;
      arcPos.push([-1.2+2.4*Math.cos(a),.12,.5+2.4*Math.sin(a)]);
    }
    g.add(roundBalusterMesh(arcPos,.73,m.windowTrim,.013));
    for (const [px, pz] of [[-1.2, 2.9], [-3.6, 0.5]] as const) {
      const post = cyl(0.032, 0.032, 0.76, m.windowTrim, px, 0.50, pz, 10);
      post.castShadow = false;
      g.add(post);
    }
    // 西端 0.08H 短直扶手接墙（止于 z=0.48，与角柱圆柱 (-3.6,0.5) 零共面）
    g.add(box(0.056, 0.06, 0.08, m.windowTrim, -3.6, 0.853, 0.44, false));
    g.add(box(0.036, 0.036, 0.08, m.windowTrim, -3.6, 0.15, 0.44, false));

  }

  /* ---------- 3F 楼板（slab_3f）：仅东块 ---------- */
  {
    const g = makeGroup(G, "slab_3f", f3 - 0.12, 0.12);
    // P1-3：四块板外缘内收至墙内皮（x ±3.525、z ±2.825，3F 西缘收至 0.225），
    // 电梯洞口四边各外扩 0.02（x 0.43~1.37、z -2.62~-1.33，电梯井道零改动）
    g.add(finishSlab(box(0.205, 0.12, 5.65, m.floor, 0.3275, 0.06, 0), finish.upper)); // 西条 x 0.225~0.43
    g.add(finishSlab(box(2.155, 0.12, 5.65, m.floor, 2.4475, 0.06, 0), atticBathFinish(m,finish.upper))); // 东块 x 1.37~3.525
    g.add(finishSlab(box(0.94, 0.12, 0.205, m.floor, 0.9, 0.06, -2.7225), finish.upper)); // 北段 z -2.825~-2.62
    g.add(finishSlab(box(0.94, 0.12, 4.155, m.floor, 0.9, 0.06, 0.7475), finish.upper)); // 南段 z -1.33~+2.825
  }

  /* ---------- 1F 北墙：按 x=0.3 拆东/西两段（P1-R2）——
     西段一扇大拱窗，与二楼工作室上下对齐；
     东段 x 0.3~3.6 开餐厅→茶室门 d_tea_dining；客厅大景只藏东段，西段满高保留 ---------- */
  {
    const g = makeGroup(G, "wall_1f_n_w", f1, H);
    // v19 P1-2：西端延至 -3.675 齐平外转角，消除 1F/2F 西北角凹槽
    nsWall(g, -3.675, 3.975, -2.9, H, m.wall, winHoles("n1w", f1), m.wallInner, 1);
    dressNorthWindows(makeCutDecor(g), m, "n1w", f1, -2.9);
    // v19 P2-2：暖光复古壁灯 ×2 对称微调至 x=-3.13 / -0.16，远离茶室玻璃转角 x=0.00 且不贴西北角
    const dgNW = makeCutDecor(g);
    for (const x of [-3.13, -0.16]) dressLantern(dgNW, m, x, rel(2.05, f1), -2.975, "n");
  }
  {
    const g = makeGroup(G, "wall_1f_n_e", f1, H);
    // v13：餐厅北窗拆除，改开茶室门 d_tea_dining（x +1.50~+2.50，双开玻璃门向客厅开，门扇扫掠不碰茶室家具）
    // The east wall owns the final corner strip so daily cutaway cannot open a slit.
    nsWall(g, 0.3, 3.225, -2.9, H, m.wall, [
      ...winHoles("n1", f1),
      { c0: 1.5, c1: 2.5, y0: 0, y1: DOOR_H },
    ], m.wallInner, 1);
    dressWallWindows(g, m, "n1", f1, "n", -2.9);
    const teaLeaves = makeCutDecor(g);
    for (const s of [-1, 1]) {
      // P1-4：茶室门玻璃改单面 Plane（原 0.04 厚盒体 4 层自叠），内玻璃 renderOrder=11
      const leaf = addResidentDoorLeaf(teaLeaves, s);
      leaf.add(glassPlane(0.45, DOOR_H, m.glassInner, -s * 0.225, DOOR_H / 2, 0, 0, 11, "inner"));
      leaf.add(box(0.45, 0.06, 0.05, m.trim, -s * 0.225, DOOR_H - 0.03, 0, false));
    }
  }

  /* ---------- 1F 南墙（x -1.2~3.6，西南为花房弧区） ---------- */
  {
    const g = makeGroup(G, "wall_1f_s", f1, H);
    const holes = [
      ...winHoles("s1", f1),
      { c0: 0.025, c1: 1.075, y0: 0, y1: DOOR_H + 0.44, roundTop: true }, // 主门：真拱顶（与亮子同弧，顶 2.29）
    ];
    // v19 P1-2：东端延至 +3.675 齐平 3F 山墙外皮，消除东南角竖向凹槽
    nsWall(g, -1.2, 4.875, 2.9, H, m.wall, holes, m.wallInner, -1);
    dressWallWindows(g, m, "s1", f1, "s", 2.9);
    const dgS1 = makeCutDecor(g);
    // Keep the surround, columns and pediment with the opening as this wall retracts.
    addEntryPortico(dgS1, m);
    addEntryLights(dgS1, m);

  }

  /* ---------- 1F 东墙 ---------- */
  {
    const g = makeGroup(G, "wall_1f_e", f1, H);
    // v19 P1-2：z 收至 ±2.825 紧顶南北外墙内皮，外转角完全齐平无凹槽、零共面重叠
    ewWall(g, 3.6, -2.975, 2.825, H, m.wall, winHolesEW("e1", f1), m.wallInner, -1);
    dressWallWindows(g, m, "e1", f1, "e", 0, 3.6);
    const dgE1 = makeCutDecor(g);
    dressEast(dgE1,m,"e1",f1);
    // 东侧转角柱与西侧同款（原先只有西墙有，东南/东北角光秃秃）
    cornerPilaster(dgE1,m,3.688,-2.745,true);
    cornerPilaster(dgE1,m,3.688,2.745,true);
    // 餐厅东室内暖光壁灯（墙面 x=3.525，朝西向室内）
    dressLantern(dgE1, m, 3.525, rel(2.05, f1), -2.4, "w");

  }

  /* ---------- 1F 西墙（z -2.9~0.5）＋厨房侧门 ---------- */
  {
    const g = makeGroup(G, "wall_1f_w", f1, H);
    // v12：厨房侧门 d_kitchen_side（原地法式化）；
    // v14：厨房西窗 w1f_w_kitchen 已删，西墙 1F 只留侧门＋实心墙
    // P0-2：1F 西墙高 H→2.525（顶 2.975），藏于 2F 西腰线 y 2.97~3.03 内，脱离露台面 y=3.00 共面
    ewWall(g, -3.6, -2.825, 0.5, 2.525, m.wall, [
      ...winHolesEW("w1", f1),
      { c: -0.5, w: 0.9, y0: 0, y1: DOOR_H },
    ], m.wallInner, 1);
    const decor = makeCutDecor(g);
    // 侧门原地法式化（v12）：外凸奶油门套 #fbf8f2＋石门槛＋上 58% 格栅玻璃／
    // 下 42% 线脚门板＋北侧金把＋扁平门楣＋门顶壁灯（无拱形亮子，净空不够）
    // 门套：两竖挺（z -1.02~-0.95 / -0.05~+0.02）＋顶横档，外凸至 x=-3.735
    for (const z of [-0.985, -0.015]) decor.add(box(0.059, 1.865, 0.07, m.fence, -3.7055, 0.9875, z));
    decor.add(box(0.06, 0.07, 0.90, m.fence, -3.705, 1.885, -0.5));
    // 石门槛 #dcd1c1：0.92×0.06，外凸 0.04 至 x=-3.715，绝对 y 0.45~0.51
    g.add(box(0.04, 0.06, 0.92, m.stone, -3.695, 0.024, -0.5));
    // 门扇框：两侧竖挺（z -0.95~-0.90 / -0.10~-0.05）＋顶/中横档（rel 1.79~1.85 / 0.78~0.84）
    for (const z of [-0.925, -0.075]) decor.add(box(0.04, DOOR_H, 0.05, m.trim, -3.6, DOOR_H / 2, z));
    decor.add(box(0.04, 0.06, 0.80, m.trim, -3.6, 1.82, -0.5));
    decor.add(box(0.04, 0.06, 0.80, m.trim, -3.6, 0.81, -0.5));
    // 上 58% 透明玻璃＋2×3 法式六格栅（净 0.74×0.95，rel y 0.84~1.79）
    // P1-4：侧门上玻璃改单面 Plane（原 0.03 厚盒体），外玻璃 renderOrder=10
    decor.add(glassPlane(0.74, 0.95, m.glass, -3.6, 1.315, -0.5, Math.PI / 2));
    decor.add(box(0.03, 0.95, 0.03, m.trim, -3.62, 1.315, -0.5)); // 格栅竖棂
    for (const y of [1.157, 1.473]) for (const z of [-0.6925, -0.3075]) {
      decor.add(box(0.03, 0.03, 0.355, m.trim, -3.62, y, z));
    } // 格栅横棂
    // 下 42% 立体线脚门板：内芯＋奶油回字线脚（rel y 0.02~0.78）
    decor.add(box(0.03, 0.7, 0.76, m.stone, -3.6, 0.4, -0.5));
    for (const y of [0.06, 0.74]) decor.add(box(0.02, 0.04, 0.8, m.fence, -3.615, y, -0.5));
    for (const z of [-0.89, -0.11]) decor.add(box(0.02, 0.64, 0.04, m.fence, -3.615, 0.4, z));
    // 北侧浅香槟金门把（z=-0.85，rel y=0.92）；P1-5：门把关投影
    decor.add(box(0.03, 0.14, 0.03, m.gold, -3.64, 0.92, -0.85, false));
    // 扁平奶油门楣（rel y 1.92~1.98）＋门顶暖光壁灯（中心 y=2.50，总高 ≤0.14）
    decor.add(box(0.06, 0.06, 1.04, m.fence, -3.705, 1.95, -0.5));
    cornerPilaster(decor,m,-3.688,-2.745,true);
    cornerPilaster(decor,m,-3.688,.392,true);
    // 门顶壁灯：简模灯笼罩＋暖光晕（v15 方案 A，墙面 x=-3.675，朝西）
    dressLantern(decor, m, -3.678, 2.05, -0.5, "w");
    // 一楼西墙攀墙蔷薇：主藤在侧门北侧墙面，花簇贴墙散开（浅粉玫瑰＋深绿叶）
    {
      const vineFlowers: [number, number, number][] = [];
      for (let i = 0; i < 11; i++) {
        const t = i / 10;
        vineFlowers.push([-3.735, 0.35 + t * 2.0, -1.95 + Math.sin(t * 5.2) * 0.34 + (i % 3 - 1) * 0.09]);
      }
      roseVine(decor, m, [[-3.70, 1.32, -1.92, 2.35]], vineFlowers);
    }
    // v16：撤下北段假窗尺寸浮雕，保持干净实墙面（避让室内冰箱与西棚玫瑰藤）
    // 西墙玫瑰藤已随 v12 移至西棚中柱 -1.25／南柱 +0.35／北柱 -2.85＋顶西梁（见 courtyard.ts），墙面不再挂藤
  }

  /* ---------- 1F 花房（wall_1f_sunroom）：弧玻璃＋5 弧柱＋北界隔断 ---------- */
  {
    const g = makeGroup(G, "wall_1f_sunroom", f1, H);
    const { cx, cz } = LAYOUT.sunroom;
    addSunroomFrame(g,m,H);
    // 低植带环扇 R 2.62~2.90：落地（y=0 为底、高 0.25H），圆弧严格位于圆心 (-1.2,0.5) 西南象限
    const bedShape = new THREE.Shape();
    bedShape.moveTo(cx, -cz - 2.9);
    bedShape.absarc(cx, -cz, 2.9, -Math.PI / 2, -Math.PI, true);
    bedShape.absarc(cx, -cz, 2.62, -Math.PI, -Math.PI / 2, false);
    bedShape.closePath();
    const bed = new THREE.Mesh(
      new THREE.ExtrudeGeometry(bedShape, { depth: 0.25, bevelEnabled: false }), m.stone,
    );
    bed.rotation.x = -Math.PI / 2;
    bed.position.y = -0.45; // 组基面 f1=0.45，落到绝对 y=0
    g.add(bed);
    // 花房北界 z=0.50（勘误 S2）：满铺 x -3.60~-1.20，0.45H 护墙裙＋细格栅透明玻璃隔断，仅东口通行
    g.add(box(2.329, 0.45, 0.12, m.trim, -2.3645, 0.225, 0.5));
    const paneHeight = H - 0.17 - 0.45; // 护墙裙顶到顶梁底，止于露台板下
    const part = new THREE.Mesh(new THREE.PlaneGeometry(2.4, paneHeight), m.glassInner);
    part.position.set(-2.4, 0.45 + paneHeight / 2, 0.52); // 黄标闪烁修：玻璃面从 z=0.50 移出，与 1F 西墙南端面（z=0.50）脱开共面
    part.renderOrder = 11;
    g.add(part);
    for (let i = 0; i < 6; i++) {
      g.add(box(0.03, paneHeight, 0.03, m.trim, -3.45 + i * 0.45, 0.45 + paneHeight / 2, 0.5, false));
    }
    // P0-2：花房北界顶梁下沉至 H-0.145（顶 2.88，紧贴 slab_2f 底面），
    // 彻底脱离 2F 露台瓷砖顶面 y=3.00（原顶 3.00 与露台面 2.40×0.095 整条精确共面，已核实）
    g.add(box(2.4, 0.05, 0.14, m.trim, -2.4, H - 0.145, 0.5));
  }

  /* ---------- 1F 茶室：北/西实心奶油墙＋大拱窗（改法一，2026-12-11） ----------
     改法一重做：北墙／西墙由玻璃＋护墙裙改成和主楼同款的实心奶油白墙，
     茶室从“外挂玻璃棚”变真正从主楼长出来的法式小偏厅。
     北墙只保留居中拱顶双开玻璃门 d_tea_north（x=+1.80）及门灯。
     西墙：一扇大圆拱观景窗（w1f_tea_w，1.20×1.60，窗台 y=1.02），正对西北后院玫瑰花架。
     东墙（实心奶油墙）＋东墙拱形石膏线框／壁灯／吊灯不动；1F 家具（茶桌／茶垫／矮柜）不动。
     拆掉：玻璃北墙／西墙、护墙裙、腰线、8 个小圆拱框、纱帘、西北角柱。
     北墙／西墙外花箱（courtyard.ts）保留原位。
     北墙／西墙归独立组 wall_1f_tea_nw：daily 藏（北面看进茶室）、open/f1 面向镜头压矮、
     f2/f3/living/studio 藏；东墙组 wall_1f_tea 仍按东面判定。 */
  {
    const g = makeGroup(G, "wall_1f_tea", f1, H);
    const gNW = makeGroup(G, "wall_1f_tea_nw", f1, H);
    const decor = makeCutDecor(g);
    // 整面北墙只有一个实洞，固定侧窗连同窗框、玻璃和纱帘一起撤下。
    nsWall(gNW, -0.075, 3.75, -5.15, H, m.wall,
      [{ c0: 1.3, c1: 2.3, y0: 0, y1: DOOR_H + 0.44, roundTop: true }],
      m.wallInner, 1);
    // 西墙：实心奶油墙，洞口＝大圆拱观景窗（winHolesEW("teaW")）
    ewWall(gNW, 0, -5.075, -2.975, H, m.wall, winHolesEW("teaW", f1), m.wallInner, 1);
    // 西墙大拱窗：童话圆拱窗（鲜奶油白框＋极透玻璃＋室内纱帘＋窗台板）
    const teaEntry = makeCutDecor(gNW);
    dressWallWindows(gNW, m, "teaW", f1, "w", -5.15, 0);
    for (const jx of [1.283, 2.317]) {
      teaEntry.add(box(0.064, DOOR_H - 0.025, 0.062, m.windowTrim, jx, (DOOR_H + 0.025) / 2, -5.15, false));
    }
    for (const side of [-1, 1]) {
      const outer = 1.8 + side * 0.459;
      const inner = 1.8 + side * 0.028;
      const cx = (outer + inner) / 2;
      const span = Math.abs(outer - inner) - 0.04;
      teaEntry.add(glassPlane(span + 0.012, DOOR_H - 0.115, m.glass, cx, (DOOR_H + 0.042) / 2, -5.15));
      for (const x of [outer, inner]) teaEntry.add(box(0.04, DOOR_H - 0.02, 0.048, m.windowTrim, x, (DOOR_H + 0.02)/2, -5.15, false));
      for (const [y,h] of [[DOOR_H - 0.025, 0.05], [0.85, 0.036], [0.05, 0.06]] as const) {
        teaEntry.add(box(span, h, 0.048, m.windowTrim, cx, y, -5.15, false));
      }
      teaEntry.add(box(0.02, 0.14, 0.024, m.gold, inner + side * 0.018, 0.94, -5.185, false));
    }
    // 北门拱形亮子（真洞口版）：玻璃进洞口中线，奶油白拱框拉出墙外皮 0.025，
    // 亮子下横档填门顶（1.85）到亮子底（1.87）的缝；壁灯落门两侧（x=1.15/2.45）
    dressDoorArchInOpening(makeCutDecor(gNW), m, { cx: 1.8, cy: DOOR_H + 0.23, cz: -5.15, w: 1.0, h: 0.42, facing: "n", frameMat: m.windowTrim, lampDx: 0.15 });
    // 东墙：实心奶油墙（v14：B 窗 w1f_tea_e 已删；v19 P1-2：南止于 -2.975 紧顶主楼北墙外皮，零重叠）
    ewWall(g, 3.6, -5.075, -2.975, H, m.wall, winHolesEW("teaE", f1), m.wallInner, -1);
    // 壁灯：中心 y=2.70（框顶上方），简模灯笼罩＋暖光晕（v15 方案 A，墙面 x=3.675，朝东），不加真实点光源，关投影
    dressLantern(decor, m, 3.675, rel(2.7, f1), -4.0, "e");
    const panel=facadePanel(m,1.22,1.81);
    panel.rotation.y=Math.PI/2;
    panel.position.set(3.675,.265,-4);
    decor.add(panel);
    // 茶室改造第 5 步：玻璃顶正中垂挂暖黄微缩吊灯（x=1.8，z=-4.025），傍晚开灯时整间茶室像发光的水晶盒；
    // 改法一：改挂到新单坡粉瓦顶下，位置不变；随一楼家具显隐，细金杆顶嵌进瓦顶底面，灯罩用 lampWarm（傍晚自发光）
    {
      const pendant = makeGroup(G, "tea_pendant", f1, H);
      pendant.userData.hideWithWall = "roof_tea";
      const chX = 1.8, chZ = -4.025;
      const rod = cyl(0.012, 0.012, 0.5, m.gold, chX, rel(2.87, f1), chZ, 6);
      rod.castShadow = false;
      pendant.add(rod);
      const shade = cyl(0.07, 0.07, 0.16, m.lampWarm, chX, rel(2.54, f1), chZ, 6);
      shade.castShadow = false;
      pendant.add(shade);
      // 金珠顶饰（r=0.045 球面，底恰贴灯罩顶面无平行面近贴；杆穿珠心）
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), m.gold);
      bead.position.set(chX, rel(2.665, f1), chZ);
      bead.castShadow = false;
      pendant.add(bead);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 4), m.gold);
      finial.position.set(chX, rel(2.44, f1), chZ);
      finial.castShadow = false;
      pendant.add(finial);
      // 暖光晕（朝北，傍晚／夜晚显形）
      const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), m.halo);
      halo.position.set(chX, rel(2.54, f1), chZ);
      halo.rotation.y = Math.PI;
      halo.renderOrder = 9;
      halo.castShadow = false;
      halo.receiveShadow = false;
      pendant.add(halo);
    }
  }

  /* ---------- 1F 内隔断（part_1f_int） ---------- */
  {
    const g = makeGroup(G, "part_1f_int", f1, H);
    // 壁炉已独立靠北墙。拆除旧炉背墙及花房入口矮墙；保留厨房柜边的隔断。
    // 厨房东半高墙略缩至 z=-1.75（勘误附带）：x=-0.4 处半高隔断
    g.add(box(0.12, 1.1, 1.075, m.wallInner, -0.4, 0.55, -2.2875));
  }

  /* ---------- 2F 北墙（工作室和书房各一扇） ---------- */
  {
    const g = makeGroup(G, "wall_2f_n", f2, H);
    // v19 P1-2：东西延至 ±3.675 齐平 3F 山墙外皮，消除东北/西北外转角竖向凹槽
    // 西低坡北檐的瓦面压到 y≈5.50；原全高 5.55 墙头穿出瓦面成为白带。
    // 只收进屋面下方的西侧墙头，不推墙、不改窗：交界 x=0.075 已被主屋西坡覆盖。
    const wingCeilingY = 5.475;
    const junctionX = 0.075;
    const northWindows = winHoles("n2", f2);
    nsWall(g, -3.675, junctionX + 3.675, -2.9, wingCeilingY - f2, m.wall,
      northWindows.filter(w => w.c1 < junctionX), m.wallInner, 1);
    nsWall(g, junctionX, 3.675 - junctionX, -2.9, H, m.wall,
      northWindows.filter(w => w.c0 > junctionX), m.wallInner, 1);
    const loftBond=box(.090,.079,.127,m.wall,.054,5.512-f2,-2.901,false);
    loftBond.name="north_roof_wall_bond";
    g.add(loftBond);
    dressNorthWindows(makeCutDecor(g), m, "n2", f2, -2.9);
    const northLights=makeCutDecor(g);
    facadeFairyLine(northLights,m,[-3.58,2.36,-3.10],[3.58,2.36,-3.10],Math.PI);
  }

  /* ---------- 2F 南墙（含工作室南外墙 z=0.40、v17 删正中窗改甜品招牌、左侧大厅方窗＋右侧阳台门） ---------- */
  {
    const g = makeGroup(G, "wall_2f_s", f2, H);
    const balconyDoorH = 1.87; // 顶 y=4.87，与全部圆润 2F 拱窗顶边齐平；拱顶半径 0.5，弹簧线 y=1.37
    const doorSpringY = balconyDoorH - 0.5; // 1.37
    const holes = [
      ...winHoles("s2", f2),
      { c0: 1.85, c1: 2.85, y0: 0, y1: balconyDoorH, roundTop: true }, // 卧室 A 拱顶法式阳台门 x=2.35
    ];
    // v19 P1-2：东端延至 +3.675 齐平 3F 山墙外皮，消除东南外转角竖向凹槽
    nsWall(g, -1.2, 4.875, 2.9, H, m.wall, holes, m.wallInner, -1);
    dressWallWindows(g, m, "s2", f2, "s", 2.9);
    const dgS2 = makeCutDecor(g);
    // Decorative blind arch: solid wall stays intact, centred over the portico.
    const blind = new THREE.Group(); blind.name = "front_french_blind_window";
    blind.position.set(.72,.52,2.985); dgS2.add(blind);
    blind.add(facadePanel(m,1.02,1.49,true));
    for (const side of [-1,1]) {
      const bx=side*.215;
      blind.add(box(.405,.88,.038,m.windowTrim,bx,.53,.049,false));
      for(let j=0;j<10;j++){
        const louver=box(.335,.028,.036,m.windowTrim,bx,.17+j*.075,.083,false);
        louver.rotation.x=-.43; blind.add(louver);
      }
      blind.add(box(.035,.90,.052,m.windowTrim,bx+side*.19,.53,.079,false));
    }
    blind.add(box(.14,.12,.075,m.windowTrim,0,1.42,.078,false));
    flowerBox(blind,m,0,.02,.16,.97,.18,.19,true,1);
    // Lower roof edge, attached to the cutaway wall rather than floating in world space.
    facadeFairyLine(dgS2,m,[-3.35,2.19,.77],[-1.35,2.19,.77],0);
    facadeFairyLine(dgS2,m,[-1.12,2.44,3.095],[3.58,2.44,3.095],0);
    // 卧室 A 南拱顶法式阳台门：拱形内凹微蓝清玻璃（out=-0.030）＋鲜奶油白拱形外门套＋拱顶法式双开内框（v19 P0-4：已删拱顶上方残留直横过梁）
    const doorGlass = new THREE.Mesh(new THREE.ShapeGeometry(archShape(0.98, balconyDoorH), 16), m.glass);
    placeOnWall(doorGlass, 2.35, balconyDoorH / 2, 2.9, "s", -0.03);
    doorGlass.renderOrder = 10;
    doorGlass.userData.glassLayer = "outer";
    doorGlass.castShadow = false;
    doorGlass.receiveShadow = false;
    dgS2.add(doorGlass);
    // 拱形外门套（外宽 1.13，内宽 0.94，与窗框同做法；out +0.125，与原边柱同 z 面，边柱已并入门套不再单设；
    // 2026-12-11 系统性防闪：环背 z=3.025，距墙外皮 2.975 拉开 0.05（原 0.0965 只留 0.0215，近共面闪））
    const doorArchRing = archRingMesh(
      1.13, -balconyDoorH / 2, balconyDoorH / 2,
      0.94, -balconyDoorH / 2 + 0.03, balconyDoorH / 2 - 0.03,
      0.043, m.windowTrim,
    );
    placeOnWall(doorArchRing, 2.35, balconyDoorH / 2, 2.9, "s", 0.125);
    dgS2.add(doorArchRing);
    // 法式双开门扇细内框：两侧竖挺止于弹簧线，中缝竖挺伸入拱顶（顶 y=1.82，距拱内缘 ≥0.03），
    // 横档改到弹簧线 y=1.37＋底档 y=0.038；一对浅金门把居中于 z=2.904，零共面
    const doorSideStileH = doorSpringY - 0.028; // 1.342
    for (const x of [1.88, 2.82]) {
      dgS2.add(box(0.024, doorSideStileH, 0.018, m.windowTrim, x, 0.028 + doorSideStileH / 2, 2.904, false));
    }
    for (const [y0, y1] of [[0.05, doorSpringY - 0.012], [doorSpringY + 0.012, 1.82]] as const) {
      dgS2.add(box(0.024, y1 - y0, 0.018, m.windowTrim, 2.35, (y0 + y1) / 2, 2.904, false));
    }
    for (const y of [0.038, doorSpringY]) {
      dgS2.add(box(0.916, 0.024, 0.018, m.windowTrim, 2.35, y, 2.904, false));
    }
    for (const dx of [-0.045, 0.045]) {
      dgS2.add(box(0.014, 0.09, 0.016, m.gold, 2.35 + dx, 0.92, 2.922, false));
    }
    // 工作室南外墙 z=0.40（x -3.60~-1.20）：全高实心外墙＋石膏线框浮雕（北侧室内面分拆香草奶白）
    // P1-5：线框关投影；P2-1：内衬板外移至距 trim 框面 0.025H（中心 z 0.545，背面 0.535，与框面 0.51 拉开 0.025）
    // v19 P1-2：西端收至 -3.525 紧顶 2F 西墙内皮，与 wall_2f_w(z 至 0.475) 齐平交角零重叠
    // 和北檐同一规则：工作室南墙头收进现有西低坡，不冒出连续白条。
    const studioSouthH = 5.475 - f2;
    const studioSouthWall = box(2.325, studioSouthH, 0.15, m.wall, -2.3625, studioSouthH / 2, 0.4);
    g.add(studioSouthWall);
    const studioSouthInner = splitFaceByLocalNormal(studioSouthWall, 0, 0, -1, m.wallInner);
    if (studioSouthInner) g.add(studioSouthInner);
    // 工作室南外墙一对自发光复古壁灯（z=0.49，P1-17）；黄标闪烁次修：灯体 castShadow=false，与全屋其他壁灯一致，消灯周阴影 acne
    // v15 方案 A：方块罩改简模灯笼罩＋墙面暖光晕（墙面 z=0.475，朝南）
    for (const x of [-3.5, -1.3]) dressLantern(dgS2, m, x, 1.6, 0.475, "s");
    // 2F 西南露台檐口：原红白条纹遮阳篷已删，改纯白檐口板＋细檐线，
    // 贴工作室南墙 z=0.475，随 wall_2f_s 剖视同步隐去，绝不悬空。
    {
      const eave = new THREE.Group();
      eave.name = "terrace_white_eave";
      const ax0 = -3.34, ax1 = -1.36, span = ax1 - ax0, cx = (ax0 + ax1) / 2;
      // 纯白檐口板（微出墙面收边）＋板下细线脚＋墙面收口条
      const slabE = box(span + 0.10, 0.055, 0.30, m.windowTrim, cx, 2.26, 0.475 + 0.135, false);
      slabE.userData.skipVillaPicking = true;
      eave.add(slabE);
      const bead = box(span + 0.10, 0.035, 0.035, m.windowTrim, cx, 2.215, 0.475 + 0.272, false);
      bead.userData.skipVillaPicking = true;
      eave.add(bead);
      eave.add(box(span + 0.08, 0.065, 0.07, m.windowTrim, cx, 2.315, 0.505, false));
      dgS2.add(eave);
    }
    // 露台玻璃门（P0-11）：x=-1.20 沿 z 向——两道拱形柱廊＋内侧 z 0.85~2.45 双开透明玻璃门
    for (const z of [0.85, 2.45]) g.add(cyl(0.09, 0.09, H - 0.12, m.trim, -1.2, (H - 0.12) / 2, z, 10));
    // 花房露台白柱缠浅粉蔷薇藤：藤贴柱面螺旋而上，花簇绕柱散开
    {
      const colFlowers: [number, number, number][] = [];
      for (const cz of [0.85, 2.45]) {
        for (let i = 0; i < 9; i++) {
          const a = i * 1.15 + cz;
          colFlowers.push([-1.2 + Math.cos(a) * 0.125, 0.3 + i * 0.24, cz + Math.sin(a) * 0.125]);
        }
      }
      roseVine(dgS2, m, [[-1.09, 1.22, 2.45, 2.3], [-1.09, 1.22, 0.85, 2.3]], colFlowers);
    }
    for (const s of [-1, 1]) {
      // P1-4：露台玻璃门扇改单面 Plane（原 0.04 厚盒体，细框 0.05 厚仍包住玻璃、双向留 0.025 间隙）
      dgS2.add(glassPlane(0.61, DOOR_H - 0.10, m.glass, -1.2, (DOOR_H + 0.05) / 2, 1.65 + s * 0.34, Math.PI / 2));
    }
    // 双开门扇奶油白细框（B1，包住现有玻璃，沿 x 厚 0.05 略凸 0.005 防 z-fighting）
    for (const z of [1.31, 1.99]) {
      dgS2.add(box(0.05, 0.08, 0.58, m.trim, -1.2, 0.04, z, false));
      dgS2.add(box(0.05, 0.04, 0.58, m.trim, -1.2, 1.83, z, false));
    }
    // Stiles terminate on the sill, not inside the loggia columns.
    for (const z of [1.00, 1.62, 1.68, 2.30]) {
      dgS2.add(box(0.05, DOOR_H, 0.04, m.trim, -1.2, DOOR_H / 2, z, false));
    }
    // 中缝一对浅金法式竖拉手（B2，露台外侧 x=-1.24）
    for (const z of [1.58, 1.72]) dgS2.add(box(0.03, 0.14, 0.02, m.gold, -1.24, 0.95, z, false));
    // 余段固定透明玻璃密封：z 0.40~0.85 / 2.45~2.90
    for (const z of [0.625, 2.675]) {
      // P1-4：固定侧玻改单面 Plane（原 0.04 厚盒体），外玻璃 renderOrder=10
      // 黑圈修（2026-12-11）：侧玻 x -1.2→-1.225→-1.25——
      // -1.225 仍与露台弧栏杆首根竖条西面（x=-1.225，竖条 0.05 宽居中 x=-1.2，
      // z 2.875~2.925 × y 3.00~3.72）精确共面，上轮移位撞上竖条未修掉；
      // 再西移 0.025 至 -1.25：离竖条 0.025、离 B3 横挺西面（x=-1.23）0.02、
      // 离顶梁西面（x=-1.26）0.01、离 2F 南墙西端面（x=-1.20）0.05，均脱离共面
      g.add(glassPlane(0.45, H - 0.10, m.glass, -1.236, (H - 0.10) / 2, z, Math.PI / 2));
    }
    // 门上亮子封口（A）：门扇顶 y=4.85 至柱廊顶梁底 y=5.43 之间 0.58 高整段原为空洞
    dgS2.add(box(0.08, 0.06, 1.6, m.trim, -1.2, 1.88, 1.65, false)); // 门楣横挺，压住门扇顶沿，两端接进圆柱
    // P1-4：门上亮子玻璃改单面 Plane（原 0.04 厚盒体），外玻璃 renderOrder=10
    dgS2.add(glassPlane(1.58, 0.56, m.glass, -1.2, 2.16, 1.65, Math.PI / 2)); // 固定亮子玻璃：下沿埋入横挺中线、上沿微嵌顶梁底 0.01
    for (const z of [1.25, 1.65, 2.05]) dgS2.add(box(0.05, 0.52, 0.03, m.trim, -1.2, 2.17, z, false)); // 亮子竖棂 3 根，均分 4 格，中棂对齐门中缝
    // 两侧固定侧玻同高横挺（B3）：与门楣横挺拉通整面 2.50 宽法式横档线
    for (const z of [0.625, 2.675]) g.add(box(0.06, 0.05, 0.45, m.trim, -1.2, 1.88, z, false));
    // 柱廊顶梁：北端留在平玻璃顶洞口内，原本伸到 z=0.475 的梁头
    // 改为低帽收进瓦檐底（平玻璃交接缝另由瓦下收口托住）。
    dgS2.add(box(0.12, 0.12, 2.23, m.trim, -1.2, H - 0.06, 1.710, false));
    g.add(box(0.12, 0.028, 0.105, m.trim, -1.2, H - 0.106, 0.5275, false));
  }

  /* ---------- 2F 东墙 / 西墙 ---------- */
  {
    const g = makeGroup(G, "wall_2f_e", f2, H);
    // v19 P1-2：z 收至 ±2.825 紧顶南北外墙内皮，消除东南/东北角凹槽与半截竖条错觉
    ewWall(g, 3.6, -2.825, 2.825, H, m.wall, winHolesEW("e2", f2), m.wallInner, -1);
    dressWallWindows(g, m, "e2", f2, "e", 0, 3.6);
    const dgE2 = makeCutDecor(g);
    dressEast(dgE2,m,"e2",f2);
    facadeFairyLine(dgE2,m,[3.78,2.40,-2.82],[3.78,2.40,2.82],Math.PI/2);
    cornerPilaster(dgE2,m,3.688,-2.739,true);
    cornerPilaster(dgE2,m,3.688,2.739,true);
    // 书房东室内暖光壁灯（墙面 x=3.525，朝西向室内）
    dressLantern(dgE2, m, 3.525, rel(4.6, f2), -2.4, "w");

  }
  {
    const g = makeGroup(G, "wall_2f_w", f2, H);
    // v19 P1-2：北端收至 -2.825 紧顶北墙内皮，南端延至 0.475 齐平工作室南外墙外皮
    ewWall(g, -3.6, -2.825, 0.475, H, m.wall, winHolesEW("w2", f2), m.wallInner, 1);
    dressWallWindows(g, m, "w2", f2, "w", 0, -3.6);
    const wc=makeCutDecor(g);
    cornerPilaster(wc,m,-3.688,-2.739,true);
    cornerPilaster(wc,m,-3.688,.382,true);
    // One level bed moulding at the plaster/gable join, underneath the pink eave.
    const gableBed=box(.055,.049,2.998,m.windowTrim,-3.699,2.545,-1.25,false);
    gableBed.name="west_gable_bed_moulding";
    wc.add(gableBed);
    // 2F 西墙山墙三角：底 z -2.77~+0.27（y=5.55），顶点 z=-1.25（y=6.175），
    // 斜边全程收在西低坡瓦板厚内（roofBot+0.054 ~ roofTop-0.034），既严丝合缝又不戳穿瓦面
    const gable2f = gableWall(-2.77, 0.27, rel(5.55, f2), -1.25, rel(6.175, f2), WALL_T, m.wall);
    gable2f.rotation.y = -Math.PI / 2;
    gable2f.position.set(-3.525, 0, 0);
    g.add(gable2f);
    const gable2fIn = splitFaceByLocalNormal(gable2f, 0, 0, -1, m.wallInner);
    if (gable2fIn) g.add(gable2fIn);
  }

  /* ---------- 2F: French 1.1m wainscot half-wall + slim arched glass screen (study / bedroom). ---------- */
  {
    const g = makeGroup(G, "part_2f_int", f2, H);
    // 1.1m 法式护墙半墙 + 纤细香槟金长虹玻璃拱屏（x 1.24~2.02 / z=-0.36），卧室通道 x=2.02~3.52 仍完全畅通
    const buildDivider = () => {
      const part = new THREE.Group();
      const w = 0.78, cx = 1.63, cz = -0.36;
      // 1.1m 奶油白法式护墙板半墙＋踢脚＋顶帽
      part.add(box(w, 1.08, 0.11, m.wallInner, cx, 0.54, cz));
      part.add(box(w + 0.02, 0.09, 0.13, m.windowTrim, cx, 0.045, cz, false));
      part.add(box(w + 0.04, 0.038, 0.15, m.windowTrim, cx, 1.095, cz, false));
      // 双面法式线框浮雕
      for (const s of [-1, 1]) {
        part.add(box(w - 0.14, 0.72, 0.016, m.windowTrim, cx, 0.58, cz + s * 0.062, false));
      }
      // 1.1m~2.08m 纤细香槟金框＋半透磨砂拱形玻璃屏风
      const gH = 0.94, gBase = 1.115;
      const pane = glassPlane(w - 0.08, gH - 0.06, m.glassInner, cx, gBase + gH / 2, cz, 0, 11, "inner");
      pane.userData.skipVillaPicking = true;
      part.add(pane);
      for (const sx of [cx - w / 2 + 0.025, cx, cx + w / 2 - 0.025]) {
        part.add(box(0.026, gH, 0.034, m.brassMatte, sx, gBase + gH / 2, cz, false));
      }
      for (const sy of [gBase + 0.015, gBase + gH * 0.52, gBase + gH - 0.015]) {
        part.add(box(w - 0.02, 0.024, 0.034, m.brassMatte, cx, sy, cz, false));
      }
      return part;
    };
    const studyDivider = buildDivider();
    if(m.sunlitLook){
      const viewingScreen = new THREE.Group();
      viewingScreen.name = "study_halfwall_cutaway";
      viewingScreen.userData = {hideWhenCut:true,minCutScale:.87};
      viewingScreen.add(studyDivider);
      g.add(viewingScreen);
    } else g.add(studyDivider);
  }

  /* ---------- 茶室单坡粉瓦顶（roof_tea，改法一） ----------
     改法一重做：拆单坡玻璃顶，换同款草莓粉扇贝瓦单坡顶＋奶白裙边。
     南沿贴 2F 北墙 y=3.25 → 北沿齐茶室北墙顶 y=3.00（北檐微出 0.06），
     瓦面按与主屋顶一致的世界坡面投影（扇贝 0.30×0.24H，朝北檐顺坡）。东西两端三角口用实心奶油三角封头（内面香草奶白）封严，
     底边落墙顶。daily/open/focus 藏顶（show 才露面），俯视看茶室全区。 */
  {
    const g = makeGroup(G, "roof_tea", f2, 0.25);
    const tr = LAYOUT.teaRoof;
    const run = tr.z1 - tr.z0; // 2.25
    const rise = tr.ySouth - tr.yNorth; // 0.25
    const slopeLen = Math.hypot(run, rise);
    const ang = Math.atan2(rise, run);
    const cx = (tr.x0 + tr.x1) / 2, cz = (tr.z0 + tr.z1) / 2;
    const cy = rel((tr.ySouth + tr.yNorth) / 2, f2);
    // 瓦面坡板（南北微出檐 0.06、东西各出 0.06，厚 0.08；南沿埋进 2F 北墙，北沿压北墙顶）
    const slab = box(tr.x1 - tr.x0 + 0.12, 0.08, slopeLen + 0.12, m.roof, cx, cy, cz);
    slab.rotation.x = -ang;
    projectPitchedRoof(slab, "z", -ang);
    g.add(slab);
    // 东西三角封头（实心奶油墙，内面香草奶白；底边落墙顶 y=3.00）
    const zSouthFace = tr.z1 - WALL_T / 2; // -2.975（2F 北墙外皮）
    for (const x of [tr.x0, tr.x1]) {
      const s = new THREE.Shape();
      // shape x = -z_world（rotation.y=π/2 后 z_world=-x_shape），y 相对 f2
      s.moveTo(-tr.z0, 0);
      s.lineTo(-zSouthFace, 0);
      s.lineTo(-zSouthFace, rise);
      s.closePath();
      const cheek = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: WALL_T, bevelEnabled: false }), m.wall);
      cheek.rotation.y = Math.PI / 2;
      // 西封头 x -0.075~0.075（贴西墙）、东封头 x 3.525~3.675（贴东墙）
      cheek.position.set(x === tr.x0 ? -WALL_T / 2 : tr.x1 - WALL_T / 2, 0, 0);
      cheek.castShadow = true;
      cheek.receiveShadow = true;
      g.add(cheek);
      // 内面香草奶白（西封头内面朝东＋x＝局部＋z；东封头内面朝西－x＝局部－z）
      const inner = splitFaceByLocalNormal(cheek, 0, 0, x === tr.x0 ? 1 : -1, m.wallInner);
      if (inner) g.add(inner);
    }
    // Subtle valance on the three exposed lips only. The two side returns
    // start behind the corner and end just short of the upstairs wall.
    roofLace(g,m,[tr.x0-.074,.035,tr.z0-.071],[tr.x1+.074,.035,tr.z0-.071]);
    for(const x of [tr.x0-.076,tr.x1+.076]){
      roofLace(g,m,[x,.034,tr.z0-.047],[x,.278,zSouthFace-.013],false,.039);
    }
  }

  /* ---------- 3F 山墙（南北独立组）＋膝墙（东西独立组） ---------- */
  {
    const g = makeGroup(G, "wall_3f_n_gable", f3, RIDGE_Y - f3);
    const rearArch = winHoles("gableN", f3)[0]!;
    const n = pentagonGable(m.wall, { rect: rearArch });
    n.position.set(0, 0, -2.9 - WALL_T / 2);
    g.add(n);
    const nIn = splitFaceByLocalNormal(n, 0, 0, 1, m.wallInner);
    if (nIn) g.add(nIn);
    dressNorthWindows(makeCutDecor(g), m, "gableN", f3, -2.9);
    gableLace(makeCutDecor(g), m, -3.002);
    g.add(box(3.53,.16,.15,m.windowTrim,1.875,.08,-3.035,false));
  }
  {
    const g = makeGroup(G, "wall_3f_s_gable", f3, RIDGE_Y - f3);
    // 南山墙：全屋唯一圆窗 C（x=1.875, y=6.75, r=0.45；v17 加回奶油白细十字窗格）
    const rw = ROUND_WINDOWS[0];
    const s = pentagonGable(m.wall, { circle: { cx: rw.center, cy: rw.y - f3, r: rw.r } });
    s.position.set(0, 0, 2.9 - WALL_T / 2);
    g.add(s);
    const sIn = splitFaceByLocalNormal(s, 0, 0, -1, m.wallInner);
    if (sIn) g.add(sIn);
    dressRoundWindow(makeCutDecor(g), m, rw.center, rw.y - f3, 2.9, rw.r, "s");
    gableLace(makeCutDecor(g), m, 3.002);
    g.add(box(3.53,.16,.15,m.windowTrim,1.875,.08,3.035,false));
  }
  {
    const g = makeGroup(G, "wall_3f_e_knee", f3, 0.67);
    // 膝墙高 0.67（y 5.55~6.22，低于主坡顶面 6.246 且高于内衬底面 6.195，不戳穿瓦面、室内无缝）；
    // z 收至 ±2.825 紧顶南北山墙内皮，避免与山墙外皮共面
    const eKnee = box(0.15, 0.67, 5.65, m.wall, 3.6, 0.335, 0);
    g.add(eKnee);
    const eKneeIn = splitFaceByLocalNormal(eKnee, -1, 0, 0, m.wallInner);
    if (eKneeIn) g.add(eKneeIn);
    // v19 P1-2：3F 东檐底线脚延至 ±2.975 与南北山墙外皮齐平收口（y 5.90~5.98）
    g.add(box(0.15, 0.16, 5.95, m.windowTrim, 3.735, 0.12, 0, false));
  }
  {
    const g = makeGroup(G, "wall_3f_w_knee", f3, 0.67);
    const wKnee = box(0.15, 0.67, 5.65, m.wall, 0.15, 0.335, 0);
    g.add(wKnee);
    const wKneeIn = splitFaceByLocalNormal(wKnee, 1, 0, 0, m.wallInner);
    if (wKneeIn) g.add(wKneeIn);
  }

  void Z_EPS;
  return G;
}
