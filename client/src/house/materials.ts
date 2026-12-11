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
  /** v15 方案 A：2 档次区玻璃（夜里主区 40%）／3 档熄灯暗态玻璃（主区 7%），与主玻璃同色不同实例。 */
  glassDim: THREE.MeshStandardMaterial;
  glassDark: THREE.MeshStandardMaterial;
  /** v15 方案 A：法式纱帘（浅奶油半透明，双面，depthWrite 关）。 */
  sheer: THREE.MeshStandardMaterial;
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
  const glass = new THREE.MeshStandardMaterial({
    color: VILLA_COLORS.glassWarm, transparent: true, opacity: 0.28,
    roughness: 0.12, metalness: 0.05, depthWrite: false, side: THREE.DoubleSide,
  });
  // P1-14：内玻璃不再与外玻璃同一实例，否则 renderOrder 分层失效。
  const glassInner = new THREE.MeshStandardMaterial({
    color: VILLA_COLORS.glassWarm, transparent: true, opacity: 0.28,
    roughness: 0.12, metalness: 0.05, depthWrite: false, side: THREE.DoubleSide,
  });
  // v15 方案 A：玻璃三档——2 档次区／3 档熄灯暗态，与主玻璃同色不同实例（夜里才分亮度，白天同色）。
  const glassDim = new THREE.MeshStandardMaterial({
    color: VILLA_COLORS.glassWarm, transparent: true, opacity: 0.28,
    roughness: 0.12, metalness: 0.05, depthWrite: false, side: THREE.DoubleSide,
  });
  const glassDark = new THREE.MeshStandardMaterial({
    color: VILLA_COLORS.glassWarm, transparent: true, opacity: 0.28,
    roughness: 0.12, metalness: 0.05, depthWrite: false, side: THREE.DoubleSide,
  });
  const sheer = new THREE.MeshStandardMaterial({
    color: 0xfff8ec, transparent: true, opacity: 0.35,
    roughness: 1, metalness: 0, depthWrite: false, side: THREE.DoubleSide,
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
    glassDim,
    glassDark,
    sheer,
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

/** 昼夜：玻璃与暖光自发光倍率（不新增真实点光源）。 */
export function applyPhaseToMaterials(m: Materials, phase: Phase) {
  const k = phase === "day" ? 0.18 : phase === "dusk" ? 0.95 : 1.55;
  // 夜光改暖：玻璃/灯罩自发光偏暖橙，夜空带暖紫；电梯玻璃自发光封顶 0.05
  // v15 方案 A：主区玻璃改暖琥珀 0xffd29d；另分 2 档次区（主区 40%）、3 档熄灯暗态（主区 7%）
  m.glass.emissive.setHex(0xffd29d);
  m.glass.emissiveIntensity = k * 0.22;
  m.glassInner.emissive.setHex(0xffd29d);
  m.glassInner.emissiveIntensity = k * 0.18;
  m.glassDim.emissive.setHex(0xffd29d);
  m.glassDim.emissiveIntensity = k * 0.22 * 0.4;
  m.glassDark.emissive.setHex(0xffd29d);
  m.glassDark.emissiveIntensity = k * 0.22 * 0.07;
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

/** 拱形轮廓（中心为原点，宽 w、高 h，顶部半圆半径 w/2）。 */
function archShape(w: number, h: number): THREE.Shape {
  const r = w / 2;
  const s = new THREE.Shape();
  s.moveTo(-r, -h / 2);
  s.lineTo(r, -h / 2);
  s.lineTo(r, h / 2 - r);
  s.absarc(0, h / 2 - r, r, 0, Math.PI, false);
  s.lineTo(-r, -h / 2);
  s.closePath();
  return s;
}

/** 拱形空心框：外拱（w+2·border）减内拱（w×h），挤出 depth。 */
function archFrameMesh(
  w: number, h: number, border: number, depth: number, mat: THREE.Material,
): THREE.Mesh {
  const outer = archShape(w + border * 2, h + border);
  // 外拱底边与内拱底边齐平：整体上移 border/2 后底边落在 -h/2
  const hole = new THREE.Path();
  const r = w / 2;
  hole.moveTo(-r, -h / 2);
  hole.lineTo(-r, h / 2 - r);
  hole.absarc(0, h / 2 - r, r, Math.PI, 0, true);
  hole.lineTo(r, -h / 2);
  hole.closePath();
  outer.holes.push(hole);
  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments: 16 }), mat,
  );
  mesh.position.y = border / 2;
  mesh.castShadow = false;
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

/** v15 方案 A：法式纱帘——浅奶油半透明面，内偏 0.10（内墙面外 0.025，不共面），
 *  半幅宽、左右错开半个洞，挡住窗对窗直视；renderOrder 11（内层）。 */
function sheerCurtain(
  parent: THREE.Group, mat: Materials,
  cx: number, cy: number, cz: number, w: number, h: number,
  facing: "n" | "s" | "e" | "w",
) {
  const alongX = facing === "n" || facing === "s";
  const sign = facing === "s" || facing === "e" ? 1 : -1;
  const side = Math.round((cx + cz) * 2) % 2 === 0 ? -1 : 1;
  const sheer = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.55, h * 0.92), mat.sheer);
  if (alongX) {
    sheer.position.set(cx + side * w * 0.2, cy, cz - sign * 0.1);
    if (facing === "s") sheer.rotation.y = Math.PI;
  } else {
    sheer.position.set(cx - sign * 0.1, cy, cz + side * w * 0.2);
    sheer.rotation.y = facing === "e" ? -Math.PI / 2 : Math.PI / 2;
  }
  sheer.renderOrder = 11;
  sheer.userData.glassLayer = "inner";
  sheer.castShadow = false;
  sheer.receiveShadow = false;
  parent.add(sheer);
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
 * 拱窗：拱形玻璃＋拱形空心框＋中棂＋厚窗台＋（A 类）成对粉拱百叶。
 * 框/百叶/中棂全部拉出墙外皮（外偏 >0.075），不再埋进墙厚里；
 * v15：金描边只留 goldTrim 显式开启（全屋窗已全拆金，只剩主门亮子＋门把用金）。
 */
export function dressWindow(
  parent: THREE.Group, mat: Materials,
  opts: {
    /** 洞口中心（世界坐标，墙中线处） */
    cx: number; cy: number; cz: number;
    /** 洞宽、洞高；朝向：'n'|'s' 墙面法线沿 z，'e'|'w' 沿 x */
    w: number; h: number; facing: "n" | "s" | "e" | "w";
    type: "A" | "B" | "C";
    renderOrder?: number;
    /** v12：B 类加金描边；A 类百叶单扇宽（默认 0.45）＋横百叶纹理。 */
    goldTrim?: boolean; shutterW?: number; shutterSlats?: boolean;
    /** v15：夜景玻璃亮度档（1 主区暖亮默认，2 次区 40%，3 熄灯暗态 7%）。 */
    glassTier?: 1 | 2 | 3;
  },
) {
  const { cx, cy, cz, w, h, facing } = opts;
  const alongX = facing === "n" || facing === "s";
  const sign = facing === "s" || facing === "e" ? 1 : -1;
  // 拱形玻璃（贴合真拱洞，不再用矩形面盖角）；v15 按亮度档选玻璃实例
  const glassMat = opts.glassTier === 3 ? mat.glassDark : opts.glassTier === 2 ? mat.glassDim : mat.glass;
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(archShape(w, h), 16), glassMat);
  placeOnWall(glass, cx, cy, cz, facing, 0);
  glass.renderOrder = opts.renderOrder ?? 10;
  glass.userData.glassLayer = "outer"; // P1-14：renderOrder 按层分，不靠材质引用判等
  parent.add(glass);
  // 金描边（v15：只留 goldTrim 显式开启；此前 A 类默认带金已取消）
  // P1-1：金框内孔按 w+0.01、h+0.005 微扩，与奶油框内壁脱开共面
  if (opts.goldTrim) {
    const gold = archFrameMesh(w + 0.01, h + 0.005, 0.09, 0.04, mat.gold);
    placeOnWall(gold, cx, cy, cz, facing, 0.075);
    parent.add(gold);
  }
  // P1-1：奶油框外移至 out=0.085、深度 0.05（外表面仍 0.135），与金框背/底面脱开共面
  const frame = archFrameMesh(w, h, 0.055, 0.05, mat.trim);
  placeOnWall(frame, cx, cy, cz, facing, 0.085);
  parent.add(frame);
  // 中棂：竖棂通到拱顶、横棂在洞口中段，拉到框面外侧
  const ox = alongX ? 0 : sign * 0.1;
  const oz = alongX ? sign * 0.1 : 0;
  const mullV = box(0.03, h - 0.04, 0.03, mat.trim, cx + ox, cy, cz + oz);
  mullV.castShadow = false;
  parent.add(mullV);
  const mullH = box(alongX ? w : 0.03, 0.03, alongX ? 0.03 : w, mat.trim, cx + ox, cy, cz + oz);
  mullH.castShadow = false;
  parent.add(mullH);
  // 厚窗台（向外凸出）
  // P1-1：窗台仅从墙外皮（±0.075）向外挑（中心偏 0.175、进深 0.2→0.075~0.275），
  // 不伸进墙厚，顶面与窗洞底面只在外皮线相接、零面积共面；顶面仍在 sillY
  const sill = box(
    alongX ? w + 0.16 : 0.2, 0.07, alongX ? 0.2 : w + 0.16,
    mat.stoneCap, cx + (alongX ? 0 : sign * 0.175), cy - h / 2 - 0.035, cz + (alongX ? sign * 0.175 : 0),
  );
  sill.castShadow = false;
  parent.add(sill);
  // v15 方案 A：外窗内侧浅奶油半开法式纱帘（挡对穿）
  sheerCurtain(parent, mat, cx, cy, cz, w, h, facing);
  // A 类：成对粉拱百叶（洞口两侧外立面，外偏 0.10 露出墙外皮）。
  // panel/arch 直接加到 parent，不套中间 Group，否则合不了批。
  // v12：2F 东窗百叶收窄至 0.38＋横百叶纹理（3 根横棂）。
  if (opts.type === "A") {
    const bw = opts.shutterW ?? 0.45, bh = h + 0.1;
    for (const s of [-1, 1]) {
      const bx = alongX ? cx + s * (w / 2 + 0.1 + bw / 2) : cx + sign * 0.1;
      const bz = alongX ? cz + sign * 0.1 : cz + s * (w / 2 + 0.1 + bw / 2);
      // P1-1：粉拱百叶改单体 ExtrudeGeometry(archShape)，取代 box 面板＋cyl 半圆顶拼插，
      // 彻底消除 8 片百叶前后双面精确共面；外形/位置与旧拼插一致（顶 cy+bh/2、底 cy-bh/2）
      const shutterGeo = new THREE.ExtrudeGeometry(archShape(bw, bh), { depth: 0.04, bevelEnabled: false, curveSegments: 16 });
      shutterGeo.translate(0, 0, -0.02);
      const shutter = new THREE.Mesh(shutterGeo, mat.shutterPink);
      shutter.position.set(bx, cy, bz);
      if (!alongX) shutter.rotation.y = sign * Math.PI / 2;
      shutter.castShadow = false;
      shutter.receiveShadow = true;
      parent.add(shutter);
      if (opts.shutterSlats) {
        // 横百叶纹理：3 根奶油白横棂压在百叶面板外侧
        for (let i = 0; i < 3; i++) {
          const sy = cy - bh / 2 + ((i + 1) * (bh - bw / 2)) / 4;
          const slat = box(
            alongX ? bw - 0.04 : 0.02, 0.02, alongX ? 0.02 : bw - 0.04,
            mat.trim, alongX ? bx : bx + sign * 0.03, sy, alongX ? bz + sign * 0.03 : bz,
          );
          slat.castShadow = false;
          parent.add(slat);
        }
      }
    }
  }
}

/** 矩形空心框（D 型平顶窗用）：外矩形（w+2·border）×（h+border）减内矩形（w×h），挤出 depth。
 *  与 archFrameMesh 同口径：mesh.position.y = border/2，外框底边落在 -h/2。 */
function rectFrameMesh(
  w: number, h: number, border: number, depth: number, mat: THREE.Material,
): THREE.Mesh {
  const outer = new THREE.Shape();
  outer.moveTo(-w / 2 - border, -(h + border) / 2);
  outer.lineTo(w / 2 + border, -(h + border) / 2);
  outer.lineTo(w / 2 + border, (h + border) / 2);
  outer.lineTo(-w / 2 - border, (h + border) / 2);
  outer.closePath();
  const hole = new THREE.Path();
  hole.moveTo(-w / 2, -h / 2);
  hole.lineTo(w / 2, -h / 2);
  hole.lineTo(w / 2, h / 2);
  hole.lineTo(-w / 2, h / 2);
  hole.closePath();
  outer.holes.push(hole);
  const mesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false }), mat,
  );
  mesh.position.y = border / 2;
  mesh.castShadow = false;
  return mesh;
}

/** D 型法式平顶矩形窗（v15）：矩形玻璃＋矩形奶油框＋奶油石雕横过梁＋细格栅＋厚窗台＋纱帘。
 *  框与拱窗同口径（out=0.085、深 0.05）；横过梁底面距框顶 0.005，不共面，前表面比框面再出 0.035。 */
export function dressFlatWindow(
  parent: THREE.Group, mat: Materials,
  opts: {
    cx: number; cy: number; cz: number;
    w: number; h: number; facing: "n" | "s" | "e" | "w";
    glassTier?: 1 | 2 | 3;
    /** 细格栅列×行（默认 [2,3]）；sill=false 时不做厚窗台（落地门窗用阳台板当槛）。 */
    grille?: [number, number]; sill?: boolean;
  },
) {
  const { cx, cy, cz, w, h, facing } = opts;
  const alongX = facing === "n" || facing === "s";
  const sign = facing === "s" || facing === "e" ? 1 : -1;
  const glassMat = opts.glassTier === 3 ? mat.glassDark : opts.glassTier === 2 ? mat.glassDim : mat.glass;
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
  placeOnWall(glass, cx, cy, cz, facing, 0);
  glass.renderOrder = 10;
  glass.userData.glassLayer = "outer";
  parent.add(glass);
  const frame = rectFrameMesh(w, h, 0.055, 0.05, mat.trim);
  placeOnWall(frame, cx, cy, cz, facing, 0.085);
  parent.add(frame);
  // 奶油石雕横过梁：窗顶上方 0.005 处，宽 w+0.24、高 0.09、深 0.08
  const cornice = box(
    alongX ? w + 0.24 : 0.08, 0.09, alongX ? 0.08 : w + 0.24,
    mat.stoneCap, cx + (alongX ? 0 : sign * 0.13), cy + h / 2 + 0.105, cz + (alongX ? sign * 0.13 : 0),
  );
  cornice.castShadow = false;
  parent.add(cornice);
  // 细格栅：cols-1 根竖棂＋rows-1 根横棂，拉到框面外侧（out=0.10）
  const [cols, rows] = opts.grille ?? [2, 3];
  const ox = alongX ? 0 : sign * 0.1;
  const oz = alongX ? sign * 0.1 : 0;
  for (let i = 1; i < cols; i++) {
    const mullV = box(
      0.03, h - 0.04, 0.03, mat.trim,
      cx + ox + (alongX ? (i / cols - 0.5) * w : 0), cy,
      cz + oz + (alongX ? 0 : (i / cols - 0.5) * w),
    );
    mullV.castShadow = false;
    parent.add(mullV);
  }
  for (let j = 1; j < rows; j++) {
    const mullH = box(
      alongX ? w : 0.03, 0.03, alongX ? 0.03 : w, mat.trim,
      cx + ox, cy + (j / rows - 0.5) * h, cz + oz,
    );
    mullH.castShadow = false;
    parent.add(mullH);
  }
  if (opts.sill !== false) {
    const sill = box(
      alongX ? w + 0.16 : 0.2, 0.07, alongX ? 0.2 : w + 0.16,
      mat.stoneCap, cx + (alongX ? 0 : sign * 0.175), cy - h / 2 - 0.035, cz + (alongX ? sign * 0.175 : 0),
    );
    sill.castShadow = false;
    parent.add(sill);
  }
  sheerCurtain(parent, mat, cx, cy, cz, w, h, facing);
}

/** 圆窗 C：白圆框＋透明玻璃（严禁百叶），圆环拉出墙外皮。 */
export function dressRoundWindow(
  parent: THREE.Group, mat: Materials,
  cx: number, cy: number, cz: number, r: number,
  facing: "n" | "s",
  glassTier?: 1 | 2 | 3,
) {
  const sign = facing === "s" ? 1 : -1;
  const glassMat = glassTier === 3 ? mat.glassDark : glassTier === 2 ? mat.glassDim : mat.glass;
  const glass = new THREE.Mesh(new THREE.CircleGeometry(r, 24), glassMat);
  glass.position.set(cx, cy, cz + sign * 0.01);
  if (facing === "n") glass.rotation.y = Math.PI;
  glass.renderOrder = 10;
  glass.userData.glassLayer = "outer";
  parent.add(glass);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r + 0.03, 0.045, 8, 24), mat.trim);
  ring.position.set(cx, cy, cz + sign * 0.1);
  parent.add(ring);
  const barV = box(0.04, r * 2, 0.03, mat.trim, cx, cy, cz + sign * 0.1);
  barV.castShadow = false;
  parent.add(barV);
  const barH = box(r * 2, 0.04, 0.03, mat.trim, cx, cy, cz + sign * 0.1);
  barH.castShadow = false;
  parent.add(barH);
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
  const mullV = box(0.03, h - 0.03, 0.03, mat.gold, cx, cy, cz + sign * 0.11);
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
  const mullV = box(0.03, h - 0.03, 0.03, mat.gold, cx, cy, cz + sign * 0.11);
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
