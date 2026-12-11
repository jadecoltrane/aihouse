import * as THREE from "three";
import { FLOOR_Y } from "./villaConfig";
import { box, cyl, type Materials } from "./materials";
import { FURNITURE_COLORS as C } from "./furnitureConfig";
import type { GroupMap } from "./shell";

/* ---------- 程序化家具贴图（温暖木纹 / 编织地毯 / 法式厨房花砖垫 / 碎花被面） ---------- */

function makeCanvasTex(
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
  cork: THREE.MeshStandardMaterial;
  rug: THREE.MeshStandardMaterial;
  kitchenMat: THREE.MeshStandardMaterial;
  quilt: THREE.MeshStandardMaterial;
  lampGlow: THREE.MeshStandardMaterial;
  books: THREE.MeshStandardMaterial[];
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
    oat: std({ color: C.linenOat, roughness: 0.88, emissive: 0xffe8cc, emissiveIntensity: 0.05 }),
    blush: std({ color: C.blushPink, roughness: 0.86, emissive: 0xffd8e0, emissiveIntensity: 0.04 }),
    rose: std({ color: C.dustyRose, roughness: 0.84 }),
    sage: std({ color: C.sageFabric, roughness: 0.88 }),
    butter: std({ color: C.butterYellow, roughness: 0.86 }),
    brass: std({ color: C.brassAntique, roughness: 0.35, metalness: 0.35 }),
    copper: std({ color: C.copperWarm, roughness: 0.32, metalness: 0.4 }),
    ceramic: std({ color: C.ceramicCream, roughness: 0.35 }),
    ceramicBlue: std({ color: C.ceramicBlue, roughness: 0.4 }),
    terracotta: std({ color: C.terracotta, roughness: 0.82 }),
    olive: std({ color: C.oliveLeaf, roughness: 0.88 }),
    bread: std({ color: C.breadCrust, roughness: 0.85 }),
    laptop: std({ color: C.laptopSilver, roughness: 0.32, metalness: 0.35 }),
    screen: std({ color: C.screenGlow, emissive: 0xffdfa8, emissiveIntensity: 0.65, roughness: 0.2 }),
    cork: std({ color: C.corkWarm, roughness: 0.92 }),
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

/* ---------- 精细法式家具构件助手（全件严守 ≥0.026 防共面） ---------- */

/** 随指定外墙或屋顶自动同步隐藏的子组（如贴墙高书架、3F 橡木屋架与吊灯）。 */
function wallLinked(parent: THREE.Group, wallName: string): THREE.Group {
  const g = new THREE.Group();
  g.userData.hideWithWall = wallName;
  parent.add(g);
  return g;
}

/** 防闪地毯/花砖垫：厚 0.030、底落 y=0、顶在 y=0.030（≥0.026 离楼板顶面，永不触发共面门）。 */
function addRug(
  parent: THREE.Group, mat: THREE.Material,
  x: number, z: number, w: number, d: number,
) {
  const r = box(w, 0.03, d, mat, x, 0.015, z, false);
  r.receiveShadow = true;
  parent.add(r);
}

/** 迷你暖光台灯（黄铜细柱＋暖金自发光灯罩，点亮桌面与床头氛围）。 */
function addTableLamp(
  parent: THREE.Group, fm: FurnMats,
  x: number, yBase: number, z: number, scale = 1,
) {
  const g = new THREE.Group();
  g.position.set(x, yBase, z);
  g.scale.setScalar(scale);
  g.add(cyl(0.06, 0.075, 0.028, fm.brass, 0, 0.014, 0, 10));
  g.add(cyl(0.014, 0.016, 0.19, fm.brass, 0, 0.12, 0, 8));
  const shade = cyl(0.065, 0.11, 0.12, fm.lampGlow, 0, 0.24, 0, 12);
  shade.castShadow = false;
  g.add(shade);
  g.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = false; });
  parent.add(g);
}

/** 法式椭圆雕花餐椅/书椅（奶油木腿＋燕麦麻软垫＋椭圆镂空靠背）。 */
function addMedallionChair(
  parent: THREE.Group, fm: FurnMats,
  x: number, z: number, rotY: number, cushionMat?: THREE.Material,
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const padMat = cushionMat ?? fm.oat;
  // 四条微锥形奶油木腿
  for (const [lx, lz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]] as const) {
    const leg = cyl(0.02, 0.015, 0.42, fm.creamWood, lx, 0.21, lz, 7);
    leg.castShadow = false;
    g.add(leg);
  }
  // 座框＋圆润软垫
  g.add(box(0.36, 0.045, 0.36, fm.creamWood, 0, 0.43, 0, false));
  g.add(box(0.32, 0.042, 0.32, padMat, 0, 0.474, 0, false));
  // 两侧立柱＋法式椭圆背框＋软包背垫
  for (const sx of [-0.14, 0.14]) {
    g.add(cyl(0.016, 0.016, 0.4, fm.creamWood, sx, 0.64, -0.16, 6));
  }
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 8, 18), fm.creamWood);
  ring.scale.set(1.0, 1.22, 1.0);
  ring.position.set(0, 0.72, -0.16);
  ring.castShadow = false;
  g.add(ring);
  const backPad = cyl(0.115, 0.115, 0.032, padMat, 0, 0.72, -0.16, 14);
  backPad.rotation.x = Math.PI / 2;
  backPad.scale.set(1.0, 1.0, 1.18);
  backPad.castShadow = false;
  g.add(backPad);
  parent.add(g);
}

/** 法式圆润卷臂单人扶手椅（浅燕麦/柔粉暖色，绝不发黑）＋圆润靠枕。 */
function addFrenchArmchair(
  parent: THREE.Group, fm: FurnMats,
  x: number, z: number, rotY: number, bodyMat?: THREE.Material, pillowMat?: THREE.Material,
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const fabric = bodyMat ?? fm.oat;
  const pil = pillowMat ?? fm.blush;
  // 4 根暖橡木小脚
  for (const [lx, lz] of [[-0.26, -0.24], [0.26, -0.24], [-0.26, 0.24], [0.26, 0.24]] as const) {
    g.add(cyl(0.028, 0.02, 0.12, fm.oakDark, lx, 0.06, lz, 7));
  }
  // 底座＋加厚坐垫
  g.add(box(0.68, 0.18, 0.64, fabric, 0, 0.21, 0));
  g.add(box(0.52, 0.11, 0.56, fm.linen, 0, 0.355, 0.04, false));
  // 两侧圆润卷臂（盒＋顶圆柱形成法式 Rolled Arm）
  for (const s of [-1, 1] as const) {
    g.add(box(0.12, 0.28, 0.62, fabric, s * 0.31, 0.41, 0, false));
    const roll = cyl(0.068, 0.068, 0.62, fabric, s * 0.31, 0.55, 0, 10);
    roll.rotation.x = Math.PI / 2;
    roll.castShadow = false;
    g.add(roll);
  }
  // 微倾法式高靠背＋圆润弧顶
  const back = box(0.66, 0.54, 0.14, fabric, 0, 0.57, -0.26);
  back.rotation.x = -0.1;
  g.add(back);
  const crest = cyl(0.072, 0.072, 0.64, fabric, 0, 0.84, -0.29, 10);
  crest.rotation.z = Math.PI / 2;
  crest.castShadow = false;
  g.add(crest);
  // 柔和抱枕
  const pillow = box(0.28, 0.24, 0.09, pil, 0.05, 0.52, -0.12, false);
  pillow.rotation.set(-0.22, 0.12, 0.08);
  g.add(pillow);
  parent.add(g);
}

/** 法式双人卷臂沙发（奶油亚麻软包＋双座垫＋3 个马卡龙暖色抱枕）。 */
function addFrenchSofa(
  parent: THREE.Group, fm: FurnMats,
  x: number, z: number, rotY: number,
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  for (const [lx, lz] of [[-0.66, -0.28], [0.66, -0.28], [-0.66, 0.28], [0.66, 0.28]] as const) {
    g.add(cyl(0.03, 0.022, 0.12, fm.oakDark, lx, 0.06, lz, 7));
  }
  g.add(box(1.52, 0.19, 0.72, fm.linen, 0, 0.215, 0));
  // 双独立坐垫（中间留 0.02 缝更显蓬松立体）
  for (const sx of [-0.31, 0.31]) {
    g.add(box(0.58, 0.12, 0.62, fm.creamWood, sx, 0.37, 0.04, false));
  }
  // 卷臂
  for (const s of [-1, 1] as const) {
    g.add(box(0.14, 0.29, 0.7, fm.linen, s * 0.71, 0.42, 0, false));
    const roll = cyl(0.075, 0.075, 0.7, fm.linen, s * 0.71, 0.565, 0, 10);
    roll.rotation.x = Math.PI / 2;
    roll.castShadow = false;
    g.add(roll);
  }
  // 靠背
  const back = box(1.48, 0.48, 0.15, fm.linen, 0, 0.56, -0.3);
  back.rotation.x = -0.1;
  g.add(back);
  // 3 个暖色抱枕（柔粉、奶油黄、燕麦）
  const pillows: [number, THREE.Material, number][] = [
    [-0.45, fm.blush, 0.14],
    [0.0, fm.butter, -0.05],
    [0.45, fm.oat, -0.15],
  ];
  for (const [px, pmat, rz] of pillows) {
    const p = box(0.28, 0.26, 0.09, pmat, px, 0.55, -0.15, false);
    p.rotation.set(-0.22, 0, rz);
    g.add(p);
  }
  parent.add(g);
}

/** 迷你书架（奶油木框＋暖橡木隔板＋彩色精装书＋编织收纳篮；背板为温润奶油色，永不发暗褐）。 */
function addFrenchBookcase(
  parent: THREE.Group, fm: FurnMats,
  x: number, z: number, rotY: number, w: number, h: number, d: number,
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  // 侧板、顶冠、底踢脚、奶油背板
  for (const s of [-1, 1] as const) {
    g.add(box(0.04, h, d, fm.creamWood, s * (w / 2 - 0.02), h / 2, 0));
  }
  g.add(box(w + 0.06, 0.05, d + 0.04, fm.oak, 0, h + 0.025, 0));
  g.add(box(w, 0.08, d - 0.02, fm.creamWood, 0, 0.04, 0, false));
  g.add(box(w - 0.06, h - 0.08, 0.025, fm.creamWood, 0, h / 2, -d / 2 + 0.015, false));

  // 隔板与错落书本
  const shelves = Math.max(2, Math.floor((h - 0.16) / 0.36));
  const innerW = w - 0.1;
  for (let s = 0; s < shelves; s++) {
    const sy = 0.08 + (s + 0.5) * ((h - 0.14) / shelves);
    if (s > 0) g.add(box(innerW, 0.028, d - 0.04, fm.oak, 0, sy - 0.16, 0.01, false));
    // 每层摆 7~10 本高低错落彩色精装书
    const count = Math.max(5, Math.floor(innerW / 0.1));
    const step = innerW / count;
    for (let i = 0; i < count; i++) {
      if ((s + i) % 5 === 4) continue; // 留自然呼吸空隙
      const bh = 0.17 + ((s * 3 + i * 7) % 4) * 0.024;
      const bw = step * 0.72;
      const bx = -innerW / 2 + (i + 0.5) * step;
      const bmat = fm.books[(s * 2 + i) % fm.books.length]!;
      const book = box(bw, bh, d * 0.62, bmat, bx, sy - 0.145 + bh / 2, 0.02, false);
      if (i === count - 1) book.rotation.z = 0.18;
      g.add(book);
    }
  }
  parent.add(g);
}

/** 法式圆拱栏杆床（奶油白拱形床头＋碎花绗缝被＋折边毯＋双蓬松枕头）。 */
function addFrenchBed(
  parent: THREE.Group, fm: FurnMats,
  x: number, z: number, rotY: number, w = 1.05, len = 1.55,
) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  // 床脚＋床箱
  for (const [lx, lz] of [[-w / 2 + 0.05, -len / 2 + 0.05], [w / 2 - 0.05, -len / 2 + 0.05], [-w / 2 + 0.05, len / 2 - 0.05], [w / 2 - 0.05, len / 2 - 0.05]] as const) {
    g.add(cyl(0.03, 0.024, 0.24, fm.creamWood, lx, 0.12, lz, 8));
  }
  g.add(box(w, 0.16, len, fm.creamWood, 0, 0.28, 0));
  // 床垫＋法式碎花绗缝被＋床尾柔粉针织盖毯
  g.add(box(w - 0.06, 0.13, len - 0.08, fm.linen, 0, 0.425, 0, false));
  g.add(box(w - 0.02, 0.06, len * 0.68, fm.quilt, 0, 0.495, len * 0.12, false));
  g.add(box(w + 0.02, 0.055, len * 0.22, fm.blush, 0, 0.525, len * 0.34, false));
  // 双蓬松枕头
  for (const px of [-w * 0.22, w * 0.22]) {
    const pil = box(w * 0.38, 0.1, 0.26, fm.linen, px, 0.54, -len / 2 + 0.26, false);
    pil.rotation.x = 0.2;
    g.add(pil);
  }
  // 奶油白法式纺锤栏杆床头＋床尾矮栏
  for (const s of [-1, 1] as const) {
    g.add(cyl(0.026, 0.026, 0.88, fm.creamWood, s * (w / 2 - 0.03), 0.56, -len / 2 + 0.03, 8));
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), fm.creamWood);
    finial.position.set(s * (w / 2 - 0.03), 1.02, -len / 2 + 0.03);
    finial.castShadow = false;
    g.add(finial);
    g.add(cyl(0.024, 0.024, 0.48, fm.creamWood, s * (w / 2 - 0.03), 0.36, len / 2 - 0.03, 8));
  }
  g.add(box(w - 0.06, 0.045, 0.04, fm.creamWood, 0, 0.92, -len / 2 + 0.03, false));
  g.add(box(w - 0.06, 0.04, 0.04, fm.creamWood, 0, 0.58, len / 2 - 0.03, false));
  const spindles = 6;
  for (let i = 1; i < spindles; i++) {
    const sx = -w / 2 + 0.06 + (i / spindles) * (w - 0.12);
    g.add(cyl(0.012, 0.012, 0.52, fm.creamWood, sx, 0.66, -len / 2 + 0.03, 6));
    g.add(cyl(0.012, 0.012, 0.22, fm.creamWood, sx, 0.47, len / 2 - 0.03, 6));
  }
  parent.add(g);
}

/** 迷你陶瓷盆栽（陶土盆＋橄榄绿球叶）。 */
function addPottedPlant(
  parent: THREE.Group, fm: FurnMats,
  x: number, yBase: number, z: number, scale = 1,
) {
  const g = new THREE.Group();
  g.position.set(x, yBase, z);
  g.scale.setScalar(scale);
  g.add(cyl(0.085, 0.062, 0.13, fm.terracotta, 0, 0.065, 0, 10));
  for (const [dx, dy, dz, r] of [[0, 0.22, 0, 0.1], [-0.06, 0.18, 0.04, 0.075], [0.06, 0.19, -0.03, 0.078]] as const) {
    const lf = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), fm.olive);
    lf.position.set(dx, dy, dz);
    lf.castShadow = false;
    g.add(lf);
  }
  g.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = false; });
  parent.add(g);
}

/* ---------- 总装三层法式微缩家具 ---------- */

export function buildFurniture(m: Materials): {
  groups: GroupMap;
  extraMaterials: THREE.Material[];
  extraTextures: THREE.Texture[];
} {
  const { fm, extraMaterials, extraTextures } = createFurnMats(m);
  const G: GroupMap = {};

  /* ==================== 1F 家具（厨房 / 餐厅 / 客厅 / 花房 / 茶室） ==================== */
  {
    const g = new THREE.Group();
    g.name = "furniture_1f";
    g.position.y = FLOOR_Y.f1;
    g.userData = { fullH: 2.55, baseY: FLOOR_Y.f1 };
    G.furniture_1f = g;

    /* ---- 1F 厨房（西北 x -3.45~-0.55 × z -2.75~-0.75，参考 IMG_0316 2.JPG） ---- */
    addRug(g, fm.kitchenMat, -1.95, -1.65, 2.55, 1.75);

    // 北侧奶油木橱柜（z=-2.54，避开北窗，含陶瓷农舍水槽＋黄铜鹅颈龙头）
    g.add(box(2.55, 0.72, 0.52, fm.creamWood, -2.02, 0.36, -2.54));
    g.add(box(2.6, 0.055, 0.56, fm.oak, -2.02, 0.748, -2.54));
    // 橱柜门板线脚＋黄铜圆拉手（前凸 0.03 零共面）
    for (let i = 0; i < 4; i++) {
      const dx = -2.96 + i * 0.62;
      g.add(box(0.5, 0.52, 0.026, fm.linen, dx, 0.38, -2.265, false));
      g.add(cyl(0.016, 0.016, 0.025, fm.brass, dx + 0.16, 0.52, -2.24, 8));
    }
    // 白色农舍大水槽＋黄铜弧形水龙头
    g.add(box(0.62, 0.16, 0.44, fm.ceramic, -2.18, 0.76, -2.52, false));
    g.add(cyl(0.014, 0.016, 0.22, fm.brass, -2.18, 0.88, -2.72, 8));
    const spout = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.012, 6, 12, Math.PI), fm.brass);
    spout.position.set(-2.18, 0.98, -2.66);
    spout.rotation.y = Math.PI / 2;
    spout.castShadow = false;
    g.add(spout);

    // 法式奶油复古灶台（x=-1.15, z=-2.50，彻底替换旧版“黑盒子上浮4白盘”）
    g.add(box(0.78, 0.76, 0.56, fm.creamWood, -1.15, 0.38, -2.5));
    g.add(box(0.8, 0.04, 0.58, fm.oakDark, -1.15, 0.78, -2.5, false));
    // 烤箱玻璃窗＋黄铜拉杆
    g.add(box(0.54, 0.32, 0.026, fm.oakDark, -1.15, 0.36, -2.205, false));
    const rail = cyl(0.014, 0.014, 0.58, fm.brass, -1.15, 0.58, -2.18, 8);
    rail.rotation.z = Math.PI / 2;
    rail.castShadow = false;
    g.add(rail);
    // 灶面铜锅＋奶油珐琅水壶
    g.add(cyl(0.11, 0.1, 0.08, fm.copper, -1.32, 0.84, -2.46, 12));
    const panHandle = cyl(0.012, 0.012, 0.16, fm.brass, -1.16, 0.86, -2.42, 6);
    panHandle.rotation.z = Math.PI / 2;
    panHandle.castShadow = false;
    g.add(panHandle);
    g.add(cyl(0.085, 0.1, 0.12, fm.ceramicBlue, -0.96, 0.86, -2.54, 12));

    // 西墙开放式调料罐木架（参考 IMG_0316 2.JPG，随 wall_1f_w 压矮自动隐藏）
    const kitchenWest = wallLinked(g, "wall_1f_w");
    kitchenWest.add(box(0.32, 1.52, 0.92, fm.creamWood, -3.34, 0.76, -1.68));
    for (let s = 0; s < 3; s++) {
      const sy = 0.44 + s * 0.38;
      kitchenWest.add(box(0.28, 0.03, 0.84, fm.oak, -3.28, sy, -1.68, false));
      // 玻璃/陶瓷小罐子
      for (let j = 0; j < 4; j++) {
        const jz = -1.98 + j * 0.2;
        const jmat = j % 2 === 0 ? fm.ceramic : fm.terracotta;
        const jar = cyl(0.048, 0.052, 0.13, jmat, -3.24, sy + 0.08, jz, 10);
        jar.castShadow = false;
        kitchenWest.add(jar);
        const lid = cyl(0.05, 0.05, 0.022, fm.oak, -3.24, sy + 0.155, jz, 10);
        lid.castShadow = false;
        kitchenWest.add(lid);
      }
    }

    // 厨房中央法式木质岛台（参考 IMG_0316 2.JPG：带面包篮、下层编织篮与陶瓷水壶）
    {
      const ix = -1.85, iz = -1.45;
      for (const [lx, lz] of [[-0.44, -0.26], [0.44, -0.26], [-0.44, 0.26], [0.44, 0.26]] as const) {
        g.add(box(0.055, 0.72, 0.055, fm.creamWood, ix + lx, 0.36, iz + lz));
      }
      g.add(box(0.96, 0.14, 0.56, fm.creamWood, ix, 0.65, iz));
      g.add(box(1.06, 0.055, 0.66, fm.oak, ix, 0.75, iz));
      g.add(box(0.9, 0.035, 0.52, fm.oak, ix, 0.22, iz, false)); // 下层隔板
      // 下层两个编织收纳篮
      for (const bx of [-0.22, 0.22]) {
        g.add(box(0.32, 0.18, 0.38, fm.oat, ix + bx, 0.33, iz, false));
      }
      // 岛台面：木砧板＋法棍面包篮＋奶油水壶
      g.add(box(0.32, 0.028, 0.22, fm.oakDark, ix - 0.24, 0.792, iz + 0.04, false));
      const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 7), fm.bread);
      loaf.scale.set(1.35, 0.7, 0.85);
      loaf.position.set(ix - 0.22, 0.84, iz + 0.04);
      loaf.castShadow = false;
      g.add(loaf);
      const basket = cyl(0.14, 0.1, 0.09, fm.oat, ix + 0.2, 0.82, iz - 0.05, 12);
      basket.castShadow = false;
      g.add(basket);
      for (const [dx, dz] of [[-0.04, 0.02], [0.04, -0.02], [0, 0.05]] as const) {
        const bun = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), fm.bread);
        bun.position.set(ix + 0.2 + dx, 0.88, iz - 0.05 + dz);
        bun.castShadow = false;
        g.add(bun);
      }
      const pitcher = cyl(0.045, 0.068, 0.18, fm.ceramic, ix + 0.38, 0.87, iz + 0.14, 10);
      pitcher.castShadow = false;
      g.add(pitcher);
    }

    /* ---- 1F 餐厅（东北 x 1.55~3.40 × z -2.45~-0.15） ---- */
    {
      const tx = 2.48, tz = -1.2;
      addRug(g, fm.rug, tx, tz, 1.75, 1.55);
      // 法式长餐桌（暖橡木桌面＋奶油雕花腿）
      g.add(box(1.24, 0.055, 0.82, fm.oak, tx, 0.73, tz));
      for (const [lx, lz] of [[-0.52, -0.32], [0.52, -0.32], [-0.52, 0.32], [0.52, 0.32]] as const) {
        g.add(cyl(0.032, 0.022, 0.71, fm.creamWood, tx + lx, 0.355, tz + lz, 8));
      }
      // 淡粉桌旗（离桌面 0.028 零共面）＋4 套瓷盘＋中央粉玫瑰花瓶
      g.add(box(1.12, 0.026, 0.24, fm.blush, tx, 0.772, tz, false));
      for (const [px, pz] of [[-0.3, -0.24], [0.3, -0.24], [-0.3, 0.24], [0.3, 0.24]] as const) {
        const plate = cyl(0.095, 0.08, 0.022, fm.ceramic, tx + px, 0.77, tz + pz, 12);
        plate.castShadow = false;
        g.add(plate);
      }
      const vase = cyl(0.042, 0.06, 0.14, fm.ceramicBlue, tx, 0.855, tz, 10);
      vase.castShadow = false;
      g.add(vase);
      for (const [dx, dz] of [[-0.03, 0.02], [0.03, -0.02], [0, 0.03]] as const) {
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 5), fm.blush);
        fl.position.set(tx + dx, 0.95, tz + dz);
        fl.castShadow = false;
        g.add(fl);
      }
      // 4 把法式圆背餐椅
      addMedallionChair(g, fm, tx - 0.32, tz - 0.56, 0, fm.oat);
      addMedallionChair(g, fm, tx + 0.32, tz - 0.56, 0, fm.oat);
      addMedallionChair(g, fm, tx - 0.32, tz + 0.56, Math.PI, fm.oat);
      addMedallionChair(g, fm, tx + 0.32, tz + 0.56, Math.PI, fm.oat);
    }

    /* ---- 1F 客厅（中南 x -0.35~3.25 × z 0.25~2.65） ---- */
    {
      addRug(g, fm.rug, 1.45, 1.35, 2.35, 1.85);
      // 奶油亚麻法式卷臂双人沙发（朝向北侧壁炉，留足小人站立活动空间）
      addFrenchSofa(g, fm, 1.65, 1.78, Math.PI);
      // 浅燕麦法式单人扶手椅＋圆形编织脚凳（绝不发灰发黑）
      addFrenchArmchair(g, fm, 0.28, 1.05, Math.PI * 0.38, fm.oat, fm.blush);
      const pouf = cyl(0.22, 0.24, 0.24, fm.linen, 0.74, 0.12, 1.25, 14);
      pouf.castShadow = false;
      g.add(pouf);
      // 椭圆暖橡木茶几＋陶瓷茶具＋叠放画册
      const cTable = cyl(0.46, 0.44, 0.045, fm.oak, 1.55, 0.38, 0.92, 18);
      cTable.scale.set(1.25, 1, 0.82);
      g.add(cTable);
      for (const [lx, lz] of [[-0.36, -0.2], [0.36, -0.2], [-0.36, 0.2], [0.36, 0.2]] as const) {
        g.add(cyl(0.022, 0.016, 0.36, fm.creamWood, 1.55 + lx, 0.18, 0.92 + lz, 7));
      }
      const tray = cyl(0.16, 0.16, 0.02, fm.creamWood, 1.45, 0.415, 0.92, 14);
      tray.castShadow = false;
      g.add(tray);
      const pot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), fm.ceramic);
      pot.position.set(1.42, 0.48, 0.91);
      pot.castShadow = false;
      g.add(pot);
      g.add(box(0.22, 0.032, 0.16, fm.books[0]!, 1.74, 0.42, 0.92, false));
      g.add(box(0.19, 0.028, 0.14, fm.books[3]!, 1.74, 0.45, 0.92, false));

      // 东墙低矮奶油边柜＋暖光台灯（低矮不挡小人，背板奶油白）
      g.add(box(0.42, 0.62, 1.12, fm.creamWood, 3.24, 0.31, 1.38));
      g.add(box(0.46, 0.045, 1.18, fm.oak, 3.24, 0.642, 1.38));
      addTableLamp(g, fm, 3.24, 0.665, 1.05, 0.95);
      addPottedPlant(g, fm, 3.24, 0.665, 1.68, 0.85);

      // 壁炉暖橙炭火光＋壁炉架金框圆镜与小烛台（wall fireplace at x=-0.6, z=-0.66）
      const embers = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 6), fm.lampGlow);
      embers.scale.set(1.45, 0.55, 0.65);
      embers.position.set(-0.6, 0.14, -0.58);
      embers.castShadow = false;
      g.add(embers);
      addTableLamp(g, fm, -0.92, 1.19, -0.74, 0.72);
      addPottedPlant(g, fm, -0.28, 1.19, -0.74, 0.68);
    }

    /* ---- 1F 西南弧形花房（x -2.6~-1.5 × z 0.9~2.2） ---- */
    {
      const sx = -2.18, sz = 1.58;
      g.add(cyl(0.38, 0.36, 0.04, fm.creamWood, sx, 0.62, sz, 16));
      g.add(cyl(0.045, 0.06, 0.6, fm.creamWood, sx, 0.3, sz, 10));
      addMedallionChair(g, fm, sx - 0.5, sz - 0.22, Math.PI * 0.42, fm.blush);
      addMedallionChair(g, fm, sx + 0.5, sz + 0.22, -Math.PI * 0.58, fm.blush);
      addPottedPlant(g, fm, -3.05, 0, 1.15, 1.15);
      addPottedPlant(g, fm, -1.65, 0, 2.38, 1.05);
    }

    /* ---- 1F 东北茶室（x 0.3~3.3 × z -4.95~-3.15） ---- */
    {
      const cx = 1.8, cz = -4.05;
      addRug(g, fm.rug, cx, cz, 2.2, 1.45);
      // 温润矮茶桌＋抹茶茶具＋4 个蓬松软坐垫
      g.add(box(1.12, 0.05, 0.68, fm.oak, cx, 0.32, cz));
      for (const [lx, lz] of [[-0.46, -0.25], [0.46, -0.25], [-0.46, 0.25], [0.46, 0.25]] as const) {
        g.add(box(0.055, 0.3, 0.055, fm.oakDark, cx + lx, 0.15, cz + lz, false));
      }
      const teaPot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), fm.terracotta);
      teaPot.position.set(cx - 0.12, 0.405, cz);
      teaPot.castShadow = false;
      g.add(teaPot);
      for (const [dx, dz] of [[0.14, -0.1], [0.18, 0.1], [-0.28, 0.14]] as const) {
        const cup = cyl(0.032, 0.025, 0.045, fm.ceramic, cx + dx, 0.37, cz + dz, 8);
        cup.castShadow = false;
        g.add(cup);
      }
      for (const [px, pz, mat] of [
        [cx - 0.32, cz - 0.52, fm.blush],
        [cx + 0.32, cz - 0.52, fm.sage],
        [cx - 0.32, cz + 0.52, fm.butter],
        [cx + 0.32, cz + 0.52, fm.blush],
      ] as const) {
        const cush = cyl(0.22, 0.24, 0.085, mat, px, 0.072, pz, 12);
        cush.castShadow = false;
        g.add(cush);
      }
      // 茶室东墙低矮奶油茶水柜
      g.add(box(0.36, 0.58, 1.15, fm.creamWood, 3.28, 0.29, cz));
      g.add(box(0.4, 0.04, 1.2, fm.oak, 3.28, 0.6, cz));
      addTableLamp(g, fm, 3.28, 0.62, cz - 0.35, 0.85);
    }
  }

  /* ==================== 2F 家具（工作室 / 书房 / 卧室 A / 西南露台） ==================== */
  {
    const g = new THREE.Group();
    g.name = "furniture_2f";
    g.position.y = FLOOR_Y.f2;
    g.userData = { fullH: 2.55, baseY: FLOOR_Y.f2 };
    G.furniture_2f = g;

    /* ---- 2F 工作室（西半区 x -3.45~-0.15 × z -2.75~0.25，对标 IMG_0316 2.JPG 2F 精装！） ---- */
    {
      const sx = -1.85, sz = -1.25;
      addRug(g, fm.rug, sx, sz, 2.65, 2.05);

      // 双面法式大工作桌（参考图核心：奶油雕花桌腿＋蜂蜜橡木桌面＋两台亮屏笔记本＋两盏暖黄铜台灯）
      g.add(box(1.62, 0.06, 0.88, fm.oak, sx, 0.72, sz));
      for (const [lx, lz] of [[-0.72, -0.36], [0.72, -0.36], [-0.72, 0.36], [0.72, 0.36]] as const) {
        g.add(cyl(0.032, 0.022, 0.7, fm.creamWood, sx + lx, 0.35, sz + lz, 8));
      }
      // 2 台银色微缩笔记本（带暖色亮屏）
      for (const [lx, lz, ry] of [[-0.36, -0.14, 0.12], [0.32, 0.14, Math.PI - 0.14]] as const) {
        const lap = new THREE.Group();
        lap.position.set(sx + lx, 0.75, sz + lz);
        lap.rotation.y = ry;
        lap.add(box(0.28, 0.018, 0.2, fm.laptop, 0, 0.009, 0, false));
        const lid = box(0.28, 0.19, 0.016, fm.laptop, 0, 0.1, -0.1, false);
        lid.rotation.x = -0.22;
        lap.add(lid);
        const scr = box(0.24, 0.15, 0.006, fm.screen, 0, 0.1, -0.088, false);
        scr.rotation.x = -0.22;
        lap.add(scr);
        g.add(lap);
      }
      // 两盏暖金台灯＋咖啡杯＋笔记本
      addTableLamp(g, fm, sx - 0.64, 0.75, sz + 0.24, 0.92);
      addTableLamp(g, fm, sx + 0.64, 0.75, sz - 0.24, 0.92);
      g.add(box(0.18, 0.024, 0.24, fm.blush, sx + 0.02, 0.762, sz - 0.2, false));
      g.add(cyl(0.034, 0.028, 0.06, fm.ceramic, sx - 0.04, 0.78, sz + 0.22, 8));

      // 4 把法式圆背工作室椅（南北对称）
      addMedallionChair(g, fm, sx - 0.38, sz - 0.62, 0, fm.oat);
      addMedallionChair(g, fm, sx + 0.38, sz - 0.62, 0, fm.oat);
      addMedallionChair(g, fm, sx - 0.38, sz + 0.62, Math.PI, fm.oat);
      addMedallionChair(g, fm, sx + 0.38, sz + 0.62, Math.PI, fm.oat);

      // 工作室东南角法式休闲阅读单人椅＋针织圆脚凳（参考图 2F 右角）
      addFrenchArmchair(g, fm, -0.52, -0.22, -Math.PI * 0.72, fm.oat, fm.blush);
      const pouf = cyl(0.2, 0.22, 0.22, fm.linen, -0.92, 0.11, -0.45, 14);
      pouf.castShadow = false;
      g.add(pouf);

      // 北墙满墙法式书柜（随 wall_2f_n 压矮/隐藏自动同步隐藏，绝不挡小人视线！）
      const studioNorth = wallLinked(g, "wall_2f_n");
      addFrenchBookcase(studioNorth, fm, -2.55, -2.6, 0, 1.32, 1.92, 0.34);
      addFrenchBookcase(studioNorth, fm, -0.95, -2.6, 0, 1.32, 1.92, 0.34);

      // 西墙灵感软木照片墙（参考 IMG_0316 2.JPG，随 wall_2f_w 压矮自动隐藏）
      const studioWest = wallLinked(g, "wall_2f_w");
      studioWest.add(box(0.035, 0.68, 0.92, fm.oak, -3.48, 1.48, -0.15, false));
      studioWest.add(box(0.02, 0.58, 0.82, fm.cork, -3.455, 1.48, -0.15, false));
      for (const [dy, dz, mat] of [
        [0.14, -0.22, fm.linen], [0.1, 0.12, fm.blush],
        [-0.12, -0.08, fm.butter], [-0.1, 0.22, fm.linen],
      ] as const) {
        studioWest.add(box(0.012, 0.18, 0.16, mat, -3.435, 1.48 + dy, -0.15 + dz, false));
      }
    }

    /* ---- 2F 书房（东北 x 1.50~3.40 × z -2.70~-0.55） ---- */
    {
      const dx = 2.38, dz = -1.78;
      addRug(g, fm.rug, dx, dz, 1.55, 1.45);
      g.add(box(1.02, 0.055, 0.58, fm.oak, dx, 0.72, dz));
      for (const [lx, lz] of [[-0.44, -0.23], [0.44, -0.23], [-0.44, 0.23], [0.44, 0.23]] as const) {
        g.add(cyl(0.026, 0.018, 0.7, fm.creamWood, dx + lx, 0.35, dz + lz, 8));
      }
      addTableLamp(g, fm, dx + 0.34, 0.748, dz - 0.14, 0.88);
      g.add(box(0.24, 0.026, 0.18, fm.linen, dx - 0.12, 0.76, dz + 0.02, false));
      addMedallionChair(g, fm, dx, dz + 0.52, Math.PI, fm.blush);

      // 东墙高书架（随 wall_2f_e 压矮自动隐藏）
      const studyEast = wallLinked(g, "wall_2f_e");
      addFrenchBookcase(studyEast, fm, 3.3, -1.78, -Math.PI / 2, 1.38, 1.92, 0.34);
    }

    /* ---- 2F 卧室 A（东南 x 1.55~3.40 × z 0.05~2.65） ---- */
    {
      addRug(g, fm.rug, 2.52, 1.32, 1.65, 2.0);
      addFrenchBed(g, fm, 2.52, 1.15, 0, 1.12, 1.62);
      // 两侧床头柜＋暖光床头灯
      for (const nx of [1.74, 3.24]) {
        g.add(box(0.36, 0.48, 0.36, fm.creamWood, nx, 0.24, 0.52));
        g.add(box(0.4, 0.036, 0.4, fm.oak, nx, 0.498, 0.52));
        addTableLamp(g, fm, nx, 0.516, 0.52, 0.82);
      }
    }

    /* ---- 2F 西南大露台（x -3.2~-1.4 × z 0.7~2.5） ---- */
    {
      const tx = -2.25, tz = 1.55;
      g.add(cyl(0.38, 0.36, 0.04, fm.creamWood, tx, 0.62, tz, 16));
      g.add(cyl(0.04, 0.055, 0.6, fm.creamWood, tx, 0.3, tz, 10));
      addMedallionChair(g, fm, tx - 0.48, tz - 0.25, Math.PI * 0.4, fm.blush);
      addMedallionChair(g, fm, tx + 0.48, tz + 0.25, -Math.PI * 0.6, fm.blush);
      addPottedPlant(g, fm, -3.15, 0, 0.85, 0.95);
    }
  }

  /* ==================== 3F 阁楼卧室 B（东半区 x 0.35~3.45 × z -2.65~2.65） ==================== */
  {
    const g = new THREE.Group();
    g.name = "furniture_3f";
    g.position.y = FLOOR_Y.f3;
    g.userData = { fullH: 2.43, baseY: FLOOR_Y.f3 };
    G.furniture_3f = g;

    addRug(g, fm.rug, 2.05, 0.0, 1.75, 3.6);

    // 双法式圆拱纺锤床（参考 IMG_0316 2.JPG 3F 温馨双床阁楼，朝西敞开视野看清小人）
    addFrenchBed(g, fm, 2.45, -1.45, -Math.PI / 2, 1.04, 1.56);
    addFrenchBed(g, fm, 2.45, 1.45, -Math.PI / 2, 1.04, 1.56);

    // 居中双人床头柜＋暖光床头灯
    g.add(box(0.42, 0.48, 0.56, fm.creamWood, 3.12, 0.24, 0.0));
    g.add(box(0.46, 0.04, 0.6, fm.oak, 3.12, 0.5, 0.0));
    addTableLamp(g, fm, 3.12, 0.52, -0.14, 0.82);
    addPottedPlant(g, fm, 3.12, 0.52, 0.16, 0.72);

    // 阁楼西侧温馨阅读小角（避开电梯井道 x 0.45~1.35 × z -2.60~-1.35）
    addFrenchArmchair(g, fm, 0.95, 0.75, Math.PI * 0.35, fm.oat, fm.blush);
    const sideT = cyl(0.22, 0.2, 0.036, fm.oak, 1.05, 0.46, 1.55, 14);
    sideT.castShadow = false;
    g.add(sideT);
    g.add(cyl(0.028, 0.035, 0.44, fm.creamWood, 1.05, 0.22, 1.55, 8));
    addTableLamp(g, fm, 1.05, 0.48, 1.55, 0.75);

    // 南山墙下低矮奶油储物软凳（随 wall_3f_s_gable 隐藏）
    const atticSouth = wallLinked(g, "wall_3f_s_gable");
    atticSouth.add(box(1.1, 0.42, 0.38, fm.creamWood, 1.875, 0.21, 2.48));
    atticSouth.add(box(1.12, 0.06, 0.4, fm.blush, 1.875, 0.45, 2.48, false));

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
    // 两盏暖金阁楼吊灯
    for (const pz of [-1.15, 1.15]) {
      const rod = cyl(0.012, 0.012, 0.46, fm.brass, 1.875, 2.02, pz, 6);
      rod.castShadow = false;
      roofLinked.add(rod);
      const lantern = cyl(0.08, 0.1, 0.16, fm.lampGlow, 1.875, 1.72, pz, 8);
      lantern.castShadow = false;
      roofLinked.add(lantern);
      const cap = cyl(0.03, 0.11, 0.05, fm.brass, 1.875, 1.825, pz, 8);
      cap.castShadow = false;
      roofLinked.add(cap);
    }
  }

  return { groups: G, extraMaterials, extraTextures };
}
