import * as THREE from "three";
import { VILLA_COLORS } from "./villaConfig";
import type { DayPhase } from "../houseConfig";

export type Phase = DayPhase;

/* ---------- 程序化贴图（沿用旧 dollhouse 写法，改色为 v11 瓦/墙） ---------- */

function canvasTexture(
  size: number,
  draw: (g: CanvasRenderingContext2D, s: number) => void,
  rx = 1, ry = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext("2d")!;
  draw(g, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

export function wallTexture(rx = 2, ry = 2) {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = hex(VILLA_COLORS.wallCream);
    g.fillRect(0, 0, s, s);
    g.fillStyle = "rgba(220,200,170,0.35)";
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        g.beginPath();
        g.arc(32 + x * 64 + (y % 2 ? 16 : -8), 32 + y * 64, 5, 0, Math.PI * 2);
        g.fill();
      }
  }, rx, ry);
}

export function roofTexture(rx = 3, ry = 3) {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = hex(VILLA_COLORS.tileRoof);
    g.fillRect(0, 0, s, s);
    const rows = 5, rh = s / rows, cw = s / 4;
    for (let r = 0; r < rows; r++) {
      const y = r * rh, off = r % 2 ? cw / 2 : 0;
      for (let i = -1; i < 5; i++) {
        const cx = i * cw + off + cw / 2;
        g.fillStyle = (r + i) % 2 ? "rgba(255,255,255,0.13)" : "rgba(122,52,72,0.14)";
        g.beginPath(); g.arc(cx, y, cw / 2, 0, Math.PI); g.fill();
        g.strokeStyle = hex(VILLA_COLORS.tileRoofLight);
        g.lineWidth = 3;
        g.beginPath(); g.arc(cx, y, cw / 2 - 1, 0, Math.PI); g.stroke();
      }
    }
  }, rx, ry);
}

/** v15 屋顶修：按坡面世界尺寸克隆瓦片材质——扇贝格统一约 0.30m 宽（u）× 0.24m 高（v），
 *  不再共用一张 repeat (3,3) 贴图。u/v 为坡面顶面的两边长（BoxGeometry 顶面 u 沿局部 x、v 沿局部 z）。
 *  贴图格：256px 画 5 行×4 列扇贝，格宽 64px；u 方向 4 格 = 1.2m → repeat.u = u/1.2；
 *  v 方向 5 行 = 1.2m → repeat.v = v/1.2（长宽比与原贴图一致）。
 *  克隆件记入 m.roofClones（贴图记入 m.textures），由 index.ts dispose 统一释放。 */
export function roofMat(m: Materials, faceU: number, faceV: number): THREE.MeshStandardMaterial {
  const tex = roofTexture(Math.max(0.05, faceU / 1.2), Math.max(0.05, faceV / 1.2));
  tex.anisotropy = 8;
  m.textures.push(tex);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
  m.roofClones.push(mat);
  return mat;
}

/** 壁灯暖光晕：径向渐变（中心暖金→边缘透明），贴在灯后墙面，renderOrder 9。 */
export function haloTexture() {
  return canvasTexture(256, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, "rgba(255,196,110,0.6)");
    grad.addColorStop(0.5, "rgba(255,196,110,0.22)");
    grad.addColorStop(1, "rgba(255,196,110,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
  }, 1, 1);
}

export function floorTexture(rx = 1, ry = 1) {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = hex(VILLA_COLORS.floorWood);
    g.fillRect(0, 0, s, s);
    const cols = 5, cw = s / cols;
    for (let i = 0; i < cols; i++) {
      const x = i * cw;
      g.fillStyle = i % 2 ? "rgba(190,140,80,0.12)" : "rgba(255,246,224,0.12)";
      g.fillRect(x, 0, cw, s);
      g.fillStyle = "rgba(160,110,60,0.28)";
      g.fillRect(x + cw - 3, 0, 3, s);
    }
  }, rx, ry);
}

/**
 * 露台大方砖：白模 terraceAlbedo 配色（#EAD9C6 砖面／#C4AF96 灰缝），
 * 2×2 方格、细灰缝、单砖轻微色差＋细 speckle（确定性画法，构建花色稳定）；
 * repeat (1,1) 时砖约 0.5H。只用于室外露台面，室内地板仍用 floorTexture。
 */
export function terraceTileTexture(rx = 1, ry = 1) {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = "#c4af96"; // 灰缝底色（白模 terraceAlbedo）
    g.fillRect(0, 0, s, s);
    const n = 2, cw = s / n;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const j = (((x * 7 + y * 13) % 5) / 5 - 0.5) * 0.1;
        g.globalAlpha = 0.94 + j;
        g.fillStyle = "#ead9c6"; // 浅奶油砖面（白模 terraceAlbedo）
        g.fillRect(x * cw + 2, y * cw + 2, cw - 4, cw - 4);
      }
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 900; i++) { // 细 speckle（白模同款思路，确定性点位）
      g.fillStyle = i % 2 ? "rgba(190,150,130,0.06)" : "rgba(255,255,255,0.07)";
      g.fillRect((i * 97) % s, (i * 57) % s, 1, 1);
    }
  }, rx, ry);
}

/** 远景环带贴图：淡粉蓝雾化欧式屋顶剪影。 */
export function skylineTexture() {
  return canvasTexture(1024, (g, s) => {
    const grad = g.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0, "#cfe0f2");
    grad.addColorStop(0.55, "#f3dfe4");
    grad.addColorStop(1, "#f7e8dd");
    g.fillStyle = grad;
    g.fillRect(0, 0, s, s);
    g.fillStyle = "rgba(190,150,165,0.55)";
    for (let x = 0; x < s; x += 64) {
      const h = 60 + ((x * 37) % 90);
      g.fillRect(x, s - h - 40, 44, h);
      g.beginPath();
      g.moveTo(x - 4, s - h - 40);
      g.lineTo(x + 22, s - h - 78);
      g.lineTo(x + 48, s - h - 40);
      g.fill();
    }
  }, 1, 1);
}

/* ---------- 共享材质工厂：透明玻璃统一一个实例 ---------- */

export interface Materials {
  wall: THREE.MeshStandardMaterial;
  wallInner: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  /** v16：全屋统一暖白色（#FFFDF7）外窗框、窗套、窗台板与阳台细栏。 */
  windowTrim: THREE.MeshStandardMaterial;
  /** 电梯独立奶油白：夜景微暖自发光，不动全屋 trim（Gemini 电梯方案）。 */
  elevatorTrim: THREE.MeshStandardMaterial;
  roof: THREE.MeshStandardMaterial;
  roofInner: THREE.MeshStandardMaterial;
  floor: THREE.MeshStandardMaterial;
  /** 室外露台面层：浅奶油大方砖（白模 terrace 配色），只用于露台/阳台地面。 */
  terraceFloor: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  glassInner: THREE.MeshStandardMaterial;
  /** 电梯玻璃独立实例：living 视角只调它，不动全屋玻璃（P1-14）。 */
  glassElevator: THREE.MeshStandardMaterial;
  /** 屋顶老虎窗玻璃实例（保持 roof.ts 兼容，同样使用高透清玻璃参数）。 */
  glassDark: THREE.MeshStandardMaterial;
  /** v15 方案 A：壁灯暖光晕（径向渐变贴图，MeshBasic，双面）。 */
  halo: THREE.MeshBasicMaterial;
  /** v15 屋顶修：按坡克隆的瓦片材质（贴图已记入 textures，随场景 dispose）。 */
  roofClones: THREE.MeshStandardMaterial[];
  /** 法式草坪共享材质（M-R8）：原 courtyard.ts 内联新建，合批后丢弃未 dispose，改用它。 */
  lawn: THREE.MeshStandardMaterial;
  /** 玫瑰藤叶：深灰绿 #7d966b（v12 西棚玫瑰藤统一叶色）。 */
  leaf: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  pinkDoor: THREE.MeshStandardMaterial;
  shutterPink: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  walnut: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  stoneCap: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  paveWarm: THREE.MeshStandardMaterial;
  pavePink: THREE.MeshStandardMaterial;
  paveEdge: THREE.MeshStandardMaterial;
  water: THREE.MeshStandardMaterial;
  fence: THREE.MeshStandardMaterial;
  lampWarm: THREE.MeshStandardMaterial;
  /** 电梯 3F 顶冠灯独立实例：夜里不再跟全屋壁灯共用 lampWarm 的 1.9。 */
  lampElevatorCrown: THREE.MeshStandardMaterial;
  sky: THREE.MeshBasicMaterial;
  skyline: THREE.MeshBasicMaterial;
  textures: THREE.Texture[];
}

export function createMaterials(maxAniso = 8): Materials {
  const terraceTile = terraceTileTexture();
  const haloTex = haloTexture();
  const textures = [wallTexture(), roofTexture(), floorTexture(), skylineTexture(), terraceTile, haloTex];
  // P0-6：全局各向异性 4→Math.min(8, maxAniso)，改善掠射角纹理走样
  for (const t of textures) t.anisotropy = Math.min(8, maxAniso);
  // v16：极高通透清玻璃（opacity 0.12 ∈ [0.10, 0.15]，低反光去灰雾，看清室内小人）
  const glass = new THREE.MeshStandardMaterial({
    color: VILLA_COLORS.glassWarm, transparent: true, opacity: 0.12,
    roughness: 0.08, metalness: 0.02, depthWrite: false, side: THREE.DoubleSide,
  });
  // P1-14：内玻璃不再与外玻璃同一实例，否则 renderOrder 分层失效。
  const glassInner = new THREE.MeshStandardMaterial({
    color: VILLA_COLORS.glassWarm, transparent: true, opacity: 0.12,
    roughness: 0.08, metalness: 0.02, depthWrite: false, side: THREE.DoubleSide,
  });
  // 老虎窗玻璃实例（保持 roof.ts 引用不动，同用高透清玻璃）
  const glassDark = new THREE.MeshStandardMaterial({
    color: VILLA_COLORS.glassWarm, transparent: true, opacity: 0.12,
    roughness: 0.08, metalness: 0.02, depthWrite: false, side: THREE.DoubleSide,
  });
  const halo = new THREE.MeshBasicMaterial({
    map: haloTex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
  });
  const glassElevator = new THREE.MeshStandardMaterial({
    color: VILLA_COLORS.glassWarm, transparent: true, opacity: 0.09, // 降雾：日常 0.09（views 按视角再调）
    roughness: 0.12, metalness: 0.05, depthWrite: false, side: THREE.DoubleSide,
  });
  // P2-3：屋顶内衬改 FrontSide（可见面为坡板底面，外法线朝室内，单面足矣）
  // ＋polygonOffset 推后 2 档防与外瓦共面；userData.noShadow 令合批时强制关投影、
  // 且不进顶点色桶（保留原材质，polygonOffset/FrontSide 合批后仍有效）。
  const roofInner = new THREE.MeshStandardMaterial({
    color: 0xfff0dc, roughness: 0.95, side: THREE.FrontSide,
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
  });
  roofInner.userData.noShadow = true;
  return {
    wall: new THREE.MeshStandardMaterial({ map: textures[0], roughness: 0.9 }),
    wallInner: new THREE.MeshStandardMaterial({ color: 0xfff8ec, roughness: 0.95 }),
    trim: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.wallCream, roughness: 0.8 }),
    windowTrim: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.windowWhite, roughness: 0.72 }),
    elevatorTrim: new THREE.MeshStandardMaterial({
      color: 0xf7f0e4, roughness: 0.65, metalness: 0,
      emissive: 0xfff0d8, emissiveIntensity: 0,
    }),
    roof: new THREE.MeshStandardMaterial({ map: textures[1], roughness: 0.85 }),
    roofInner,
    floor: new THREE.MeshStandardMaterial({ map: textures[2], roughness: 0.85 }),
    terraceFloor: new THREE.MeshStandardMaterial({ map: terraceTile, roughness: 0.85 }),
    glass,
    glassInner,
    glassElevator,
    glassDark,
    halo,
    roofClones: [],
    lawn: new THREE.MeshStandardMaterial({ color: 0xa9c08a, roughness: 1 }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x7d966b, roughness: 0.9 }),
    gold: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.champagne, roughness: 0.35, metalness: 0.25 }), // 浅金低金属度，不抢奶油白骨架
    pinkDoor: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.doorPink, roughness: 0.6 }),
    shutterPink: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.shutterPink, roughness: 0.7 }),
    wood: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.woodLight, roughness: 0.85 }),
    walnut: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.woodWalnut, roughness: 0.8 }),
    stone: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.stoneWarm, roughness: 0.9 }),
    stoneCap: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.stoneCap, roughness: 0.85 }),
    stoneDark: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.stoneDark, roughness: 0.9 }),
    paveWarm: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.paveWarm, roughness: 0.95 }),
    pavePink: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.pavePink, roughness: 0.95 }),
    paveEdge: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.paveEdge, roughness: 0.95 }),
    water: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.fountainWater, roughness: 0.15, metalness: 0.1 }),
    fence: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.fenceWhite, roughness: 0.8 }),
    lampWarm: new THREE.MeshStandardMaterial({
      color: 0xffe9b0, emissive: 0xffc46b, emissiveIntensity: 0.55, roughness: 0.4,
    }),
    // 顶冠灯：与 lampWarm 同底色，夜里单独调暗（壁灯仍要 1.9）。
    lampElevatorCrown: new THREE.MeshStandardMaterial({
      color: 0xffe9b0, emissive: 0xffc46b, emissiveIntensity: 0.55, roughness: 0.4,
    }),
    sky: new THREE.MeshBasicMaterial({ color: 0xdfeaf6, side: THREE.BackSide, fog: false, depthWrite: false }),
    skyline: new THREE.MeshBasicMaterial({ map: textures[3], side: THREE.DoubleSide, fog: false, transparent: true, opacity: 0.9 }),
    textures,
  };
}

/** 昼夜：玻璃保持高通透不发白发黄，改由室内暖光与内衬/地板微暖照亮室内橱窗感。 */
export function applyPhaseToMaterials(m: Materials, phase: Phase) {
  const k = phase === "day" ? 0.18 : phase === "dusk" ? 0.95 : 1.55;
  // v16：玻璃本身压至极低自发光（不发白/发黄糊住视线），室内由真实暖色点光源＋地板/顶棚微暖照亮
  m.glass.emissive.setHex(0xffd8a8);
  m.glass.emissiveIntensity = phase === "day" ? 0 : phase === "dusk" ? 0.03 : 0.05;
  m.glassInner.emissive.setHex(0xffd8a8);
  m.glassInner.emissiveIntensity = phase === "day" ? 0 : phase === "dusk" ? 0.02 : 0.04;
  m.glassDark.emissive.setHex(0xffd8a8);
  m.glassDark.emissiveIntensity = phase === "day" ? 0 : phase === "dusk" ? 0.02 : 0.03;
  // 室内地板与屋顶内衬在傍晚/夜晚叠加柔和暖色漫反射，配合室内点光源形成“微缩橱窗”通透感
  m.floor.emissive.setHex(0xffc982);
  m.floor.emissiveIntensity = phase === "day" ? 0 : phase === "dusk" ? 0.09 : 0.18;
  m.roofInner.emissive.setHex(0xffd8a0);
  m.roofInner.emissiveIntensity = phase === "day" ? 0 : phase === "dusk" ? 0.08 : 0.16;
  // v15 方案 A：壁灯光晕——白天 0、黄昏 0.3、夜里 0.45
  m.halo.opacity = phase === "day" ? 0 : phase === "dusk" ? 0.3 : 0.45;
  m.glassElevator.emissive.setHex(0xffa860);
  m.glassElevator.emissiveIntensity = Math.min(k * 0.3, 0.05);
  // v15 方案 A：金线夜自发光关掉（0.16→0），金只留主门亮子和门把当金属本色
  m.gold.emissive.setHex(0xe8b96a);
  m.gold.emissiveIntensity = 0;
  // v15 方案 A：百叶夜自发光关掉（0.07→0）；全屋只留书房北窗一处轻百叶
  m.shutterPink.emissive.setHex(0xe8a8b8);
  m.shutterPink.emissiveIntensity = 0;
  // 电梯骨架夜景微暖自发光：夜里读作奶油法式柱廊，不再冷灰铁架；
  // 夜里 0.14 太亮（比周围墙亮 30~40%），降到 0.05，黄昏 0.08→0.03
  m.elevatorTrim.emissive.setHex(0xfff0d8);
  m.elevatorTrim.emissiveIntensity = phase === "day" ? 0 : phase === "dusk" ? 0.03 : 0.05;
  m.lampWarm.emissive.setHex(0xffb45e);
  m.lampWarm.emissiveIntensity = phase === "day" ? 0.55 : phase === "dusk" ? 1.15 : 1.9;
  // 电梯顶冠灯单独调暗：夜里 1.9 是全屋最亮点，降到 0.7；壁灯仍用 lampWarm
  m.lampElevatorCrown.emissive.setHex(0xffb45e);
  m.lampElevatorCrown.emissiveIntensity = phase === "day" ? 0.55 : phase === "dusk" ? 0.6 : 0.7;
  m.sky.color.setHex(phase === "day" ? 0xdfeaf6 : phase === "dusk" ? 0xf6c9b8 : 0x38304a);
}

/* ---------- 几何助手 ---------- */

export function box(
  w: number, h: number, d: number, mat: THREE.Material,
  x = 0, y = 0, z = 0, shadow = true,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = true;
  return m;
}

export function cyl(
  rTop: number, rBottom: number, h: number, mat: THREE.Material,
  x = 0, y = 0, z = 0, seg = 12,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * 带真洞口的墙：Shape 在 XY 平面（x 沿墙、y 为相对墙底的高度），
 * holes 为矩形洞（沿墙坐标 c0~c1、相对高度 y0~y1），挤出厚度 t
 * （沿 +z）。返回 mesh，调用方旋转/摆放到墙位。
 */
export function wallWithHoles(
  len: number, height: number, t: number, mat: THREE.Material,
  holes: { c0: number; c1: number; y0: number; y1: number; roundTop?: boolean; circle?: { cx: number; cy: number; r: number } }[],
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(len, 0);
  shape.lineTo(len, height);
  shape.lineTo(0, height);
  shape.closePath();
  for (const h of holes) {
    const p = new THREE.Path();
    if (h.circle) {
      p.absarc(h.circle.cx, h.circle.cy, h.circle.r, 0, Math.PI * 2, true);
      shape.holes.push(p);
      continue;
    }
    if (h.roundTop) {
      const r = (h.c1 - h.c0) / 2;
      const cy = h.y1 - r;
      p.moveTo(h.c0, h.y0);
      p.lineTo(h.c0, cy);
      p.absarc((h.c0 + h.c1) / 2, cy, r, Math.PI, 0, true);
      p.lineTo(h.c1, h.y0);
      p.closePath();
    } else {
      p.moveTo(h.c0, h.y0);
      p.lineTo(h.c1, h.y0);
      p.lineTo(h.c1, h.y1);
      p.lineTo(h.c0, h.y1);
      p.closePath();
    }
    shape.holes.push(p);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 三角形山墙（带可选圆窗/矩形窗洞），Shape 在 XY 平面，挤出厚度 t。 */
export function gableWall(
  x0: number, x1: number, baseY: number, peakX: number, peakY: number,
  t: number, mat: THREE.Material,
  roundHole?: { cx: number; cy: number; r: number },
  rectHole?: { c0: number; c1: number; y0: number; y1: number; roundTop?: boolean },
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(x0, baseY);
  shape.lineTo(x1, baseY);
  shape.lineTo(peakX, peakY);
  shape.closePath();
  if (roundHole) {
    const p = new THREE.Path();
    p.absarc(roundHole.cx, roundHole.cy, roundHole.r, 0, Math.PI * 2, true);
    shape.holes.push(p);
  }
  if (rectHole) {
    const p = new THREE.Path();
    if (rectHole.roundTop) {
      const r = (rectHole.c1 - rectHole.c0) / 2;
      const cy = rectHole.y1 - r;
      p.moveTo(rectHole.c0, rectHole.y0);
      p.lineTo(rectHole.c0, cy);
      p.absarc((rectHole.c0 + rectHole.c1) / 2, cy, r, Math.PI, 0, true);
      p.lineTo(rectHole.c1, rectHole.y0);
      p.closePath();
    } else {
      p.moveTo(rectHole.c0, rectHole.y0);
      p.lineTo(rectHole.c1, rectHole.y0);
      p.lineTo(rectHole.c1, rectHole.y1);
      p.lineTo(rectHole.c0, rectHole.y1);
      p.closePath();
    }
    shape.holes.push(p);
  }
  const geo = new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false });
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** 拱形轮廓（中心为原点，宽 w、高 h，顶部圆弧半径 r = w/2，圆心 y = h/2 - r）。
 *  当 h < r（扁拱亮子，如主门 1.05×0.42、茶室北门 1.0×0.42）时按底边 y = -h/2 截断为弓形，
 *  避免半圆越过底边导致轮廓自交、Earcut 错连出斜块。 */
function archShape(w: number, h: number): THREE.Shape {
  const r = w / 2;
  const arcCy = h / 2 - r;
  const yBot = -h / 2;
  const s = new THREE.Shape();
  if (yBot <= arcCy) {
    s.moveTo(-r, yBot);
    s.lineTo(r, yBot);
    s.lineTo(r, arcCy);
    s.absarc(0, arcCy, r, 0, Math.PI, false);
    s.lineTo(-r, yBot);
  } else {
    const a0 = Math.asin((yBot - arcCy) / r);
    s.absarc(0, arcCy, r, a0, Math.PI - a0, false);
  }
  s.closePath();
  return s;
}

/** 拱形空心框：外拱与内洞同圆心（arcCy = h/2 - w/2），挤出 depth，无坐标偏移。
 *  扁拱（yBot > arcCy）时内外弧均按各自底边精确截断，严格嵌套无自交；
 *  内洞半径内收 0.01 脱离墙洞边（防闪规则 §4.2），底横条高 0.05。 */
function archFrameMesh(
  w: number, h: number, border: number, depth: number, mat: THREE.Material,
): THREE.Mesh {
  const r = w / 2;
  const arcCy = h / 2 - r;
  const yOuterBot = -h / 2;
  const barH = Math.min(border, 0.05);
  const yInnerBot = yOuterBot + barH;
  const rOut = r + border;
  const rIn = r - 0.01;

  const outer = new THREE.Shape();
  if (yOuterBot <= arcCy) {
    outer.moveTo(-rOut, yOuterBot);
    outer.lineTo(rOut, yOuterBot);
    outer.lineTo(rOut, arcCy);
    outer.absarc(0, arcCy, rOut, 0, Math.PI, false);
    outer.lineTo(-rOut, yOuterBot);
  } else {
    const aOut = Math.asin((yOuterBot - arcCy) / rOut);
    outer.absarc(0, arcCy, rOut, aOut, Math.PI - aOut, false);
  }
  outer.closePath();

  const hole = new THREE.Path();
  if (yInnerBot <= arcCy) {
    hole.moveTo(-rIn, yInnerBot);
    hole.lineTo(-rIn, arcCy);
    hole.absarc(0, arcCy, rIn, Math.PI, 0, true);
    hole.lineTo(rIn, yInnerBot);
  } else {
    const aIn = Math.asin((yInnerBot - arcCy) / rIn);
    hole.absarc(0, arcCy, rIn, Math.PI - aIn, aIn, true);
  }
  hole.closePath();
  outer.holes.push(hole);

  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments: 16 }), mat,
  );
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

/** 把朝 +z 的拱件摆到墙面上：cx/cy/cz 为墙中线处洞口中心，
 *  out 为沿外法线自墙中线的偏移（墙厚 0.15，外皮在 ±0.075）。 */
function placeOnWall(
  mesh: THREE.Mesh, cx: number, cy: number, cz: number,
  facing: "n" | "s" | "e" | "w", out: number,
) {
  if (facing === "s") mesh.position.set(cx, cy + mesh.position.y, cz + out);
  else if (facing === "n") {
    mesh.rotation.y = Math.PI;
    mesh.position.set(cx, cy + mesh.position.y, cz - out);
  } else if (facing === "e") {
    mesh.rotation.y = Math.PI / 2;
    mesh.position.set(cx + out, cy + mesh.position.y, cz);
  } else {
    mesh.rotation.y = -Math.PI / 2;
    mesh.position.set(cx - out, cy + mesh.position.y, cz);
  }
}

/** 拱形空心环（精确指定内外 yBot/yTop，零坐标偏移；防闪：洞边内收脱离墙洞）。 */
function archRingMesh(
  outerW: number, outerYBot: number, outerYTop: number,
  innerW: number, innerYBot: number, innerYTop: number,
  depth: number, mat: THREE.Material,
): THREE.Mesh {
  const rOut = outerW / 2;
  const cyOut = outerYTop - rOut;
  const outer = new THREE.Shape();
  outer.moveTo(-rOut, outerYBot);
  outer.lineTo(rOut, outerYBot);
  outer.lineTo(rOut, cyOut);
  outer.absarc(0, cyOut, rOut, 0, Math.PI, false);
  outer.lineTo(-rOut, outerYBot);
  outer.closePath();

  const rIn = innerW / 2;
  const cyIn = innerYTop - rIn;
  const hole = new THREE.Path();
  hole.moveTo(-rIn, innerYBot);
  hole.lineTo(-rIn, cyIn);
  hole.absarc(0, cyIn, rIn, Math.PI, 0, true);
  hole.lineTo(rIn, innerYBot);
  hole.closePath();
  outer.holes.push(hole);

  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments: 16 }), mat,
  );
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

/** 矩形空心环（精确指定内外 yBot/yTop，零坐标偏移；防闪：洞边内收脱离墙洞）。 */
function rectRingMesh(
  outerW: number, outerYBot: number, outerYTop: number,
  innerW: number, innerYBot: number, innerYTop: number,
  depth: number, mat: THREE.Material,
): THREE.Mesh {
  const outer = new THREE.Shape();
  outer.moveTo(-outerW / 2, outerYBot);
  outer.lineTo(outerW / 2, outerYBot);
  outer.lineTo(outerW / 2, outerYTop);
  outer.lineTo(-outerW / 2, outerYTop);
  outer.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-innerW / 2, innerYBot);
  hole.lineTo(-innerW / 2, innerYTop);
  hole.lineTo(innerW / 2, innerYTop);
  hole.lineTo(innerW / 2, innerYBot);
  hole.closePath();
  outer.holes.push(hole);

  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false }), mat,
  );
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

/** 圆形空心环（3F 唯一圆窗专用）。 */
function circleRingMesh(
  outerR: number, innerR: number, depth: number, mat: THREE.Material,
): THREE.Mesh {
  const outer = new THREE.Shape();
  outer.absarc(0, 0, outerR, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
  outer.holes.push(hole);
  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments: 24 }), mat,
  );
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

/** 外凸暖白窗台板＋底部细阴影压条（脱离窗洞底面 0.02，无共面；产生立体纵深与自然投影感）。 */
function addWindowSill(
  parent: THREE.Group, mat: Materials,
  cx: number, cy: number, cz: number, w: number, h: number,
  facing: "n" | "s" | "e" | "w",
) {
  const alongX = facing === "n" || facing === "s";
  const sign = facing === "s" || facing === "e" ? 1 : -1;
  // 窗台板：外皮 +0.075 向外挑至 +0.235（进深 0.16，中心 +0.155）；顶面落在 sillY+0.02（脱离窗洞底面），底面 sillY-0.045
  const sill = box(
    alongX ? w + 0.24 : 0.16, 0.065, alongX ? 0.16 : w + 0.24,
    mat.windowTrim,
    cx + (alongX ? 0 : sign * 0.155), cy - h / 2 - 0.0125, cz + (alongX ? sign * 0.155 : 0),
    false,
  );
  parent.add(sill);
  // 窗台板下方细暗槽托线（y: sillY-0.067 ~ sillY-0.045，内收至 +0.075~+0.155），强化日光下窗台立体投影层次
  const apron = box(
    alongX ? w + 0.18 : 0.08, 0.022, alongX ? 0.08 : w + 0.18,
    mat.stoneDark,
    cx + (alongX ? 0 : sign * 0.115), cy - h / 2 - 0.056, cz + (alongX ? sign * 0.115 : 0),
    false,
  );
  parent.add(apron);
}

/** v15 方案 A：简模灯笼罩＋墙面暖光晕。(x,y,z) 为墙面上的灯位点，外法线 facing；
 *  金灯座中心在墙外 0.02（贴墙面）、灯笼罩中心在墙外 0.075（后沿距墙面 0.005）、
 *  光晕面在墙外 0.012——三者皆不与墙面共面。 */
export function dressLantern(
  parent: THREE.Group, mat: Materials,
  x: number, y: number, z: number, facing: "n" | "s" | "e" | "w",
) {
  const alongX = facing === "n" || facing === "s";
  const sign = facing === "s" || facing === "e" ? 1 : -1;
  const ox = alongX ? 0 : sign;
  const oz = alongX ? sign : 0;
  const mount = box(
    alongX ? 0.05 : 0.04, 0.2, alongX ? 0.04 : 0.05,
    mat.gold, x + ox * 0.02, y, z + oz * 0.02,
  );
  mount.castShadow = false;
  parent.add(mount);
  const shade = cyl(0.07, 0.07, 0.16, mat.lampWarm, x + ox * 0.075, y, z + oz * 0.075, 6);
  shade.castShadow = false;
  parent.add(shade);
  const cap = box(0.1, 0.03, 0.1, mat.gold, x + ox * 0.075, y + 0.1, z + oz * 0.075);
  cap.castShadow = false;
  parent.add(cap);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), mat.halo);
  halo.position.set(x + ox * 0.012, y, z + oz * 0.012);
  if (facing === "n") halo.rotation.y = Math.PI;
  else if (facing === "e") halo.rotation.y = Math.PI / 2;
  else if (facing === "w") halo.rotation.y = -Math.PI / 2;
  halo.renderOrder = 9;
  halo.castShadow = false;
  halo.receiveShadow = false;
  parent.add(halo);
}

/**
 * v16 法式大拱窗（1F 统一＋3F 北山墙）：
 * - 高透清玻璃内凹于墙体（out=-0.025，离外墙皮 0.10 产生真实凹槽纵深）；
 * - 暖白内凹窗扇框（out -0.045~+0.015）＋暖白外窗套（out +0.070~+0.108，#FFFDF7）；
 * - 移除遮挡视线的粗十字格、纱帘与孤立百叶，仅在拱肩起拱线处保留极细装饰线（0.016），主视野 100% 干净完整；
 * - 底部外凸暖白窗台板＋暗槽托线。
 */
export function dressWindow(
  parent: THREE.Group, mat: Materials,
  opts: {
    cx: number; cy: number; cz: number;
    w: number; h: number; facing: "n" | "s" | "e" | "w";
    type?: "A" | "B" | "C";
    renderOrder?: number;
  },
) {
  const { cx, cy, cz, w, h, facing } = opts;
  const alongX = facing === "n" || facing === "s";

  // 1. 内凹高透拱形清玻璃（out=-0.030，单面 ShapeGeometry，renderOrder 10）
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(archShape(w, h), 16), mat.glass);
  placeOnWall(glass, cx, cy, cz, facing, -0.03);
  glass.renderOrder = opts.renderOrder ?? 10;
  glass.userData.glassLayer = "outer";
  glass.castShadow = false;
  glass.receiveShadow = false;
  parent.add(glass);

  // 2. 内凹暖白窗扇框（out -0.050~+0.025，内洞四边内收 0.035，距内外墙皮均 ≥0.025，零共面）
  const sash = archRingMesh(
    w + 0.03, -h / 2 - 0.015, h / 2 + 0.015,
    w - 0.07, -h / 2 + 0.035, h / 2 - 0.035,
    0.075, mat.windowTrim,
  );
  placeOnWall(sash, cx, cy, cz, facing, -0.05);
  parent.add(sash);

  // 3. 暖白外窗套（自墙外皮 +0.075 外出至 +0.113，底坐于窗台板顶 -h/2+0.02，洞边内收 0.025 零共面）
  const casing = archRingMesh(
    w + 0.13, -h / 2 + 0.02, h / 2 + 0.065,
    w - 0.05, -h / 2 + 0.048, h / 2 - 0.025,
    0.038, mat.windowTrim,
  );
  placeOnWall(casing, cx, cy, cz, facing, 0.075);
  parent.add(casing);

  // 4. 仅在拱肩起拱线处保留极细装饰线（0.014，停于窗扇内洞以内、out=0.000 距玻璃 0.024，零共面）
  const r = w / 2;
  const springY = cy + h / 2 - r;
  if (h > w * 1.15) {
    const transom = box(
      alongX ? w - 0.072 : 0.012, 0.016, alongX ? 0.012 : w - 0.072,
      mat.windowTrim, cx, springY, cz, false,
    );
    parent.add(transom);
    // 拱顶半圆内单根极细竖线（自横线顶起至拱内沿，不重叠、不向下伸入主视野）
    const fanH = Math.max(0.05, r - 0.048);
    const fanSpoke = box(
      0.012, fanH, 0.012,
      mat.windowTrim, cx, springY + 0.008 + fanH / 2, cz, false,
    );
    parent.add(fanSpoke);
  }

  // 5. 外凸暖白窗台板
  addWindowSill(parent, mat, cx, cy, cz, w, h, facing);
}

/**
 * v16 法式平顶方窗 / 落地阳台窗（2F 全层统一）：
 * - 高透清玻璃内凹于墙体（out=-0.025）；
 * - 暖白内凹窗扇框（out -0.045~+0.015）＋暖白外窗套（out +0.070~+0.108）＋暖白法式横过梁；
 * - 移除正中粗窗格与纱帘，仅在顶部保留极细横饰线（距窗顶 0.26），视野完全通透；
 * - 标准窗配外凸暖白窗台板；落地阳台窗（sill=false）落于阳台板面。
 */
export function dressFlatWindow(
  parent: THREE.Group, mat: Materials,
  opts: {
    cx: number; cy: number; cz: number;
    w: number; h: number; facing: "n" | "s" | "e" | "w";
    sill?: boolean;
  },
) {
  const { cx, cy, cz, w, h, facing } = opts;
  const alongX = facing === "n" || facing === "s";
  const sign = facing === "s" || facing === "e" ? 1 : -1;
  const hasSill = opts.sill !== false;

  // 1. 内凹高透矩形清玻璃（out=-0.030，单面 PlaneGeometry，renderOrder 10）
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat.glass);
  placeOnWall(glass, cx, cy, cz, facing, -0.03);
  glass.renderOrder = 10;
  glass.userData.glassLayer = "outer";
  glass.castShadow = false;
  glass.receiveShadow = false;
  parent.add(glass);

  // 2. 内凹暖白窗扇框（out -0.050~+0.025，距内外墙皮均 ≥0.025）
  const sash = rectRingMesh(
    w + 0.03, -h / 2 - 0.015, h / 2 + 0.015,
    w - 0.07, -h / 2 + 0.035, h / 2 - 0.035,
    0.075, mat.windowTrim,
  );
  placeOnWall(sash, cx, cy, cz, facing, -0.05);
  parent.add(sash);

  // 3. 暖白外窗套（自墙外皮 +0.075 外出至 +0.113，洞边内收 0.025 零共面）
  const yBot = hasSill ? -h / 2 + 0.02 : -h / 2;
  const casing = rectRingMesh(
    w + 0.13, yBot, h / 2 + 0.065,
    w - 0.05, yBot + 0.028, h / 2 - 0.025,
    0.038, mat.windowTrim,
  );
  placeOnWall(casing, cx, cy, cz, facing, 0.075);
  parent.add(casing);

  // 4. 暖白法式横过梁（贴窗套顶 +0.065 起，前出至 +0.165，厚 0.075，宽 w+0.24）
  const cornice = box(
    alongX ? w + 0.24 : 0.09, 0.075, alongX ? 0.09 : w + 0.24,
    mat.windowTrim,
    cx + (alongX ? 0 : sign * 0.12), cy + h / 2 + 0.1025, cz + (alongX ? sign * 0.12 : 0),
    false,
  );
  parent.add(cornice);

  // 5. 仅在顶部保留单根极细横饰线（0.014，距窗顶 0.26，停于窗扇内洞以内、out=0.000 零共面）
  if (h >= 1.1) {
    const transom = box(
      alongX ? w - 0.072 : 0.012, 0.016, alongX ? 0.012 : w - 0.072,
      mat.windowTrim, cx, cy + h / 2 - 0.26, cz, false,
    );
    parent.add(transom);
  }

  // 6. 外凸暖白窗台板（落地阳台窗除外）
  if (hasSill) addWindowSill(parent, mat, cx, cy, cz, w, h, facing);
}

/** v16 唯一圆窗 C（3F 正面尖顶）：内凹高透清玻璃＋暖白双层圆窗套，去除粗十字格。 */
export function dressRoundWindow(
  parent: THREE.Group, mat: Materials,
  cx: number, cy: number, cz: number, r: number,
  facing: "n" | "s",
) {
  const glass = new THREE.Mesh(new THREE.CircleGeometry(r, 28), mat.glass);
  placeOnWall(glass, cx, cy, cz, facing, -0.03);
  glass.renderOrder = 10;
  glass.userData.glassLayer = "outer";
  glass.castShadow = false;
  glass.receiveShadow = false;
  parent.add(glass);

  const sash = circleRingMesh(r + 0.02, r - 0.035, 0.075, mat.windowTrim);
  placeOnWall(sash, cx, cy, cz, facing, -0.05);
  parent.add(sash);

  const casing = circleRingMesh(r + 0.075, r - 0.025, 0.04, mat.windowTrim);
  placeOnWall(casing, cx, cy, cz, facing, 0.075);
  parent.add(casing);
}

/**
 * 主门拱形亮子＋金拱框＋两侧壁灯：贴在门洞上方外墙面（不改门洞坐标），
 * cx/cy/cz 为亮子中心（墙中线处），facing 为外法线方向。
 */
export function dressDoorArch(
  parent: THREE.Group, mat: Materials,
  opts: { cx: number; cy: number; cz: number; w: number; h: number; facing: "n" | "s" },
) {
  const { cx, cy, cz, w, h, facing } = opts;
  const sign = facing === "s" ? 1 : -1;
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(archShape(w, h), 16), mat.glass);
  placeOnWall(glass, cx, cy, cz, facing, 0.095); // P1-2：亮子玻璃外偏 0.08→0.095，距墙外皮 0.02，仍藏金拱框内
  glass.renderOrder = 10;
  glass.userData.glassLayer = "outer";
  parent.add(glass);
  const frame = archFrameMesh(w, h, 0.06, 0.05, mat.gold);
  placeOnWall(frame, cx, cy, cz, facing, 0.075);
  parent.add(frame);
  // 竖中棂：精确夹在拱框内洞上下沿（y: -h/2+0.05 ~ +h/2-0.01），深 0.05 与框平齐但不重叠框帽，离玻璃 ≥0.02
  const mullV = box(0.03, h - 0.06, 0.05, mat.gold, cx, cy + 0.02, cz + sign * 0.1);
  mullV.castShadow = false;
  parent.add(mullV);
  // 两侧壁灯：简模灯笼罩＋暖光晕（v15 方案 A，方块罩改灯笼），挂在亮子下方门两侧
  for (const s of [-1, 1]) {
    const lx = cx + s * (w / 2 + 0.22);
    dressLantern(parent, mat, lx, cy - h / 2 - 0.28, cz + sign * 0.075, facing);
  }
}

/**
 * 主门拱形亮子（真洞口版）：只用于南墙主门——墙上已开真拱洞，
 * 玻璃落在洞口中线（out=0，与门扇上玻璃同平面，做法同 dressWindow），
 * 金拱框整体拉出墙外皮 0.025（out=0.10，框面 3.00~3.05），背面不再与墙面共面。
 * 茶室北门上方是实墙，继续用 dressDoorArch，不要改它。
 */
export function dressDoorArchInOpening(
  parent: THREE.Group, mat: Materials,
  opts: { cx: number; cy: number; cz: number; w: number; h: number; facing: "n" | "s" },
) {
  const { cx, cy, cz, w, h, facing } = opts;
  const sign = facing === "s" ? 1 : -1;
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(archShape(w, h), 16), mat.glass);
  placeOnWall(glass, cx, cy, cz, facing, 0); // 进洞口：落在墙中线 z=cz
  glass.renderOrder = 10;
  glass.userData.glassLayer = "outer";
  parent.add(glass);
  const frame = archFrameMesh(w, h, 0.06, 0.05, mat.gold);
  placeOnWall(frame, cx, cy, cz, facing, 0.1); // 框面 3.00~3.05，背面距墙外皮 0.025
  parent.add(frame);
  // 竖中棂：精确夹在拱框内洞上下沿（y: -h/2+0.05 ~ +h/2-0.01），居中于框厚 3.01~3.04，与框帽零重叠
  const mullV = box(0.03, h - 0.06, 0.03, mat.gold, cx, cy + 0.02, cz + sign * 0.125);
  mullV.castShadow = false;
  parent.add(mullV);
  // 亮子下横档：真洞口把门顶（1.85）到亮子底（1.87）之间也挖开了，
  // 用金横档填回这道缝；深度 0.11 居墙中线，两面各内收墙皮 0.02 不共面。
  const sill = box(w, 0.04, 0.11, mat.gold, cx, cy - h / 2 - 0.01, cz);
  sill.castShadow = false;
  parent.add(sill);
  // 两侧壁灯：简模灯笼罩＋暖光晕（v15 方案 A，与 dressDoorArch 同位置同做法）
  for (const s of [-1, 1]) {
    const lx = cx + s * (w / 2 + 0.22);
    dressLantern(parent, mat, lx, cy - h / 2 - 0.28, cz + sign * 0.075, facing);
  }
}
