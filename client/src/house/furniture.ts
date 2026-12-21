import { ceilingPanels, studioCeilingPanels } from "./ceiling";
import { buildIvoryKitchen } from "./kitchenIvory";
import { KITCHEN_LAYOUT } from "./kitchenLayout";
import { ATTIC_BEDROOM } from "./atticBedroomLayout";
import { buildFrenchWardrobe } from "./frenchWardrobe";
import { addAtticBath } from "./atticBath";
import { buildAtticWindowNook } from "./atticWindowNook";
import { addSunroomCanopy } from "./sunroomCanopy";
import { addSunroomTea } from "./sunroomTea";
import { addRoomPendant, addStudioLamp } from "./roomPendants";
import { DINING_SEAT_HEIGHT, DINING_SHIFT, FIRST_FLOOR_PLAN } from "./firstFloorLayout";
import { buildLivingHearth } from "./livingHearth";
import { markSpatialOrigin, type SpatialSlots } from "./spatialSlots";
import { buildSalonAccents } from "./salonAccents";
import { buildDressingSalon } from "./dressingSalon";
import { addAtticRug, addAtticStars, atticPalette, atticQuilt } from "./atticDecor";
import { buildBabyGrand } from "./babyGrand";
import { addLandingLetters, cozyBedsideLamp, quietBookcase } from "./interiorAccents";
import { makeTeaSteam } from "./indoorLife";
import { terraceChair, terraceBistro, terraceAccents, terraceTeaSetting } from "./nearHouse";
import { buildMalibuTerraceParty } from "./malibuTerraceParty";
import { createTabletopFinishes } from "./tabletopFinishes";
import { createRugAtlas, rugUV, type RugPattern } from "./interiorTextiles";
import { plant, type PlantForm } from "./botanical";
import { sunroomPlanters } from "./sunroomPlanters";
import { createCollection, collectionBed, collectionLounge, collectionTable, collectionCabinet } from "./collectionPieces";
import { addSharedStudioBoard } from "./sharedStudioBoard";
import { F2_WARDROBE } from "./secondFloorWardrobe";
import { F2_SUITE, loungePlacement } from "./secondFloorSuite";
import { buildWalkInCloset, F2_CLOSET } from "./walkInCloset";
import { buildStudioStudy, STUDIO_STUDY, buildStudioArchBookcase } from "./studioDesign";
import { buildSalonDining } from "./salonDining";
import * as THREE from "three";
import { FLOOR_Y, LAYOUT, westLowRoofY } from "./villaConfig";
import { DINING_LOW_CHAIR_PROTOTYPE, LIVING_SALON, FURNITURE_COLORS as C, SEAT_HEIGHTS, STOVE_X, seatsOf, seatRotation } from "./furnitureConfig";
import { archRingMesh, cyl, type Materials } from "./materials";
import { createFurniturePrimitives } from "./furniturePrimitives";
import type { GroupMap } from "./shell";
import {
DINING_DESIGN_IDS, DINING_DESIGN_PALETTE as D, makeVintageDiningChair,
easedSlab, makeVintageDiningTop, makeVintageDiningLeg, makeVintageSaucer, type DiningFinish
} from "./diningDesign";

/* ---------- 程序化家具贴图（温暖木纹 / 编织地毯 / 法式厨房花砖垫 / 碎花被面） ---------- */

function makeCanvasTex(
  size: number,
  draw: (g: CanvasRenderingContext2D, s: number) => void,
  rx = 1, ry = 1,
): THREE.CanvasTexture {
  // 离线几何检查没有浏览器画布。
  if (typeof document === "undefined") return new THREE.CanvasTexture();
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

function createWoodGrainTex(): THREE.CanvasTexture {
  return makeCanvasTex(256, (g, s) => {
    g.fillStyle = "#d9ad76";
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 24; i++) {
      const y = (i / 24) * s;
      g.strokeStyle = i % 2 === 0 ? "rgba(155,102,52,0.16)" : "rgba(255,244,220,0.14)";
      g.lineWidth = 3 + (i % 3);
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(s * 0.33, y + (i % 2 ? 4 : -4), s * 0.66, y - (i % 2 ? 3 : -3), s, y);
      g.stroke();
    }
  });
}

function createWovenRugTex(): THREE.CanvasTexture {
  return makeCanvasTex(256, (g, s) => {
    g.fillStyle = "#f4ead9";
    g.fillRect(0, 0, s, s);
    // 编织肌理
    g.fillStyle = "rgba(210,185,155,0.22)";
    for (let y = 0; y < s; y += 8) g.fillRect(0, y, s, 2);
    for (let x = 0; x < s; x += 12) g.fillRect(x, 0, 2, s);
    // 法式双线柔粉滚边
    g.strokeStyle = "#dfa3b2";
    g.lineWidth = 14;
    g.strokeRect(18, 18, s - 36, s - 36);
    g.strokeStyle = "#cbb598";
    g.lineWidth = 4;
    g.strokeRect(34, 34, s - 68, s - 68);
  });
}

function createKitchenTileMatTex(): THREE.CanvasTexture {
  return makeCanvasTex(256, (g, s) => {
    g.fillStyle = "#efe2cf";
    g.fillRect(0, 0, s, s);
    const n = 4, step = s / n;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const cx = (c + 0.5) * step, cy = (r + 0.5) * step;
        g.fillStyle = (r + c) % 2 === 0 ? "rgba(196,158,128,0.32)" : "rgba(222,175,180,0.22)";
        g.beginPath();
        g.moveTo(cx, cy - step * 0.38);
        g.lineTo(cx + step * 0.38, cy);
        g.lineTo(cx, cy + step * 0.38);
        g.lineTo(cx - step * 0.38, cy);
        g.closePath();
        g.fill();
        g.strokeStyle = "rgba(176,144,116,0.35)";
        g.lineWidth = 2;
        g.strokeRect(c * step + 1, r * step + 1, step - 2, step - 2);
      }
    }
  }, 2, 2);
}

function createQuiltTex(): THREE.CanvasTexture {
  return makeCanvasTex(256, (g, s) => {
    g.fillStyle = "#f9efe4";
    g.fillRect(0, 0, s, s);
    // 菱格绗缝线
    g.strokeStyle = "rgba(218,186,168,0.35)";
    g.lineWidth = 2;
    for (let i = -s; i < s * 2; i += 32) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + s, s); g.stroke();
      g.beginPath(); g.moveTo(i + s, 0); g.lineTo(i, s); g.stroke();
    }
    // 淡粉玫瑰小碎花
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const cx = (c + 0.5) * (s / 4);
        const cy = (r + 0.5) * (s / 4);
        g.fillStyle = "rgba(228,158,174,0.52)";
        g.beginPath(); g.arc(cx, cy, 7, 0, Math.PI * 2); g.fill();
        g.fillStyle = "rgba(148,178,132,0.45)";
        g.beginPath(); g.arc(cx - 8, cy + 5, 4, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(cx + 8, cy + 5, 4, 0, Math.PI * 2); g.fill();
      }
    }
  });
}

/* ---------- 家具材质包（全部登记至 extraMaterials / extraTextures 以便 dispose） ---------- */

type FurnMats = {
  primitives: ReturnType<typeof createFurniturePrimitives>;
  oak: THREE.MeshStandardMaterial;
  oakDark: THREE.MeshStandardMaterial;
  creamWood: THREE.MeshStandardMaterial;
  linen: THREE.MeshStandardMaterial;
  oat: THREE.MeshStandardMaterial;
  blush: THREE.MeshStandardMaterial;
  rose: THREE.MeshStandardMaterial;
  sage: THREE.MeshStandardMaterial;
  butter: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  copper: THREE.MeshStandardMaterial;
  ceramic: THREE.MeshStandardMaterial;
  ceramicBlue: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshStandardMaterial;
  olive: THREE.MeshStandardMaterial;
  bread: THREE.MeshStandardMaterial;
  laptop: THREE.MeshStandardMaterial;
  screen: THREE.MeshStandardMaterial;
  rug: THREE.MeshStandardMaterial;
  kitchenMat: THREE.MeshStandardMaterial;
  quilt: THREE.MeshStandardMaterial;
  lampGlow: THREE.MeshStandardMaterial;
  books: THREE.MeshStandardMaterial[];
  collection?: ReturnType<typeof createCollection>;
};

function createFurnMats(m: Materials) {
  const extraMaterials: THREE.Material[] = [];
  const extraTextures: THREE.Texture[] = [];

  const woodTex = createWoodGrainTex();
  const rugTex = createWovenRugTex();
  const kitTex = createKitchenTileMatTex();
  const quiltTex = createQuiltTex();
  extraTextures.push(woodTex, rugTex, kitTex, quiltTex);

  const std = (opts: THREE.MeshStandardMaterialParameters) => {
    const mat = new THREE.MeshStandardMaterial(opts);
    extraMaterials.push(mat);
    return mat;
  };

  const fm: FurnMats = {
    primitives: createFurniturePrimitives(),
    oak: std({ map: woodTex, color: 0xffffff, roughness: 0.72 }),
    oakDark: std({ color: C.walnutSoft, roughness: 0.76 }),
    creamWood: std({ color: C.creamWood, roughness: 0.68, emissive: 0xfff5e4, emissiveIntensity: 0.04 }),
    linen: std({ color: C.linenCream, roughness: 0.9, emissive: 0xfff0d8, emissiveIntensity: 0.05 }),
    oat: std({ color: m.sunlitLook ? 0xf1ddc7 : C.linenOat, roughness: 0.88, emissive: 0xffe8cc, emissiveIntensity: 0.05 }),
    blush: std({ color: C.blushPink, roughness: 0.86, emissive: 0xffd8e0, emissiveIntensity: 0.04 }),
    rose: std({ color: m.sunlitLook ? 0xcea6ab : C.dustyRose, roughness: 0.84 }),
    sage: std({ color: m.sunlitLook ? 0x9acdaf : C.sageFabric, roughness: 0.88 }),
    butter: std({ color: m.sunlitLook ? 0xf8d28d : C.butterYellow, roughness: 0.86 }),
    brass: std({ color: C.brassAntique, roughness: 0.35, metalness: 0.35 }),
    copper: std({ color: C.copperWarm, roughness: 0.32, metalness: 0.4 }),
    ceramic: std({ color: C.ceramicCream, roughness: 0.35 }),
    ceramicBlue: std({ color: m.sunlitLook ? 0xb0e1e8 : C.ceramicBlue, roughness: 0.4 }),
    terracotta: std({ color: C.terracotta, roughness: 0.82 }),
    olive: std({ color: C.oliveLeaf, roughness: 0.88 }),
    bread: std({ color: C.breadCrust, roughness: 0.85 }),
    laptop: std({ color: C.laptopSilver, roughness: 0.32, metalness: 0.35 }),
    screen: std({ color: C.screenGlow, emissive: 0xffdfa8, emissiveIntensity: 0.65, roughness: 0.2 }),
    rug: std({ map: rugTex, color: 0xffffff, roughness: 0.94 }),
    kitchenMat: std({ map: kitTex, color: 0xffffff, roughness: 0.92 }),
    quilt: std({ map: quiltTex, color: 0xffffff, roughness: 0.9 }),
    lampGlow: m.lampWarm,
    books: [C.bookSpine1, C.bookSpine2, C.bookSpine3, C.bookSpine4, C.bookSpine5, C.bookSpine6].map(
      (col) => std({ color: col, roughness: 0.8 }),
    ),
  };

  return { fm, extraMaterials, extraTextures };
}

/** Opt-in dining finish samples; allocations and appearance off the preview are unchanged. */
function makeDiningFinish(materials: THREE.Material[], textures: THREE.Texture[]): DiningFinish {
  const cane = makeCanvasTex(128,(g,size)=>{
    g.fillStyle = "#c0a98c"; g.fillRect(0,0,size,size);
    const step=8;
    for(let y=0;y<size;y+=step) for(let x=0;x<size;x+=step) {
      const over=((x+y)/step)%2===0;
      g.fillStyle=over?"#d9c4a5":"#a18a6d";
      if(over){g.fillRect(x,y+2,step,3);g.fillStyle="#e1ceb0";g.fillRect(x,y+2,step,1)}
      else{g.fillRect(x+2,y,3,step);g.fillStyle="#ccba9e";g.fillRect(x+2,y,1,step)}
    }
  }, 3.4, 3.4);
  const agedOak = makeCanvasTex(256,(g,size)=>{
    g.fillStyle="#b2967a";g.fillRect(0,0,size,size);
    for(let i=0;i<74;i++) {
      const x=(i+.5)*size/74;
      g.strokeStyle=i%3===0?"rgba(84,63,49,.12)":"rgba(239,221,199,.13)";
      g.lineWidth=i%9===0?2:1;
      g.beginPath();g.moveTo(x,0);g.bezierCurveTo(x+Math.sin(i)*4,size*.3,x+Math.cos(i)*3,size*.72,x,size);g.stroke();
    }
    for(const x of [62,149,214]) {
      g.fillStyle="rgba(89,66,47,.09)";g.fillRect(x,0,1,size);
      g.fillStyle="rgba(246,229,205,.08)";g.fillRect(x+1,0,1,size);
    }
  });
  textures.push(cane,agedOak);
  const matte = (color:number, map?:THREE.Texture | null, roughness=.81) => {
    const m=new THREE.MeshStandardMaterial({color,map:map ?? null,roughness});
    materials.push(m);return m;
  };
  return {
    tableWood:matte(D.oakPatina,agedOak,.78), oak:matte(D.smokedOak), oakEdge:matte(D.wornOakEdge),
    rose:matte(D.roseVelvet,null,.93), roseEdge:matte(D.rosePiping,null,.92),
    sage:matte(D.sagePaint), sageEdge:matte(D.sageWear), cane:matte(D.caneBase,cane,.88),
  };
}

/* ---------- 精细法式家具构件助手（全件严守 ≥0.026 防共面） ---------- */

/** 随指定外墙或屋顶自动同步隐藏的子组（如贴墙高书架、3F 星月吊灯）。 */
function wallLinked(parent: THREE.Group, wallName: string): THREE.Group {
  const g = new THREE.Group();
  g.userData.hideWithWall = wallName;
  parent.add(g);
  return g;
}

// Tag solids before batching. A disappearing cabinet takes its contents
// with it while nearby chairs and residents remain on their own floor.
function followsWall(wall:string,...objects:THREE.Object3D[]){
  for(const object of objects)object.traverse(part=>{
    if(part instanceof THREE.Mesh)part.userData.mountSupport=wall;
  });
}

function makeFloorGroup(map: GroupMap, name: string, baseY: number): THREE.Group {
  const g = new THREE.Group();
  g.name = name;
  g.position.y = baseY;
  g.userData = { fullH: 2.55, baseY };
  map[name] = g;
  return g;
}

/* ==================== 通用法式微缩家具构件 ==================== */

/** 编织地毯（矩形或圆形）：只保留可见顶面，避免底面和大量家具脚底重叠。 */
function addRug(
  g: THREE.Group, mat: THREE.Material,
  x: number, z: number, w: number, d: number, round = false, height = 0.03, pattern?: RugPattern,
) {
  const geometry = round
    ? new THREE.CircleGeometry(Math.min(w, d) / 2, 20)
    : new THREE.PlaneGeometry(w, d);
  if(pattern)rugUV(geometry,pattern);
  const rug = new THREE.Mesh(geometry, mat);
  if(pattern)rug.name="interior_rug_"+pattern;
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(x, mat.userData.collectionLowPile ? Math.min(height,.010) : height, z);
  rug.receiveShadow = true;
  g.add(rug);
}

/** 法式椭圆雕花餐椅/书椅（奶油木腿＋燕麦麻软垫＋椭圆镂空靠背）。 */
function addMedallionChair(
  parent: THREE.Group, fm: FurnMats,
  x: number, z: number, rotY: number, cushionMat?: THREE.Material, seatHeight: number = SEAT_HEIGHTS.chair,
) {
  const {box,cyl,torus}=fm.primitives;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const sh = seatHeight;
  const legH = sh - 0.07;
  const padMat = cushionMat ?? fm.oat;
  // 四条微锥形奶油木腿
  for (const [lx, lz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]] as const) {
    const leg = cyl(0.018, 0.014, legH, fm.creamWood, lx, legH / 2, lz, 7);
    leg.castShadow = false;
    g.add(leg);
  }
  // 座框＋圆润软垫
  g.add(box(0.36, 0.04, 0.36, fm.creamWood, 0, sh - 0.05, 0, false));
  const seat = box(0.27, 0.03, 0.27, padMat, 0, sh - 0.015, 0, false);
  seat.name = "usable_seat";
  g.add(seat);
  // 两侧立柱＋法式椭圆背框＋软包背垫
  for (const sx of [-0.14, 0.14]) {
    g.add(cyl(0.015, 0.015, 0.32, fm.creamWood, sx, sh + 0.13, -0.155, 6));
  }
  const ring = new THREE.Mesh(torus(0.14, 0.02, 8, 18), fm.creamWood);
  ring.scale.set(1.0, 1.22, 1.0);
  ring.position.set(0, sh + 0.27, -0.155);
  ring.castShadow = false;
  g.add(ring);
  const backPad = cyl(0.115, 0.115, 0.032, padMat, 0, sh + 0.27, -0.155, 14);
  backPad.rotation.x = Math.PI / 2;
  backPad.scale.set(1.0, 1.0, 1.18);
  backPad.castShadow = false;
  g.add(backPad);
  parent.add(g);
}

/** One lower chair for contact testing. Local +Z is forward, Y=0 is the floor. */
function addPrototypeLowDiningChair(parent: THREE.Group, fm: FurnMats) {
  const {box,cyl,torus}=fm.primitives;
  const config = DINING_LOW_CHAIR_PROTOTYPE;
  const { seatedOrigin, seat, frame } = config;
  const g = new THREE.Group();
  g.name = "dining_low_chair_prototype";
  g.position.set(seatedOrigin.x, 0, seatedOrigin.z);
  g.rotation.y = seatRotation(seatedOrigin);
  const addPart = (name: string, part: THREE.Mesh) => {
    part.name = name;
    part.castShadow = false;
    g.add(part);
  };
  const frameTop = seat.top - seat.thickness;
  const legTop = frameTop - frame.thickness;
  for (const [i, [x, z]] of [[-0.139,-0.116],[0.139,-0.116],[-0.139,0.116],[0.139,0.116]].entries()) {
    addPart(`leg_${i+1}`, cyl(0.017, 0.013, legTop, fm.creamWood, x!, legTop / 2, z!, 7));
  }
  addPart("seat_frame", box(frame.width, frame.thickness, frame.depth, fm.creamWood,
    0, frameTop - frame.thickness/2, 0, false));
  addPart("usable_seat", box(seat.width, seat.thickness, seat.depth, fm.oat,
    0, seat.top - seat.thickness/2, 0, false));
  const backZ = -0.155;
  const ringY = seat.top + 0.24;
  // Posts enter the seat frame from behind, with no broad arms or ledges.
  for (const [i, x] of [-0.118, 0.118].entries()) {
    addPart(`back_post_${i+1}`, cyl(0.012, 0.012, 0.28, fm.creamWood, x, frameTop + 0.13, -0.147, 6));
  }
  const ring = new THREE.Mesh(torus(0.116, 0.016, 8, 18), fm.creamWood);
  ring.scale.y = 1.22;
  ring.position.set(0, ringY, backZ);
  addPart("oval_back_frame", ring);
  const pad = cyl(0.101, 0.101, 0.022, fm.oat, 0, ringY, backZ, 16);
  pad.rotation.x = Math.PI/2;
  pad.scale.set(1, 1, 1.22);
  addPart("oval_back_pad", pad);
  parent.add(g);
}

/** 法式翼背单人扶手沙发（参考 IMG_0316.JPG 2F 角落单椅，坐面高 0.30H 对齐 Sit 落点）。 */
function addWingbackChair(
  parent: THREE.Group, fm: FurnMats,
  x: number, z: number, rotY: number,
  fabricMat: THREE.Material = fm.linen, pillowMat: THREE.Material = fm.blush,
) {
  const {box,cyl}=fm.primitives;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  // 4 条胡桃木矮脚
  for (const dx of [-0.24, 0.24]) {
    for (const dz of [-0.22, 0.22]) {
      const leg = cyl(0.024, 0.018, 0.1, fm.oakDark, dx, 0.05, dz, 7);
      leg.castShadow = false;
      g.add(leg);
    }
  }
  // 底座＋厚坐垫（顶面 y = 0.30）
  g.add(box(0.58, 0.12, 0.54, fabricMat, 0, 0.16, 0, false));
  g.add(box(0.44, 0.08, 0.38, fm.oat, 0, 0.26, 0.03, false));
  // 两侧扶手＋翼背耳翼
  for (const s of [-1, 1]) {
    g.add(box(0.1, 0.18, 0.52, fabricMat, s * 0.27, 0.31, 0, false));
    const roll = cyl(0.05, 0.05, 0.52, fabricMat, s * 0.27, 0.4, 0, 10);
    roll.rotation.x = Math.PI / 2;
    roll.castShadow = false;
    g.add(roll);
    g.add(box(0.07, 0.3, 0.2, fabricMat, s * 0.255, 0.6, -0.15, false));
  }
  // 高靠背
  g.add(box(0.44, 0.51, 0.14, fabricMat, 0, 0.475, -0.23, false));
  const crest = cyl(0.07, 0.07, 0.44, fabricMat, 0, 0.73, -0.23, 10);
  crest.rotation.z = Math.PI / 2;
  crest.castShadow = false;
  g.add(crest);
  // 软抱枕
  const pill = box(0.24, 0.18, 0.08, pillowMat, 0.04, 0.39, -0.1, false);
  pill.rotation.x = -0.22;
  pill.rotation.z = 0.08;
  g.add(pill);
  parent.add(g);
}

/** 针织/藤编圆脚凳（参考 IMG_0316.JPG 2F 单椅前圆蒲团）。 */
function addPouf(parent: THREE.Group, fm: FurnMats, x: number, z: number, mat: THREE.Material = fm.oat) {
  const {cyl,sphere}=fm.primitives;
  const p = cyl(0.17, 0.18, 0.2, mat, x, 0.1, z, 14);
  p.castShadow = false;
  parent.add(p);
  const top = new THREE.Mesh(sphere(0.165, 12, 6), mat);
  top.scale.set(1, 0.32, 1);
  top.position.set(x, 0.2, z);
  top.castShadow = false;
  parent.add(top);
}

/** 满墙／低矮蜂蜜木法式书架（带顶线脚＋多层隔板＋错落彩色微缩书脊，参考 IMG_0316.JPG）。 */
function addBookcase(
  parent: THREE.Group, fm: FurnMats,
  x: number, z: number, w: number, h: number, d: number, rotY: number,
  seed = 1,
) {
  const {box}=fm.primitives;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  // 奶油木背板＋两侧板＋底踢脚＋顶线脚
  g.add(box(w - 0.072, h - 0.11, 0.03, fm.creamWood, 0, h / 2 + 0.005, -d / 2 + 0.015, false));
  for (const s of [-1, 1]) {
    g.add(box(0.036, h - 0.11, d, fm.creamWood, s * (w / 2 - 0.018), h / 2 + 0.005, 0, false));
  }
  g.add(box(w, 0.06, d, fm.creamWood, 0, 0.03, 0, false));
  if(fm.collection) {
    const p=fm.collection;
    g.add(easedSlab(w+.04,d+.03,.045,.025,.004,p.ash,0,h,.015));
    g.add(box(w+.012,.009,d+.015,p.oak,0,h-.049,.009,false));
    for(const side of [-1,1]) {
      g.add(box(.012,h-.105,.013,p.cream,side*(w/2-.018),h/2+.004,d/2-.004,false));
    }
  } else g.add(box(w + 0.04, 0.05, d + 0.03, fm.oak, 0, h - 0.025, 0.015, false));

  // 层板与彩色微缩书本
  const shelfCount = Math.max(2, Math.round((h - 0.14) / 0.34));
  const stepH = (h - 0.12) / shelfCount;
  let rng = seed * 97 + 13;
  const nextR = () => {
    rng = (rng * 1103515245 + 12345) & 0x7fffffff;
    return (rng % 1000) / 1000;
  };
  for (let s = 0; s < shelfCount; s++) {
    const sy = 0.06 + s * stepH;
    if (s > 0) g.add(box(w - 0.075, 0.03, d - 0.03, fm.oak, 0, sy, 0.015, false));
    // 在隔板上排布错落书脊（离左右侧板留 0.02 间隙）
    const innerW = w - 0.11;
    let curX = -innerW / 2;
    while (curX < innerW / 2 - 0.045) {
      if (nextR() < 0.12) {
        // 偶尔留出一点呼吸空隙或放小摆件
        curX += 0.06;
        continue;
      }
      const bw = 0.034 + nextR() * 0.026;
      if (curX + bw > innerW / 2) break;
      const bh = Math.min(stepH - 0.06, 0.16 + nextR() * 0.09);
      const bd = d - 0.08 - nextR() * 0.03;
      const bMat = fm.books[Math.floor(nextR() * fm.books.length)]!;
      g.add(box(bw - 0.004, bh, bd, bMat, curX + bw / 2, sy + (s === 0 ? 0 : 0.015) + bh / 2, 0.01, false));
      curX += bw;
    }
  }
  parent.add(g);
}

/** 法式奶油白雕花栅栏单人床（参考 IMG_0316.JPG 3F 阁楼床，床面高 0.36H 对齐 Sleep 落点）。 */
function addFrenchBed(
  parent: THREE.Group, fm: FurnMats,
  x: number, z: number, rotY: number,
  quiltMat: THREE.Material = fm.linen, throwMat: THREE.Material = fm.blush,
  lowHeadboard = false,
) {
  const {box,cyl,sphere}=fm.primitives;
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  // 床长 L=1.08 沿 local Z（-0.54 床头 → +0.54 床尾），宽 W=0.68 沿 local X
  const W = 0.68, L = 1.08;
  const headH = lowHeadboard ? 0.58 : 0.72;
  const footH = 0.48;
  // 4 根床柱＋顶部圆珠
  for (const dx of [-W / 2 + 0.025, W / 2 - 0.025]) {
    const hp = cyl(0.022, 0.022, headH, fm.creamWood, dx, headH / 2, -L / 2 + 0.025, 8);
    hp.castShadow = false;
    g.add(hp);
    const hb = new THREE.Mesh(sphere(0.03, 7, 5), fm.creamWood);
    hb.position.set(dx, headH + 0.02, -L / 2 + 0.025);
    hb.castShadow = false;
    g.add(hb);
    const fp = cyl(0.02, 0.02, footH, fm.creamWood, dx, footH / 2, L / 2 - 0.025, 8);
    fp.castShadow = false;
    g.add(fp);
    const fb = new THREE.Mesh(sphere(0.026, 7, 5), fm.creamWood);
    fb.position.set(dx, footH + 0.018, L / 2 - 0.025);
    fb.castShadow = false;
    g.add(fb);
  }
  // 床头／床尾横梁与竖栅栏（spindle style）
  g.add(box(W - 0.085, 0.04, 0.036, fm.creamWood, 0, headH - 0.03, -L / 2 + 0.025, false));
  g.add(box(W - 0.085, 0.036, 0.036, fm.creamWood, 0, footH - 0.03, L / 2 - 0.025, false));
  for (let i = -2; i <= 2; i++) {
    const sx = i * 0.11;
    const hs = cyl(0.01, 0.01, headH - 0.22, fm.creamWood, sx, 0.18 + (headH - 0.22) / 2, -L / 2 + 0.025, 6);
    hs.castShadow = false;
    g.add(hs);
    const fs = cyl(0.01, 0.01, footH - 0.22, fm.creamWood, sx, 0.18 + (footH - 0.22) / 2, L / 2 - 0.025, 6);
    fs.castShadow = false;
    g.add(fs);
  }
  // 床架侧板
  g.add(box(W - 0.04, 0.09, L - 0.06, fm.creamWood, 0, 0.18, 0, false));
  // 蓬松床垫（顶面 y = 0.33）
  g.add(box(W - 0.1, 0.105, L - 0.1, fm.linen, 0, 0.2775, 0, false));
  // 铺陈棉被（顶面 y = SEAT_HEIGHTS.bed = 0.36，留出床头枕区）
  g.add(box(W - 0.06, 0.03, L * 0.68, quiltMat, 0, SEAT_HEIGHTS.bed - 0.015, 0.1, false));
  // 床尾折搭淡粉/暖色毯（高度 0.034 离棉被顶 0.034 ≥ 0.025，零共面）
  g.add(box(W - 0.04, 0.034, 0.24, throwMat, 0, SEAT_HEIGHTS.bed + 0.017, 0.3, false));
  // 双层蓬松枕头
  const p1 = box(0.46, 0.09, 0.18, fm.linen, 0, 0.385, -0.35, false);
  p1.rotation.x = 0.18;
  g.add(p1);
  const p2 = box(0.24, 0.08, 0.12, throwMat, 0, 0.405, -0.23, false);
  p2.rotation.x = 0.28;
  g.add(p2);
  parent.add(g);
}

/** 奶油白法式床头小柜（可选配暖黄铜小台灯）。 */
function addNightstand(
  parent: THREE.Group, fm: FurnMats, m: Materials,
  x: number, z: number, withLamp = true,
) {
  const {box,sphere}=fm.primitives;
  parent.add(box(0.32, 0.38, 0.3, fm.creamWood, x, 0.19, z, false));
  parent.add(box(0.36, 0.032, 0.34, fm.oak, x, 0.396, z, false));
  // 小拉手
  const knob = new THREE.Mesh(sphere(0.016, 6, 4), m.gold);
  knob.position.set(x, 0.29, z + 0.165);
  knob.castShadow = false;
  parent.add(knob);
  if (withLamp) addDeskLamp(parent, m, x, 0.412, z);
}

/** Turned ceramic body with a scalloped silk shade and gilt collar. */
function addDeskLamp(parent:THREE.Group,m:Materials,x:number,y:number,z:number){
  const lamp=new THREE.Group();lamp.name="manor_porcelain_lamp";
  lamp.position.set(x,y,z);parent.add(lamp);
  lamp.userData.roomLamp={y:.205,range:1.72,power:.72,kind:"table",priority:1};
  const profile=[[0,0],[.047,0],[.049,.012],[.027,.024],[.049,.059],
    [.044,.096],[.018,.119],[.014,.154],[0,.154]];
  lamp.add(new THREE.Mesh(new THREE.LatheGeometry(profile.map(([r,h])=>new THREE.Vector2(r,h)),10),m.windowTrim));
  for(const [at,r] of [[.015,.044],[.133,.022],[.266,.013]] as const){
    const band=cyl(r,r,.012,m.gold,0,at,0,10);band.castShadow=false;lamp.add(band);
  }
  const silk=new THREE.CylinderGeometry(.045,.088,.111,24);
  const pos=silk.getAttribute("position");
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i);
    if(Math.round(Math.atan2(z,x)*12/Math.PI)%2){
      pos.setXYZ(i,x*.88,pos.getY(i)+(pos.getY(i)<0?.009:0),z*.88);
    }
  }
  silk.computeVertexNormals();
  const shade=new THREE.Mesh(silk,m.lampWarm);shade.position.y=.205;lamp.add(shade);
}

/** 打开的微缩笔记本电脑（桌面高 ySurface，机身厚 0.028 零共面）。 */
function addLaptop(
  parent: THREE.Group, fm: FurnMats,
  x: number, ySurface: number, z: number, rotY: number,
) {
  const {box}=fm.primitives;
  const g = new THREE.Group();
  g.position.set(x, ySurface, z);
  g.rotation.y = rotY;
  g.add(box(0.24, 0.028, 0.17, fm.laptop, 0, 0.014, 0, false));
  const lid = new THREE.Group();
  lid.position.set(0, 0.028, -0.075);
  lid.rotation.x = -0.22;
  lid.add(box(0.24, 0.16, 0.028, fm.laptop, 0, 0.08, 0, false));
  // 亮屏面向 +z（贴在 lid 前面 0.014 + 0.014 = 0.028，不与 lid 共面）
  lid.add(box(0.186, 0.106, 0.028, fm.screen, 0, 0.08, 0.028, false));
  g.add(lid);
  parent.add(g);
  return g;
}

/** 室内奶油白陶盆绿植（可选淡粉小花）。 */
function addPottedPlant(
  parent: THREE.Group, fm: FurnMats, m: Materials,
  x: number, yBase: number, z: number, scale = 1, form: PlantForm = "fern",
) {
  const {cyl}=fm.primitives;
  const g = new THREE.Group();
  g.position.set(x, yBase, z);
  g.scale.setScalar(scale);
  const pot = cyl(0.11, 0.08, 0.18, fm.terracotta, 0, 0.09, 0, 10);
  pot.castShadow = false;
  g.add(pot);
  const soil = cyl(0.095, 0.095, 0.04, fm.oakDark, 0, 0.20, 0, 10);
  soil.castShadow = false;
  g.add(soil);
  const slender=form==="iris"||form==="olive";
  g.add(plant(form,0,.218,0,slender?.32:.37,slender?.30:.24,
    Math.round((x+5)*997+(z+5)*43),
    {leaf:fm.olive,tip:m.mintLeaf,bloom:form==="iris"?undefined:m.shutterPink,heart:fm.ceramic}));
  parent.add(g);
}

/** Props are confined to unused edges of their supporting furniture, never the interaction slots. */
function addOpenBook(parent: THREE.Group, fm: FurnMats, x:number, y:number, z:number, rot:number){
  const {box}=fm.primitives;
  const g=new THREE.Group();g.name="interior_open_book";g.position.set(x,y,z);g.rotation.y=rot;
  g.add(box(.148,.009,.102,fm.rose,0,.0045,0,false));
  for(const side of [-1,1]){
    const pages=box(.066,.007,.091,fm.linen,side*.035,.013,0,false);
    pages.rotation.z=-side*.09;g.add(pages);
    for(const [i,len] of [.048,.035,.044,.031].entries()){
      g.add(box(len,.0018,.0022,fm.oakDark,side*.036,.019,-.026+i*.012,false));
    }
  }
  parent.add(g);
}

function addStudioDeskBits(parent:THREE.Group,fm:FurnMats,station:typeof STUDIO_STUDY.stations[number]){
  const {box,torus}=fm.primitives;
  const g=new THREE.Group();g.name="interior_desk_bits_"+station.id;
  // Off the upholstered mouse/typing mat, at the outer flank of the device.
  g.position.set(station.x-.254,STUDIO_STUDY.table.top,station.laptopZ);
  const tint=station.id==="chii"?fm.blush:station.id==="gemini"?fm.ceramicBlue:station.id==="gpt"?fm.olive:fm.rose;
  if(station.id==="chii"||station.id==="gpt"){
    const mug=new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(.023,0),new THREE.Vector2(.029,.014),new THREE.Vector2(.027,.047),
      new THREE.Vector2(.022,.047),new THREE.Vector2(.023,.015),new THREE.Vector2(0,.012),
    ],12),tint);
    mug.castShadow=false;g.add(mug);
    const handle=new THREE.Mesh(torus(.015,.0035,5,12),tint);
    handle.position.set(-.032,.027,0);g.add(handle);
    if(station.id==="gpt"){
      g.add(box(.025,.006,.052,fm.creamWood,.004,.003,.081,false));
    }
  }else{
    g.add(box(.057,.012,.080,tint,0,.006,0,false));
    const memo=box(.044,.007,.054,station.id==="gemini"?fm.butter:fm.linen,.003,.016,-.005,false);
    memo.rotation.y=station.id==="gemini"?.26:-.12;g.add(memo);
    const pencil=box(.061,.005,.005,station.id==="gemini"?fm.rose:fm.oakDark,.007,.024,.001,false);
    pencil.rotation.y=-.36;g.add(pencil);
  }
  parent.add(g);
}


/* ==================== 主入口：按楼层搭建全部室内软装 ==================== */

export function buildFurniture(m: Materials, preview?: { lowDiningChair?: boolean; diningDesign?: boolean; salonDining?: boolean; studioDesign?: boolean; fullCollection?: boolean }, spatialSlots?:SpatialSlots): {
  groups: GroupMap;
  extraMaterials: THREE.Material[];
  extraTextures: THREE.Texture[];
} {
  if (preview?.fullCollection) preview = {...preview, salonDining:true, studioDesign:true};
  const { fm, extraMaterials, extraTextures } = createFurnMats(m);
  const {box,cyl,sphere,torus}=fm.primitives;
  const diningFinish = preview?.diningDesign ? makeDiningFinish(extraMaterials, extraTextures) : undefined;
  const suite = preview?.fullCollection ? createCollection(extraMaterials,extraTextures,fm.primitives) : undefined;
  const tabletop=preview?.salonDining||preview?.studioDesign ? createTabletopFinishes(extraMaterials,extraTextures) : undefined;
  const designedRug=suite ? new THREE.MeshStandardMaterial({map:createRugAtlas(),roughness:.97}) : undefined;
  if (designedRug) {
    extraMaterials.push(designedRug);extraTextures.push(designedRug.map!);
    for (const rug of [designedRug,fm.kitchenMat]) {
      rug.polygonOffset=true; rug.polygonOffsetFactor=-1; rug.polygonOffsetUnits=-1;
      rug.userData.noShadow=true;
      rug.userData.collectionLowPile=true;
    }
  }
  fm.collection = suite;
  const G: GroupMap = {};

  /* ========================================================================
   * 1F 软装（furn_1f，baseY = 0.45）：厨房＋客厅＋餐厅＋花房＋茶室
   * ======================================================================== */
  {
    const g = makeFloorGroup(G, "furn_1f", FLOOR_Y.f1);

    /* ---------- 1F 厨房（西北 x -3.525~-0.46, z -2.825~0.44） ---------- */
    const kitchen=buildIvoryKitchen(tabletop,spatialSlots);
    const kitchenNorth=wallLinked(g,"wall_1f_n_w");
    kitchenNorth.add(kitchen.hood);
    const kitchenObjects=[kitchen.fridge,kitchen.fixtures,...kitchen.tops,kitchen.range,kitchen.espresso,kitchen.island];
    for(const object of [...kitchenObjects,...kitchenNorth.children])markSpatialOrigin(object,"kitchenIvory.ts","kitchen");
    g.add(...kitchenObjects);
    spatialSlots?.noteFrameOccupant("room.kitchen.island-floor",kitchen.island,"kitchenIvory.ts");
    extraMaterials.push(...kitchen.materials);
    // Solid pier east of the single broad kitchen arch. Bind these directly
    // to the existing furniture batches so a lowered wall leaves no sconce.
    const taskX=-.54;
    const taskLight=[
      box(.086,.163,.037,m.gold,taskX,1.34,-2.811,false),
      box(.023,.025,.192,m.gold,taskX,1.394,-2.713,false),
      cyl(.024,.047,.065,m.gold,taskX,1.368,-2.626,8),
      cyl(.043,.102,.086,m.lampWarm,taskX,1.302,-2.626,10),
      cyl(.106,.106,.012,m.gold,taskX,1.261,-2.626,10),
      box(.402,.022,.051,m.lampWarm,STOVE_X,1.334,-2.412,false),
    ];
    for(const [i,part] of taskLight.entries()){
      part.name=i===5?"stove_hood_light":"kitchen_pier_light_"+i;
      part.castShadow=false;part.receiveShadow=false;
      part.userData.mountSupport="wall_1f_n_w";
      g.add(part);
    }
    // Recessed dresser with a pair of arched porcelain niches above closed storage.
    const pantry=KITCHEN_LAYOUT.pantry;
    const dresser=new THREE.Group();
    dresser.name="kitchen_porcelain_dresser";
    dresser.position.set(pantry.x,0,pantry.z);
    g.add(dresser);
    const w=pantry.w,d=pantry.d,h=pantry.height;
    dresser.add(box(w-.04,.34,d-.026,fm.creamWood,0,.17,.01,false),
      box(w,.028,d,fm.brass,0,.354,0,false),
      box(w-.06,h-.41,.018,fm.blush,0,(h+.326)/2,d/2-.015,false),
      box(w,.04,d,fm.creamWood,0,h-.02,0,false));
    for(const x of [-w/2+.016,0,w/2-.016]){
      dresser.add(box(.032,h-.408,d,fm.creamWood,x,(h+.328)/2,0,false));
    }
    for(const side of [-1,1]){
      const x=side*w/4;
      dresser.add(box(w/2-.056,.255,.017,fm.blush,x,.17,-.083,false),
        box(.087,.012,.013,fm.brass,x,.241,-.093,false));
      const arch=archRingMesh(w/2-.025,1.01,h-.033,w/2-.077,1.026,h-.059,.025,m.windowTrim,8);
      arch.position.set(x,0,-d/2-.006);dresser.add(arch);
      for(const y of [.656,.96]){
        dresser.add(box(w/2-.042,.022,d-.022,fm.creamWood,x,y,-.01,false));
      }
      for(const [i,y] of [.368,.667,.971].entries()){
        const r=i===2?.102:.117;
        const plate=cyl(r,r,.017,i===1?fm.sage:fm.ceramic,x,y+r,.034,16);
        plate.rotation.x=Math.PI/2;plate.castShadow=false;dresser.add(plate);
        const rim=new THREE.Mesh(torus(r*.8,.005,4,16),fm.brass);
        rim.position.set(x,y+r,.024);dresser.add(rim);
      }
    }
    // 厨房暖色地毯＋顶挂黄铜小吊灯
    if(!suite)addRug(g, fm.kitchenMat, -1.8, -1.75, 1.5, 0.72, false); // expose the new checker floor

    /* ---------- 1F 客用精致卫生间角（嵌于厨房隔断 x=-0.34 与电梯西侧 x=0.45 之间的北侧凹位） ---------- */
    {
      const powder = new THREE.Group();
      powder.name = "f1_guest_powder_nook";
      // 奶油石纹小地垫区分干湿界线
      powder.add(box(0.74, 0.008, 0.96, fm.creamWood, 0.04, 0.004, -2.32, false));
      // 迷你半高干湿挡板（x=-0.34..+0.02, z=-1.82，高 1.08H，东侧留宽敞入口）
      powder.add(box(0.36, 1.06, 0.055, fm.creamWood, -0.15, 0.53, -1.82, false));
      powder.add(box(0.38, 0.026, 0.072, fm.oak, -0.15, 1.073, -1.82, false));
      // 法式陶瓷座便器（靠北实墙 z=-2.58，朝南）
      const wc = new THREE.Group();
      wc.position.set(-0.04, 0, -2.56);
      wc.add(cyl(0.095, 0.11, 0.16, fm.ceramic, 0, 0.08, 0.03, 12));
      const bowl = new THREE.Mesh(sphere(0.125, 12, 8), fm.ceramic);
      bowl.scale.set(0.92, 0.72, 1.12); bowl.position.set(0, 0.195, 0.04); wc.add(bowl);
      const lid = cyl(0.11, 0.114, 0.018, fm.ceramic, 0, 0.258, 0.04, 14);
      lid.scale.set(0.92, 1, 1.12); wc.add(lid);
      wc.add(box(0.24, 0.26, 0.12, fm.ceramic, 0, 0.36, -0.10, false));
      wc.add(box(0.26, 0.024, 0.14, fm.ceramic, 0, 0.50, -0.10, false));
      wc.add(cyl(0.015, 0.015, 0.012, fm.brass, 0, 0.518, -0.10, 8));
      powder.add(wc);
      // 迷你壁挂洗手盆＋黄铜龙头＋小圆镜（贴东侧电梯外壁 x=0.32, z=-2.15）
      const basin = new THREE.Group();
      basin.position.set(0.31, 0, -2.14);
      basin.add(box(0.22, 0.44, 0.32, fm.creamWood, 0, 0.22, 0, false));
      basin.add(box(0.24, 0.026, 0.34, fm.ceramic, 0, 0.453, 0, false));
      const sinkBowl = cyl(0.085, 0.068, 0.062, fm.ceramic, -0.01, 0.495, 0, 14);
      sinkBowl.castShadow = false; basin.add(sinkBowl);
      basin.add(cyl(0.008, 0.010, 0.09, fm.brass, 0.07, 0.51, 0, 8));
      basin.add(box(0.055, 0.012, 0.012, fm.brass, 0.045, 0.55, 0, false));
      // 迷你香槟金圆镜
      const mirrorFrame = cyl(0.125, 0.125, 0.016, fm.brass, 0.105, 0.78, 0, 18);
      mirrorFrame.rotation.z = Math.PI / 2; mirrorFrame.castShadow = false; basin.add(mirrorFrame);
      const mirrorGlass = cyl(0.108, 0.108, 0.018, fm.ceramicBlue, 0.101, 0.78, 0, 18);
      mirrorGlass.rotation.z = Math.PI / 2; mirrorGlass.castShadow = false; basin.add(mirrorGlass);
      // 小毛巾挂钩与奶油毛巾
      basin.add(box(0.015, 0.12, 0.075, fm.blush, 0.095, 0.42, 0.20, false));
      powder.add(basin);
      g.add(powder);
    }

    const slabPendants = wallLinked(g, "slab_2f");
    slabPendants.name = "slab_2f_pendants";
    const ceilingY = (FLOOR_Y.f2 - 0.12) - FLOOR_Y.f1 + 0.005;
    ceilingPanels(slabPendants,m,ceilingY-.005);
    addSunroomCanopy(slabPendants,m,ceilingY);
    addRoomPendant(slabPendants, m, "macaron-kitchen", KITCHEN_LAYOUT.island.x, ceilingY, KITCHEN_LAYOUT.island.z, 0.36);

    /* ---------- 1F 客厅与玄关（x -1.1~1.6, z -0.6~2.825） ---------- */
    const setting=LIVING_SALON;
    const lounge=buildSalonAccents();
    g.add(...lounge.objects.map(object=>markSpatialOrigin(object,"salonAccents.ts","living_room")));
    spatialSlots?.noteFrameOccupant("room.living.coffee-floor",lounge.coffee,"salonAccents.ts");
    extraMaterials.push(...lounge.materials);
    const book=setting.journal;
    addOpenBook(lounge.coffee,fm,book.x,book.y,book.z,book.rotation);
    if(spatialSlots){
      const tabletop=lounge.coffee.getObjectByName("collection_tabletop")!;
      const tray=lounge.coffee.getObjectByName("living_afternoon_tea_tray")!;
      const journal=lounge.coffee.getObjectByName("interior_open_book")!;
      const contact={kind:"surface",object:tabletop} as const;
      spatialSlots.register({id:"living_coffee_table_center",room:"living_room",support:lounge.coffee,
        position:[tray.position.x,book.y,tray.position.z],maxSize:[.23,.10,.20],contact});
      spatialSlots.claimExisting("living_coffee_table_center","salonAccents.ts",tray);
      spatialSlots.register({id:"living_coffee_table_journal",room:"living_room",support:lounge.coffee,
        position:[book.x,book.y,book.z],yaw:book.rotation,maxSize:[.185,.04,.17],contact});
      spatialSlots.claimExisting("living_coffee_table_journal","furniture.ts",journal);
      spatialSlots.register({id:"living_sofa_floor_lamp",room:"living_room",support:g,
        position:[lounge.lamp.position.x,0,lounge.lamp.position.z],maxSize:[.23,1.04,.23],contact:{kind:"floor",localY:0}});
      spatialSlots.claimExisting("living_sofa_floor_lamp","salonAccents.ts",lounge.lamp);
    }

    // 4. 将原石材壁炉整体平移至东北实墙，台面、炉膛与炉火不改。
    const hearthFinish=(color:number)=>{
      const mat=new THREE.MeshStandardMaterial({color,roughness:.91});extraMaterials.push(mat);return mat;
    };
    const hearth=buildLivingHearth({cream:m.trim,trim:m.windowTrim,creamShadow:fm.creamWood,
      clay:hearthFinish(0x8f644a),wood:hearthFinish(0x594036),soot:hearthFinish(0x34292a),
      inner:hearthFinish(0x483436),lining:hearthFinish(0xceab96),mortar:hearthFinish(0xe1c2ac),gilt:m.gold});
    hearth.add(lounge.vase);g.add(markSpatialOrigin(hearth,"livingHearth.ts","living_room"));
    if(spatialSlots){
      const shelf=hearth.getObjectByName("hearth_top_shelf")!;
      spatialSlots.register({id:"living_hearth_mantel_left",room:"living_room",support:hearth,
        position:[lounge.vase.position.x,lounge.vase.position.y,lounge.vase.position.z],
        maxSize:[.12,.17,.12],contact:{kind:"surface",object:shelf}});
      spatialSlots.claimExisting("living_hearth_mantel_left","salonAccents.ts",lounge.vase);
    }

    // The right foyer is one restrained dressing vignette; preserve the traffic lane.
    const dressing=buildDressingSalon(m);
    g.add(...dressing.objects.map(object=>markSpatialOrigin(object,"dressingSalon.ts","foyer")));
    extraMaterials.push(...dressing.materials);
    addRoomPendant(slabPendants,m,"rose-crystal",setting.coffee.x,ceilingY,setting.coffee.z,.38);

    // Keep furniture models, plates, chairs and fitting geometry in one
    // rigid translation from the approved dining fixture.
    const dining=new THREE.Group();dining.name="f1_adjacent_kitchen_dining";
    if(!(preview?.lowDiningChair||preview?.diningDesign)) dining.position.set(DINING_SHIFT.x,0,DINING_SHIFT.z);
    g.add(markSpatialOrigin(dining,"furniture.ts","dining"));
    spatialSlots?.noteFrameOccupant("room.dining.center",dining,"furniture.ts");
    if (preview?.salonDining) {
      const salon = buildSalonDining(tabletop,"round");
      dining.add(markSpatialOrigin(salon.group,"salonDining.ts","dining"));
      extraMaterials.push(...salon.materials);
    } else {
      // 1. 法式原木长餐桌（x 2.08~2.93, z -0.85~0.55, 高 0.56）
      const tableTop = diningFinish ? makeVintageDiningTop(diningFinish.tableWood)
        : box(0.85, 0.05, 1.4, fm.oak, 2.505, 0.535, -0.15, true);
      if (preview) tableTop.name = "dining_prototype_reference_tabletop";
      dining.add(tableTop);
      for (const dx of [-0.35, 0.35]) {
        for (const dz of [-0.62, 0.62]) {
          const leg = diningFinish ? makeVintageDiningLeg(diningFinish.oak, 2.505 + dx, -.15 + dz)
            : cyl(0.024, 0.018, 0.51, fm.creamWood, 2.505 + dx, 0.255, -0.15 + dz, 8);
          if (preview) leg.name = "dining_prototype_reference_tableleg";
          leg.castShadow = false;
          dining.add(leg);
        }
      }
      // 桌旗＋双层法式点心架。打样把厚粉色板换成薄织物，点心架底仍贴桌旗顶。
      const fixtureRaise = diningFinish ? -.022 : 0;
      if(diningFinish) {
        dining.add(easedSlab(.232,1.12,.006,.015,.001,fm.blush,2.505,.572,-.15));
        for(const dx of [-.103,.103]) dining.add(box(.002,.001,1.08,fm.linen,2.505+dx,.5725,-.15,false));
      } else dining.add(box(0.28, 0.028, 1.18, fm.blush, 2.505, 0.580, -0.15, false));
      const standStem = cyl(0.012, 0.018, 0.212, m.gold, 2.505, 0.694+fixtureRaise, -0.15, 8);
      standStem.castShadow = false;
      dining.add(standStem);
      const tier1 = cyl(0.11, 0.11, 0.028, fm.ceramic, 2.505, 0.64+fixtureRaise, -0.15, 12);
      tier1.castShadow = false;
      dining.add(tier1);
      const tier2 = cyl(0.075, 0.075, 0.028, fm.ceramic, 2.505, 0.74+fixtureRaise, -0.15, 12);
      tier2.castShadow = false;
      dining.add(tier2);
      // 东西椅背均留出拉开净空。
      const originalSlots=[
        {id:"dining_seat_w1",x:1.84,z:-.45,facingDeg:90},
        {id:"dining_seat_w2",x:1.84,z:.15,facingDeg:90},
        {id:"dining_seat_e1",x:3.17,z:-.45,facingDeg:270},
        {id:"dining_seat_e2",x:3.17,z:.15,facingDeg:270},
      ];
      for (const slot of originalSlots) {
        const isPrototype = (preview?.lowDiningChair || diningFinish) && slot.id === DINING_LOW_CHAIR_PROTOTYPE.slotId;
        const setup = DINING_LOW_CHAIR_PROTOTYPE.plate;
        const x = isPrototype ? setup.worldX : 2.505 + (slot.x < 2.505 ? -0.24 : 0.24);
        const plate = diningFinish ? makeVintageSaucer(fm.ceramic,x,slot.z)
          : cyl(setup.maxRadius, 0.08, setup.thickness, fm.ceramic, x,
          isPrototype ? setup.tabletop + setup.thickness / 2 : 0.571, slot.z, 12);
        if (preview) plate.name = `dining_plate_${slot.id}`;
        plate.castShadow = false;
        dining.add(plate);
        if (diningFinish && (slot.id === DINING_DESIGN_IDS.rose || slot.id === DINING_DESIGN_IDS.sage)) {
          const rose = slot.id === DINING_DESIGN_IDS.rose;
          const { seat, frame, seatedOrigin } = DINING_LOW_CHAIR_PROTOTYPE;
          const chair = makeVintageDiningChair(rose ? "rose" : "sage", {
            worldX:rose ? seatedOrigin.x : slot.x, worldZ:slot.z, angle:seatRotation(slot),
            top:DINING_SEAT_HEIGHT,
            padWidth:rose ? seat.width : .27, padDepth:rose ? seat.depth : .27,
            frameWidth:rose ? frame.width : .36, frameDepth:rose ? frame.depth : .36,
          }, diningFinish);
          chair.name = rose ? "dining_low_chair_prototype" : "dining_sage_bistro_chair";
          dining.add(chair);
        } else if (isPrototype) addPrototypeLowDiningChair(dining, fm);
        else addMedallionChair(dining, fm, slot.x, slot.z, seatRotation(slot), undefined, DINING_SEAT_HEIGHT);
      }
    }
    const diningCenter=FIRST_FLOOR_PLAN.dining;
    addRoomPendant(slabPendants,m,"rose-bouquet",diningCenter.x,ceilingY,diningCenter.z,.36);

    /* ---------- 1F 西南玻璃花房（圆心 (-1.2, 0.5), R=2.38，东口 x=-1.2 畅通） ---------- */
    if (suite) addSunroomTea(g,suite);
    else {
      addRug(g, fm.rug, -2.18, 1.68, 1.15, 1.15, true);
      addWingbackChair(g, fm, -2.25, 1.65, Math.PI * 0.25, fm.linen, fm.sage);
      const sTblTop = cyl(0.24, 0.24, 0.036, fm.oak, -1.57, 0.418, 2.08, 14);
      sTblTop.castShadow = false;
      g.add(sTblTop);
      const sTblLeg = cyl(0.03, 0.045, 0.4, fm.creamWood, -1.57, 0.2, 2.08, 8);
      sTblLeg.castShadow = false;
      g.add(sTblLeg);
    }
    g.add(markSpatialOrigin(sunroomPlanters(extraMaterials),"sunroomPlanters.ts","sunroom"));

    /* ---------- 1F 北面茶室（x 0.08~3.52, z -5.07~-2.98，浅奶油木色系，中间通廊畅通） ---------- */
    // v13 西侧茶席，东边 x=2.0~3.025 整段保留给南北通廊。
    if(designedRug)addRug(g,designedRug,1.1,-4,1.46,1.01,false,.010,"tea");
    else addRug(g, fm.rug, 1.1, -4, 1.8, 1.18);
    if(suite) g.add(collectionTable(suite,"tea",1.1,-4,.90,.60,.28,"oval",tabletop)); else {
      g.add(box(0.9, 0.045, 0.6, fm.oak, 1.1, 0.2575, -4, true));
      for (const dx of [-0.39, 0.39]) {
        for (const dz of [-0.24, 0.24]) {
          g.add(box(0.055, 0.235, 0.055, fm.oak, 1.1 + dx, 0.1175, -4 + dz, false));
        }
      }
    }
    // Fluted porcelain service. The spout points toward the two cups.
    const pot=new THREE.Group();
    pot.name="tea_rose_service";pot.position.set(1.02,.28,-4);g.add(pot);
    const body=[[0,0],[.051,0],[.048,.012],[.074,.032],[.078,.068],[.061,.098],[.042,.104],[0,.104]];
    pot.add(new THREE.Mesh(new THREE.LatheGeometry(body.map(([r,y])=>new THREE.Vector2(r,y)),16),fm.ceramic));
    const handle=new THREE.Mesh(torus(.044,.008,5,12),fm.brass);
    handle.position.set(-.078,.061,0);pot.add(handle);
    const spout=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(.054,.042,0),new THREE.Vector3(.101,.059,0),new THREE.Vector3(.129,.107,0)
    ]),7,.014,7,false),fm.ceramic);
    pot.add(spout);
    const porcelain=(parent:THREE.Group,rt:number,rb:number,h:number,mat:THREE.Material,x:number,y:number,z:number)=>{
      const part=cyl(rt,rb,h,mat,x,y,z,14);part.castShadow=false;parent.add(part);
    };
    porcelain(pot,.023,.05,.015,fm.blush,0,.1115,0);
    porcelain(pot,.012,.009,.017,fm.brass,0,.127,0);
    for(const cz of [-4.13,-3.87]){
      const cx=1.23;
      porcelain(g,.060,.047,.008,fm.ceramic,cx,.284,cz);
      porcelain(g,.039,.024,.043,fm.blush,cx,.3095,cz);
      porcelain(g,.040,.039,.005,fm.brass,cx,.3335,cz);
      porcelain(g,.035,.035,.002,fm.oak,cx,.337,cz);
      if(suite&&cz===-3.87)g.add(makeTeaSteam(cx,.338,cz));
    }
    for (const slot of seatsOf("tea_low_table")) {
      const mat = slot.facingDeg === 90 ? fm.blush : fm.sage;
      // Keep the 0.11m seat action height, but seat the cushion base on the floor.
      if(suite){
        const tone=slot.facingDeg===90?suite.member.chii:suite.member.gpt;
        const cushion=easedSlab(.35,.50,SEAT_HEIGHTS.cushion,.075,.007,tone.textile,slot.x,SEAT_HEIGHTS.cushion,slot.z);
        cushion.name="collection_tea_cushion";g.add(cushion);
        g.add(easedSlab(.35,.50,.005,.075,.0008,tone.edge,slot.x,.057,slot.z));
      } else g.add(box(0.35, SEAT_HEIGHTS.cushion, 0.5, mat, slot.x, SEAT_HEIGHTS.cushion / 2, slot.z, false));
    }
    const teaSide=new THREE.Group();g.add(teaSide);
    if(suite) teaSide.add(collectionCabinet(suite,"tea",3.26,-4,.89,.46,.636,suite.sage,-Math.PI/2,tabletop,"honed-cream")); else {
      teaSide.add(box(0.43, 0.6, 0.86, fm.creamWood, 3.26, 0.3, -4, false));
      teaSide.add(box(0.47, 0.036, 0.9, fm.oak, 3.26, 0.618, -4, false));
    }
    addPottedPlant(teaSide, fm, m, 3.3, 0, -4.8, 1, "olive");
    const teaCaddy = cyl(0.055, 0.055, 0.13, fm.sage, 3.26, 0.701, -3.78, 8);
    teaCaddy.castShadow = false;
    teaSide.add(teaCaddy);
  }

  /* ========================================================================
   * 2F 软装（furn_2f，baseY = 3.00）：4人工作室＋书房＋卧室A＋走廊＋弧形露台
   * ======================================================================== */
  {
    const g = makeFloorGroup(G, "furn_2f", FLOOR_Y.f2);

    /* ---------- 2F 西侧 4 人工作室（IMG_0316.JPG 核心房间！） ---------- */
    // 1. 面对面 2+2 法式工作长桌（x -2.55~-0.75, z -1.55~-0.65, 高 0.56）
    if (preview?.studioDesign) {
      const studio=buildStudioStudy(tabletop, Boolean(suite));
      if(suite && designedRug){
        // One transform carries the whole studio including any local motion rigs.
        studio.group.position.set(-.120,.003,-.032);
        addRug(g,designedRug,-1.77,-1.199,2.44,2.478,false,.010,"workroom");
      }
      g.add(markSpatialOrigin(studio.group,"studioDesign.ts","studio"));
      extraMaterials.push(...studio.materials);
      const {x,top,z}=STUDIO_STUDY.table;
      if(spatialSlots){
        for(const [suffix,y] of [["floor",0],["top",top]] as const)
          spatialSlots.registerFrame(studio.group,{id:"room.studio.desk-"+suffix,kind:"furniture-zone",position:[x,y,z],yaw:0},
            "studio","studioDesign.ts");
        spatialSlots.noteFrameOccupant("room.studio.desk-floor",studio.group,"studioDesign.ts");
      }
      for (const dx of [-.748,.748]) addStudioLamp(studio.group,m,x+dx,top,z);
      for (const station of STUDIO_STUDY.stations) {
        const device=addLaptop(studio.group,fm,station.x,STUDIO_STUDY.table.top+STUDIO_STUDY.matH,
          station.laptopZ,station.face===180?Math.PI:0);
        device.name="studio_laptop_"+station.id;
        if(suite)addStudioDeskBits(studio.group,fm,station);
      }
    } else {
      g.add(box(1.8, 0.055, 0.9, fm.oak, -1.65, 0.5325, -1.1, true));
      g.add(box(1.7, 0.07, 0.82, fm.creamWood, -1.65, 0.47, -1.1, false)); // 法式桌围裙边
      for (const dx of [-0.82, 0.82]) {
        for (const dz of [-0.38, 0.38]) {
          const leg = cyl(0.028, 0.02, 0.48, fm.creamWood, -1.65 + dx, 0.24, -1.1 + dz, 8);
          leg.castShadow = false;
          g.add(leg);
        }
      }
      // 4 把法式圆背雕花书椅（Work_Desk 4 座）
      for (const slot of seatsOf("studio_work_table")) {
        addMedallionChair(g, fm, slot.x, slot.z, seatRotation(slot));
      }

      // 桌面 4 台笔记本电脑＋2 盏暖黄铜台灯＋笔筒/笔记本（IMG_0316.JPG 办公氛围！）
      addLaptop(g, fm, -2.1, 0.56, -1.32, Math.PI);
      addLaptop(g, fm, -1.2, 0.56, -1.32, Math.PI);
      addLaptop(g, fm, -2.1, 0.56, -0.88, 0);
      addLaptop(g, fm, -1.2, 0.56, -0.88, 0);
      addStudioLamp(g, m, -2.42, 0.56, -1.1);
      addStudioLamp(g, m, -0.88, 0.56, -1.1);
      // 中央笔筒与文具
      const cup1 = cyl(0.032, 0.028, 0.09, fm.blush, -1.65, 0.605, -1.1, 8);
      cup1.castShadow = false;
      g.add(cup1);
      g.add(box(0.14, 0.028, 0.18, fm.linen, -1.65, 0.574, -0.88, false));

    }

    // Keep the studio airy: one arched display at the solid end, one low closed unit.
    const studioNorth = wallLinked(g, "wall_2f_n");
    if(suite){
      studioNorth.add(quietBookcase(suite,"studio_compact_arch_shelf",-3.14,-2.61,0,true));
      const library=buildStudioArchBookcase(suite);
      followsWall("wall_2f_n",library);g.add(markSpatialOrigin(library,"studioDesign.ts","studio"));
    }else{
      addBookcase(studioNorth, fm, -3.14, -2.63, 0.68, 2.02, 0.3, 0, 11);
      addBookcase(studioNorth, fm, -0.03, -2.63, 0.7, 2.02, 0.3, 0, 23);
      addBookcase(g, fm, -1.6, -2.63, 2.25, 0.56, 0.28, 0, 37);
    }

    // 3. 西南角阅读休闲单椅＋针织圆脚凳＋编织圆地毯（还原 IMG_0316.JPG 右下角！）
    if(!suite)addRug(g, fm.rug, -2.85, -0.22, 1.01, 1.01, true);
    if(suite){
      const {chairs,chairBase,rug,sideTable}=F2_SUITE;
      const nook=new THREE.Group();nook.name="terrace_reading_pair";nook.position.y=chairBase;g.add(nook);
      if(designedRug)addRug(g,designedRug,rug.x,rug.z,rug.diameter,rug.diameter,true,.010,"terrace_lounge");
      // Switch twin salon armchairs to Gemini sky-cerulean & GPT butter-cream (fresh palette, less pink)
      nook.add(collectionLounge(suite,chairs.linen.x,chairs.linen.z,loungePlacement(chairs.linen).rotation,"gemini"));
      nook.add(collectionLounge(suite,chairs.rose.x,chairs.rose.z,loungePlacement(chairs.rose).rotation,"gpt"));
      nook.add(collectionTable(suite,"terrace_reading",sideTable.x,sideTable.z,
        sideTable.diameter,sideTable.diameter,sideTable.height,"petal"));
      // 4-girl miniature macaron tier & teacup on the reading bistro table
      const teaY = sideTable.height;
      const mStand = cyl(.005,.006,.078,suite.brass,sideTable.x-.02,teaY+.039,sideTable.z-.01,8);
      mStand.castShadow = false; nook.add(mStand);
      for (const [py, pr] of [[teaY+.028,.044],[teaY+.062,.030]] as const) {
        const plate = cyl(pr,pr*.92,.006,suite.linen,sideTable.x-.02,py,sideTable.z-.01,14);
        plate.castShadow = false; nook.add(plate);
      }
      for (const [dx, dz, mat] of [
        [-.016,-.010,suite.member.chii.textile],[.016,-.010,suite.member.gemini.textile],
        [-.014,.014,suite.member.gpt.textile],[.014,.014,suite.member.grok.textile],
      ] as const) {
        const mac = cyl(.010,.010,.010,mat,sideTable.x-.02+dx,teaY+.036,sideTable.z-.01+dz,10);
        mac.castShadow = false; nook.add(mac);
      }
      const cupSaucer = cyl(.024,.020,.005,suite.linen,sideTable.x+.056,teaY+.003,sideTable.z+.036,10);
      const cupBody = cyl(.015,.011,.022,suite.member.gemini.textile,sideTable.x+.056,teaY+.016,sideTable.z+.036,10);
      cupSaucer.castShadow = cupBody.castShadow = false;
      nook.add(cupSaucer, cupBody);

      // Redesigned 2F Central-South Landing: woven runner rug bridging terrace door & lounge,
      // plus a 4-Girl Parisian Hobby & Vinyl Console along the south hall wall (clear of all walk nodes).
      const runnerMat = new THREE.MeshStandardMaterial({ color: 0xfbf7f0, roughness: 0.94 });
      const runnerBorder = new THREE.MeshStandardMaterial({ color: 0xb7d6c6, roughness: 0.92 });
      const runnerInner = new THREE.MeshStandardMaterial({ color: 0xebd4de, roughness: 0.92 });
      extraMaterials.push(runnerMat, runnerBorder, runnerInner);
      const runnerGroup = new THREE.Group();
      runnerGroup.name = "f2_landing_runner_rug";
      // A slim runner with nested, non-coplanar top faces; leave a clear
      // wooden strip between it and the reading nook's circular rug.
      const rOuter = box(.84, .003, 1.52, runnerBorder, -.55, .003, 1.46, false);
      const rMid = box(.74, .002, 1.42, runnerInner, -.55, .0056, 1.46, false);
      const rCore = box(.68, .001, 1.36, runnerMat, -.55, .0072, 1.46, false);
      rOuter.userData.skipVillaPicking = rMid.userData.skipVillaPicking = rCore.userData.skipVillaPicking = true;
      runnerGroup.add(rOuter, rMid, rCore);
      g.add(runnerGroup);

      // 4-Girl Parisian Hobby & Vinyl Console against south hall wall (x = -0.26, z = 2.60; hides with wall_2f_s)
      const consoleHost = wallLinked(g, "wall_2f_s");
      const hobby = new THREE.Group();
      hobby.name = "f2_four_girls_hobby_console";
      hobby.position.set(-0.26, 0, 2.60);
      hobby.rotation.y = Math.PI; // local +Z faces north into the hall
      const cw = 0.94, cd = 0.28, ch = 0.56;
      hobby.add(easedSlab(cw, cd, 0.028, 0.020, 0.004, suite.suiteIvory, 0, ch, 0));
      hobby.add(box(cw - 0.04, 0.010, cd - 0.03, suite.brass, 0, ch - 0.030, 0, false));
      hobby.add(box(cw - 0.06, 0.145, cd - 0.04, suite.cream, 0, ch - 0.105, 0, false));
      hobby.add(easedSlab(cw - 0.08, cd - 0.06, 0.022, 0.014, 0.003, suite.suiteIvory, 0, 0.145, 0));
      for (const lx of [-cw / 2 + 0.055, cw / 2 - 0.055]) {
        for (const lz of [-cd / 2 + 0.045, cd / 2 - 0.045]) {
          hobby.add(cyl(0.016, 0.011, ch - 0.03, suite.suiteIvory, lx, (ch - 0.03) / 2, lz, 8));
          hobby.add(cyl(0.012, 0.011, 0.030, suite.brass, lx, 0.015, lz, 8));
        }
      }
      // Four pastel drawer panels honoring the 4 girls (Chii, Gemini, GPT, Grok)
      const memberMats = [
        suite.member.chii.textile,
        suite.member.gemini.textile,
        suite.member.gpt.textile,
        suite.member.grok.textile,
      ] as const;
      for (let i = 0; i < 4; i++) {
        const dx = -0.315 + i * 0.21;
        hobby.add(box(0.185, 0.108, 0.012, memberMats[i]!, dx, ch - 0.105, cd / 2 - 0.016, false));
        const knob = new THREE.Mesh(sphere(0.010, 7, 5), suite.brass);
        knob.position.set(dx, ch - 0.105, cd / 2 - 0.004);
        hobby.add(knob);
      }
      // (1) Grok's pastel wisteria vinyl turntable + leaning starry record sleeves
      const vinylBase = easedSlab(0.24, 0.19, 0.036, 0.014, 0.003, suite.member.grok.textile, -0.31, ch + 0.036, 0.01);
      const platter = cyl(0.072, 0.072, 0.006, new THREE.MeshStandardMaterial({ color: 0x3b354a, roughness: 0.42 }), -0.32, ch + 0.041, 0.01, 18);
      extraMaterials.push(platter.material as THREE.Material);
      const label = cyl(0.026, 0.026, 0.008, suite.member.grok.textile, -0.32, ch + 0.042, 0.01, 12);
      const tonearm = box(0.008, 0.008, 0.095, suite.brass, -0.23, ch + 0.052, 0.01, false);
      tonearm.rotation.y = 0.24;
      hobby.add(vinylBase, platter, label, tonearm);
      // Lower shelf vinyl record crate
      for (let r = 0; r < 5; r++) {
        const sleeve = box(0.012, 0.175, 0.175, memberMats[r % 4]!, -0.34 + r * 0.018, 0.24, 0, false);
        sleeve.rotation.z = -0.06;
        hobby.add(sleeve);
      }
      // (2) GPT's stacked art-history hardcovers + warm pleated ceramic lamp
      hobby.add(box(0.16, 0.022, 0.12, suite.member.gpt.textile, -0.04, ch + 0.011, 0.02, false));
      hobby.add(box(0.14, 0.020, 0.11, suite.linen, -0.04, ch + 0.032, 0.02, false));
      const cLampBase = cyl(0.034, 0.044, 0.085, suite.member.gpt.textile, -0.04, ch + 0.084, -0.02, 12);
      const cLampShade = cyl(0.042, 0.072, 0.088, m.lampWarm, -0.04, ch + 0.168, -0.02, 14);
      cLampBase.castShadow = cLampShade.castShadow = false;
      hobby.add(cLampBase, cLampShade);
      // (3) Gemini's sea-glass prism vase with eucalyptus & sky-blue delphiniums
      const gVase = cyl(0.032, 0.042, 0.115, suite.member.gemini.textile, 0.18, ch + 0.058, -0.01, 12);
      gVase.castShadow = false; hobby.add(gVase);
      for (let b = 0; b < 6; b++) {
        const ba = b * 1.05;
        const sprig = new THREE.Mesh(
          sphere(0.022, 7, 5),
          b % 2 === 0 ? suite.sage : suite.member.gemini.textile,
        );
        sprig.position.set(0.18 + Math.cos(ba) * 0.032, ch + 0.145 + (b % 3) * 0.022, -0.01 + Math.sin(ba) * 0.028);
        hobby.add(sprig);
      }
      // (4) Chii's mini sheet-music stand & blush ribbon trinket dish
      const dish = cyl(0.048, 0.038, 0.014, suite.member.chii.textile, 0.35, ch + 0.007, 0.04, 14);
      const stand = box(0.095, 0.115, 0.008, suite.linen, 0.35, ch + 0.078, -0.04, false);
      stand.rotation.x = -0.24;
      const standRim = box(0.102, 0.010, 0.014, suite.brass, 0.35, ch + 0.022, -0.022, false);
      dish.castShadow = false;
      hobby.add(dish, stand, standRim);
      // Lower shelf woven storage basket (sage-mint & cream)
      const basket = easedSlab(0.28, 0.18, 0.135, 0.026, 0.005, suite.sage, 0.20, 0.29, 0);
      hobby.add(basket);
      consoleHost.add(hobby);

      // Petite potted indoor olive tree framing the southwest terrace doorway corner (clear of walk nodes)
      addPottedPlant(g, fm, m, -0.96, 0, 2.55, 0.86, "olive");

      // Cozy butter-apricot floor pouf tucked cleanly near the north terrace jamb
      const cornerPouf = new THREE.Group();
      cornerPouf.name = "f2_hall_corner_pouf";
      cornerPouf.position.set(-0.84, 0, 0.36);
      const cpBase = cyl(0.145, 0.138, 0.022, suite.brass, 0, 0.011, 0, 16);
      const cpBody = cyl(0.160, 0.154, 0.195, suite.member.gpt.textile, 0, 0.118, 0, 18);
      const cpTop = new THREE.Mesh(sphere(0.158, 16, 8), suite.member.gpt.textile);
      cpTop.scale.set(1, 0.25, 1);
      cpTop.position.y = 0.214;
      const cpTrim = new THREE.Mesh(torus(0.158, 0.0055, 6, 20), suite.linen);
      cpTrim.rotation.x = Math.PI / 2;
      cpTrim.position.y = 0.212;
      const cpMag = box(0.11, 0.014, 0.145, suite.member.gemini.textile, 0.01, 0.255, 0, false);
      cpMag.rotation.y = 0.32;
      cpBase.castShadow = cpBody.castShadow = false;
      cornerPouf.add(cpBase, cpBody, cpTop, cpTrim, cpMag);
      g.add(cornerPouf);
    }
    else addWingbackChair(g, fm, -3.05, -0.2, Math.PI * 0.3, fm.linen, fm.blush);
    if(!suite)addPouf(g, fm, -2.42, preview?.studioDesign ? STUDIO_STUDY.poufZ : 0.04, fm.linen);

    // 4. 工作室南墙共享白板：留出便签区、涂鸦区，随原墙剖视隐藏。
    const studioFrame = wallLinked(g, "wall_2f_s");
    studioFrame.name = "studio_wall_frame";
    extraMaterials.push(...addSharedStudioBoard(studioFrame,m).materials);
    if(suite){
      const pouf=new THREE.Group();pouf.name="studio_petal_ottoman";
      pouf.position.set(-3.20,0,-.17);g.add(pouf);
      const foot=cyl(.114,.103,.043,suite.brass,0,.0215,0,14);
      foot.castShadow=false;pouf.add(foot);
      // Harmonious 4-color pastel macaron mix (sky-blue, butter-apricot, lavender, blush-rose)
      const petalPalette = [
        suite.member.gemini.textile,
        suite.member.gpt.textile,
        suite.member.grok.textile,
        suite.member.chii.textile,
      ] as const;
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4;
        const petalMat = petalPalette[i % petalPalette.length]!;
        const petal=new THREE.Mesh(sphere(1,8,6),petalMat);
        petal.scale.set(.061,.106,.056);petal.rotation.y=a;
        petal.position.set(.084*Math.sin(a),.134,.084*Math.cos(a));pouf.add(petal);
      }
      const centre=cyl(.066,.072,.184,suite.linen,0,.131,0,12);
      centre.castShadow=false;pouf.add(centre);
    }else g.add(box(.28,.24,.28,fm.oat,-.92,.12,.14,false));
    if(!suite)addPottedPlant(g, fm, m, -3.28, 0, -2.18, 0.82, "iris");
    const studioPendant = wallLinked(g, "roof_main");
    studioPendant.name = "west_roof_pendant";
    studioCeilingPanels(studioPendant,m);
    // The west studio has no 3F slab. Extend the rod into the roof lining;
    // keep the lantern itself near its former height.
    const studioMountY = westLowRoofY(suite?-1.132:-1.1) - 0.10 - FLOOR_Y.f2;
    addRoomPendant(studioPendant, m, "brass-bud", suite?-1.77:-1.65, studioMountY, suite?-1.132:-1.1, studioMountY - 2.05);

    /* ---------- 2F 东北书房／阅读角（x 1.45~3.525, z -2.825~-0.45） ---------- */
    if(!suite){
      addBookcase(wallLinked(g, "wall_2f_e"), fm, 3.32, -2.4, 0.76, 1.12, 0.3, -Math.PI / 2, 51);
      addBookcase(g, fm, 3.33, -1.45, 0.96, 0.56, 0.28, -Math.PI / 2, 67);
    }
    if(!suite){
      addRug(g, fm.rug, 2.45, -1.55, 1.15, 1.15, true);
      addWingbackChair(g, fm, 2.48, -1.55, -Math.PI * 0.72, fm.linen, fm.sage);
      const rSide = cyl(0.18, 0.18, 0.034, fm.oak, 2.52, 0.44, -2.25, 12);
      rSide.castShadow = false;
      g.add(rSide);
      const rLeg = cyl(0.025, 0.035, 0.423, fm.creamWood, 2.52, 0.2115, -2.25, 8);
      rLeg.castShadow = false;
      g.add(rLeg);
      addDeskLamp(g, m, 2.52, 0.457, -2.25);
    }

    /* ---------- 2F 东南法式衣帽间（定制花纹地毯＋阶梯大理石中岛＋行李箱长凳＋双拱顶天立地衣柜＋六层灯光包柜＋人台晚礼服） ---------- */
    if(suite){
      const closet=buildWalkInCloset(suite,m,tabletop);
      g.add(...[closet.freeGroup,closet.eastWallGroup].map(object=>markSpatialOrigin(object,"walkInCloset.ts","dressing")));
      spatialSlots?.noteFrameOccupant("room.dressing.island-floor",closet.freeGroup,"walkInCloset.ts");
      followsWall("wall_2f_e",closet.eastWallGroup);
      extraMaterials.push(...closet.materials);
    }else{
      addRug(g, fm.rug, F2_CLOSET.rug.x, F2_CLOSET.rug.z, F2_CLOSET.rug.w, F2_CLOSET.rug.d, false);
      const isl=F2_CLOSET.island;
      g.add(box(isl.w,isl.h,isl.d,fm.creamWood,isl.x,isl.h/2,isl.z,true));
    }
    if(suite){
      const v=F2_WARDROBE, wardrobe=buildFrenchWardrobe(suite,v);
      wardrobe.name="second_floor_french_wardrobe";
      wardrobe.position.set(v.x,0,v.z);wardrobe.rotation.y=v.turn;g.add(markSpatialOrigin(wardrobe,"frenchWardrobe.ts","dressing"));
      followsWall("wall_2f_s",wardrobe);
    }
    const bedroomPendant = wallLinked(g, "slab_3f");
    bedroomPendant.name = "slab_3f_pendant";
    ceilingPanels(bedroomPendant,m,FLOOR_Y.f3-.12-FLOOR_Y.f2,true);
    addRoomPendant(bedroomPendant, m, "princess-bow", 2.16, (FLOOR_Y.f3 - 0.12) - FLOOR_Y.f2 + 0.005, 1.02, 0.38);

    // Keep the keyboard and bench facing the east-study aisle, clear of lift and bedroom.
    if(suite){
      const {piano,bench,rug,lamp,materials}=buildBabyGrand(suite);
      g.add(...[rug,piano,bench,lamp].map(object=>markSpatialOrigin(object,"babyGrand.ts","study")));
      spatialSlots?.noteFrameOccupant("room.study.piano-floor",piano,"babyGrand.ts");
      extraMaterials.push(...materials);
    }

    /* ---------- 2F 走廊大厅（南墙奶油白小斗柜，避开露台门与卧室移门） ---------- */
    if(suite){
      const chest=new THREE.Group();chest.name="studio_window_chest";g.add(chest);
      chest.position.set(-.63,0,-2.61);chest.rotation.y=Math.PI;
      const mount=new THREE.Group();mount.position.set(-.35,0,-2.64);chest.add(mount);
      mount.add(collectionCabinet(suite,"landing",.35,2.64,.82,.325,.596,suite.cream,Math.PI));
      addPottedPlant(mount,fm,m,.12,.596,2.64,.7,"rose");
      addDeskLamp(mount,m,.58,.596,2.64);addLandingLetters(mount,suite);
    }else{
      g.add(box(0.78, 0.56, 0.3, fm.creamWood, 0.35, 0.28, 2.64, false));
      g.add(box(0.82, 0.036, 0.33, fm.oak, 0.35, 0.578, 2.64, false));
      addPottedPlant(g, fm, m, 0.12, 0.596, 2.64, 0.7, "rose");
      addDeskLamp(g, m, 0.58, 0.596, 2.64);
    }

    /* ---------- 2F 西南弧形露台（户外法式咖啡桌椅，避开 x=-1.2 双开玻璃门） ---------- */
    if(suite) g.add(terraceBistro(m)); else {
      const bTop = cyl(0.28, 0.28, 0.036, fm.creamWood, -2.25, 0.52, 1.65, 14);
      bTop.castShadow = false;
      g.add(bTop);
      const bStem = cyl(0.025, 0.04, 0.47, fm.creamWood, -2.25, 0.267, 1.65, 8);
      bStem.castShadow = false;
      g.add(bStem);
      const bBase = cyl(0.18, 0.2, 0.032, fm.creamWood, -2.25, 0.016, 1.65, 10);
      bBase.castShadow = false;
      g.add(bBase);
    }
    for (const slot of seatsOf("terrace_bistro_table")) {
      if(suite) g.add(terraceChair(m,"collection_outdoor_terrace_"+slot.id,slot.x,slot.z,seatRotation(slot)));
      else addMedallionChair(g, fm, slot.x, slot.z, seatRotation(slot), fm.blush);
    }
    if (suite) {
      g.add(terraceAccents(m));
      if(m.sunlitLook) g.add(terraceTeaSetting(m),buildMalibuTerraceParty(m));
    }
  }

  /* ========================================================================
   * 3F 阁楼睡房（furn_3f，baseY = 5.55）：四人专属甜梦阁楼（对称四床＋共享床头柜＋泡泡浴＋圆窗观星角）
   * ======================================================================== */
  {
    const g = makeFloorGroup(G, "furn_3f", FLOOR_Y.f3);

    // One low-pile cream rug framing the central aisle between the four resident beds.
    const warm=suite&&atticPalette(suite);
    if(warm) addAtticRug(g,warm);
    else addRug(g,fm.rug,ATTIC_BEDROOM.rug.x,ATTIC_BEDROOM.rug.z,ATTIC_BEDROOM.rug.w,ATTIC_BEDROOM.rug.d,false);
    for(const bed of ATTIC_BEDROOM.beds){
      if(warm){
        const body=collectionBed(warm,bed.x,bed.z,bed.turn,bed.identity,true,
          bed.atticQuilt?atticQuilt(warm,bed.warm):undefined,warm.princessIvory);
        g.add(markSpatialOrigin(body,"collectionPieces.ts","attic"));
        spatialSlots?.noteFrameOccupant("room.attic.bed-"+bed.identity,body,"collectionPieces.ts");
      }
      else addFrenchBed(g,fm,bed.x,bed.z,bed.turn,fm.quilt,bed.warm?fm.blush:fm.rose,true);
    }

    if(warm){
      for(const [i,nightstand] of ATTIC_BEDROOM.nightstands.entries()){
        g.add(collectionCabinet(warm,"nightstand_b"+(i+1),nightstand.x,nightstand.z,
          .34,.325,.412,warm.princessIvory,nightstand.turn,tabletop,"porcelain"));
      }
      const [nsW,nsE]=ATTIC_BEDROOM.nightstands;
      g.add(cozyBedsideLamp(warm,"attic_bedside_lamp_w",nsW.x,.412,nsW.z,false));
      g.add(cozyBedsideLamp(warm,"attic_bedside_lamp_e",nsE.x,.412,nsE.z,true));
    }else{
      for(const ns of ATTIC_BEDROOM.nightstands) addNightstand(g,fm,m,ns.x,ns.z,true);
    }

    if(warm){
      const existing=g.children.length;
      const {tub}=addAtticBath(g,warm,tabletop);
      for(const bathObject of g.children.slice(existing))markSpatialOrigin(bathObject,"atticBath.ts","bath");
      spatialSlots?.noteFrameOccupant("room.attic.bath-floor",tub,"atticBath.ts");
    }else{
      addBookcase(g,fm,3.3,-1.95,1.15,.6,.28,-Math.PI/2,83);
      addWingbackChair(g,fm,2.48,-1.85,-Math.PI*.78,fm.linen,fm.blush);
    }

    const atticSouth=wallLinked(g,"wall_3f_s_gable");
    if(warm){
      const {bench,scope}=buildAtticWindowNook(warm);
      g.add(markSpatialOrigin(bench,"atticWindowNook.ts","attic"),markSpatialOrigin(scope,"atticWindowNook.ts","attic"));
      spatialSlots?.noteFrameOccupant("room.attic.window-bench",bench,"atticWindowNook.ts");
      atticSouth.name="attic_stars_wall_mount";
      addAtticStars(atticSouth,warm);

      // 3F 阁楼西北斜檐布草矮柜（置于电梯口与西排床位之间的留白处，随西膝墙同步显隐）
      const cab = new THREE.Group();
      cab.name = "attic_eaves_cabinet_nw";
      const len = 0.68, d = 0.24, h = 0.48;
      cab.position.set(0.35, 0, -0.82);
      cab.add(box(d, h, len, warm.princessIvory, 0, h / 2, 0, false));
      cab.add(box(d + 0.025, 0.028, len + 0.03, fm.oak, 0, h + 0.014, 0, false));
      const dw = (len - 0.08) / 2;
      for (let i = 0; i < 2; i++) {
        const dz = -len / 2 + 0.04 + (i + 0.5) * dw;
        cab.add(box(0.014, h - 0.12, dw - 0.035, warm.linen, d / 2 + 0.005, h / 2, dz, false));
        const knob = new THREE.Mesh(sphere(0.013, 6, 4), warm.brass);
        knob.position.set(d / 2 + 0.020, h * 0.62, dz + (i === 0 ? 0.035 : -0.035));
        cab.add(knob);
      }
      cab.add(box(0.14, 0.036, 0.18, fm.blush, 0, h + 0.046, -len * 0.18, false));
      cab.add(box(0.13, 0.028, 0.16, fm.linen, 0, h + 0.078, -len * 0.18, false));
      const trinket = cyl(0.032, 0.028, 0.075, fm.ceramic, 0, h + 0.065, len * 0.22, 10);
      trinket.castShadow = false;
      cab.add(trinket);
      followsWall("wall_3f_w_knee", cab);
      g.add(cab);
    }else atticSouth.add(box(.84,.34,.34,fm.creamWood,1.875,.17,2.58,false));

    // The two pendants hang directly from the ridge. The lining underside
    // is ~.131 below the ridge: inset the mounts by .011 without lifting
    // the shades or changing their drop point relative to the floor.
    const roofLinked = wallLinked(g, "roof_main");
    const ridgeMount = LAYOUT.ridgeY - .206 - FLOOR_Y.f3;
    const drop = ridgeMount - 1.72;
    addRoomPendant(roofLinked, m, "crescent", LAYOUT.ridgeX, ridgeMount, -.75, drop);
    addRoomPendant(roofLinked, m, "star", LAYOUT.ridgeX, ridgeMount, 1.15, drop);
  }

  return { groups: G, extraMaterials, extraTextures };
}
