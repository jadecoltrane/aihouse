import { EXTERIOR_WHITE, exteriorWhiteFill, exteriorWhitePaintTag } from "./exteriorWhite";
import { canvasTexture } from "./canvasTexture";
import { createWallCovering, type WallCovering } from "./wallCovering";
import * as THREE from "three";
import { VILLA_COLORS, FOUNTAIN_WATER_PHASE } from "./villaConfig";
import { ISLAND_GRASS, GRASS_PHASE_GAIN } from "./islandGrass";
import { NIGHT_SILK, PHASE_LOOK, type DayPhase } from "../houseConfig";
export { wallpaperTexture } from "./wallCovering";

export type Phase = DayPhase;

/* ---------- 程序化贴图（沿用旧 dollhouse 写法，改色为 v11 瓦/墙） ---------- */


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

export function createMaterials(maxAniso = 8, sunlitLook = false, lowCostGlass = false, wallCovering:WallCovering = "villa"): Materials {
  const terraceTile = terraceTileTexture();
  const haloTex = haloTexture();
  const entryHaloTex = haloTexture("255,242,228");
  const interior = createWallCovering(wallCovering);
  const textures:THREE.Texture[] = [wallTexture(2,2,sunlitLook), roofTexture(), floorTexture(), terraceTile, haloTex, entryHaloTex];
  if(interior.map) textures.push(interior.map);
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
      ...interior, roughness: 0.86,
      userData: { interiorWallFinish:true, keepPhaseMaterial:interior.map===null },
      emissive: 0xffe4be, emissiveIntensity: 0.04,
      ...baseSurfaceOffset,
    }),
    trim: new THREE.MeshStandardMaterial({
      color: EXTERIOR_WHITE.baseColor, roughness: 0.82,
      emissive: EXTERIOR_WHITE.baseColor, emissiveIntensity: EXTERIOR_WHITE.fill.day, userData: exteriorWhitePaintTag,
    }),
    windowTrim: new THREE.MeshStandardMaterial({
      color: EXTERIOR_WHITE.baseColor, roughness: 0.82,
      emissive: EXTERIOR_WHITE.baseColor, emissiveIntensity: EXTERIOR_WHITE.fill.day, userData: exteriorWhitePaintTag,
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
  // A translucent honey tint lets furniture remain visible behind the
  // outer pane. Keep the inner layer lighter where two panes overlap.
  // The bedtime track in index.ts still cools and clears both layers.
  const tintGlass=(mat:GlassMaterial,color:number,baseGain:number,opacity:number)=>{
    mat.opacity=opacity;
    if(mat instanceof THREE.MeshStandardMaterial){
      mat.emissive.setHex(color);
      mat.emissiveIntensity=baseGain;
    }else{
      mat.color.setHex(isBright?(phase==="day"?0xc2d3d8:0xdce2e8):color);
    }
  };
  tintGlass(m.glass,phase==="night"?0xffce8e:0xf2d7c4,isBright?0:phase==="dusk"?.22:.46,
    isBright?.10:phase==="dusk"?.25:.33);
  for(const glass of [m.glassInner,m.glassDark])
    tintGlass(glass,phase==="night"?0xffdcae:0xf2dcc8,isBright?0:phase==="dusk"?.12:.24,
      isBright?.10:phase==="dusk"?.18:.21);
  tintGlass(m.glassElevator,0xffe6cf,isBright?0:phase==="dusk"?.05:.10,
    isBright?.09:phase==="dusk"?.12:.16);
  // Keep exterior self-emission subtle so daylight stays crisp and night stays atmospheric (not washed out).
  // Night facade has its own soft rose-ivory reflected-light floor. Keep
  // daylight authored paint and avoid raising global exposure or room wash.
  // Night facade/roof emissive floors pulled back (2026-12-21 scheme):
  // they were flattening both roof slopes and every wall to one tone;
  // moonlight direction + warm windows carry the night read now.
  m.wall.emissive.setHex(phase === "night" ? 0xf9e4df : VILLA_COLORS.wallCream);
  m.wall.emissiveIntensity = phase === "night" ? .075 : phase === "dusk" ? .13 : phase === "day" ? .045 : .08;
  m.wallInner.emissive.setHex(phase === "morning" ? 0xffefe4 : 0xffebd8);
  // Let the nearby lamp supply most of the warmth on interior walls.
  m.wallInner.emissiveIntensity = phase === "day" ? .004 : phase === "morning" ? .010 : phase === "dusk" ? .014 : .024;
  // Shared paint family; the separate stone shader still owns stairs.
  const whiteFill=exteriorWhiteFill(phase);
  for(const trim of [m.trim,m.windowTrim,m.exteriorStoneTread]){
    trim.emissive.setHex(whiteFill.color);
    trim.emissiveIntensity=whiteFill.intensity;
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
  m.curtainCream.emissiveIntensity=m.curtainPink.emissiveIntensity=phase === "night" ? .100 : phase === "dusk" ? .040 : 0;
  // 夜间瓦片仅保留微弱底色，不自照亮整片屋顶。
  m.roof.emissive.setHex(phase === "night" ? 0xe9adc2 : VILLA_COLORS.tileRoof);
  m.roof.emissiveIntensity = phase === "day" ? .028 : phase === "morning" ? .038 : phase === "dusk" ? .055 : .040;
  // The fence is already non-emissive; do not introduce a new night glow.
  m.brassMatte.emissiveIntensity = phase === "night" ? 0.05 : 0.08;
  // 室内地板与屋顶内衬保持克制自发光，由 roomBounce 提供柔和真实的室内光层次；
  // 夜间地板自发光从琥珀 0xffcf88 换成浅奶 0xffe4c8，不再把暖黄铺满地板。
  m.floor.emissive.setHex(phase === "night" ? 0xffe4c8 : phase === "morning" ? 0xffdfb8 : 0xffcf88);
  m.floor.emissiveIntensity = phase === "day" ? 0 : phase === "morning" ? 0.006 : phase === "dusk" ? .016 : .030;
  m.roofInner.emissive.setHex(0xfff6ec);
  m.roofInner.emissiveIntensity = phase === "night" ? .12 : phase === "dusk" ? .085 : .12;
  m.ceilingTrim.emissive.copy(m.roofInner.emissive);
  m.ceilingTrim.emissiveIntensity=m.roofInner.emissiveIntensity;
  m.halo.visible = !isBright;
  // 选择性辉光（夜景规范 §6）：只给真发光灯具的光晕贴花加辉，
  // 不上全屏 Bloom 后处理（保手机/桌面统一预算、画面不泛光）。
  m.halo.opacity = isBright ? 0 : phase === "dusk" ? 0.26 : 0.72;
  m.entryHalo.visible = !isBright;
  m.entryHalo.opacity = m.halo.opacity * 0.70;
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
  m.leaf.color.setHex(phase === "night" ? 0x2c5a48 : (m.sunlitLook ? SUNNY.shade : 0x76a26c));
  m.mintLeaf.color.setHex(phase === "night" ? 0x67a184 : VILLA_COLORS.mintLeaf);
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
  m.lampGroundSoft.emissiveIntensity = phase === "day" ? 0.04 : phase === "morning" ? 0.06 : phase === "dusk" ? 0.12 : 0.085;
  m.terraceLampSoft.emissive.copy(m.lampWarm.emissive);
  m.terraceLampSoft.emissiveIntensity=m.lampWarm.emissiveIntensity*(phase==="night"?.38:phase==="dusk"?.65:1);
  m.gardenArbourTrim.emissive.copy(m.trim.emissive);
  m.gardenArbourTrim.emissiveIntensity=m.trim.emissiveIntensity*(phase==="night"?.32:phase==="dusk"?.65:1);
  m.fountainStone.color.setHex(phase === "night" ? 0xc7c5bf : phase === "dusk" ? 0xd8cfc0 : 0xf3ead9);
  m.fountainStone.emissiveIntensity = phase === "night" ? 0.015 : phase === "dusk" ? 0.03 : 0.05;
  // 喷泉与泳池共用 FOUNTAIN_WATER_PHASE 一份水色（泳池见 poolCaustics）。
  m.water.color.setHex(FOUNTAIN_WATER_PHASE[phase]);
}

// Geometry builders keep this public entry point for existing scene callers.
export {
  addTieBackCurtains, archRingMesh, archShape, box, cyl, dressDoorArchInOpening,
  dressLantern, dressPictureWindow, dressRoundWindow, dressWindow, placeOnWall,
  splitFaceByLocalNormal, wallWithHoles,
} from "./architecturalMeshes";
