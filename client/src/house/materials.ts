import { studioCasement } from "./westStudio";
import { markBreathingCurtain } from "./indoorLife";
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

const SUNNY = { wall:0xfffcf8, roof:0xeb6b9e, tile:0xffa2c5, shade:0x72bf54, lawn:0x8bd75d } as const;
export const facadePaint = (sunlitLook:boolean) => sunlitLook ? SUNNY.wall : VILLA_COLORS.wallCream;

export function wallTexture(rx = 2, ry = 2, sunlitLook = false) {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = hex(facadePaint(sunlitLook));
    g.fillRect(0, 0, s, s);
    g.fillStyle = "rgba(235,222,202,0.16)";
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) {
        g.beginPath();
        g.arc(32 + x * 64 + (y % 2 ? 16 : -8), 32 + y * 64, 5, 0, Math.PI * 2);
        g.fill();
      }
  }, rx, ry);
}

const ROOF_TILE_COLS = 4;
const ROOF_TILE_ROWS = 6; // even repeat: stagger phase stays continuous at wrap
const ROOF_TILE_U_PERIOD = ROOF_TILE_COLS * 0.30;
const ROOF_TILE_V_PERIOD = ROOF_TILE_ROWS * 0.24;

function roofTexture(sunlitLook = false) {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = hex(sunlitLook ? SUNNY.roof : VILLA_COLORS.tileRoof);
    g.fillRect(0, 0, s, s);
    const rows = ROOF_TILE_ROWS, rh = s / rows, cw = s / ROOF_TILE_COLS;
    for (let r = 0; r < rows; r++) {
      const y = r * rh, off = r % 2 ? cw / 2 : 0;
      for (let i = -1; i < 5; i++) {
        const cx = i * cw + off + cw / 2;
        g.fillStyle = (r + i) % 2 ? "rgba(255,255,255,0.07)" : "rgba(106,50,61,0.10)";
        g.beginPath(); g.arc(cx, y, cw / 2, 0, Math.PI); g.fill();
        g.strokeStyle = hex(sunlitLook ? SUNNY.tile : VILLA_COLORS.tileRoofLight);
        g.lineWidth = 1.7;
        g.beginPath(); g.arc(cx, y, cw / 2 - 1, 0, Math.PI); g.stroke();
      }
    }
  }, 1, 1);
}

/** Shared metre-based projection: U runs along the eave, V falls toward
 * the gutter (the canvas arcs hang in the direction of decreasing V).
 * Use the same origin/axes for every piece of a cut or segmented slope. */
export function projectRoofTiles(mesh: THREE.Mesh, cross: THREE.Vector3, down: THREE.Vector3) {
  mesh.updateMatrix();
  const pos = mesh.geometry.getAttribute("position");
  const uv = mesh.geometry.getAttribute("uv");
  const point = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    point.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrix);
    uv.setXY(i, point.dot(cross) / ROOF_TILE_U_PERIOD, -point.dot(down) / ROOF_TILE_V_PERIOD);
  }
  uv.needsUpdate = true;
}

/** Project a box pitched about X or Z, so its rows follow gravity. */
export function projectPitchedRoof(mesh: THREE.Mesh, axis: "x" | "z", angle: number) {
  const c = Math.cos(angle), h = -Math.abs(Math.sin(angle));
  const sign = Math.sign(angle) || 1;
  if (axis === "x") {
    projectRoofTiles(mesh, new THREE.Vector3(0, 0, 1), new THREE.Vector3(-sign * c, h, 0));
  } else {
    projectRoofTiles(mesh, new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, h, sign * c));
  }
}

/** 门廊半圆顶棚粉白条纹贴图：7 道柔和粉白竖条纹，与雨棚条纹呼应。 */
export function porchStripeTexture() {
  return canvasTexture(256, (g, s) => {
    const stripes = 7;
    const sw = s / stripes;
    for (let i = 0; i < stripes; i++) {
      g.fillStyle = i % 2 === 0 ? "#f2a9be" : "#fffdf8";
      g.fillRect(i * sw, 0, sw + 1, s);
    }
  }, 1, 1);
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
    g.fillStyle = "#e3c090";
    g.fillRect(0, 0, s, s);
    const cols = 6, cw = s / cols;
    for (let i = 0; i < cols; i++) {
      const x = i * cw;
      const tint = i % 3 === 0 ? "rgba(205,152,92,0.16)" : i % 3 === 1 ? "rgba(255,244,220,0.15)" : "rgba(182,126,72,0.12)";
      g.fillStyle = tint;
      g.fillRect(x, 0, cw, s);
      g.strokeStyle = "rgba(150,100,52,0.12)";
      g.lineWidth = 1;
      for (let k = 1; k < 4; k++) {
        const gx = x + (cw * k) / 4;
        g.beginPath();
        g.moveTo(gx, 0);
        g.bezierCurveTo(gx + 2, s * 0.33, gx - 2, s * 0.66, gx, s);
        g.stroke();
      }
      g.fillStyle = "rgba(142,96,52,0.3)";
      g.fillRect(x + cw - 2, 0, 2, s);
      const jointY = ((i * 79 + 37) % 190) + 28;
      g.fillRect(x, jointY, cw, 2);
    }
  }, rx, ry);
}

/** 法式室内暗纹条纹小碎花墙纸（香草奶白底＋淡蔷薇粉条纹＋小碎花），告别纯平单调内墙。 */
export function wallpaperTexture(rx = 2, ry = 2) {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = "#fff5eb";
    g.fillRect(0, 0, s, s);
    const stripes = 8, sw = s / stripes;
    for (let i = 0; i < stripes; i++) {
      if (i % 2 === 0) {
        g.fillStyle = "rgba(236,179,193,0.28)";
        g.fillRect(i * sw, 0, sw, s);
      }
    }
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const cx = (c + (r % 2 ? 0.5 : 0)) * (s / 4) + 16;
        const cy = r * (s / 4) + 24;
        g.fillStyle = "rgba(219,144,164,0.30)";
        g.beginPath(); g.arc(cx, cy, 4.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = "rgba(166,180,147,0.22)";
        g.beginPath(); g.arc(cx - 5, cy + 4, 2.8, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(cx + 5, cy + 4, 2.8, 0, Math.PI * 2); g.fill();
      }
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

/* ---------- 共享材质工厂：透明玻璃统一一个实例 ---------- */

export interface Materials {
  sunlitLook: boolean;
  wall: THREE.MeshStandardMaterial;
  wallInner: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  /** v17：全屋统一鲜奶油白（#FFFDF8）外窗框、窗套、外凸窗台板、遮阳篷白条、甜品招牌花边与阳台护栏。 */
  windowTrim: THREE.MeshStandardMaterial;
  /** v17：草莓粉布艺遮阳篷与甜品招牌底色。 */
  awningPink: THREE.MeshStandardMaterial;
  /** 门廊半圆顶棚：柔和粉白条纹（与雨棚呼应），保留暖黄小串灯。 */
  porchCanopy: THREE.MeshStandardMaterial;
  /** v17：1F/2F 室内侧束起小窗帘（浅奶油白／淡粉）。 */
  curtainCream: THREE.MeshStandardMaterial;
  curtainPink: THREE.MeshStandardMaterial;
  /** v17：2F 奶油白木质花箱的蓬松薄荷绿枝叶。 */
  mintLeaf: THREE.MeshStandardMaterial;
  /** v17：窗扇迷你哑光浅金执手与灯线（并入顶点色桶，零额外 Draw call）。 */
  brassMatte: THREE.MeshStandardMaterial;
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
  paveEdge: THREE.MeshStandardMaterial;
  water: THREE.MeshStandardMaterial;
  fence: THREE.MeshStandardMaterial;
  lampWarm: THREE.MeshStandardMaterial;
  /** 电梯 3F 顶冠灯独立实例：夜里不再跟全屋壁灯共用 lampWarm 的 1.9。 */
  lampElevatorCrown: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
}

export function createMaterials(maxAniso = 8, sunlitLook = false): Materials {
  const terraceTile = terraceTileTexture();
  const haloTex = haloTexture();
  const porchStripeTex = porchStripeTexture();
  const wallInnerTex = wallpaperTexture();
  wallInnerTex.name="villa_indoor_wallpaper";
  const textures = [wallTexture(2,2,sunlitLook), roofTexture(sunlitLook), floorTexture(), terraceTile, haloTex, porchStripeTex, wallInnerTex];
  // P0-6：全局各向异性 4→Math.min(8, maxAniso)，改善掠射角纹理走样
  for (const t of textures) t.anisotropy = Math.min(8, maxAniso);
  // v17：极透清玻璃（opacity 0.14 ∈ [0.12, 0.18]，极轻微浅天蓝镜面高光/反光，不发灰不糊室内小人）
  const glass = new THREE.MeshStandardMaterial({
    color: VILLA_COLORS.glassWarm, transparent: true, opacity: 0.14,
    roughness: 0.05, metalness: 0.12, depthWrite: false, side: THREE.DoubleSide,
  });
  // P1-14：内玻璃不再与外玻璃同一实例，否则 renderOrder 分层失效。
  const glassInner = new THREE.MeshStandardMaterial({
    color: VILLA_COLORS.glassWarm, transparent: true, opacity: 0.13,
    roughness: 0.05, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide,
  });
  // 老虎窗玻璃实例（保持 roof.ts 引用不动，同用高透微蓝清玻璃）
  const glassDark = new THREE.MeshStandardMaterial({
    color: VILLA_COLORS.glassWarm, transparent: true, opacity: 0.15,
    roughness: 0.05, metalness: 0.12, depthWrite: false, side: THREE.DoubleSide,
  });
  const halo = new THREE.MeshBasicMaterial({
    map: haloTex, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
  });
  const glassElevator = new THREE.MeshStandardMaterial({
    color: VILLA_COLORS.glassWarm, transparent: true, opacity: 0.09, // 降雾：日常 0.09（views 按视角再调）
    roughness: 0.12, metalness: 0.05, depthWrite: false, side: THREE.DoubleSide,
  });
  // 单层薄片无需先画背面再画正面；保留 DoubleSide，从室内外都可见。
  for (const mat of [glass, glassInner, glassDark, glassElevator]) mat.forceSinglePass = true;
  // P2-3：屋顶内衬改 FrontSide（可见面为坡板底面，外法线朝室内，单面足矣）
  // ＋polygonOffset 推后 2 档防与外瓦共面；userData.noShadow 令合批时强制关投影、
  // 且不进顶点色桶（保留原材质，polygonOffset/FrontSide 合批后仍有效）。
  const roofInner = new THREE.MeshStandardMaterial({
    color: 0xfff0dc, roughness: 0.95, side: THREE.FrontSide,
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
  });
  roofInner.userData.noShadow = true;
  // Shared opaque roof material; per-slope UVs already use scene metres.
  const roof = new THREE.MeshStandardMaterial({
    map: textures[1], roughness: 0.85,
    emissive: VILLA_COLORS.tileRoof, emissiveIntensity: 0.06,
  });
  roof.userData.roofTile = true;
  return {
    sunlitLook,
    wall: new THREE.MeshStandardMaterial({
      map: textures[0], roughness: 0.82,
      emissive: VILLA_COLORS.wallCream, emissiveIntensity: 0.12,
    }),
    wallInner: new THREE.MeshStandardMaterial({
      map: wallInnerTex, color: 0xffffff, roughness: 0.86,
      emissive: 0xffe4be, emissiveIntensity: 0.04,
    }),
    trim: new THREE.MeshStandardMaterial({
      color: facadePaint(sunlitLook), roughness: 0.72,
      emissive: VILLA_COLORS.wallCream, emissiveIntensity: 0.1,
    }),
    windowTrim: new THREE.MeshStandardMaterial({
      color: VILLA_COLORS.windowWhite, roughness: 0.5,
      emissive: 0xfffdf8, emissiveIntensity: 0.1,
    }),
    awningPink: new THREE.MeshStandardMaterial({ color: sunlitLook ? 0xef80aa : VILLA_COLORS.awningPink, roughness: 0.78 }),
    porchCanopy: new THREE.MeshStandardMaterial({ map: porchStripeTex, roughness: 0.78 }),
    curtainCream: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.curtainCream, roughness: 0.92, transparent: true, opacity: 0.78, vertexColors: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }),
    curtainPink: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.curtainPink, roughness: 0.92, transparent: true, opacity: 0.78, vertexColors: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }),
    mintLeaf: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.mintLeaf, roughness: 0.85 }),
    brassMatte: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.champagne, roughness: 0.62 }),
    elevatorTrim: new THREE.MeshStandardMaterial({
      color: 0xf7f0e4, roughness: 0.65, metalness: 0,
      emissive: 0xfff0d8, emissiveIntensity: 0,
    }),
    // 2026-12-11 屋顶返修 P1：共用瓦片材质同样带极轻微暖粉漫反射（白天 0.06），
    // applyPhaseToMaterials 按相位同步更新（老虎窗带用它，定义见上）
    roof,
    roofInner,
    floor: new THREE.MeshStandardMaterial({ map: textures[2], roughness: 0.85 }),
    terraceFloor: new THREE.MeshStandardMaterial({ map: terraceTile, roughness: 0.85 }),
    glass,
    glassInner,
    glassElevator,
    glassDark,
    halo,
    lawn: new THREE.MeshStandardMaterial({ color: sunlitLook ? SUNNY.lawn : 0xa9c08a, roughness: 1 }),
    leaf: new THREE.MeshStandardMaterial({ color: sunlitLook ? SUNNY.shade : 0x7d966b, roughness: 0.9 }),
    gold: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.champagne, roughness: 0.35, metalness: 0.25 }), // 浅金低金属度，不抢奶油白骨架
    pinkDoor: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.doorPink, roughness: 0.6 }),
    shutterPink: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.shutterPink, roughness: 0.7 }),
    wood: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.woodLight, roughness: 0.85 }),
    walnut: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.woodWalnut, roughness: 0.8 }),
    stone: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.stoneWarm, roughness: 0.9 }),
    stoneCap: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.stoneCap, roughness: 0.85 }),
    stoneDark: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.stoneDark, roughness: 0.9 }),
    paveWarm: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.paveWarm, roughness: 0.95 }),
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
    textures,
  };
}

/** 昼夜：玻璃保持高通透不发白发黄，改由室内暖光与内衬/地板微暖照亮室内橱窗感。 */
export function applyPhaseToMaterials(m: Materials, phase: Phase) {
  const k = phase === "day" ? 0.18 : phase === "dusk" ? 0.95 : 1.55;
  // v17：玻璃本身压至极低自发光（不发白发灰糊住视线），室内由香草奶白内墙＋暖黄点光源形成微缩甜品橱窗感
  m.glass.emissive.setHex(0xffd8a8);
  m.glass.emissiveIntensity = phase === "day" ? 0 : phase === "dusk" ? 0.012 : 0.018;
  m.glassInner.emissive.setHex(0xffd8a8);
  m.glassInner.emissiveIntensity = phase === "day" ? 0 : phase === "dusk" ? 0.012 : 0.016;
  m.glassDark.emissive.setHex(0xffd8a8);
  m.glassDark.emissiveIntensity = phase === "day" ? 0 : phase === "dusk" ? 0.012 : 0.016;
  // 夜晚不要让整片墙和装饰边发亮；暖色主要来自局部灯光。
  m.wall.emissive.setHex(facadePaint(m.sunlitLook));
  m.wall.emissiveIntensity = phase === "day" ? 0.015 : phase === "dusk" ? 0.028 : 0.015;
  m.wallInner.emissive.setHex(0xffece1);
  m.wallInner.emissiveIntensity = phase === "day" ? 0.005 : phase === "dusk" ? 0.025 : 0.035;
  m.trim.emissive.setHex(facadePaint(m.sunlitLook));
  m.trim.emissiveIntensity = phase === "day" ? 0.012 : phase === "dusk" ? 0.025 : 0.018;
  m.windowTrim.emissive.setHex(0xfffdf8);
  m.windowTrim.emissiveIntensity = phase === "day" ? 0.014 : phase === "dusk" ? 0.027 : 0.02;
  // 夜间瓦片仅保留微弱底色，不自照亮整片屋顶。
  m.roof.emissive.setHex(VILLA_COLORS.tileRoof);
  m.roof.emissiveIntensity = phase === "day" ? 0.06 : phase === "dusk" ? 0.045 : 0.025;
  // 室内地板与屋顶内衬叠加暖金橱窗漫反射，配合 6 盏室内点光源形成参考图般的温馨金光
  m.floor.emissive.setHex(0xffcf88);
  m.floor.emissiveIntensity = phase === "day" ? 0 : phase === "dusk" ? 0.018 : 0.045;
  m.roofInner.emissive.setHex(0xffdda8);
  m.roofInner.emissiveIntensity = phase === "day" ? 0.005 : phase === "dusk" ? 0.022 : 0.035;
  m.halo.opacity = phase === "day" ? 0 : phase === "dusk" ? 0.24 : 0.30;
  m.glassElevator.emissive.setHex(0xffa860);
  m.glassElevator.emissiveIntensity = Math.min(k * 0.3, 0.05);
  m.gold.emissive.setHex(0xe8b96a);
  m.gold.emissiveIntensity = 0;
  // 粉色法式百叶窗：黄昏/夜晚微暖粉漫反射，在夜色下依旧粉嫩温柔
  m.shutterPink.emissive.setHex(0xf0b2c4);
  m.shutterPink.emissiveIntensity = phase === "day" ? 0.04 : phase === "dusk" ? 0.04 : 0.025;
  // 电梯骨架夜景微暖自发光：夜里读作奶油法式柱廊，不再冷灰铁架；
  // 夜里 0.14 太亮（比周围墙亮 30~40%），降到 0.05，黄昏 0.08→0.03
  m.elevatorTrim.emissive.setHex(0xfff0d8);
  m.elevatorTrim.emissiveIntensity = phase === "day" ? 0 : phase === "dusk" ? 0.025 : 0.025;
  m.lampWarm.emissive.setHex(0xffc062);
  m.lampWarm.emissiveIntensity = phase === "day" ? 0.10 : phase === "dusk" ? 0.65 : 1.45;
  // 电梯顶冠灯单独调暗：夜里 1.9 是全屋最亮点，降到 0.7；壁灯仍用 lampWarm
  m.lampElevatorCrown.emissive.setHex(0xffb45e);
  m.lampElevatorCrown.emissiveIntensity = phase === "day" ? 0.10 : phase === "dusk" ? 0.45 : 0.7;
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
 * 将墙体 Mesh 上朝向室内的三角面按局部法线精确分拆到独立 innerMat Mesh：
 * 零重复几何、零共面闪烁、零新增三角面，使外墙保持曲奇米色、房间内墙呈现柔和明亮香草奶白色。
 */
export function splitFaceByLocalNormal(
  mesh: THREE.Mesh,
  nx: number, ny: number, nz: number,
  innerMat: THREE.Material,
): THREE.Mesh | null {
  const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  const pos = src.attributes.position!;
  const norm = src.attributes.normal!;
  const uv = src.attributes.uv;
  const outPos: number[] = [], outNorm: number[] = [], outUv: number[] = [];
  const inPos: number[] = [], inNorm: number[] = [], inUv: number[] = [];
  for (let i = 0; i < pos.count; i += 3) {
    const dot = norm.getX(i) * nx + norm.getY(i) * ny + norm.getZ(i) * nz;
    const isIn = dot > 0.7;
    const tPos = isIn ? inPos : outPos;
    const tNorm = isIn ? inNorm : outNorm;
    const tUv = isIn ? inUv : outUv;
    for (let k = 0; k < 3; k++) {
      const idx = i + k;
      tPos.push(pos.getX(idx), pos.getY(idx), pos.getZ(idx));
      tNorm.push(norm.getX(idx), norm.getY(idx), norm.getZ(idx));
      if (uv) tUv.push(uv.getX(idx), uv.getY(idx));
    }
  }
  src.dispose();
  if (inPos.length === 0) return null;
  const makeGeo = (p: number[], n: number[], u: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3));
    if (u.length) g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2));
    return g;
  };
  mesh.geometry.dispose();
  mesh.geometry = makeGeo(outPos, outNorm, outUv);
  const inner = new THREE.Mesh(makeGeo(inPos, inNorm, inUv), innerMat);
  inner.position.copy(mesh.position);
  inner.rotation.copy(mesh.rotation);
  inner.scale.copy(mesh.scale);
  inner.castShadow = false;
  inner.receiveShadow = true;
  return inner;
}

/**
 * 带真洞口的墙：Shape 在 XY 平面（x 沿墙、y 为相对墙底的高度），
 * holes 为矩形洞（沿墙坐标 c0~c1、相对高度 y0~y1），挤出厚度 t
 * （沿 +z）。返回 mesh，调用方旋转/摆放到墙位。
 */
export function wallWithHoles(
  len: number, height: number, t: number, mat: THREE.Material,
  holes: { c0: number; c1: number; y0: number; y1: number; roundTop?: boolean; archRise?: number; circle?: { cx: number; cy: number; r: number } }[],
): THREE.Mesh {
  const shape = new THREE.Shape();
  // 落地门是外轮廓的缺口。闭合孔洞若与底边相切，挤出时会在门下生成两张
  // 方向相反的薄面，其中一张与完成面同向共面。门洞尺寸和墙体外轮廓保持不变。
  // 卧室移门还贴着墙的起点，门旁没有可供挤出的竖边。
  const left = holes.find(h => !h.circle && h.y0 === 0 && Math.abs(h.c0) < 1e-8);
  shape.moveTo(0, left ? left.y1 - (left.roundTop ? left.c1 / 2 : 0) : 0);
  const traceOpening = (path: THREE.Path, h: typeof holes[number]) => {
    if (h.roundTop) {
      const rx = (h.c1 - h.c0) / 2;
      const rise = h.archRise ?? rx;
      const cy = h.y1 - rise;
      path.lineTo(h.c0, cy);
      path.absellipse((h.c0 + h.c1) / 2, cy, rx, rise, Math.PI, 0, true);
    } else {
      path.lineTo(h.c0, h.y1);
      path.lineTo(h.c1, h.y1);
    }
    path.lineTo(h.c1, h.y0);
  };
  for (const h of [...holes].sort((a, b) => a.c0 - b.c0)) {
    if (!h.circle && h.y0 === 0) {
      if (h !== left) shape.lineTo(h.c0, 0);
      traceOpening(shape, h);
      continue;
    }
    const p = new THREE.Path();
    if (h.circle) {
      p.absarc(h.circle.cx, h.circle.cy, h.circle.r, 0, Math.PI * 2, true);
    } else {
      p.moveTo(h.c0, h.y0);
      traceOpening(p, h);
      p.closePath();
    }
    shape.holes.push(p);
  }
  shape.lineTo(len, 0);
  shape.lineTo(len, height);
  shape.lineTo(0, height);
  shape.closePath();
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
export function archShape(w: number, h: number): THREE.Shape {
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
export function placeOnWall(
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
export function archRingMesh(
  outerW: number, outerYBot: number, outerYTop: number,
  innerW: number, innerYBot: number, innerYTop: number,
  depth: number, mat: THREE.Material, curveSegments = 16,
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
    new THREE.ExtrudeGeometry(outer, { depth, bevelEnabled: false, curveSegments }), mat,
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

/** 外凸鲜奶油白窗台板＋底部细阴影压条（脱离窗洞底面 0.02，无共面；产生立体纵深与自然投影感）。 */
function addWindowSill(
  parent: THREE.Group, mat: Materials,
  cx: number, cy: number, cz: number, w: number, h: number,
  facing: "n" | "s" | "e" | "w",
) {
  const alongX = facing === "n" || facing === "s";
  const sign = facing === "s" || facing === "e" ? 1 : -1;
  // 窗台板：外皮 +0.075 向外挑至 +0.235（进深 0.16，中心 +0.155）；顶面落在 sillY+0.02（脱离窗洞底面），底面 sillY-0.045
  const sill = box(
    alongX ? w + 0.16 : 0.16, 0.065, alongX ? 0.16 : w + 0.16,
    mat.windowTrim,
    cx + (alongX ? 0 : sign * 0.155), cy - h / 2 - 0.0125, cz + (alongX ? sign * 0.155 : 0),
    false,
  );
  parent.add(sill);
  // 窗台板下方细暗槽托线（y: sillY-0.067 ~ sillY-0.045，内收至 +0.075~+0.155），强化日光下窗台立体投影层次
  const apron = box(
    alongX ? w + 0.12 : 0.08, 0.022, alongX ? 0.08 : w + 0.12,
    mat.stoneDark,
    cx + (alongX ? 0 : sign * 0.115), cy - h / 2 - 0.056, cz + (alongX ? sign * 0.115 : 0),
    false,
  );
  parent.add(apron);
}

/**
 * 室内侧束起轻薄纱帘：挂于 1F/2F 主要窗户室内侧（out -0.125~-0.100，距墙内皮 -0.075 严格留 0.025 零共面），
 * 轻薄半透明鲜奶油白／极浅樱花粉纱（单层 opacity 0.78），收窄贴紧窗框左右边缘、腰部束起，
 * 静止时窗洞中央至少留 74% 开阔视野不挡室内小人，束腰处配立体粉蝴蝶结小圆扣。
 */
export function addTieBackCurtains(
  parent: THREE.Group, mat: Materials,
  cx: number, cy: number, cz: number, w: number, h: number,
  facing: "n" | "s" | "e" | "w",
  variant: "cream" | "pink" = "cream",
) {
  const curtainMat = variant === "pink" ? mat.curtainPink : mat.curtainCream;
  const local = new THREE.Group();
  local.position.set(cx, cy, cz);
  if (facing === "n") local.rotation.y = Math.PI;
  else if (facing === "e") local.rotation.y = Math.PI / 2;
  else if (facing === "w") local.rotation.y = -Math.PI / 2;

  const yTop = h / 2 + 0.02;
  const yBot = -h / 2 + 0.04;
  const yWaist = -h / 2 + h * 0.36;
  const xOuter = w / 2 + 0.055;
  // 轻薄纱帘收窄贴框：顶部内收 13%、腰部 6%、底部 10%，窗中至少留 74% 开阔视野
  const xTopIn = w / 2 - Math.min(0.13, w * 0.13);
  const xWaistIn = w / 2 - Math.min(0.06, w * 0.06);
  const xBotIn = w / 2 - Math.min(0.10, w * 0.10);

  for (const s of [-1, 1] as const) {
    // One sheer sheet instead of a solid extrusion. Crosswise rows pin both
    // edges at the tie and keep each fold intact as the hem moves. 72 triangles.
    const cloth = new THREE.PlaneGeometry(1, 1, 4, 9);
    const pos = cloth.getAttribute("position");
    const folds = [0.012, 0, 0.021, 0.004, 0.025];
    // A little reflected light on the pleat ridges separates pale cloth
    // from the pink wallpaper without adding a lamp or texture.
    const sheen = [1.12, 1.48, .94, 1.42, 1.05];
    const colors = new THREE.BufferAttribute(new Float32Array(pos.count*3),3);
    cloth.setAttribute("color",colors);
    for (let row=0; row<=9; row++) {
      const upper = row <= 5;
      const t = upper ? row/5 : (row-5)/4;
      const y = upper ? THREE.MathUtils.lerp(yTop,yWaist,t) : THREE.MathUtils.lerp(yWaist,yBot,t);
      const inner = upper ? THREE.MathUtils.lerp(xTopIn,xWaistIn,t)-0.018*Math.sin(t*Math.PI)
        : THREE.MathUtils.lerp(xWaistIn,xBotIn,t);
      for (let col=0; col<=4; col++) {
        const u = s>0 ? col/4 : 1-col/4;
        const v=sheen[col]!;
        colors.setXYZ(row*5+col,v,v,v);
        pos.setXYZ(row*5+col, s*THREE.MathUtils.lerp(inner,xOuter,u), y, folds[col]!);
      }
    }
    cloth.computeVertexNormals();
    const mesh = new THREE.Mesh(cloth, curtainMat);
    markBreathingCurtain(mesh.geometry,facing,yTop,yWaist,yBot,cx*.87+cz*.46+cy*.53+(s>0?.47:0));
    mesh.position.z = -0.125; // out -0.125 ~ -0.100，离墙内皮 -0.075 精确 0.025
    mesh.renderOrder = 11; // 轻薄纱帘与内玻璃同层渲染，半透明不挡视线
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    local.add(mesh);

    // 束腰淡粉蝴蝶结圆扣（球面法线，零共面闪烁）
    const tie = new THREE.Mesh(new THREE.SphereGeometry(0.032, 7, 5), mat.shutterPink);
    tie.scale.set(1.25, 0.85, 0.9);
    tie.position.set(s * (w / 2 + 0.005), yWaist, -0.112);
    tie.castShadow = false;
    local.add(tie);
  }
  parent.add(local);
}

/** Shallow relief on the cut-away front wall. Only fairy-light beads have
 * reserved UVs; flowers, foliage and ribbon stay opaque in the wall batch. */
export function addRoseWreath(
  parent: THREE.Group, mat: Materials,
  cx: number, cy: number, cz: number, scale = 1,
) {
  const local = new THREE.Group();
  local.name = "rose_wreath";
  local.position.set(cx, cy, cz);
  local.scale.set(scale, scale, 1);
  const paint = (color: number) => new THREE.MeshStandardMaterial({color, roughness: .78});
  const ivy = paint(0x33745a), sage = paint(0x62ac74), gold = paint(0xffce72);
  const ribbon = paint(0xff277b), shade = paint(0xb81457), satin = paint(0xff80ac);
  const bouquets = [
    [0xff92b5, 0xf9508d, 0xcd255e],
    [0xfff8e5, 0xffdebe, 0xf3ac8a],
    [0xffc7d4, 0xff92ad, 0xf35483],
  ].map(colors => colors.map(paint));
  const part = (name: string, geo: THREE.BufferGeometry, material: THREE.Material,
                x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo, material);
    mesh.name = name;
    mesh.position.set(x,y,z);
    mesh.receiveShadow = true;
    local.add(mesh);
    return mesh;
  };
  for (const side of [-1,1]) {
    const peg = box(.061,.050,.056,mat.trim,side*.319,0,.101,false);
    peg.name = "wreath_fixing";
    local.add(peg);
  }
  const ring = part("wreath_vine", new THREE.TorusGeometry(.318,.033,5,40),ivy,0,0,.129);
  ring.scale.z = .56;
  const polar = THREE.MathUtils.degToRad;
  // Three offset whorls per flower. Every petal curls up from a small
  // central cup and turns back at the lip; no alpha cards or floral atlas.
  for (let i=0; i<14; i++) {
    const angle = polar(-65 + i*310/13);
    const r = .318 + .015*Math.sin(i*2.1);
    const radius = [.106,.083,.099,.089,.116][i%5]!;
    const colors = bouquets[i%3]!;
    part("wreath_rose_bud",new THREE.SphereGeometry(radius*.21,6,4),colors[1]!,
      r*Math.cos(angle),r*Math.sin(angle),.194);
    for (let layer=0; layer<3; layer++) {
      const count = 5-layer, points: number[] = [], indices: number[] = [];
      const size = radius * [1,.70,.395][layer]!;
      for (let j=0; j<count; j++) {
        const center = 2*Math.PI*j/count + layer*.76 + i*1.76;
        const start = points.length/3;
        for (let k=-2; k<=2; k++) {
          const t = k/2, a = center+t*4.25/count;
          const edge = size*(1-.26*t*t), z = .026+layer*.016+.008*t-.011*t*t;
          for (const [d,h] of [[size*.09,layer*.008],[edge,z]] as const) {
            points.push(d*Math.cos(a),d*Math.sin(a),h);
          }
          const p = start+2*(k+2);
          if (k<2) indices.push(p,p+1,p+3,p,p+3,p+2);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(points,3));
      geo.setAttribute("uv",new THREE.Float32BufferAttribute(new Float32Array(points.length/3*2),2));
      geo.setIndex(indices);
      geo.computeVertexNormals();
      part("wreath_rose_"+layer,geo,colors[layer]!,r*Math.cos(angle),r*Math.sin(angle),.151);
    }
    // Paired lanceolate leaves, with a raised midrib.
    for (const side of [-1,1]) {
      const a = angle+.134;
      const leaf = new THREE.BufferGeometry();
      leaf.setAttribute("position",new THREE.Float32BufferAttribute([
        0,0,0, .075,-.04,.014, .156,0,.027, .075,.04,.014, .075,0,.033,
      ],3));
      leaf.setAttribute("uv",new THREE.Float32BufferAttribute(new Float32Array(10),2));
      leaf.setIndex([0,1,4,1,2,4,2,3,4,3,0,4]);
      leaf.computeVertexNormals();
      const blade = part("wreath_leaf",leaf,i%2 ? ivy : sage,.318*Math.cos(a),.318*Math.sin(a),.14);
      blade.rotation.z = a+(side<0 ? Math.PI : 0)+.42+.28*Math.sin(i);
    }
  }
  // A fine gilt string weaves between the clusters and dips behind the bow.
  const beads = Array.from({length:15},(_,i)=>{
    const a = polar(-65+(i-.5)*310/13), r = .318+.061*Math.cos(i*Math.PI);
    return new THREE.Vector3(r*Math.cos(a),r*Math.sin(a),.172);
  });
  part("wreath_wire",new THREE.TubeGeometry(new THREE.CatmullRomCurve3(beads,true),60,.004,3,true),gold,0,0,0);
  for (const point of beads) {
    const bulb = new THREE.IcosahedronGeometry(.019);
    const uv = bulb.getAttribute("uv");
    for (let i=0; i<uv.count; i++) uv.setX(i,-100);
    part("wreath_fairy_light",bulb,gold,point.x,point.y,point.z+.012);
  }
  for (const side of [-1,1]) {
    const loop = new THREE.Shape();
    loop.moveTo(0,0);
    loop.bezierCurveTo(side*.087,.066,side*.19,.119,side*.178,.015);
    loop.bezierCurveTo(side*.17,-.069,side*.105,-.064,0,0);
    const tail = new THREE.Shape();
    tail.moveTo(0,0);
    tail.quadraticCurveTo(side*.028,-.10,side*.126,-.165);
    tail.lineTo(side*.121,-.112);
    tail.lineTo(side*.186,-.113);
    tail.quadraticCurveTo(side*.081,-.08,side*.033,0);
    const fold = new THREE.Shape();
    fold.moveTo(side*.035,0);
    fold.bezierCurveTo(side*.151,-.069,side*.237,.023,side*.035,0);
    for (const [shape,color,z,depth] of [[loop,ribbon,.191,.026],[tail,ribbon,.175,.014],[fold,shade,.218,.002]] as const) {
      part("wreath_bow",new THREE.ExtrudeGeometry(shape,{depth,curveSegments:5,bevelEnabled:false}),color,0,-.313,z);
    }
  }
  part("wreath_knot",new THREE.SphereGeometry(.045,9,6),satin,0,-.313,.202).scale.set(.94,1,.49);
  parent.add(local);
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
 * 童话甜品店拱窗（1F 观景大拱窗＋2F 秀气小拱窗＋3F 北山墙）：
 * - 极透微蓝清玻璃内凹于墙体（out=-0.047）；
 * - 鲜奶油白 #FFFDF8 内凹窗框（out -0.048~+0.012）＋外窗套（out +0.075~+0.104）；
 * - 拱顶装饰只在顶部半圆弧内保留极细十字线（拱底横档＋拱内竖档），下半部分整洁通透、无全高中缝竖挺、无执手；
 * - 3F 北山墙阁楼拱窗（mullionStyle="cross"）保持精致奶油白细十字窗格；
 * - 主窗支持室内侧束起的纱帘；底部配外凸窗台。条纹遮阳保留在入口。
 */
export function dressWindow(
  parent: THREE.Group, mat: Materials,
  opts: {
    cx: number; cy: number; cz: number;
    w: number; h: number; facing: "n" | "s" | "e" | "w";
    type?: "A" | "B" | "C";
    renderOrder?: number;
    raisedCasing?: boolean;
    casingSegments?: number;
    mullionStyle?: "archTop" | "cross" | "plain";
    curtain?: "cream" | "pink" | false;
  },
) {
  const { cx, cy, cz, w, h, facing } = opts;
  const alongX = facing === "n" || facing === "s";
  const sign = facing === "s" || facing === "e" ? 1 : -1;
  const style = opts.mullionStyle ?? "archTop";

  // 1. 内凹极透微蓝拱形清玻璃（out=-0.047，单面 ShapeGeometry，renderOrder 10）
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(archShape(w - 0.062, h - 0.062), 16), mat.glass);
  placeOnWall(glass, cx, cy, cz, facing, -0.047);
  glass.renderOrder = opts.renderOrder ?? 10;
  glass.userData.glassLayer = "outer";
  glass.castShadow = false;
  glass.receiveShadow = false;
  parent.add(glass);

  // 2. 把窄内框藏进原开洞，宽薄外圈与内框之间留出清晰的深度。
  // Smaller mouldings need only 20 arc spans. The full-resolution opening
  // and pane are unchanged; the saved faces fund the projecting trim.
  const spans = opts.casingSegments ?? (opts.raisedCasing ? 10 : 16);
  const sash = archRingMesh(
    w + 0.016, -h / 2 - 0.008, h / 2 + 0.008,
    w - 0.060, -h / 2 + 0.030, h / 2 - 0.030,
    0.060, mat.windowTrim, spans,
  );
  placeOnWall(sash, cx, cy, cz, facing, -0.048);
  parent.add(sash);

  // 3. 鲜奶油白外窗套（自墙外皮 +0.075 外出至 +0.104，底坐于窗台板顶 -h/2+0.02，洞边内收 0.022 零共面）
  const casing = archRingMesh(
    w + (opts.raisedCasing ? 0.14 : 0.08), -h / 2 + 0.02, h / 2 + (opts.raisedCasing ? 0.07 : 0.045),
    w - 0.030, -h / 2 + 0.039, h / 2 - 0.015,
    opts.raisedCasing ? 0.058 : 0.029, mat.windowTrim, spans,
  );
  placeOnWall(casing, cx, cy, cz, facing, 0.075);
  parent.add(casing);

  // 4. 拱顶装饰样式：archTop 只在顶部半圆弧内留极细十字线（拱底横档＋拱内竖档），下半部分整洁通透；
  // 3F 阁楼北拱窗（cross）保持细十字窗格（含下段竖格）。
  if (style === "cross") {
    const r = w / 2;
    const springY = h / 2 - r;
    const barThick = 0.016;
    const outC = -0.010; // inner bars are 0.027m clear of recessed glazing
    const horiz = box(
      alongX ? w - 0.060 : 0.02, barThick, alongX ? 0.02 : w - 0.060,
      mat.windowTrim, cx + (alongX ? 0 : sign * outC), cy + springY, cz + (alongX ? sign * outC : 0), false,
    );
    parent.add(horiz);
    // 竖格分上下两段（严格避让横格与拱顶内缘，交叉与顶角处零重叠零共面）
    const botH = (springY - barThick / 2) - (-h / 2 + 0.036);
    const topH = (h / 2 - 0.046) - (springY + barThick / 2);
    if (botH > 0.02) {
      parent.add(box(
        alongX ? barThick : 0.02, botH, alongX ? 0.02 : barThick,
        mat.windowTrim,
        cx + (alongX ? 0 : sign * outC), cy - h / 2 + 0.036 + botH / 2, cz + (alongX ? sign * outC : 0),
        false,
      ));
    }
    if (topH > 0.02) {
      parent.add(box(
        alongX ? barThick : 0.02, topH, alongX ? 0.02 : barThick,
        mat.windowTrim,
        cx + (alongX ? 0 : sign * outC), cy + springY + barThick / 2 + topH / 2, cz + (alongX ? sign * outC : 0),
        false,
      ));
    }
  } else if (style === "archTop") {
    // archTop：仅在顶部半圆弧内保留极细十字线——拱底横档（弹簧线）＋拱内竖档；
    // 无阶梯内框、无全高中缝竖挺、无执手，下半部分整洁通透。
    const r = w / 2;
    const springY = h / 2 - r;
    const barThick = 0.016;
    const outA = -0.010; // inner bars are 0.027m clear of recessed glazing
    parent.add(box(
      alongX ? w - 0.060 : 0.02, barThick, alongX ? 0.02 : w - 0.060,
      mat.windowTrim, cx + (alongX ? 0 : sign * outA), cy + springY, cz + (alongX ? sign * outA : 0), false,
    ));
    const topH = (h / 2 - 0.046) - (springY + barThick / 2);
    if (topH > 0.02) {
      parent.add(box(
        alongX ? barThick : 0.02, topH, alongX ? 0.02 : barThick,
        mat.windowTrim,
        cx + (alongX ? 0 : sign * outA), cy + springY + barThick / 2 + topH / 2, cz + (alongX ? sign * outA : 0),
        false,
      ));
    }
  }

  // 5. 室内侧向两侧束起的浅奶油白／淡粉小窗帘
  if (opts.curtain) {
    addTieBackCurtains(parent, mat, cx, cy, cz, w, h, facing, opts.curtain);
  }

  // 6. 外凸鲜奶油白窗台板
  addWindowSill(parent, mat, cx, cy, cz, w, h, facing);


}

/** Picture sash and its glazed aperture share the wall's head profile.
 * Both use one recessed pane; only the studio has a pair of slim vertical bars. */
export function dressPictureWindow(
  parent: THREE.Group, m: Materials,
  cx: number, cy: number, cz: number, w: number, h: number,
  facing: "n" | "s" | "e" | "w", rise: number,
) {
  const trace = (path: THREE.Path, width: number, bottom: number, top: number) => {
    const rx = width / 2;
    path.moveTo(-rx, bottom);
    if (rise > 0) {
      path.lineTo(-rx, top - rise);
      path.absellipse(0, top - rise, rx, rise, Math.PI, 0, true);
    } else {
      path.lineTo(-rx, top);
      path.lineTo(rx, top);
    }
    path.lineTo(rx, bottom);
    path.closePath();
  };
  if (facing === "w") {
    studioCasement(parent,m,cx,cy,cz,w,h,rise);
  } else {
    const sashShape = new THREE.Shape();
    const inner = new THREE.Path();
    trace(sashShape, w + 0.018, -h/2 - 0.009, h/2 + 0.009);
    trace(inner, w - 0.078, -h/2 + 0.039, h/2 - 0.039);
    sashShape.holes.push(inner);
    const sash = new THREE.Mesh(new THREE.ExtrudeGeometry(sashShape, {depth:0.088, bevelEnabled:false, curveSegments:16}), m.windowTrim);
    placeOnWall(sash, cx, cy, cz, facing, -0.040);
    sash.receiveShadow = true;
    parent.add(sash);
  }
  const paneShape = new THREE.Shape();
  trace(paneShape, w - 0.070, -h/2 + 0.035, h/2 - 0.035);
  const pane = new THREE.Mesh(new THREE.ShapeGeometry(paneShape, 16), m.glass);
  placeOnWall(pane, cx, cy, cz, facing, -0.012);
  pane.renderOrder = 10;
  pane.userData.glassLayer = "outer";
  parent.add(pane);
}

/** v17 唯一圆窗 C（3F 正面尖顶）：内凹极透清玻璃＋鲜奶油白双层圆窗套＋精致细十字窗格。 */
export function dressRoundWindow(
  parent: THREE.Group, mat: Materials,
  cx: number, cy: number, cz: number, r: number,
  facing: "n" | "s",
) {
  const sign = facing === "s" ? 1 : -1;
  const glass = new THREE.Mesh(new THREE.CircleGeometry(r, 28), mat.glass);
  placeOnWall(glass, cx, cy, cz, facing, -0.03);
  glass.renderOrder = 10;
  glass.userData.glassLayer = "outer";
  glass.castShadow = false;
  glass.receiveShadow = false;
  parent.add(glass);

  const sash = circleRingMesh(r + 0.02, r - 0.035, 0.09, mat.windowTrim);
  // 2026-12-11 系统性防闪：sash 外移 0.005（-0.055→-0.05），背面距墙内皮 0.025、前面距窗格 0.025
  placeOnWall(sash, cx, cy, cz, facing, -0.05);
  parent.add(sash);

  const casing = circleRingMesh(r + 0.075, r - 0.025, 0.043, mat.windowTrim);
  placeOnWall(casing, cx, cy, cz, facing, 0.075);
  parent.add(casing);

  // v17：加回精致鲜奶油白细十字窗格（竖格分上下两段避让横格，交叉处零重叠零共面；out=+0.005 距玻璃 0.025）
  const barThick = 0.024;
  const span = (r - 0.035) * 2 - 0.004;
  const halfSeg = (span - barThick) / 2;
  const outZ = cz + sign * 0.005;
  parent.add(box(span, barThick, 0.02, mat.windowTrim, cx, cy, outZ, false));
  parent.add(box(barThick, halfSeg, 0.02, mat.windowTrim, cx, cy + barThick / 2 + halfSeg / 2, outZ, false));
  parent.add(box(barThick, halfSeg, 0.02, mat.windowTrim, cx, cy - barThick / 2 - halfSeg / 2, outZ, false));
}

/**
 * 主门拱形亮子＋奶油白拱框＋两侧壁灯：贴在门洞上方外墙面（不改门洞坐标），
 * cx/cy/cz 为亮子中心（墙中线处），facing 为外法线方向。
 * 茶室改造：拱框与竖中棂改鲜奶油白 m.windowTrim，与全屋窗框统一；浅金只留给门把与壁灯。
 */
export function dressDoorArch(
  parent: THREE.Group, mat: Materials,
  opts: { cx: number; cy: number; cz: number; w: number; h: number; facing: "n" | "s"; wallHalfT?: number },
) {
  const { cx, cy, cz, w, h, facing } = opts;
  const halfT = opts.wallHalfT ?? 0.075;
  const sign = facing === "s" ? 1 : -1;
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(archShape(w, h), 16), mat.glass);
  placeOnWall(glass, cx, cy, cz, facing, halfT + 0.025); // 亮子玻璃外偏 halfT+0.025，离墙外皮 0.025 防屏闪
  glass.renderOrder = 10;
  glass.userData.glassLayer = "outer";
  parent.add(glass);
  const frame = archFrameMesh(w, h, 0.06, 0.05, mat.windowTrim);
  placeOnWall(frame, cx, cy, cz, facing, halfT);
  parent.add(frame);
  // 竖中棂：精确夹在拱框内洞上下沿（y: -h/2+0.05 ~ +h/2-0.01），深 0.05 与框平齐但不重叠框帽
  const mullV = box(0.03, h - 0.06, 0.05, mat.windowTrim, cx, cy + 0.02, cz + sign * (halfT + 0.025));
  mullV.castShadow = false;
  parent.add(mullV);
  // 两侧壁灯：简模灯笼罩＋暖光晕（v15 方案 A，方块罩改灯笼），挂在亮子下方门两侧
  for (const s of [-1, 1]) {
    const lx = cx + s * (w / 2 + 0.22);
    dressLantern(parent, mat, lx, cy - h / 2 - 0.28, cz + sign * halfT, facing);
  }
}

/**
 * 主门拱形亮子（真洞口版）：只用于南墙主门＋茶室北门——墙上已开真拱洞，
 * 玻璃落在洞口中线（out=0，与门扇上玻璃同平面，做法同 dressWindow），
 * 拱框整体拉出墙外皮 0.025（out=0.10，框面 3.00~3.05），背面不再与墙面共面。
 * frameMat：框／竖棂／亮子下横档材质（默认金 m.gold；茶室北门传 m.windowTrim 鲜奶油白）。
 * lampDx：壁灯离门心的水平距离（默认 0.30；茶室北门传 0.15，避开两窗窗套）。
 */
export function dressDoorArchInOpening(
  parent: THREE.Group, mat: Materials,
  opts: { cx: number; cy: number; cz: number; w: number; h: number; facing: "n" | "s"; frameMat?: THREE.Material; lampDx?: number },
) {
  const { cx, cy, cz, w, h, facing } = opts;
  const sign = facing === "s" ? 1 : -1;
  const frameMat = opts.frameMat ?? mat.gold;
  const lampDx = opts.lampDx ?? 0.3;
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(archShape(w, h), 16), mat.glass);
  placeOnWall(glass, cx, cy, cz, facing, 0); // 进洞口：落在墙中线 z=cz
  glass.renderOrder = 10;
  glass.userData.glassLayer = "outer";
  parent.add(glass);
  const frame = archFrameMesh(w, h, 0.06, 0.05, frameMat);
  placeOnWall(frame, cx, cy, cz, facing, 0.1); // 框面 3.00~3.05，背面距墙外皮 0.025
  parent.add(frame);
  // 竖中棂：精确夹在拱框内洞上下沿（y: -h/2+0.05 ~ +h/2-0.01），居中于框厚 3.01~3.04，与框帽零重叠
  const mullV = box(0.03, h - 0.06, 0.03, frameMat, cx, cy + 0.02, cz + sign * 0.125);
  mullV.castShadow = false;
  parent.add(mullV);
  // 亮子下横档：真洞口把门顶（1.85）到亮子底（1.87）之间也挖开了，
  // 用横档填回这道缝；深度 0.11 居墙中线，两面各内收墙皮 0.02 不共面。
  const sill = box(w, 0.04, 0.11, frameMat, cx, cy - h / 2 - 0.01, cz);
  sill.castShadow = false;
  parent.add(sill);
  // 两侧壁灯：v19 P2-1 略微外移（w/2+0.30，主门落在 x=-0.275/+1.375），彻底避开门廊圆柱（-0.05/+1.15）斜向遮挡
  for (const s of [-1, 1]) {
    const lx = cx + s * (w / 2 + lampDx);
    dressLantern(parent, mat, lx, cy - h / 2 - 0.28, cz + sign * 0.075, facing);
  }
}

/**
 * 法式淡粉双开百叶窗（参考 IMG_0316 2.JPG）：拱形半叶对称贴于拱窗两侧。
 * 背面落在 out = +0.105（离墙外皮 +0.075 精确 0.030 ≥ 0.025），前侧倾斜百叶条步进 +0.028，全件零共面、关投影。
 */
export function addPinkShutters(
  parent: THREE.Group, mat: Materials,
  cx: number, cy: number, cz: number, w: number, h: number,
  facing: "n" | "s" | "e" | "w",
  omitLeaf?: -1 | 1,
) {
  const local = new THREE.Group();
  local.position.set(cx, cy, cz);
  if (facing === "n") local.rotation.y = Math.PI;
  else if (facing === "e") local.rotation.y = Math.PI / 2;
  else if (facing === "w") local.rotation.y = -Math.PI / 2;

  const leafW = Math.min(0.28, w * 0.32);
  const gap = 0.08;
  const rArch = w / 2;
  const springY = h / 2 - rArch;
  const yBot = -h / 2 + 0.04;
  const yTop = h / 2 + 0.02;
  const leafH = yTop - yBot;

  for (const s of [-1, 1] as const) {
    if (s === omitLeaf) continue;
    const xInner = s * (w / 2 + gap);
    const xOuter = s * (w / 2 + gap + leafW);
    const xMid = (xInner + xOuter) / 2;
    const shape = new THREE.Shape();
    if (s === -1) {
      shape.moveTo(xOuter, yBot);
      shape.lineTo(xInner, yBot);
      shape.lineTo(xInner, yTop);
      shape.quadraticCurveTo(xOuter, yTop - 0.04, xOuter, Math.max(springY, yTop - 0.24));
    } else {
      shape.moveTo(xInner, yBot);
      shape.lineTo(xOuter, yBot);
      shape.lineTo(xOuter, Math.max(springY, yTop - 0.24));
      shape.quadraticCurveTo(xOuter, yTop - 0.04, xInner, yTop);
    }
    shape.closePath();
    const panel = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, { depth: 0.028, bevelEnabled: false, curveSegments: 8 }),
      mat.shutterPink,
    );
    panel.position.z = 0.105;
    panel.castShadow = false;
    panel.receiveShadow = true;
    local.add(panel);

    const slats = Math.max(5, Math.min(9, Math.round(leafH / 0.14)));
    for (let i = 0; i < slats; i++) {
      const sy = yBot + 0.08 + (i / (slats - 1)) * (leafH - 0.26);
      const slat = box(leafW - 0.05, 0.026, 0.014, mat.windowTrim, xMid, sy, 0.146, false);
      slat.rotation.x = 0.35;
      local.add(slat);
    }
  }
  parent.add(local);
}
