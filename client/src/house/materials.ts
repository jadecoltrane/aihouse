import { studioCasement } from "./westStudio";
import { markBreathingCurtain } from "./indoorLife";
import * as THREE from "three";
import { VILLA_COLORS } from "./villaConfig";
import { ISLAND_GRASS,GRASS_PHASE_GAIN } from "./islandGrass";
import { NIGHT_SILK, PHASE_LOOK, type DayPhase } from "../houseConfig";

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

const SUNNY = { wall:0xf7efea, shade:0x7da470 } as const;
export const facadePaint = (sunlitLook:boolean) => sunlitLook ? SUNNY.wall : VILLA_COLORS.wallCream;

export function wallTexture(rx = 2, ry = 2, sunlitLook = false) {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = hex(facadePaint(sunlitLook));
    g.fillRect(0, 0, s, s);
    g.fillStyle = "rgba(255,238,246,0.10)";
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

function roofTexture() {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = hex(VILLA_COLORS.tileRoof);
    g.fillRect(0, 0, s, s);
    const rows = ROOF_TILE_ROWS, rh = s / rows, cw = s / ROOF_TILE_COLS;
    for (let r = 0; r < rows; r++) {
      const y = r * rh, off = r % 2 ? cw / 2 : 0;
      for (let i = -1; i < 5; i++) {
        const cx = i * cw + off + cw / 2;
        g.fillStyle = (r + i) % 2 ? "rgba(255,255,255,0.06)" : "rgba(155,74,98,0.09)";
        g.beginPath(); g.arc(cx, y, cw / 2, 0, Math.PI); g.fill();
        g.strokeStyle = hex(VILLA_COLORS.tileRoofLight);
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

/** 壁灯暖光晕：径向渐变（中心暖金→边缘透明），贴在灯后墙面，renderOrder 9。 */
export function haloTexture(rgb = "255,196,110") {
  return canvasTexture(256, (g, s) => {
    const grad = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    grad.addColorStop(0, `rgba(${rgb},0.6)`);
    grad.addColorStop(0.5, `rgba(${rgb},0.22)`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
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

/** 柔和法式奶油肌理暗纹壁纸（暖奶油底＋极淡燕麦暗条＋微缩干枯玫瑰小碎花，消除眩晕竖条纹）。 */
export function wallpaperTexture(rx = 2, ry = 2) {
  return canvasTexture(256, (g, s) => {
    g.fillStyle = "#fbf4ea";
    g.fillRect(0, 0, s, s);
    // 极柔和低对比暗纹（不抢家具层次）
    const stripes = 8, sw = s / stripes;
    for (let i = 0; i < stripes; i++) {
      if (i % 2 === 0) {
        g.fillStyle = "rgba(222,196,184,0.09)";
        g.fillRect(i * sw, 0, sw, s);
      }
      g.fillStyle = "rgba(255,252,246,0.18)";
      g.fillRect(i * sw, 0, 1.5, s);
    }
    // 细腻法式淡粉玫瑰＋鼠尾草小叶点缀
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const cx = (c + (r % 2 ? 0.5 : 0)) * (s / 4) + 16;
        const cy = r * (s / 4) + 24;
        g.fillStyle = "rgba(214,162,175,0.16)";
        g.beginPath(); g.arc(cx, cy, 3.6, 0, Math.PI * 2); g.fill();
        g.fillStyle = "rgba(164,182,150,0.14)";
        g.beginPath(); g.arc(cx - 4.5, cy + 3.5, 2.2, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(cx + 4.5, cy + 3.5, 2.2, 0, Math.PI * 2); g.fill();
      }
    }
  }, rx, ry);
}

/** Encaustic rosettes on the upper face only; the glazed room below keeps its ceiling. */
export function cafeTile(m:Materials){
  const map=canvasTexture(256,(g,size)=>{
    g.fillStyle="#e9d8c7";
    g.fillRect(0,0,size,size);
    for(const x of [64,192]) for(const y of [64,192]){
      g.save();g.translate(x,y);
      g.fillStyle="#fff9ed";
      g.fillRect(-62,-62,124,124);
      g.strokeStyle="#e9cfb4";g.lineWidth=2;
      g.strokeRect(-56,-56,112,112);
      for(let petal=0;petal<4;petal++){
        g.rotate(Math.PI/2);
        g.fillStyle="#f5d3ca";g.beginPath();g.moveTo(0,4);
        g.bezierCurveTo(-29,30,0,43,0,43);
        g.bezierCurveTo(0,43,29,30,0,4);g.fill();
        g.fillStyle="#d8ba8d";g.beginPath();g.arc(46,46,5,0,Math.PI*2);g.fill();
      }
      g.beginPath();g.arc(0,0,7,0,Math.PI*2);g.fill();
      g.restore();
    }
  });
  map.name="balcony_cream_rosettes";
  map.anisotropy=m.terraceFloor.map?.anisotropy ?? 1;
  m.textures.push(map);
  // Subtle texture-coloured fill keeps the pattern readable in overcast shade.
  return new THREE.MeshStandardMaterial({map,roughness:.81,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.10});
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

type GlassMaterial = THREE.MeshBasicMaterial | THREE.MeshStandardMaterial;

/** On phones, thin panes are color filters, not another fully lit scene.
 * Keep both sides visible in one draw with the same depth and sort rules.
 * The desktop retains its physical specular glass. */
function thinGlass(opacity:number,roughness:number,metalness:number,lowCost:boolean):GlassMaterial{
  const transparent={color:VILLA_COLORS.glassWarm,opacity,transparent:true,depthWrite:false,
    side:THREE.DoubleSide,forceSinglePass:true};
  return lowCost ? new THREE.MeshBasicMaterial(transparent) :
    new THREE.MeshStandardMaterial({...transparent,roughness,metalness});
}

export interface Materials {
  sunlitLook: boolean;
  wall: THREE.MeshStandardMaterial;
  wallInner: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
  /** v17：全屋统一鲜奶油白（#FFFDF8）外窗框、窗套、外凸窗台板、遮阳篷白条、甜品招牌花边与阳台护栏。 */
  windowTrim: THREE.MeshStandardMaterial;
  /** v17：草莓粉布艺遮阳篷与甜品招牌底色。 */
  awningPink: THREE.MeshStandardMaterial;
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
  ceilingTrim: THREE.MeshStandardMaterial;
  floor: THREE.MeshStandardMaterial;
  /** 室外露台面层：浅奶油大方砖（白模 terrace 配色），只用于露台/阳台地面。 */
  terraceFloor: THREE.MeshStandardMaterial;
  glass: GlassMaterial;
  glassInner: GlassMaterial;
  /** 电梯玻璃独立实例：living 视角只调它，不动全屋玻璃（P1-14）。 */
  glassElevator: GlassMaterial;
  /** 屋顶老虎窗玻璃实例（保持 roof.ts 兼容，同样使用高透清玻璃参数）。 */
  glassDark: GlassMaterial;
  /** v15 方案 A：壁灯暖光晕（径向渐变贴图，MeshBasic，双面）。 */
  halo: THREE.MeshBasicMaterial;
  entryHalo: THREE.MeshBasicMaterial;
  /** v15 屋顶修：按坡克隆的瓦片材质（贴图已记入 textures，随场景 dispose）。 */
  /** 法式草坪共享材质（M-R8）：原 courtyard.ts 内联新建，合批后丢弃未 dispose，改用它。 */
  lawn: THREE.MeshLambertMaterial;
  /** 玫瑰藤叶：深灰绿 #7d966b（v12 西棚玫瑰藤统一叶色）。 */
  leaf: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  pinkDoor: THREE.MeshStandardMaterial;
  entryDoorPanel: THREE.MeshStandardMaterial;
  entryDoorField: THREE.MeshStandardMaterial;
  /** 厨房侧门专用暖奶白 #FFF7ED（与西棚廊柱同色）：同色自发光 0.05 托底，夜里不发黑发脏；只用于这扇门，不动全屋 trim/fence。 */
  sideDoorCream: THREE.MeshStandardMaterial;
  /** 厨房侧门下半门板专用奶油浅粉 #FADBE2（呼应正门粉）：同色自发光 0.05 托底。 */
  sideDoorPink: THREE.MeshStandardMaterial;
  /** 厨房侧门把手专用珍珠白 #FFFDF9（主人 2026-12-14 定：门不用香槟金，改白色；字段名沿用）。 */
  sideDoorGold: THREE.MeshStandardMaterial;
  shutterPink: THREE.MeshStandardMaterial;
  /** 百叶本体：与屋顶瓦同款冰淇淋屋粉（主人 2026-12-14 定，替鼠尾草灰绿）。 */
  shutterBody: THREE.MeshStandardMaterial;
  shutterSlat: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  walnut: THREE.MeshStandardMaterial;
  stone: THREE.MeshStandardMaterial;
  exteriorStoneBase: THREE.MeshStandardMaterial;
  exteriorStoneTread: THREE.MeshStandardMaterial;
  stoneCap: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  paveWarm: THREE.MeshStandardMaterial;
  paveEdge: THREE.MeshStandardMaterial;
  water: THREE.MeshStandardMaterial;
  fence: THREE.MeshStandardMaterial;
  lampWarm: THREE.MeshStandardMaterial;
  sleepDecor: THREE.MeshStandardMaterial;
  entryLamp: THREE.MeshStandardMaterial;
  entryStrip: THREE.MeshStandardMaterial;
  /** 电梯 3F 顶冠灯独立实例：夜里不再跟全屋壁灯共用 lampWarm 的 1.9。 */
  lampElevatorCrown: THREE.MeshStandardMaterial;
  lampGroundSoft: THREE.MeshStandardMaterial;
  terraceLampSoft: THREE.MeshStandardMaterial;
  gardenArbourTrim: THREE.MeshStandardMaterial;
  fountainStone: THREE.MeshStandardMaterial;
  textures: THREE.Texture[];
}

export function createMaterials(maxAniso = 8, sunlitLook = false, lowCostGlass = false): Materials {
  const terraceTile = terraceTileTexture();
  const haloTex = haloTexture();
  const entryHaloTex = haloTexture("255,242,228");
  const wallInnerTex = wallpaperTexture();
  wallInnerTex.name="villa_indoor_wallpaper";
  const textures = [wallTexture(2,2,sunlitLook), roofTexture(), floorTexture(), terraceTile, haloTex, wallInnerTex, entryHaloTex];
  // P0-6：全局各向异性 4→Math.min(8, maxAniso)，改善掠射角纹理走样
  for (const t of textures) t.anisotropy = Math.min(8, maxAniso);
  // v17：极透清玻璃（opacity 0.14 ∈ [0.12, 0.18]，极轻微浅天蓝镜面高光/反光，不发灰不糊室内小人）
  const glass = thinGlass(.14,.05,.12,lowCostGlass);
  // Outer, inner, and elevator panes remain independent ordering batches.
  const glassInner = thinGlass(.13,.05,.10,lowCostGlass);
  const glassDark = thinGlass(.15,.05,.12,lowCostGlass);
  const glassElevator = thinGlass(.09,.12,.05,lowCostGlass);
  const halo = new THREE.MeshBasicMaterial({
    map:haloTex,transparent:true,opacity:0,visible:false,depthWrite:false,
    side:THREE.DoubleSide,forceSinglePass:true,
  });
  // P2-3：屋顶内衬改 FrontSide（可见面为坡板底面，外法线朝室内，单面足矣）
  // ＋polygonOffset 推后 2 档防与外瓦共面；userData.noShadow 令合批时强制关投影、
  // 且不进顶点色桶（保留原材质，polygonOffset/FrontSide 合批后仍有效）。
  const roofInner = new THREE.MeshStandardMaterial({
    color: 0xfff9f3, emissive: 0xfff6ec, emissiveIntensity: .12, roughness: 0.88, side: THREE.FrontSide,
    polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2,
  });
  roofInner.name = "villa_roof_inner";
  roofInner.userData.noShadow = true;
  // Separate plaster relief from the broad ceiling plane, so the mouldings
  // retain a readable edge in both moonlight and warm room lighting.
  const ceilingTrim=roofInner.clone();
  ceilingTrim.name="villa_ceiling_moulding";
  ceilingTrim.color.setHex(0xf5e9e4);
  ceilingTrim.polygonOffset=false;
  // Shared opaque roof material; per-slope UVs already use scene metres.
  const roof = new THREE.MeshStandardMaterial({
    map: textures[1], roughness: 0.85,
    emissive: VILLA_COLORS.tileRoof, emissiveIntensity: 0.06,
    polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
  });
  roof.userData.roofTile = true;
  // 防闪系统层（2026-12-13 统一处理）：大基面材质（外墙/内墙/屋顶瓦/
  // 地板/露台面）统一 polygonOffset 推后 1 档——贴在这些面上的百叶、
  // 雨棚、门框、墙饰、屋顶花边、天窗框深度判定确定性胜出，不再与基面
  // 共面抢深度闪烁。基面之间不贴合，不受影响。
  const baseSurfaceOffset = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 } as const;
  return {
    sunlitLook,
    wall: new THREE.MeshStandardMaterial({
      map: textures[0], roughness: 0.82,
      emissive: VILLA_COLORS.wallCream, emissiveIntensity: 0.12,
      ...baseSurfaceOffset,
    }),
    wallInner: new THREE.MeshStandardMaterial({
      map: wallInnerTex, color: 0xffffff, roughness: 0.86,
      emissive: 0xffe4be, emissiveIntensity: 0.04,
      ...baseSurfaceOffset,
    }),
    trim: new THREE.MeshStandardMaterial({
      color: VILLA_COLORS.windowWhite, roughness: 0.82,
      emissive: VILLA_COLORS.windowWhite, emissiveIntensity: 0.08,
    }),
    windowTrim: new THREE.MeshStandardMaterial({
      color: VILLA_COLORS.windowWhite, roughness: 0.82,
      emissive: VILLA_COLORS.windowWhite, emissiveIntensity: 0.08,
    }),
    awningPink: new THREE.MeshStandardMaterial({ color: sunlitLook ? 0xeab3c2 : VILLA_COLORS.awningPink, roughness: 0.78 }),
    curtainCream: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.curtainCream, roughness: 0.92, transparent: true, opacity: 0.78, vertexColors: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }),
    curtainPink: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.curtainPink, roughness: 0.92, transparent: true, opacity: 0.78, vertexColors: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }),
    mintLeaf: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.mintLeaf, roughness: 0.85, userData:{keepPhaseMaterial:true} }),
    brassMatte: new THREE.MeshStandardMaterial({
      color: VILLA_COLORS.champagne, roughness: 0.48, metalness: 0.16,
      emissive: 0xf4edf5, emissiveIntensity: 0.08,
    }),
    elevatorTrim: new THREE.MeshStandardMaterial({
      color: 0xfbf6ee, roughness: 0.58, metalness: 0,
      emissive: 0xfff2dc, emissiveIntensity: 0, userData:{keepPhaseMaterial:true},
    }),
    // 2026-12-11 屋顶返修 P1：共用瓦片材质同样带极轻微暖粉漫反射（白天 0.06），
    // applyPhaseToMaterials 按相位同步更新（老虎窗带用它，定义见上）
    roof,
    roofInner,
    ceilingTrim,
    floor: new THREE.MeshStandardMaterial({ map: textures[2], roughness: 0.85, ...baseSurfaceOffset }),
    terraceFloor: new THREE.MeshStandardMaterial({ map: terraceTile, roughness: 0.85, ...baseSurfaceOffset, userData:{islandWeatherSurface:true} }),
    glass,
    glassInner,
    glassElevator,
    glassDark,
    halo,
    entryHalo: new THREE.MeshBasicMaterial({
      map:entryHaloTex,transparent:true,opacity:0,visible:false,depthWrite:false,
      side:THREE.DoubleSide,forceSinglePass:true,
    }),
    lawn: new THREE.MeshLambertMaterial({ color: ISLAND_GRASS }),
    leaf: new THREE.MeshStandardMaterial({ color: sunlitLook ? SUNNY.shade : 0x76a26c, roughness: 0.88 }),
    gold: new THREE.MeshStandardMaterial({
      color: VILLA_COLORS.champagne, roughness: 0.38, metalness: 0.16,
      emissive: 0xfff2f7, emissiveIntensity: 0.09,
    }),
    pinkDoor: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.doorPink, roughness: 0.6 }),
    // Keep exterior door paint in phase-aware buckets on desktop and mobile.
    entryDoorPanel: new THREE.MeshStandardMaterial({color:0xe8cfcb,roughness:.62,emissive:0xe8cfcb,emissiveIntensity:0,userData:{keepPhaseMaterial:true}}),
    entryDoorField: new THREE.MeshStandardMaterial({color:0xfde6ef,roughness:.62,emissive:0xfde6ef,emissiveIntensity:0,userData:{keepPhaseMaterial:true}}),
    sideDoorCream: new THREE.MeshStandardMaterial({
      color: 0xfff7ed, roughness: 0.6,
      emissive: 0xfff7ed, emissiveIntensity: 0.05, userData:{keepPhaseMaterial:true},
    }),
    sideDoorPink: new THREE.MeshStandardMaterial({
      color: 0xe8cfcb, roughness: 0.62,
      emissive: 0xe8cfcb, emissiveIntensity: 0.05, userData:{keepPhaseMaterial:true},
    }),
    sideDoorGold: new THREE.MeshStandardMaterial({
      color: 0xfffdf9, roughness: 0.6, metalness: 0,
      emissive: 0xfffdf9, emissiveIntensity: 0.05, userData:{keepPhaseMaterial:true},
    }),
    shutterPink: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.shutterPink, roughness: 0.7, userData:{keepPhaseMaterial:true} }),
    shutterBody: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.shutterBodyPink, roughness: 0.7, userData:{keepPhaseMaterial:true} }),
    // The actual outward-facing louvers used to have an untracked local material.
    shutterSlat: new THREE.MeshStandardMaterial({color:0xeccfd6,roughness:.76,userData:{keepPhaseMaterial:true}}),
    wood: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.woodLight, roughness: 0.85 }),
    walnut: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.woodWalnut, roughness: 0.8 }),
    stone: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.stoneWarm, roughness: 0.9 }),
    // Preserve the stone role through both desktop and phone batching.
    // The night finish is applied to actual surfaces, not spatial masks.
    exteriorStoneBase: new THREE.MeshStandardMaterial({name:"villa_exterior_stone_base",color:VILLA_COLORS.windowWhite,roughness:.82,emissive:VILLA_COLORS.windowWhite,emissiveIntensity:.04,userData:{keepPhaseMaterial:true}}),
    exteriorStoneTread: new THREE.MeshStandardMaterial({name:"villa_exterior_stone_tread",color:VILLA_COLORS.windowWhite,roughness:.82,emissive:VILLA_COLORS.windowWhite,emissiveIntensity:.08,userData:{keepPhaseMaterial:true,noShadow:true}}),
    stoneCap: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.stoneCap, roughness: 0.85 }),
    stoneDark: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.stoneDark, roughness: 0.9 }),
    paveWarm: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.paveWarm, roughness: 0.95 }),
    paveEdge: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.paveEdge, roughness: 0.95 }),
    water: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.fountainWater, roughness: 0.15, metalness: 0.1 }),
    fence: new THREE.MeshStandardMaterial({ color: VILLA_COLORS.fenceWhite, roughness: 0.8 }),
    entryStrip: new THREE.MeshStandardMaterial({
      color: 0xfffdf8, emissive: 0xffe8c6, emissiveIntensity: .3, roughness: .55,
    }),
    lampWarm: new THREE.MeshStandardMaterial({
      color: 0xffe9b0, emissive: 0xffc46b, emissiveIntensity: 0.55, roughness: 0.4,
    }),
    // Separate only the two attic ornament insets from the common bulb batch.
    sleepDecor: new THREE.MeshStandardMaterial({color:0xffe9b0,emissive:0xffc46b,emissiveIntensity:.55,roughness:.4}),
    entryLamp: new THREE.MeshStandardMaterial({
      color: 0xfff5e6, emissive: 0xfff5e6, emissiveIntensity: 0.55, roughness: 0.4,
    }),
    // 顶冠灯：与 lampWarm 同底色，夜里单独调暗（壁灯仍要 1.9）。
    lampElevatorCrown: new THREE.MeshStandardMaterial({
      color: 0xffe9b0, emissive: 0xffc46b, emissiveIntensity: 0.55, roughness: 0.4,
    }),
    // Separate outdoor decorative finishes from the indoor lamp reference.
    terraceLampSoft: new THREE.MeshStandardMaterial({
      color:0xffe9b0,emissive:0xffc46b,emissiveIntensity:.55,roughness:.4,
      userData:{keepPhaseMaterial:true},
    }),
    gardenArbourTrim: new THREE.MeshStandardMaterial({
      name:"garden_arbour_matte",color:VILLA_COLORS.windowWhite,roughness:.82,
      emissive:VILLA_COLORS.windowWhite,emissiveIntensity:.08,userData:{keepPhaseMaterial:true},
    }),
    // Fountain ground lights: soft at night, never a bright ring.
    lampGroundSoft: new THREE.MeshStandardMaterial({
      color: 0xf5e3bc, emissive: 0xffc98a, emissiveIntensity: 0.18, roughness: 0.5,
    }),
    // Whole fountain (basin, tiers, stem) dims into the night instead of
    // sharing the bright window-trim glow (Jade 2026-12-16).
    fountainStone: new THREE.MeshStandardMaterial({
      color: 0xf3ead9, emissive: 0xfff3e0, emissiveIntensity: 0.05, roughness: 0.85,
    }),
    textures,
  };
}

/** 昼夜：玻璃保持高通透不发白发黄，改由室内暖光与内衬/地板微暖照亮室内橱窗感。 */
export function applyPhaseToMaterials(m: Materials, phase: Phase) {
  const isBright = phase === "day" || phase === "morning";
  const k = phase === "day" ? 0.18 : phase === "morning" ? 0.28 : phase === "dusk" ? 0.95 : 1.55;
  // v17：玻璃本身压至极低自发光（不发白发灰糊住视线），室内由香草奶白内墙＋暖黄点光源形成微缩甜品橱窗感
  const tintGlass=(mat:GlassMaterial,color:number,baseGain:number)=>{
    if(mat instanceof THREE.MeshStandardMaterial){
      mat.emissive.setHex(color);
      mat.emissiveIntensity=baseGain;
    }else{
      mat.color.setHex(phase==="day"?0xc2d3d8:phase==="morning"?0xdce2e8:phase==="dusk"?0xded4dc:0xc5d4e4);
    }
  };
  tintGlass(m.glass,0xffd8a8,isBright?0:phase==="dusk"?.035:.050);
  for(const glass of [m.glassInner,m.glassDark])tintGlass(glass,0xffd8a8,isBright?0:phase==="dusk"?.012:.016);
  tintGlass(m.glassElevator,0xffe6cf,Math.min(k*.012,.018));
  // Keep exterior self-emission subtle so daylight stays crisp and night stays atmospheric (not washed out).
  // Night facade has its own soft rose-ivory reflected-light floor. Keep
  // daylight authored paint and avoid raising global exposure or room wash.
  m.wall.emissive.setHex(phase === "night" ? 0xf9e4df : VILLA_COLORS.wallCream);
  m.wall.emissiveIntensity = phase === "night" ? .155 : phase === "dusk" ? .13 : .08;
  m.wallInner.emissive.setHex(phase === "morning" ? 0xffefe4 : 0xffebd8);
  // 内墙夜间自发光随室内回收约 33%（0.036→0.024）。
  m.wallInner.emissiveIntensity = phase === "day" ? .004 : phase === "morning" ? .010 : phase === "dusk" ? .014 : .020;
  // 全屋白柱/拱门/窗框夜间统一暖奶白 #FFF5EB 托底 0.12（主人
  // 2026-12-14 定 0.10~0.15）：二楼玻璃房立柱、正门门廊柱与一楼
  // 花房对齐，不再一截白一截灰；其余时段仍随墙面。侧门材质不动。
  for(const trim of [m.trim,m.windowTrim,m.exteriorStoneTread]){
    trim.emissive.setHex(phase === "night" ? 0xfff5eb : VILLA_COLORS.windowWhite);
    trim.emissiveIntensity = phase === "night" ? .175 : phase === "dusk" ? .125 : .08;
  }
  // Match the base and tread albedo in daylight. A modest reflected
  // fill keeps vertical stone from reading as a different brown material.
  // The dedicated night stone shader still controls the bedtime finish.
  m.exteriorStoneBase.emissive.setHex(VILLA_COLORS.windowWhite);
  m.exteriorStoneBase.emissiveIntensity=phase==="night"?0:phase==="dusk"?.025:.04;
  // Sheer indoor window curtains pick up the room glow at dusk/night instead of dropping into dark blue-grey shadow.
  // 夜间改随奶白主光（主人 2026-12-14 定）：纱帘自发光从暖橘改奶白/粉白，
  // 不再给房间罩一层黄。
  m.curtainCream.emissive.setHex(phase === "night" ? 0xfff3ea : 0xffe6c6);
  m.curtainPink.emissive.setHex(phase === "night" ? 0xffedf2 : 0xffe0d0);
  m.curtainCream.emissiveIntensity=m.curtainPink.emissiveIntensity=phase === "night" ? .070 : phase === "dusk" ? .040 : 0;
  // 夜间瓦片仅保留微弱底色，不自照亮整片屋顶。
  m.roof.emissive.setHex(phase === "night" ? 0xe9adc2 : VILLA_COLORS.tileRoof);
  m.roof.emissiveIntensity = phase === "day" ? .028 : phase === "morning" ? .038 : phase === "dusk" ? .055 : .095;
  // The fence is already non-emissive; do not introduce a new night glow.
  m.brassMatte.emissiveIntensity = phase === "night" ? 0.05 : 0.08;
  // 室内地板与屋顶内衬保持克制自发光，由 roomBounce 提供柔和真实的室内光层次；
  // 夜间地板自发光从琥珀 0xffcf88 换成浅奶 0xffe4c8，不再把暖黄铺满地板。
  m.floor.emissive.setHex(phase === "night" ? 0xffe4c8 : phase === "morning" ? 0xffdfb8 : 0xffcf88);
  m.floor.emissiveIntensity = phase === "day" ? 0 : phase === "morning" ? 0.006 : phase === "dusk" ? .016 : .014;
  m.roofInner.emissive.setHex(0xfff6ec);
  m.roofInner.emissiveIntensity = phase === "night" ? .12 : phase === "dusk" ? .085 : .12;
  m.ceilingTrim.emissive.copy(m.roofInner.emissive);
  m.ceilingTrim.emissiveIntensity=m.roofInner.emissiveIntensity;
  m.halo.visible = !isBright;
  m.halo.opacity = isBright ? 0 : phase === "dusk" ? 0.26 : 0.40;
  m.entryHalo.visible = !isBright;
  m.entryHalo.opacity = m.halo.opacity * 0.55;
  m.gold.emissive.setHex(0xf4edf5);
  m.gold.emissiveIntensity = phase === "night" ? .018 : .08;
  // Matte painted doors pick up a little reflected porch light. Their
  // original daylight colours stay unchanged; no new lamp or global fill.
  m.entryDoorPanel.emissiveIntensity=isBright?0:phase==="dusk"?.11:.23;
  m.entryDoorField.emissiveIntensity=isBright?0:phase==="dusk"?.09:.18;
  m.sideDoorPink.emissiveIntensity=isBright?.05:phase==="dusk"?.12:.23;
  m.sideDoorCream.emissiveIntensity=isBright?.05:phase==="dusk"?.10:.17;
  m.sideDoorGold.emissiveIntensity=isBright?.05:phase==="dusk"?.09:.15;
  // Shutters are painted wood, not lamps. Keep the slats only slightly
  // brighter than the body, and leave the separate flower material alone.
  m.shutterPink.emissive.setHex(0xf0b2c4);
  m.shutterPink.emissiveIntensity=isBright ? .02 : phase === "dusk" ? .09 : .20;
  m.shutterBody.emissive.setHex(0xe8c3cb);
  m.shutterBody.emissiveIntensity=isBright ? .02 : phase === "dusk" ? .045 : .065;
  m.shutterSlat.emissive.setHex(0xeccfd6);
  m.shutterSlat.emissiveIntensity=isBright ? 0 : phase === "dusk" ? .045 : .075;
  // Night-only foliage tint, preserving the authored daylight material colors.
  m.lawn.color.setHex(ISLAND_GRASS).multiply(new THREE.Color(...GRASS_PHASE_GAIN[phase]));
  m.leaf.color.setHex(phase === "night" ? 0x38543f : (m.sunlitLook ? SUNNY.shade : 0x76a26c));
  m.mintLeaf.color.setHex(phase === "night" ? 0x638b71 : VILLA_COLORS.mintLeaf);
  // 绿植与盆栽在夜晚叠加柔和月光底色，避免发黑
  m.leaf.emissive.setHex(0x375646);
  m.leaf.emissiveIntensity = phase === "night" ? 0.015 : phase === "dusk" ? 0.04 : 0;
  m.mintLeaf.emissive.setHex(0x709b82);
  m.mintLeaf.emissiveIntensity = phase === "night" ? 0.16 : phase === "dusk" ? 0.06 : 0;
  // 电梯骨架与轿厢结合 roomBounce 暖光，保持温润奶白不过曝
  m.elevatorTrim.emissive.setHex(0xfff0d8);
  m.elevatorTrim.emissiveIntensity = isBright ? 0 : phase === "dusk" ? .045 : .085;
  m.entryStrip.emissiveIntensity = isBright ? 0 : phase === "dusk" ? .21 : .52;
  m.lampWarm.emissive.setHex(phase === "night" ? NIGHT_SILK : 0xffc062);
  m.lampWarm.emissiveIntensity = PHASE_LOOK[phase].lampEmissive;
  m.sleepDecor.emissive.copy(m.lampWarm.emissive);
  m.sleepDecor.emissiveIntensity=m.lampWarm.emissiveIntensity;
  m.entryLamp.emissiveIntensity = PHASE_LOOK[phase].lampEmissive * 0.55;
  // 电梯顶冠灯单独调暗：夜里 1.9 是全屋最亮点，降到 0.7；壁灯仍用 lampWarm
  m.lampElevatorCrown.emissive.setHex(phase === "night" ? NIGHT_SILK : 0xffb45e);
  m.lampElevatorCrown.emissiveIntensity = phase === "day" ? 0.10 : phase === "morning" ? 0.16 : phase === "dusk" ? 0.45 : 0.72;
  m.lampGroundSoft.emissiveIntensity = phase === "day" ? 0.04 : phase === "morning" ? 0.06 : phase === "dusk" ? 0.12 : 0.13;
  m.terraceLampSoft.emissive.copy(m.lampWarm.emissive);
  m.terraceLampSoft.emissiveIntensity=m.lampWarm.emissiveIntensity*(phase==="night"?.38:phase==="dusk"?.65:1);
  m.gardenArbourTrim.emissive.copy(m.trim.emissive);
  m.gardenArbourTrim.emissiveIntensity=m.trim.emissiveIntensity*(phase==="night"?.32:phase==="dusk"?.65:1);
  m.fountainStone.color.setHex(phase === "night" ? 0x9aa3ad : phase === "dusk" ? 0xd8cfc0 : 0xf3ead9);
  m.fountainStone.emissiveIntensity = phase === "night" ? 0.015 : phase === "dusk" ? 0.03 : 0.05;
  m.water.color.setHex(phase === "night" ? 0x3d6b74 : phase === "dusk" ? 0x6fa8ad : VILLA_COLORS.fountainWater);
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
  topProfile?: readonly (readonly [number,number])[],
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
  if(topProfile){
    for(const [x,y] of [...topProfile].reverse())shape.lineTo(x,y);
  }else{
    shape.lineTo(len,height);
    shape.lineTo(0,height);
  }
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
    mat.brassMatte,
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
    const tie = new THREE.Mesh(new THREE.SphereGeometry(0.032, 7, 5), mat.brassMatte);
    tie.scale.set(1.25, 0.85, 0.9);
    tie.position.set(s * (w / 2 + 0.005), yWaist, -0.112);
    tie.castShadow = false;
    local.add(tie);
  }
  parent.add(local);
}

/** v15 方案 A：简模灯笼罩＋墙面暖光晕。(x,y,z) 为墙面上的灯位点，外法线 facing；
 *  金灯座中心在墙外 0.02（贴墙面）、灯笼罩中心在墙外 0.075（后沿距墙面 0.005）、
 *  光晕面在墙外 0.012——三者皆不与墙面共面。 */
export function dressLantern(
  parent: THREE.Group, mat: Materials,
  x: number, y: number, z: number, facing: "n" | "s" | "e" | "w", size = 1,
) {
  const alongX = facing === "n" || facing === "s";
  const sign = facing === "s" || facing === "e" ? 1 : -1;
  const ox = alongX ? 0 : sign;
  const oz = alongX ? sign : 0;
  // 法式香槟金复古马车壁灯：精致背板＋悬挑支臂＋六角锥形磨砂灯罩＋塔尖帽盖＋底饰珠
  const mount = box(
    alongX ? 0.048 : 0.032, 0.21, alongX ? 0.032 : 0.048,
    mat.brassMatte, x + ox * 0.018, y, z + oz * 0.018, false,
  );
  const arm = box(
    alongX ? 0.022 : 0.068, 0.022, alongX ? 0.068 : 0.022,
    mat.brassMatte, x + ox * 0.052, y + 0.075, z + oz * 0.052, false,
  );
  const lx = x + ox * 0.088, lz = z + oz * 0.088;
  const shade = cyl(0.068, 0.048, 0.155, mat.lampWarm, lx, y - 0.012, lz, 6);
  shade.castShadow = false;
  const cap = cyl(0.026, 0.082, 0.048, mat.brassMatte, lx, y + 0.088, lz, 6);
  cap.castShadow = false;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), mat.brassMatte);
  finial.position.set(lx, y + 0.122, lz);
  const baseCap = cyl(0.052, 0.024, 0.028, mat.brassMatte, lx, y - 0.102, lz, 6);
  baseCap.castShadow = false;
  for (const part of [mount, arm, shade, cap, finial, baseCap]) {
    part.position.sub(new THREE.Vector3(x,y,z)).multiplyScalar(size).add(new THREE.Vector3(x,y,z));
    part.scale.multiplyScalar(size);
    parent.add(part);
  }
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.72 * Math.sqrt(size), 0.72 * Math.sqrt(size)), mat.halo);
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
    w + (opts.raisedCasing ? 0.16 : 0.13), -h / 2 + 0.02, h / 2 + (opts.raisedCasing ? 0.07 : 0.045),
    w - 0.030, -h / 2 + 0.039, h / 2 - 0.015,
    opts.raisedCasing ? 0.054 : 0.044, mat.windowTrim, spans,
  );
  placeOnWall(casing, cx, cy, cz, facing, 0.075);
  parent.add(casing);
  // Flared keystone with an inset rose lozenge, carried by the cutaway wall.
  if(facing!=="n"){
    const outline=new THREE.Shape();
    outline.moveTo(-.043,0);outline.lineTo(.043,0);
    outline.lineTo(.069,.087);outline.lineTo(-.069,.087);outline.closePath();
    const key=new THREE.Mesh(new THREE.ExtrudeGeometry(outline,{depth:.040,bevelEnabled:false}),mat.windowTrim);
    placeOnWall(key,cx,cy+h/2,cz,facing,opts.raisedCasing?.119:.098);
    const gem=box(.043,.043,.013,mat.pinkDoor,0,0,0,false);
    placeOnWall(gem,cx,cy+h/2+.044,cz,facing,opts.raisedCasing?.162:.141);
    gem.rotateZ(Math.PI/4);
    parent.add(key,gem);
  }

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

  // Keep all of the metalwork inside the fanlight. No additional glass layers.
  if(facing!=="n"&&w>=.64){
    const spring=cy+(h-w)/2;
    const r=w/2-.025;
    const light=new THREE.Group();light.name="manor_fanlight";
    parent.add(light);
    const angles=style==="plain"?[-60,-30,0,30,60]:[-60,-30,30,60];
    for(const deg of angles){
      const rad=THREE.MathUtils.degToRad(deg);
      const ray=box(.013,r-.056,.014,mat.windowTrim,0,0,0,false);
      placeOnWall(ray,cx,spring,cz,facing,.013);
      ray.rotateZ(rad);ray.translateY((r+.056)/2);light.add(ray);
    }
    const boss=new THREE.Mesh(new THREE.CircleGeometry(.069,12,0,Math.PI),mat.windowTrim);
    placeOnWall(boss,cx,spring,cz,facing,.022);light.add(boss);
    const pearl=new THREE.Mesh(new THREE.SphereGeometry(.027,8,4),mat.windowTrim);
    placeOnWall(pearl,cx,spring+.026,cz,facing,.024);light.add(pearl);
    if(style==="plain"){
      const bar=box(w-.058,.018,.019,mat.windowTrim,0,0,0,false);
      placeOnWall(bar,cx,spring,cz,facing,.008);light.add(bar);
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
  dressingGrid = false,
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
    // Broad shallow limestone surround, with the same curved head as the original aperture.
    const outer = new THREE.Shape(), opening = new THREE.Path();
    trace(outer,w+.16,-h/2-.035,h/2+.065);
    trace(opening,w+.028,-h/2-.013,h/2+.013);
    outer.holes.push(opening);
    const casing = new THREE.Mesh(new THREE.ExtrudeGeometry(outer,{depth:.045,bevelEnabled:false,curveSegments:8}),m.windowTrim);
    placeOnWall(casing,cx,cy,cz,facing,.075);
    casing.receiveShadow=true;parent.add(casing);
    addWindowSill(parent,m,cx,cy,cz,w,h,facing);
  }
  const paneShape = new THREE.Shape();
  trace(paneShape, w - 0.070, -h/2 + 0.035, h/2 - 0.035);
  const pane = new THREE.Mesh(new THREE.ShapeGeometry(paneShape, 16), m.glass);
  placeOnWall(pane, cx, cy, cz, facing, -0.012);
  pane.renderOrder = 10;
  pane.userData.glassLayer = "outer";
  parent.add(pane);
  if(dressingGrid){
    const grid=new THREE.Group();grid.name="dressing_garden_window_grid";parent.add(grid);
    const thick=.016,bottom=-h/2+.04,spring=h/2-rise;
    const bar=(width:number,height:number,x:number,y:number)=>{
      const o=box(width,height,.015,m.windowTrim,0,0,0,false);
      placeOnWall(o,cx,cy,cz,facing,-.035);
      o.translateX(x);o.position.y+=y;grid.add(o);
    };
    const rows=[bottom+(spring-bottom)*.53,spring];
    for(const y of rows)bar(w-.076,thick,0,y);
    for(const u of [-.25,0,.25]){
      const x=w*u,peak=spring+rise*Math.sqrt(1-(2*u)**2)-.041;
      const intervals=[bottom,rows[0]!-thick/2,rows[0]!+thick/2,spring-thick/2,spring+thick/2,peak];
      for(let j=0;j<intervals.length;j+=2){
        const from=intervals[j]!,to=intervals[j+1]!;
        if(to-from>.02)bar(thick,to-from,x,(to+from)/2);
      }
    }
    addTieBackCurtains(grid,m,cx,cy,cz,w,h,facing,"pink");
  }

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

  const casing = circleRingMesh(r + 0.11, r - 0.025, 0.05, mat.windowTrim);
  placeOnWall(casing, cx, cy, cz, facing, 0.075);
  parent.add(casing);
  // A narrow champagne reveal reads as an antique oculus without obscuring the glass.
  const reveal=circleRingMesh(r+.046,r+.033,.012,mat.windowTrim);
  placeOnWall(reveal,cx,cy,cz,facing,.125);parent.add(reveal);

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
    dressLantern(parent, mat, lx, cy - h / 2 - 0.28, cz + sign * 0.075, facing, 0.72);
  }
}
