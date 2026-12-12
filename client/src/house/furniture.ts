import { addRoomPendant, addStudioLamp } from "./roomPendants";
import { DINING_SHIFT,FIRST_FLOOR_PLAN } from "./firstFloorLayout";
import { buildLivingHearth } from "./livingHearth";
import { buildSalonAccents } from "./salonAccents";
import { addAtticCabinetDecor, addAtticDecor, addAtticRug, addAtticStars, atticPalette, atticQuilt } from "./atticDecor";
import { addAtticReadingProps, addEntryKeyDish, addLandingLetters, buildPianoNook, cozyBedsideLamp, quietBookcase } from "./interiorAccents";
import { makeTeaSteam } from "./indoorLife";
import { terraceAccents, terraceTeaSetting } from "./nearHouse";
import { buildMalibuTerraceParty } from "./malibuTerraceParty";
import { applyTopFinish,createTabletopFinishes } from "./tabletopFinishes";
import { createRugAtlas, rugUV, type RugPattern } from "./interiorTextiles";
import { plant, type PlantForm } from "./botanical";
import { createCollection, collectionBed, collectionLounge, collectionTable, collectionCabinet, collectionOutdoorChair } from "./collectionPieces";
import { addSharedStudioBoard } from "./sharedStudioBoard";
import { buildStudioStudy, STUDIO_STUDY } from "./studioDesign";
import { buildSalonDining } from "./salonDining";
import * as THREE from "three";
import { FLOOR_Y, westLowRoofY } from "./villaConfig";
import { DINING_LOW_CHAIR_PROTOTYPE, LIVING_SALON, FURNITURE_COLORS as C, SEAT_HEIGHTS, STOVE_X, seatsOf, seatRotation } from "./furnitureConfig";
import { box, cyl, type Materials } from "./materials";
import type { GroupMap } from "./shell";
import { DINING_DESIGN_IDS, DINING_DESIGN_PALETTE as D, makeVintageDiningChair,
  easedSlab, makeVintageDiningTop, makeVintageDiningLeg, makeVintageSaucer, type DiningFinish } from "./diningDesign";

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
    oak: std({ map: woodTex, color: 0xffffff, roughness: 0.72 }),
    oakDark: std({ color: C.walnutSoft, roughness: 0.76 }),
    creamWood: std({ color: C.creamWood, roughness: 0.68, emissive: 0xfff5e4, emissiveIntensity: 0.04 }),
    linen: std({ color: C.linenCream, roughness: 0.9, emissive: 0xfff0d8, emissiveIntensity: 0.05 }),
    oat: std({ color: m.sunlitLook ? 0xf1ddc7 : C.linenOat, roughness: 0.88, emissive: 0xffe8cc, emissiveIntensity: 0.05 }),
    blush: std({ color: C.blushPink, roughness: 0.86, emissive: 0xffd8e0, emissiveIntensity: 0.04 }),
    rose: std({ color: m.sunlitLook ? 0xe39ab2 : C.dustyRose, roughness: 0.84 }),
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

/** 随指定外墙或屋顶自动同步隐藏的子组（如贴墙高书架、3F 橡木屋架与吊灯）。 */
function wallLinked(parent: THREE.Group, wallName: string): THREE.Group {
  const g = new THREE.Group();
  g.userData.hideWithWall = wallName;
  parent.add(g);
  return g;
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
  rug.position.set(x, mat.userData.collectionLowPile ? Math.min(height,.004) : height, z);
  rug.receiveShadow = true;
  g.add(rug);
}

/** 法式椭圆雕花餐椅/书椅（奶油木腿＋燕麦麻软垫＋椭圆镂空靠背）。 */
function addMedallionChair(
  parent: THREE.Group, fm: FurnMats,
  x: number, z: number, rotY: number, cushionMat?: THREE.Material,
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const sh = SEAT_HEIGHTS.chair;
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
  g.add(box(0.27, 0.03, 0.27, padMat, 0, sh - 0.015, 0, false));
  // 两侧立柱＋法式椭圆背框＋软包背垫
  for (const sx of [-0.14, 0.14]) {
    g.add(cyl(0.015, 0.015, 0.32, fm.creamWood, sx, sh + 0.13, -0.155, 6));
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 8, 18), fm.creamWood);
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
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.116, 0.016, 8, 18), fm.creamWood);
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
  const p = cyl(0.17, 0.18, 0.2, mat, x, 0.1, z, 14);
  p.castShadow = false;
  parent.add(p);
  const top = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 6), mat);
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
    const hb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 7, 5), fm.creamWood);
    hb.position.set(dx, headH + 0.02, -L / 2 + 0.025);
    hb.castShadow = false;
    g.add(hb);
    const fp = cyl(0.02, 0.02, footH, fm.creamWood, dx, footH / 2, L / 2 - 0.025, 8);
    fp.castShadow = false;
    g.add(fp);
    const fb = new THREE.Mesh(new THREE.SphereGeometry(0.026, 7, 5), fm.creamWood);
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
  parent.add(box(0.32, 0.38, 0.3, fm.creamWood, x, 0.19, z, false));
  parent.add(box(0.36, 0.032, 0.34, fm.oak, x, 0.396, z, false));
  // 小拉手
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 4), m.gold);
  knob.position.set(x, 0.29, z + 0.165);
  knob.castShadow = false;
  parent.add(knob);
  if (withLamp) addDeskLamp(parent, m, x, 0.412, z);
}

/** 复古黄铜微缩台灯（暖黄灯罩＋发光体，参考 IMG_0316.JPG）。 */
function addDeskLamp(parent: THREE.Group, m: Materials, x: number, ySurface: number, z: number) {
  const base = cyl(0.055, 0.065, 0.03, m.gold, x, ySurface + 0.015, z, 10);
  base.castShadow = false;
  parent.add(base);
  const stem = cyl(0.012, 0.012, 0.14, m.gold, x, ySurface + 0.10, z, 6);
  stem.castShadow = false;
  parent.add(stem);
  const shade = cyl(0.045, 0.085, 0.1, m.lampWarm, x, ySurface + 0.22, z, 10);
  shade.castShadow = false;
  parent.add(shade);
}

/** 打开的微缩笔记本电脑（桌面高 ySurface，机身厚 0.028 零共面）。 */
function addLaptop(
  parent: THREE.Group, fm: FurnMats,
  x: number, ySurface: number, z: number, rotY: number,
) {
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

/** 墙面装饰画框（离墙面留 0.028 厚度，不与墙内皮共面）。 */
function addWallFrame(
  parent: THREE.Group, fm: FurnMats,
  x: number, y: number, z: number, w: number, h: number, rotY: number,
  artMat: THREE.Material,
) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  g.add(box(w, h, 0.03, fm.oak, 0, 0, 0.015, false));
  g.add(box(w - 0.06, h - 0.06, 0.028, artMat, 0, 0, 0.044, false));
  parent.add(g);
}

/** Props are confined to unused edges of their supporting furniture, never the interaction slots. */
function addOpenBook(parent: THREE.Group, fm: FurnMats, x:number, y:number, z:number, rot:number){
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

function addCeramicTableLamp(parent: THREE.Group, fm: FurnMats,x:number,y:number,z:number){
  const g=new THREE.Group();g.name="interior_ceramic_lamp";g.position.set(x,y,z);
  g.add(cyl(.038,.052,.019,fm.olive,0,.010,0,12));
  const vase=new THREE.Mesh(new THREE.LatheGeometry([
    new THREE.Vector2(.031,.018),new THREE.Vector2(.043,.037),new THREE.Vector2(.044,.057),
    new THREE.Vector2(.035,.083),new THREE.Vector2(.021,.101),new THREE.Vector2(.021,.114),
  ],12),fm.ceramicBlue);
  vase.castShadow=false;g.add(vase);
  const shade=cyl(.036,.067,.078,fm.linen,0,.154,0,12);
  shade.castShadow=false;g.add(shade);
  parent.add(g);
}

function addStudioDeskBits(parent:THREE.Group,fm:FurnMats,station:typeof STUDIO_STUDY.stations[number]){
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
    const handle=new THREE.Mesh(new THREE.TorusGeometry(.015,.0035,5,12),tint);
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

function picturePrint(seed:number){
  return makeCanvasTex(128,(g,s)=>{
    g.fillStyle="#ded4c8";g.fillRect(0,0,s,s);
    g.fillStyle="#eee6d9";g.fillRect(8,8,s-16,s-16);
    if(seed===0){
      const layers=["#c1c6bc","#a2afa4","#83988a"];
      for(const [i,color] of layers.entries()){
        const y=62+i*11;g.fillStyle=color;g.beginPath();g.moveTo(13,y);
        g.bezierCurveTo(37,y-22+i*3,66,y+13,115,y-4-i*2);
        g.lineTo(115,105);g.lineTo(13,105);g.closePath();g.fill();
      }
      g.fillStyle="#bd9589";g.beginPath();g.arc(88,42,9,0,Math.PI*2);g.fill();
    }else{
      for(const [i,angle] of [-.43,0,.43].entries()){
        g.save();g.translate(64,95);g.rotate(angle);g.strokeStyle="#88927b";g.lineWidth=2;
        g.beginPath();g.moveTo(0,0);g.bezierCurveTo(-4,-10,4,-36,0,-56+i*3);g.stroke();
        for(const sign of [-1,1]){
          g.fillStyle=i===1?"#98a08a":"#b58899";g.beginPath();g.moveTo(0,-29);
          g.bezierCurveTo(sign*11,-36,sign*13,-40,sign*14,-43);
          g.bezierCurveTo(sign*6,-42,sign*2,-35,0,-29);g.fill();
        }g.restore();
      }
    }
  });
}

/* ==================== 主入口：按楼层搭建全部室内软装 ==================== */

export function buildFurniture(m: Materials, preview?: { lowDiningChair?: boolean; diningDesign?: boolean; salonDining?: boolean; studioDesign?: boolean; fullCollection?: boolean }): {
  groups: GroupMap;
  extraMaterials: THREE.Material[];
  extraTextures: THREE.Texture[];
} {
  if (preview?.fullCollection) preview = {...preview, salonDining:true, studioDesign:true};
  const { fm, extraMaterials, extraTextures } = createFurnMats(m);
  const diningFinish = preview?.diningDesign ? makeDiningFinish(extraMaterials, extraTextures) : undefined;
  const suite = preview?.fullCollection ? createCollection(extraMaterials,extraTextures) : undefined;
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
  const art=suite?[0,1].map((seed)=>{
    const map=picturePrint(seed);extraTextures.push(map);
    const mat=new THREE.MeshStandardMaterial({map,roughness:1});extraMaterials.push(mat);return mat;
  }):undefined;
  fm.collection = suite;
  const G: GroupMap = {};

  /* ========================================================================
   * 1F 软装（furn_1f，baseY = 0.45）：厨房＋客厅＋餐厅＋花房＋茶室
   * ======================================================================== */
  {
    const g = makeFloorGroup(G, "furn_1f", FLOOR_Y.f1);

    /* ---------- 1F 厨房（西北 x -3.525~-0.46, z -2.825~0.44） ---------- */
    // 1. 北墙法式奶油白橱柜（x -3.45~-0.55, z -2.79~-2.25, 高 0.62）
    g.add(box(2.9, 0.56, 0.54, fm.creamWood, -2.0, 0.28, -2.52, true));
    // 沿灶台与水槽边缘分段。v19 两扇北窗下只留低柜和水槽。
    for(const [x,w] of [[-3.365,.17],[-2.69,.26],[-1.205,1.31]] as const){
      const board=box(w,.06,.56,fm.oak,x,.59,-2.51,false);
      board.name="kitchen_honed_worktop";
      if(suite&&tabletop)applyTopFinish(board,tabletop,"honed-cream",{x0:-3.45,x1:-.55,z0:-2.79,z1:-2.23});
      g.add(board);
    }
    // 农舍白色陶瓷水槽（x -2.56~-1.86，居中 x=-2.21 正对厨房北窗 w1f_n_kitchen1）
    g.add(box(0.7, 0.08, 0.56, fm.ceramic, -2.21, 0.6, -2.51, false));
    g.add(box(0.58, 0.03, 0.42, fm.oat, -2.21, 0.655, -2.51, false)); // 槽底微凹视觉
    // 黄铜复古水龙头
    const faucet = cyl(0.014, 0.014, 0.16, fm.brass, -2.21, 0.72, -2.72, 6);
    faucet.castShadow = false;
    g.add(faucet);
    const spout = cyl(0.012, 0.012, 0.1, fm.brass, -2.21, 0.78, -2.67, 6);
    spout.rotation.x = Math.PI / 2;
    spout.castShadow = false;
    g.add(spout);

    // v19 仅最西墙垛 x=-3.40~-2.70 可挂柜。烟机、吊柜与灶台同轴，不遮窗。
    g.add(box(0.46, 0.06, 0.56, fm.oakDark, STOVE_X, 0.59, -2.51, false));
    for (const dx of [-0.11, 0.11]) {
      for (const z of [-2.6, -2.42]) {
        const burner = cyl(0.06, 0.06, 0.03, fm.copper, STOVE_X + dx, 0.635, z, 8);
        burner.castShadow = false;
        g.add(burner);
      }
    }
    // 铜锅和珐琅壶随灶眼对齐。
    g.add(cyl(0.11, 0.1, 0.08, fm.copper, STOVE_X - 0.11, 0.69, -2.42, 12));
    const panHandle = cyl(0.012, 0.012, 0.16, fm.brass, STOVE_X + 0.05, 0.71, -2.42, 6);
    panHandle.rotation.z = Math.PI / 2;
    panHandle.castShadow = false;
    g.add(panHandle);
    g.add(cyl(0.085, 0.1, 0.12, fm.ceramicBlue, STOVE_X + 0.11, 0.71, -2.6, 12));
    const kitchenNorth = wallLinked(g, "wall_1f_n_w");
    // Solid pier between the two arched kitchen windows. Bind these directly
    // to the existing furniture batches so a lowered wall leaves no sconce.
    const taskX=-1.565;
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
    kitchenNorth.add(box(0.56, 0.16, 0.42, fm.creamWood, STOVE_X, 1.46, -2.58, false));
    kitchenNorth.add(box(0.58, 0.036, 0.44, fm.oak, STOVE_X, 1.362, -2.58, false));
    kitchenNorth.add(box(0.66, 0.56, 0.3, fm.creamWood, STOVE_X, 1.82, -2.64, false));
    kitchenNorth.add(box(0.68, 0.036, 0.32, fm.oak, STOVE_X, 2.118, -2.64, false));

    if(suite){
      for(const [x,w] of [[-3.08,.53],[-2.41,.49],[-1.85,.49],[-1.28,.50],[-.78,.37]] as const){
        g.add(box(w,.38,.013,suite.sage,x,.319,-2.248,false));
        for(const side of [-1,1]){
          g.add(box(w-.048,.006,.003,suite.cream,x,.319+side*.159,-2.240,false));
          g.add(box(.006,.315,.003,suite.cream,x+side*(w/2-.025),.319,-2.240,false));
        }
        for(const dx of [-.055,.055])g.add(box(.018,.018,.014,suite.brass,x+dx,.460,-2.231,false));
        g.add(box(.11,.014,.012,suite.brass,x,.46,-2.222,false));
      }
      kitchenNorth.add(box(.548,.39,.011,suite.sage,STOVE_X,1.821,-2.484,false));
      kitchenNorth.add(box(.48,.335,.004,suite.cream,STOVE_X,1.821,-2.477,false));
      kitchenNorth.add(box(.16,.018,.014,suite.brass,STOVE_X,1.708,-2.465,false));
    }

    // 2. 冰箱收至 v14 的 z=-1.625~-1.025，灶前留出站位，南端不压侧门。
    const kitchenWest = wallLinked(g, "wall_1f_w");
    kitchenWest.add(box(0.56, 1.46, 0.6, fm.ceramic, -3.21, 0.73, -1.325, true));
    kitchenWest.add(box(0.03, 0.03, 0.56, fm.oat, -2.915, 0.96, -1.325, false));
    kitchenWest.add(box(0.03, 0.22, 0.03, m.gold, -2.915, 1.16, -1.12, false));
    kitchenWest.add(box(0.03, 0.18, 0.03, m.gold, -2.915, 0.76, -1.12, false));

    // 3. 中央原木法式岛台（IMG_0316.JPG 灵魂！x -2.25~-1.35, z -1.35~-0.75, 高 0.58）
    if(suite) g.add(collectionTable(suite,"island",-1.8,-1.05,.9,.6,.58,"island",tabletop)); else {
      g.add(box(0.9, 0.06, 0.6, fm.oak, -1.8, 0.55, -1.05, true)); // 厚实蜂蜜木台面
      for (const dx of [-0.4, 0.4]) {
        for (const dz of [-0.25, 0.25]) {
          g.add(box(0.06, 0.52, 0.06, fm.oak, -1.8 + dx, 0.26, -1.05 + dz, false));
        }
      }
      g.add(box(0.74, 0.036, 0.5, fm.oak, -1.8, 0.16, -1.05, false)); // 下层置物格
    }
    // 下层藤编收纳篮 ×2
    g.add(box(0.28, 0.15, 0.34, fm.oat, -2.02, 0.253, -1.05, false));
    g.add(box(0.28, 0.15, 0.34, fm.oat, -1.58, 0.253, -1.05, false));
    // 台面面包篮与新鲜法棍面包（IMG_0316.JPG 细节）
    g.add(box(0.26, 0.07, 0.2, fm.oat, -1.72, 0.615, -1.05, false));
    const bread1 = cyl(0.032, 0.032, 0.22, fm.bread, -1.75, 0.67, -1.05, 8);
    bread1.rotation.z = Math.PI / 2.6;
    bread1.castShadow = false;
    g.add(bread1);
    const bread2 = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), fm.bread);
    bread2.scale.set(1.2, 0.75, 1);
    bread2.position.set(-1.67, 0.665, -1.03);
    bread2.castShadow = false;
    g.add(bread2);
    // 砧板＋小陶碗
    g.add(box(0.22, 0.028, 0.16, fm.oakDark, -2.04, 0.594, -1.05, false));

    // 4. 法式瓶罐多层开放储物架（IMG_0316.JPG 标志性细节！贴花房北隔断北侧 x -2.45~-1.45, z 0.14~0.41）
    g.add(box(1.0, 0.04, 0.26, fm.creamWood, -1.95, 0.02, 0.275, false));
    for (const sx of [-2.43, -1.47]) g.add(box(0.04, 1.24, 0.26, fm.creamWood, sx, 0.66, 0.275, false));
    for (const sy of [0.34, 0.68, 1.02, 1.296]) {
      g.add(box(sy > 1.2 ? 1 : 0.92, 0.032, 0.26, fm.creamWood, -1.95, sy, 0.275, false));
    }
    // 隔板上的玻璃罐／调味罐／收纳篮
    for (let row = 0; row < 3; row++) {
      const baseY = [0.356, 0.696, 1.036][row]!;
      for (let i = 0; i < 4; i++) {
        const jx = -2.3 + i * 0.22;
        const jh = 0.11 + ((row + i) % 3) * 0.025;
        const jMat = (row + i) % 3 === 0 ? fm.ceramic : (row + i) % 3 === 1 ? fm.blush : fm.oat;
        const jar = cyl(0.042, 0.044, jh, jMat, jx, baseY + jh / 2, 0.27, 8);
        jar.castShadow = false;
        g.add(jar);
        const lid = cyl(0.036, 0.036, 0.028, fm.oak, jx, baseY + jh + 0.014, 0.27, 8);
        lid.castShadow = false;
        g.add(lid);
      }
    }
    // 厨房暖色地毯＋顶挂黄铜小吊灯
    if(!suite)addRug(g, fm.kitchenMat, -1.8, -1.75, 1.5, 0.72, false); // expose the new checker floor
    const slabPendants = wallLinked(g, "slab_2f");
    slabPendants.name = "slab_2f_pendants";
    const ceilingY = (FLOOR_Y.f2 - 0.12) - FLOOR_Y.f1 + 0.005;
    addRoomPendant(slabPendants, m, "macaron-kitchen", -1.8, ceilingY, -1.05, 0.36);

    /* ---------- 1F 客厅与玄关（x -1.1~1.6, z -0.6~2.825） ---------- */
    const setting=LIVING_SALON;
    const sofaYaw=seatRotation(setting.sofa);
    // 1. 客厅暖米色编织大地毯（铺在沙发与茶几下）
    if (diningFinish || designedRug) {
      // Keep the adjacent rug footprint, but lay the textile almost flush:
      // the old 0.03H overlay visibly sliced through a nearby chair foot.
      const rug = designedRug ?? fm.rug.clone();
      rug.polygonOffset = true; rug.polygonOffsetFactor = -1; rug.polygonOffsetUnits = -1;
      rug.userData.noShadow = true; // retain the dedicated offset when batching
      if(!designedRug)extraMaterials.push(rug);
      addRug(g, rug, setting.rug.x, setting.rug.z, setting.rug.w, setting.rug.d, false, 0.003, designedRug?"living":undefined);
    } else addRug(g, fm.rug, setting.rug.x, setting.rug.z, setting.rug.w, setting.rug.d, false);
    // 2. 右侧格纹沙发朝北向壁炉，茶几与地毯保持同组，中央留空。
    if(suite) g.add(collectionLounge(suite,setting.sofa.x,setting.sofa.z,sofaYaw,"shared",true)); else {
      {
        const sf = new THREE.Group();
        sf.name="living_sofa_legacy";
        sf.position.set(setting.sofa.x,0,setting.sofa.z);
        sf.rotation.y=sofaYaw+Math.PI; // legacy seat front was modeled along local -Z
        // 4 条矮木腿
        for (const dx of [-0.56, 0.56]) {
          for (const dz of [-0.24, 0.24]) {
            const leg = cyl(0.024, 0.018, 0.09, fm.oakDark, dx, 0.045, dz, 7);
            leg.castShadow = false;
            sf.add(leg);
          }
        }
        // 底座＋双座软垫（顶面 y = SEAT_HEIGHTS.sofa = 0.30）
        sf.add(box(1.26, 0.13, 0.56, fm.linen, 0, 0.155, 0, true));
        for (const dx of [-0.27, 0.27]) {
          sf.add(box(0.52, 0.08, 0.42, fm.creamWood, dx, 0.26, -0.065, false));
        }
        // 靠背和两侧圆润扶手（旧几何的前方为局部 -Z）
        sf.add(box(1.07, 0.46, 0.13, fm.linen, 0, 0.45, 0.23, false));
        for (const s of [-1, 1]) {
          sf.add(box(0.11, 0.215, 0.56, fm.linen, s * 0.59, 0.3275, 0, false));
          const roll = cyl(0.055, 0.055, 0.56, fm.linen, s * 0.59, 0.435, 0, 10);
          roll.rotation.x = Math.PI / 2;
          roll.castShadow = false;
          sf.add(roll);
        }
        // 3 个淡粉、燕麦与奶油黄抱枕
        const c1 = box(0.22, 0.18, 0.08, fm.blush, -0.36, 0.39, 0.1, false);
        c1.rotation.x = 0.2;
        c1.rotation.y = 0.2;
        sf.add(c1);
        const c2 = box(0.22, 0.18, 0.08, fm.oat, 0.36, 0.39, 0.1, false);
        c2.rotation.x = 0.2;
        c2.rotation.y = -0.2;
        sf.add(c2);
        const c3 = box(0.2, 0.16, 0.075, fm.butter, 0, 0.38, 0.11, false);
        c3.rotation.x = 0.22;
        sf.add(c3);
        g.add(sf);
      }
    }
    // 3. 旋转并略向内移椭圆茶几，连同原摆件一起保持原有支撑。
    const coffee=new THREE.Group();
    coffee.name="living_coffee_arrangement";
    coffee.position.set(setting.coffee.x,0,setting.coffee.z);
    coffee.rotation.y=setting.coffee.rotation;
    g.add(coffee);
    if(suite) coffee.add(collectionTable(suite,"living_coffee",0,0,.88,.48,.30,"oval",tabletop)); else {
      const coffeeTop = cyl(0.44, 0.44, 0.045, fm.oak, 0, 0.2775, 0, 18);
      coffeeTop.scale.z = 0.24 / 0.44;
      coffee.add(coffeeTop);
      for (const dx of [-0.36, 0.36]) {
        for (const dz of [-0.2, 0.2]) {
          const leg = cyl(0.018, 0.014, 0.255, fm.creamWood, dx * 0.44 / 0.575, 0.1275, dz * 0.24 / (0.46 * 0.82), 7);
          leg.castShadow = false;
          coffee.add(leg);
        }
      }
    }
    coffee.add(box(0.26, 0.028, 0.2, fm.ceramic, -.14, 0.314, 0, false));
    const tpot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), fm.blush);
    tpot.position.set(-.14, 0.37, 0);
    tpot.castShadow = false;
    coffee.add(tpot);
    if(suite){
      addCeramicTableLamp(coffee,fm,.186,.300,.026);
      const book=setting.journal;
      addOpenBook(coffee,fm,book.x,book.y,book.z,book.rotation);
    }else{
      const vase = cyl(0.025, 0.038, 0.11, fm.ceramicBlue, .18, 0.355, .02, 8);
      vase.castShadow = false;
      coffee.add(vase);
      const flw = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 5), m.shutterPink);
      flw.position.set(.18, 0.43, .02);
      flw.castShadow = false;
      coffee.add(flw);
    }

    // 4. 将原石材壁炉整体平移至东北实墙，台面、炉膛与炉火不改。
    const hearthFinish=(color:number)=>{
      const mat=new THREE.MeshStandardMaterial({color,roughness:.91});extraMaterials.push(mat);return mat;
    };
    g.add(buildLivingHearth({cream:m.trim,trim:m.windowTrim,creamShadow:fm.creamWood,
      clay:hearthFinish(0x8f644a),wood:hearthFinish(0x594036),soot:hearthFinish(0x34292a),
      inner:hearthFinish(0x483436),lining:hearthFinish(0xceab96),mortar:hearthFinish(0xe1c2ac),gilt:m.gold}));

    // 5. 玄关小圆地毯＋南墙东侧窄边柜（留出主门 x 0.025~1.075 完整进门缓冲）
    if(designedRug)addRug(g,designedRug,.55,2.28,.65,.47,false,.003,"entry");
    else addRug(g, fm.rug, 0.55, 2.28, 0.82, 0.58, true);
    const entry=FIRST_FLOOR_PLAN.entry;
    if(suite)g.add(collectionCabinet(suite,"entry",entry.x,entry.z,entry.w,entry.d,entry.h,suite.cream,Math.PI,tabletop,"satin-ash"));
    else{
      g.add(box(entry.w-.02,entry.h-.036,entry.d-.03,fm.creamWood,entry.x,(entry.h-.036)/2,entry.z,false));
      g.add(box(entry.w,.036,entry.d,fm.oak,entry.x,entry.h-.018,entry.z,false));
    }
    addDeskLamp(g,m,entry.x-.245,entry.h,entry.z);
    addPottedPlant(g,fm,m,entry.x+.265,entry.h,entry.z,.72,"olive");
    if(suite)addEntryKeyDish(g,suite,entry.x+.04,entry.h,entry.z+.02);
    addRoomPendant(slabPendants,m,"rose-crystal",setting.coffee.x,ceilingY,setting.coffee.z,.38);

    // Keep furniture models, plates, chairs and fitting geometry in one
    // rigid translation from the approved dining fixture.
    const dining=new THREE.Group();dining.name="f1_adjacent_kitchen_dining";
    if(!(preview?.lowDiningChair||preview?.diningDesign)) dining.position.set(DINING_SHIFT.x,0,DINING_SHIFT.z);
    g.add(dining);
    if (preview?.salonDining) {
      const salon = buildSalonDining(tabletop,"round");
      dining.add(salon.group);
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
        dining.add(easedSlab(.232,1.12,.006,.015,.001,fm.blush,2.505,.566,-.15));
        for(const dx of [-.103,.103]) dining.add(box(.002,.001,1.08,fm.linen,2.505+dx,.5665,-.15,false));
      } else dining.add(box(0.28, 0.028, 1.18, fm.blush, 2.505, 0.574, -0.15, false));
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
            top:rose ? seat.top : SEAT_HEIGHTS.chair,
            padWidth:rose ? seat.width : .27, padDepth:rose ? seat.depth : .27,
            frameWidth:rose ? frame.width : .36, frameDepth:rose ? frame.depth : .36,
          }, diningFinish);
          chair.name = rose ? "dining_low_chair_prototype" : "dining_sage_bistro_chair";
          dining.add(chair);
        } else if (isPrototype) addPrototypeLowDiningChair(dining, fm);
        else addMedallionChair(dining, fm, slot.x, slot.z, seatRotation(slot));
      }
    }
    // Replace only the former spare east console, retaining the entry drawer.
    const roomAccents=buildSalonAccents();
    g.add(...roomAccents.objects);
    extraMaterials.push(...roomAccents.materials);
    const diningCenter=FIRST_FLOOR_PLAN.dining;
    addRoomPendant(slabPendants,m,"rose-bouquet",diningCenter.x,ceilingY,diningCenter.z,.36);

    /* ---------- 1F 西南玻璃花房（圆心 (-1.2, 0.5), R=2.38，东口 x=-1.2 畅通） ---------- */
    if(!suite)addRug(g, fm.rug, -2.18, 1.68, 1.15, 1.15, true); // expose the flagstones
    if(suite) g.add(collectionLounge(suite,-2.25,1.65,Math.PI*.25,"gemini"));
    else addWingbackChair(g, fm, -2.25, 1.65, Math.PI * 0.25, fm.linen, fm.sage);
    // 花房圆茶几（不挡入口）
    if(suite) g.add(collectionTable(suite,"sunroom",-1.57,2.08,.48,.48,.436,"petal",tabletop)); else {
      const sTblTop = cyl(0.24, 0.24, 0.036, fm.oak, -1.57, 0.418, 2.08, 14);
      sTblTop.castShadow = false;
      g.add(sTblTop);
      const sTblLeg = cyl(0.03, 0.045, 0.4, fm.creamWood, -1.57, 0.2, 2.08, 8);
      sTblLeg.castShadow = false;
      g.add(sTblLeg);
    }
    // 弧形玻璃内侧错落盆栽群（绝不挡住东口 x=-1.2）
    addPottedPlant(g, fm, m, -3.05, 0, 0.98, 1.18, "fern");
    addPottedPlant(g, fm, m, -2.85, 0, 1.88, 1.0, "iris");
    addPottedPlant(g, fm, m, -1.98, 0, 2.52, 0.95, "olive");
    addPottedPlant(g, fm, m, -2.55, 0, 0.82, 0.78, "rose");

    /* ---------- 1F 北面茶室（x 0.08~3.52, z -5.07~-2.98，浅奶油木色系，中间通廊畅通） ---------- */
    // v13 西侧茶席，东边 x=2.0~3.025 整段保留给南北通廊。
    if(designedRug)addRug(g,designedRug,1.1,-4,1.46,1.01,false,.003,"tea");
    else addRug(g, fm.rug, 1.1, -4, 1.8, 1.18);
    if(suite) g.add(collectionTable(suite,"tea",1.1,-4,.90,.60,.28,"oval",tabletop)); else {
      g.add(box(0.9, 0.045, 0.6, fm.oak, 1.1, 0.2575, -4, true));
      for (const dx of [-0.39, 0.39]) {
        for (const dz of [-0.24, 0.24]) {
          g.add(box(0.055, 0.235, 0.055, fm.oak, 1.1 + dx, 0.1175, -4 + dz, false));
        }
      }
    }
    // 瓷茶壶＋茶杯
    const teaPot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), fm.ceramic);
    teaPot.position.set(1.02, 0.33, -4);
    teaPot.castShadow = false;
    g.add(teaPot);
    for (const [cx, cz] of [[1.23, -4.13], [1.23, -3.87]] as const) {
      const cup = cyl(0.028, 0.022, 0.045, fm.blush, cx, 0.303, cz, 8);
      cup.castShadow = false;
      g.add(cup);
      // One breathable wisp at the visible front cup, not the opaque teapot lid.
      if(suite&&cz===-3.87)g.add(makeTeaSteam(cx,cup.position.y+.0225,cz));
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
    if(suite) g.add(collectionCabinet(suite,"tea",3.26,-4,.89,.46,.636,suite.sage,-Math.PI/2,tabletop,"honed-cream")); else {
      g.add(box(0.43, 0.6, 0.86, fm.creamWood, 3.26, 0.3, -4, false));
      g.add(box(0.47, 0.036, 0.9, fm.oak, 3.26, 0.618, -4, false));
    }
    addPottedPlant(g, fm, m, 3.3, 0, -4.8, 1, "olive");
    const teaCaddy = cyl(0.055, 0.055, 0.13, fm.sage, 3.26, 0.701, -3.78, 8);
    teaCaddy.castShadow = false;
    g.add(teaCaddy);
  }

  /* ========================================================================
   * 2F 软装（furn_2f，baseY = 3.00）：4人工作室＋书房＋卧室A＋走廊＋弧形露台
   * ======================================================================== */
  {
    const g = makeFloorGroup(G, "furn_2f", FLOOR_Y.f2);

    /* ---------- 2F 西侧 4 人工作室（IMG_0316.JPG 核心房间！） ---------- */
    // 1. 面对面 2+2 法式工作长桌（x -2.55~-0.75, z -1.55~-0.65, 高 0.56）
    if (preview?.studioDesign) {
      const studio=buildStudioStudy(tabletop);
      if(suite && designedRug){
        // One transform carries the whole studio including any local motion rigs.
        studio.group.position.set(-.120,.003,-.032);
        addRug(g,designedRug,-1.77,-1.199,2.44,2.478,false,.003,"workroom");
      }
      g.add(studio.group);
      extraMaterials.push(...studio.materials);
      const {x,top,z}=STUDIO_STUDY.table;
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
      g.add(quietBookcase(suite,"studio_low_cream_storage",-1.67,-2.61,0,false));
    }else{
      addBookcase(studioNorth, fm, -3.14, -2.63, 0.68, 2.02, 0.3, 0, 11);
      addBookcase(studioNorth, fm, -0.03, -2.63, 0.7, 2.02, 0.3, 0, 23);
      addBookcase(g, fm, -1.6, -2.63, 2.25, 0.56, 0.28, 0, 37);
    }

    // 3. 西南角阅读休闲单椅＋针织圆脚凳＋编织圆地毯（还原 IMG_0316.JPG 右下角！）
    if(!suite)addRug(g, fm.rug, -2.85, -0.22, 1.01, 1.01, true);
    if(suite){
      // Face the terrace; keep the bedroom opening clear from z=1.85.
      const nook=new THREE.Group();nook.name="terrace_reading_pair";nook.position.y=.003;g.add(nook);
      if(designedRug)addRug(g,designedRug,.715,.978,1.085,1.655,false,.003,"study");
      nook.add(collectionLounge(suite,.850,.540,-Math.PI/2+.16,"gpt"));
      nook.add(collectionLounge(suite,.915,1.425,-Math.PI/2-.19,"chii"));
      nook.add(collectionTable(suite,"study",1.025,.978,.36,.36,.457,"petal",tabletop));
      addDeskLamp(nook,m,1.025,.457,.978);
      addPouf(nook,fm,.385,1.316,fm.linen);
      nook.add(easedSlab(.319,.319,.009,.08,.002,suite.rose,.385,.253,1.316));
    }
    else addWingbackChair(g, fm, -3.05, -0.2, Math.PI * 0.3, fm.linen, fm.blush);
    if(!suite)addPouf(g, fm, -2.42, preview?.studioDesign ? STUDIO_STUDY.poufZ : 0.04, fm.linen);

    // 4. 工作室南墙共享白板：留出便签区、涂鸦区，随原墙剖视隐藏。
    const studioFrame = wallLinked(g, "wall_2f_s");
    studioFrame.name = "studio_wall_frame";
    extraMaterials.push(...addSharedStudioBoard(studioFrame,m).materials);
    g.add(box(0.28, 0.24, 0.28, fm.oat, suite?-3.20:-.92, .12, suite?-.17:.14, false));
    addPottedPlant(g, fm, m, -3.28, 0, -2.18, 0.82, "iris");
    const studioPendant = wallLinked(g, "roof_main");
    studioPendant.name = "west_roof_pendant";
    // The west studio has no 3F slab. Extend the rod into the roof lining;
    // keep the lantern itself near its former height.
    const studioMountY = westLowRoofY(suite?-1.132:-1.1) - 0.10 - FLOOR_Y.f2;
    addRoomPendant(studioPendant, m, "brass-bud", suite?-1.77:-1.65, studioMountY, suite?-1.132:-1.1, studioMountY - 2.05);

    /* ---------- 2F 东北书房／阅读角（x 1.45~3.525, z -2.825~-0.45） ---------- */
    if(suite)g.add(quietBookcase(suite,"study_low_cream_storage",2.37,-2.61,0,false));
    else{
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

    /* ---------- 2F 东南卧室 A（2 张普通单人床 Life_Sleep，避开移门与南阳台门） ---------- */
    if(designedRug){
      addRug(g,designedRug,2.004,.962,.80,1.94,false,.003,"twin");
    }else addRug(g, fm.rug, 2.15, 0.96, 0.85, 1.6, false);
    // 床头朝东（rotY = -Math.PI / 2 使 local -Z 指向 +X 东墙）
    if(suite) g.add(collectionBed(suite,2.93,.40,-Math.PI/2,"chii",false));
    else addFrenchBed(g, fm, 2.93, 0.4, -Math.PI / 2, fm.quilt, fm.blush, false);
    if(suite) g.add(collectionBed(suite,2.93,1.53,-Math.PI/2,"gemini",true));
    else addFrenchBed(g, fm, 2.93, 1.53, -Math.PI / 2, fm.quilt, fm.sage, true); // 东南窗下用低床头，含圆珠高 0.63 < 窗台 0.65
    if(suite){
      g.add(collectionCabinet(suite,"nightstand_a",3.3,0.96,.34,.325,.412,suite.member.chii.wood));
      addDeskLamp(g,m,3.3,.412,0.96);
    }else addNightstand(g, fm, m, 3.3, 0.96, true);
    const bedroomFrame = wallLinked(g, "part_2f_int");
    bedroomFrame.name = "bedroom_wall_frame";
    addWallFrame(bedroomFrame, fm, 1.424, 1.35, 0.75, 0.36, 0.44, Math.PI / 2, art?.[1]??fm.blush);
    const bedroomPendant = wallLinked(g, "slab_3f");
    bedroomPendant.name = "slab_3f_pendant";
    addRoomPendant(bedroomPendant, m, "princess-bow", 2.45, (FLOOR_Y.f3 - 0.12) - FLOOR_Y.f2 + 0.005, 0.96, 0.38);

    // The upright now faces west from the former low-cabinet bay; no new interaction slot.
    if(suite){
      const {piano,bench}=buildPianoNook(suite,fm.oakDark);
      g.add(piano,bench);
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
    if(suite) g.add(collectionTable(suite,"terrace",-2.25,1.65,.56,.56,.538,"metal")); else {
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
      if(suite) g.add(collectionOutdoorChair(suite,"terrace_"+slot.id,slot.x,slot.z,seatRotation(slot),slot.facingDeg===90?"chii":"gemini"));
      else addMedallionChair(g, fm, slot.x, slot.z, seatRotation(slot), fm.blush);
    }
    addPottedPlant(g, fm, m, -3.15, 0, 0.95, 0.85, "iris");
    addPottedPlant(g, fm, m, -1.65, 0, 2.58, 0.8, "fern");
    if (suite) {
      g.add(terraceAccents(m));
      if(m.sunlitLook) g.add(terraceTeaSetting(m),buildMalibuTerraceParty(m));
    }
  }

  /* ========================================================================
   * 3F 阁楼卧室 B（furn_3f，baseY = 5.55）：对称双床＋矮书柜＋单椅＋双暖光吊灯
   * ======================================================================== */
  {
    const g = makeFloorGroup(G, "furn_3f", FLOOR_Y.f3);

    // One low-pile cream rug, rather than four scattered mats. Bed transforms/contact stay put.
    const warm=suite&&atticPalette(suite);
    if(warm) addAtticRug(g,warm);
    else addRug(g,fm.rug,1.875,.84,1.54,2.01,false);
    if(warm) g.add(collectionBed(warm,.87,.60,Math.PI/2,"gpt",true,atticQuilt(warm,true)));
    else addFrenchBed(g,fm,.87,.60,Math.PI/2,fm.quilt,fm.blush,true);
    if(warm) g.add(collectionBed(warm,2.93,.60,-Math.PI/2,"grok",true,atticQuilt(warm,false)));
    else addFrenchBed(g,fm,2.93,.60,-Math.PI/2,fm.quilt,fm.rose,true);

    if(warm){
      g.add(collectionCabinet(warm,"nightstand_b1",.52,1.24,.34,.325,.412,warm.cream));
      g.add(collectionCabinet(warm,"nightstand_b2",3.28,1.24,.34,.325,.412,warm.cream));
      g.add(cozyBedsideLamp(warm,"attic_bedside_lamp_gpt",.52,.412,1.24,false));
      g.add(cozyBedsideLamp(warm,"attic_bedside_lamp_grok",3.28,.412,1.24,true));
    }else{
      addNightstand(g,fm,m,.52,1.24,true);addNightstand(g,fm,m,3.28,1.24,true);
    }

    addBookcase(g,fm,3.3,-1.95,1.15,.6,.28,-Math.PI/2,83);
    if(warm){
      addAtticReadingProps(g,warm);
      g.add(collectionLounge(warm,2.48,-1.85,-Math.PI*.78,"grok",false,true));
      addAtticDecor(g,warm);
    }else addWingbackChair(g,fm,2.48,-1.85,-Math.PI*.78,fm.linen,fm.blush);

    const atticSouth=wallLinked(g,"wall_3f_s_gable");
    if(warm){
      g.add(collectionCabinet(warm,"attic_bench",1.875,2.58,.84,.34,.34,warm.cream,Math.PI,tabletop));
      addAtticCabinetDecor(g,warm);
      atticSouth.name="attic_stars_wall_mount";
      addAtticStars(atticSouth,warm);
    }else atticSouth.add(box(.84,.34,.34,fm.creamWood,1.875,.17,2.58,false));

    // 3F 阁楼橡木人字屋架＋两盏暖黄铜吊灯（参考 IMG_0316 2.JPG；绑定 roof_main，藏屋顶时同步隐藏绝不悬空！）
    const roofLinked = wallLinked(g, "roof_main");
    for (const tz of [-1.65, 0.0, 1.65]) {
      // 水平拉梁（rel y = 1.68 → world y = 7.23）
      roofLinked.add(box(1.38, 0.08, 0.08, fm.oakDark, 1.875, 1.68, tz, false));
      // 脊梁小立柱
      roofLinked.add(box(0.07, 0.62, 0.07, fm.oakDark, 1.875, 2.02, tz, false));
    }
    // 纵向脊梁
    roofLinked.add(box(0.09, 0.09, 4.6, fm.oakDark, 1.875, 2.28, 0, false));
    // IMG_0316.JPG 3F 标志性屋脊双暖光吊灯（沿屋脊 x=1.875 悬垂）
    addRoomPendant(roofLinked, m, "crescent", 1.875, 2.24, -0.75, 0.52);
    addRoomPendant(roofLinked, m, "star", 1.875, 2.24, 1.15, 0.52);
  }

  return { groups: G, extraMaterials, extraTextures };
}
