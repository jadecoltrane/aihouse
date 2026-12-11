import * as THREE from "three";
import { FLOOR_Y, RIDGE_Y } from "./villaConfig";
import { FURNITURE_COLORS, SEAT_HEIGHTS } from "./furnitureConfig";
import { box, cyl, type Materials } from "./materials";
import type { GroupMap } from "./shell";

/**
 * 阶段三 · 全屋室内软装家具与微缩灯具（furniture.ts）。
 * 美术参考：法式乡村微缩娃娃屋（暖奶油漆木、蜂蜜橡木、燕麦亚麻、淡玫瑰粉、
 * 复古黄铜暖光吊灯与台灯、满墙彩色微缩书架、厨房岛台与瓶罐架、雕花栅栏床）。
 *
 * 防闪守则（docs/specs/04-anti-flicker-rules.md）：
 * - 地毯厚度统一 0.028（顶面距楼板 0.028 ≥ 0.025），贴墙件离墙内皮 ≥ 0.03，
 *   台面小物高度 ≥ 0.028，杜绝同向近共面 z-fighting；
 * - 所有哑光不透明软装材质（roughness ≥ 0.65、metalness=0）在 index.ts 合批时
 *   自动烘进每层单一顶点色桶（vc-s），全屋软装仅新增极少 Draw call；
 * - 小件/软装/植物/灯罩一律 castShadow=false，防阴影 acne 与合批污染。
 */

interface FurnMats {
  cream: THREE.MeshStandardMaterial;
  creamSoft: THREE.MeshStandardMaterial;
  oak: THREE.MeshStandardMaterial;
  walnut: THREE.MeshStandardMaterial;
  linen: THREE.MeshStandardMaterial;
  linenWarm: THREE.MeshStandardMaterial;
  blush: THREE.MeshStandardMaterial;
  dustyPink: THREE.MeshStandardMaterial;
  sage: THREE.MeshStandardMaterial;
  wicker: THREE.MeshStandardMaterial;
  stove: THREE.MeshStandardMaterial;
  laptop: THREE.MeshStandardMaterial;
  screen: THREE.MeshStandardMaterial;
  cork: THREE.MeshStandardMaterial;
  books: THREE.MeshStandardMaterial[];
  all: THREE.Material[];
}

function createFurnMats(): FurnMats {
  const mk = (color: number, roughness = 0.82) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
  const cream = mk(FURNITURE_COLORS.creamPaint, 0.72);
  const creamSoft = mk(FURNITURE_COLORS.creamSoft, 0.68);
  const oak = mk(FURNITURE_COLORS.honeyOak, 0.78);
  const walnut = mk(FURNITURE_COLORS.warmWalnut, 0.8);
  const linen = mk(FURNITURE_COLORS.linenOat, 0.92);
  const linenWarm = mk(FURNITURE_COLORS.linenWarm, 0.92);
  const blush = mk(FURNITURE_COLORS.blushRose, 0.88);
  const dustyPink = mk(FURNITURE_COLORS.dustyPink, 0.86);
  const sage = mk(FURNITURE_COLORS.sageGreen, 0.88);
  const wicker = mk(FURNITURE_COLORS.wickerTan, 0.9);
  const stove = mk(FURNITURE_COLORS.stoveCharcoal, 0.65);
  const laptop = mk(FURNITURE_COLORS.laptopSilver, 0.58);
  const screen = new THREE.MeshStandardMaterial({
    color: FURNITURE_COLORS.screenGlow,
    emissive: 0xd8ecff,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  const cork = mk(FURNITURE_COLORS.corkBoard, 0.92);
  const books = [
    mk(FURNITURE_COLORS.bookNavy, 0.85),
    mk(FURNITURE_COLORS.bookTerracotta, 0.85),
    mk(FURNITURE_COLORS.bookMustard, 0.85),
    mk(FURNITURE_COLORS.bookForest, 0.85),
    mk(FURNITURE_COLORS.bookPlum, 0.85),
    mk(FURNITURE_COLORS.blushRose, 0.85),
    mk(FURNITURE_COLORS.creamPaint, 0.85),
  ];
  const all: THREE.Material[] = [
    cream, creamSoft, oak, walnut, linen, linenWarm, blush, dustyPink,
    sage, wicker, stove, laptop, screen, cork, ...books,
  ];
  return {
    cream, creamSoft, oak, walnut, linen, linenWarm, blush, dustyPink,
    sage, wicker, stove, laptop, screen, cork, books, all,
  };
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

/** 编织地毯（矩形或圆形）：厚 0.028 保证顶面离地板 0.028 ≥ 0.025，零共面闪烁。 */
function addRug(
  g: THREE.Group, mat: THREE.Material,
  x: number, z: number, w: number, d: number, round = false,
) {
  if (round) {
    const r = Math.min(w, d) / 2;
    const rug = cyl(r, r, 0.028, mat, x, 0.014, z, 20);
    rug.castShadow = false;
    g.add(rug);
  } else {
    g.add(box(w, 0.028, d, mat, x, 0.014, z, false));
  }
}

/** 法式圆背雕花椅（Louis XVI 椭圆靠背＋细腿＋亚麻软垫，坐面高 0.34H 对齐 Sit 落点）。 */
function addFrenchChair(
  parent: THREE.Group, fm: FurnMats,
  x: number, z: number, rotY: number,
  seatMat: THREE.Material = fm.linen, frameMat: THREE.Material = fm.cream,
) {
  const ch = new THREE.Group();
  ch.position.set(x, 0, z);
  ch.rotation.y = rotY;
  const sh = SEAT_HEIGHTS.chair; // 0.34
  // 4 条法式细圆腿（高 sh - 0.05 = 0.29）
  const legH = sh - 0.05;
  for (const dx of [-0.15, 0.15]) {
    for (const dz of [-0.15, 0.15]) {
      const leg = cyl(0.018, 0.014, legH, frameMat, dx, legH / 2, dz, 7);
      leg.castShadow = false;
      ch.add(leg);
    }
  }
  // 座框＋饱满软垫（顶面精确在 y = sh = 0.34）
  ch.add(box(0.36, 0.04, 0.36, frameMat, 0, sh - 0.05, 0, false));
  ch.add(box(0.32, 0.036, 0.32, seatMat, 0, sh - 0.018, 0, false));
  // 椭圆雕花靠背（沿 -z 侧，椅子正面朝 +z）
  for (const dx of [-0.15, 0.15]) {
    const post = cyl(0.015, 0.015, 0.32, frameMat, dx, sh + 0.14, -0.155, 6);
    post.castShadow = false;
    ch.add(post);
  }
  const backRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 7, 16), frameMat);
  backRing.scale.set(1.05, 1.28, 0.6);
  backRing.position.set(0, sh + 0.27, -0.155);
  backRing.castShadow = false;
  ch.add(backRing);
  const backPad = cyl(0.12, 0.12, 0.03, seatMat, 0, sh + 0.27, -0.155, 12);
  backPad.rotation.x = Math.PI / 2;
  backPad.scale.set(1.0, 1.0, 1.22);
  backPad.castShadow = false;
  ch.add(backPad);
  parent.add(ch);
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
      const leg = cyl(0.024, 0.018, 0.1, fm.walnut, dx, 0.05, dz, 7);
      leg.castShadow = false;
      g.add(leg);
    }
  }
  // 底座＋厚坐垫（顶面 y = 0.30）
  g.add(box(0.58, 0.12, 0.54, fabricMat, 0, 0.16, 0, false));
  g.add(box(0.46, 0.08, 0.46, fm.linenWarm, 0, 0.26, 0.02, false));
  // 两侧扶手＋翼背耳翼
  for (const s of [-1, 1]) {
    g.add(box(0.1, 0.26, 0.52, fabricMat, s * 0.27, 0.32, 0, false));
    g.add(box(0.07, 0.34, 0.2, fabricMat, s * 0.25, 0.58, -0.15, false));
  }
  // 高靠背
  g.add(box(0.54, 0.56, 0.12, fabricMat, 0, 0.52, -0.22, false));
  // 软抱枕
  const pill = box(0.24, 0.18, 0.08, pillowMat, 0.04, 0.39, -0.1, false);
  pill.rotation.x = -0.22;
  pill.rotation.z = 0.08;
  g.add(pill);
  parent.add(g);
}

/** 针织/藤编圆脚凳（参考 IMG_0316.JPG 2F 单椅前圆蒲团）。 */
function addPouf(parent: THREE.Group, fm: FurnMats, x: number, z: number, mat: THREE.Material = fm.linenWarm) {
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
  // 背板（深木色，营造书架纵深感）＋两侧板＋底踢脚＋顶线脚
  g.add(box(w - 0.04, h - 0.04, 0.03, fm.walnut, 0, h / 2, -d / 2 + 0.015, false));
  for (const s of [-1, 1]) {
    g.add(box(0.036, h, d, fm.oak, s * (w / 2 - 0.018), h / 2, 0, false));
  }
  g.add(box(w, 0.06, d, fm.oak, 0, 0.03, 0, false));
  g.add(box(w + 0.04, 0.05, d + 0.03, fm.oak, 0, h - 0.025, 0.015, false));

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
      g.add(box(bw - 0.004, bh, bd, bMat, curX + bw / 2, sy + 0.015 + bh / 2, 0.01, false));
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
    const hp = cyl(0.022, 0.022, headH, fm.cream, dx, headH / 2, -L / 2 + 0.025, 8);
    hp.castShadow = false;
    g.add(hp);
    const hb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 7, 5), fm.cream);
    hb.position.set(dx, headH + 0.02, -L / 2 + 0.025);
    hb.castShadow = false;
    g.add(hb);
    const fp = cyl(0.02, 0.02, footH, fm.cream, dx, footH / 2, L / 2 - 0.025, 8);
    fp.castShadow = false;
    g.add(fp);
    const fb = new THREE.Mesh(new THREE.SphereGeometry(0.026, 7, 5), fm.cream);
    fb.position.set(dx, footH + 0.018, L / 2 - 0.025);
    fb.castShadow = false;
    g.add(fb);
  }
  // 床头／床尾横梁与竖栅栏（spindle style）
  g.add(box(W - 0.04, 0.04, 0.036, fm.cream, 0, headH - 0.03, -L / 2 + 0.025, false));
  g.add(box(W - 0.04, 0.036, 0.036, fm.cream, 0, footH - 0.03, L / 2 - 0.025, false));
  for (let i = -2; i <= 2; i++) {
    const sx = i * 0.11;
    const hs = cyl(0.01, 0.01, headH - 0.22, fm.cream, sx, 0.18 + (headH - 0.22) / 2, -L / 2 + 0.025, 6);
    hs.castShadow = false;
    g.add(hs);
    const fs = cyl(0.01, 0.01, footH - 0.22, fm.cream, sx, 0.18 + (footH - 0.22) / 2, L / 2 - 0.025, 6);
    fs.castShadow = false;
    g.add(fs);
  }
  // 床架侧板
  g.add(box(W - 0.04, 0.09, L - 0.06, fm.cream, 0, 0.18, 0, false));
  // 蓬松床垫（顶面 y = 0.34）
  g.add(box(W - 0.08, 0.12, L - 0.1, fm.creamSoft, 0, 0.28, 0, false));
  // 铺陈棉被（顶面 y = SEAT_HEIGHTS.bed = 0.36，留出床头枕区）
  g.add(box(W - 0.06, 0.045, L * 0.68, quiltMat, 0, 0.345, 0.1, false));
  // 床尾折搭淡粉/暖色毯（高度 0.032 离棉被顶 0.032 ≥ 0.025，零共面）
  g.add(box(W - 0.04, 0.034, 0.24, throwMat, 0, 0.384, 0.3, false));
  // 双层蓬松枕头
  const p1 = box(0.46, 0.09, 0.18, fm.creamSoft, 0, 0.385, -0.35, false);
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
  parent.add(box(0.32, 0.38, 0.3, fm.cream, x, 0.19, z, false));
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
  const stem = cyl(0.012, 0.012, 0.18, m.gold, x, ySurface + 0.11, z, 6);
  stem.castShadow = false;
  parent.add(stem);
  const shade = cyl(0.045, 0.085, 0.1, m.lampWarm, x, ySurface + 0.22, z, 10);
  shade.castShadow = false;
  parent.add(shade);
}

/** 复古黄铜玻璃暖光吊灯（参考 IMG_0316.JPG 2F/3F 垂挂吊灯）。 */
function addPendantLantern(
  parent: THREE.Group, m: Materials,
  x: number, yCeiling: number, z: number, dropLen = 0.42,
) {
  const rod = cyl(0.01, 0.01, dropLen, m.gold, x, yCeiling - dropLen / 2, z, 6);
  rod.castShadow = false;
  parent.add(rod);
  const lanternY = yCeiling - dropLen - 0.08;
  const cap = cyl(0.025, 0.075, 0.045, m.gold, x, lanternY + 0.095, z, 8);
  cap.castShadow = false;
  parent.add(cap);
  const bulb = cyl(0.062, 0.052, 0.15, m.lampWarm, x, lanternY, z, 8);
  bulb.castShadow = false;
  parent.add(bulb);
  const bot = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 4), m.gold);
  bot.position.set(x, lanternY - 0.09, z);
  bot.castShadow = false;
  parent.add(bot);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), m.halo);
  halo.position.set(x, lanternY, z);
  halo.renderOrder = 9;
  halo.castShadow = false;
  halo.receiveShadow = false;
  parent.add(halo);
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
  lid.add(box(0.21, 0.13, 0.012, fm.screen, 0, 0.08, 0.022, false));
  g.add(lid);
  parent.add(g);
}

/** 室内奶油白陶盆绿植（可选淡粉小花）。 */
function addPottedPlant(
  parent: THREE.Group, fm: FurnMats, m: Materials,
  x: number, yBase: number, z: number, scale = 1, withFlowers = false,
) {
  const g = new THREE.Group();
  g.position.set(x, yBase, z);
  g.scale.setScalar(scale);
  const pot = cyl(0.11, 0.08, 0.18, fm.creamSoft, 0, 0.09, 0, 10);
  pot.castShadow = false;
  g.add(pot);
  const soil = cyl(0.095, 0.095, 0.03, fm.walnut, 0, 0.19, 0, 10);
  soil.castShadow = false;
  g.add(soil);
  const puffs: [number, number, number, number][] = [
    [0, 0.34, 0, 0.13],
    [-0.08, 0.27, 0.05, 0.095],
    [0.08, 0.28, -0.04, 0.1],
    [0.02, 0.26, 0.08, 0.085],
    [-0.05, 0.36, -0.05, 0.09],
  ];
  for (const [px, py, pz, r] of puffs) {
    const lf = new THREE.Mesh(new THREE.SphereGeometry(r, 7, 5), fm.sage);
    lf.position.set(px, py, pz);
    lf.castShadow = false;
    g.add(lf);
  }
  if (withFlowers) {
    for (const [fx, fy, fz] of [[-0.06, 0.42, 0.06], [0.08, 0.39, 0.04], [0.01, 0.46, -0.03]] as const) {
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 4), m.shutterPink);
      fl.position.set(fx, fy, fz);
      fl.castShadow = false;
      g.add(fl);
    }
  }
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
  g.add(box(w - 0.06, h - 0.06, 0.028, artMat, 0, 0, 0.032, false));
  parent.add(g);
}

/* ==================== 主入口：按楼层搭建全部室内软装 ==================== */

export function buildFurniture(m: Materials): { groups: GroupMap; materials: THREE.Material[] } {
  const G: GroupMap = {};
  const fm = createFurnMats();

  /* ========================================================================
   * 1F 软装（furn_1f，baseY = 0.45）：厨房＋客厅＋餐厅＋花房＋茶室
   * ======================================================================== */
  {
    const g = makeFloorGroup(G, "furn_1f", FLOOR_Y.f1);

    /* ---------- 1F 厨房（西北 x -3.525~-0.46, z -2.825~0.44） ---------- */
    // 1. 北墙法式奶油白橱柜（x -3.45~-0.55, z -2.79~-2.25, 高 0.62）
    g.add(box(2.9, 0.56, 0.54, fm.cream, -2.0, 0.28, -2.52, true));
    // 蜂蜜木台面（顶 y = 0.62，与灶台/水槽分段避免共面）
    g.add(box(0.86, 0.06, 0.58, fm.oak, -3.02, 0.59, -2.52, false)); // 左段 x -3.45~-2.59
    g.add(box(0.56, 0.06, 0.58, fm.oak, -1.56, 0.59, -2.52, false)); // 中段 x -1.84~-1.28
    g.add(box(0.27, 0.06, 0.58, fm.oak, -0.685, 0.59, -2.52, false)); // 右段 x -0.82~-0.55
    // 农舍白色陶瓷水槽（x -2.56~-1.86，居中 x=-2.21 正对厨房北窗 w1f_n_kitchen1）
    g.add(box(0.7, 0.08, 0.56, fm.creamSoft, -2.21, 0.6, -2.51, false));
    g.add(box(0.58, 0.03, 0.42, fm.linenWarm, -2.21, 0.655, -2.51, false)); // 槽底微凹视觉
    // 黄铜复古水龙头
    const faucet = cyl(0.014, 0.014, 0.16, m.gold, -2.21, 0.72, -2.72, 6);
    faucet.castShadow = false;
    g.add(faucet);
    const spout = cyl(0.012, 0.012, 0.1, m.gold, -2.21, 0.78, -2.67, 6);
    spout.rotation.x = Math.PI / 2;
    spout.castShadow = false;
    g.add(spout);

    // 黑色复古法式灶台（x -1.28~-0.82，居中 x=-1.05）＋正上方垂直对齐油烟机与两侧吊柜！
    g.add(box(0.46, 0.06, 0.56, fm.stove, -1.05, 0.59, -2.51, false));
    for (const [bx, bz] of [[-1.16, -2.6], [-0.94, -2.6], [-1.16, -2.42], [-0.94, -2.42]] as const) {
      const burner = cyl(0.06, 0.06, 0.03, fm.creamSoft, bx, 0.635, bz, 8);
      burner.castShadow = false;
      g.add(burner);
    }
    // 灶台正上方垂直对齐法式奶油白油烟机（x=-1.05，y 1.38~2.28）
    g.add(box(0.56, 0.16, 0.42, fm.cream, -1.05, 1.46, -2.58, false));
    g.add(box(0.32, 0.68, 0.28, fm.cream, -1.05, 1.88, -2.65, false));
    g.add(box(0.58, 0.036, 0.44, fm.oak, -1.05, 1.36, -2.58, false)); // 油烟机下沿木线脚
    // 油烟机东侧小吊柜（避开北窗 w1f_n_kitchen2 x=-0.95 窗顶 2.62 仅局部装饰，放在西角 x -3.44~-2.75）
    g.add(box(0.66, 0.56, 0.3, fm.cream, -3.11, 1.86, -2.64, false));
    g.add(box(0.68, 0.036, 0.32, fm.oak, -3.11, 2.16, -2.64, false));

    // 2. 法式奶油复古冰箱（贴西墙北段 x -3.49~-2.95, z -2.18~-1.52，避开 z -0.95~-0.05 侧门）
    g.add(box(0.52, 1.46, 0.64, fm.creamSoft, -3.22, 0.73, -1.85, true));
    g.add(box(0.03, 0.03, 0.6, fm.linenWarm, -2.945, 0.96, -1.85, false)); // 上下门缝线
    g.add(box(0.03, 0.22, 0.03, m.gold, -2.935, 1.16, -1.62, false)); // 上门把
    g.add(box(0.03, 0.18, 0.03, m.gold, -2.935, 0.76, -1.62, false)); // 下门把

    // 3. 中央原木法式岛台（IMG_0316.JPG 灵魂！x -2.25~-1.35, z -1.35~-0.75, 高 0.58）
    g.add(box(0.9, 0.06, 0.6, fm.oak, -1.8, 0.55, -1.05, true)); // 厚实蜂蜜木台面
    for (const dx of [-0.4, 0.4]) {
      for (const dz of [-0.25, 0.25]) {
        g.add(box(0.06, 0.52, 0.06, fm.oak, -1.8 + dx, 0.26, -1.05 + dz, false));
      }
    }
    g.add(box(0.82, 0.036, 0.52, fm.oak, -1.8, 0.16, -1.05, false)); // 下层置物格
    // 下层藤编收纳篮 ×2
    g.add(box(0.28, 0.15, 0.34, fm.wicker, -2.02, 0.255, -1.05, false));
    g.add(box(0.28, 0.15, 0.34, fm.wicker, -1.58, 0.255, -1.05, false));
    // 台面面包篮与新鲜法棍面包（IMG_0316.JPG 细节）
    g.add(box(0.26, 0.07, 0.2, fm.wicker, -1.72, 0.615, -1.05, false));
    const bread1 = cyl(0.032, 0.032, 0.22, fm.cork, -1.75, 0.67, -1.05, 8);
    bread1.rotation.z = Math.PI / 2.6;
    bread1.castShadow = false;
    g.add(bread1);
    const bread2 = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), fm.oak);
    bread2.scale.set(1.2, 0.75, 1);
    bread2.position.set(-1.67, 0.665, -1.03);
    bread2.castShadow = false;
    g.add(bread2);
    // 砧板＋小陶碗
    g.add(box(0.22, 0.028, 0.16, fm.walnut, -2.04, 0.594, -1.05, false));

    // 4. 法式瓶罐多层开放储物架（IMG_0316.JPG 标志性细节！贴花房北隔断北侧 x -2.45~-1.45, z 0.14~0.41）
    g.add(box(1.0, 0.04, 0.26, fm.cream, -1.95, 0.02, 0.275, false));
    for (const sx of [-2.43, -1.47]) g.add(box(0.04, 1.15, 0.26, fm.cream, sx, 0.575, 0.275, false));
    for (const sy of [0.34, 0.68, 1.02, 1.15]) {
      g.add(box(0.96, 0.032, 0.25, fm.cream, -1.95, sy, 0.275, false));
    }
    // 隔板上的玻璃罐／调味罐／收纳篮
    for (let row = 0; row < 3; row++) {
      const baseY = [0.356, 0.696, 1.036][row]!;
      for (let i = 0; i < 4; i++) {
        const jx = -2.3 + i * 0.22;
        const jh = 0.11 + ((row + i) % 3) * 0.025;
        const jMat = (row + i) % 3 === 0 ? fm.creamSoft : (row + i) % 3 === 1 ? fm.blush : fm.wicker;
        const jar = cyl(0.042, 0.044, jh, jMat, jx, baseY + jh / 2, 0.27, 8);
        jar.castShadow = false;
        g.add(jar);
        const lid = cyl(0.036, 0.036, 0.028, fm.oak, jx, baseY + jh + 0.014, 0.27, 8);
        lid.castShadow = false;
        g.add(lid);
      }
    }
    // 厨房暖色地毯＋顶挂黄铜小吊灯
    addRug(g, fm.linenWarm, -1.8, -1.75, 1.5, 0.72, false);
    addPendantLantern(g, m, -1.8, 2.43, -1.05, 0.36);

    /* ---------- 1F 客厅与玄关（x -1.1~1.6, z -0.6~2.825） ---------- */
    // 1. 客厅暖米色编织大地毯（铺在沙发与茶几下）
    addRug(g, fm.linenWarm, 0.85, 0.55, 1.72, 1.75, false);
    // 2. 法式奶油亚麻双人沙发（x 0.25~1.55, z 0.72~1.32，面向北侧壁炉，不顶撞主门！）
    {
      const sf = new THREE.Group();
      sf.position.set(0.9, 0, 1.02);
      // 4 条矮木腿
      for (const dx of [-0.56, 0.56]) {
        for (const dz of [-0.24, 0.24]) {
          const leg = cyl(0.024, 0.018, 0.09, fm.walnut, dx, 0.045, dz, 7);
          leg.castShadow = false;
          sf.add(leg);
        }
      }
      // 底座＋双座软垫（顶面 y = SEAT_HEIGHTS.sofa = 0.30）
      sf.add(box(1.26, 0.13, 0.56, fm.linen, 0, 0.155, 0, true));
      for (const dx of [-0.27, 0.27]) {
        sf.add(box(0.52, 0.08, 0.48, fm.creamSoft, dx, 0.26, -0.02, false));
      }
      // 南侧靠背（背对主门，留出 1.58H 完整玄关）＋两侧圆润扶手
      sf.add(box(1.26, 0.46, 0.13, fm.linen, 0, 0.45, 0.23, false));
      for (const s of [-1, 1]) {
        sf.add(box(0.11, 0.3, 0.56, fm.linen, s * 0.59, 0.34, 0, false));
      }
      // 3 个淡粉与鼠尾草绿抱枕
      const c1 = box(0.22, 0.18, 0.08, fm.blush, -0.36, 0.39, 0.1, false);
      c1.rotation.x = 0.2;
      c1.rotation.y = 0.2;
      sf.add(c1);
      const c2 = box(0.22, 0.18, 0.08, fm.sage, 0.36, 0.39, 0.1, false);
      c2.rotation.x = 0.2;
      c2.rotation.y = -0.2;
      sf.add(c2);
      const c3 = box(0.2, 0.16, 0.075, fm.dustyPink, 0, 0.38, 0.11, false);
      c3.rotation.x = 0.22;
      sf.add(c3);
      g.add(sf);
    }
    // 3. 客厅蜂蜜橡木茶几（x 0.45~1.35, z -0.05~0.45, 高 0.30）
    g.add(box(0.88, 0.045, 0.48, fm.oak, 0.9, 0.2775, 0.2, true));
    for (const dx of [-0.38, 0.38]) {
      for (const dz of [-0.19, 0.19]) {
        const leg = cyl(0.018, 0.014, 0.255, fm.cream, 0.9 + dx, 0.1275, 0.2 + dz, 7);
        leg.castShadow = false;
        g.add(leg);
      }
    }
    // 茶几托盘、茶壶、小花瓶与翻开的书
    g.add(box(0.26, 0.028, 0.2, fm.creamSoft, 0.76, 0.314, 0.2, false));
    const tpot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), fm.blush);
    tpot.position.set(0.76, 0.37, 0.2);
    tpot.castShadow = false;
    g.add(tpot);
    const vase = cyl(0.025, 0.038, 0.11, fm.creamSoft, 1.08, 0.355, 0.22, 8);
    vase.castShadow = false;
    g.add(vase);
    const flw = new THREE.Mesh(new THREE.SphereGeometry(0.055, 7, 5), m.shutterPink);
    flw.position.set(1.08, 0.43, 0.22);
    flw.castShadow = false;
    g.add(flw);

    // 4. 壁炉炉火＋壁炉台装饰（配合 shell.ts 已有壁炉 x=-0.6, z=-0.75, 台面 y=1.19）
    g.add(box(0.32, 0.07, 0.12, fm.walnut, -0.6, 0.06, -0.58, false));
    const ember = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), m.lampWarm);
    ember.scale.set(1.3, 0.85, 0.7);
    ember.position.set(-0.6, 0.15, -0.58);
    ember.castShadow = false;
    g.add(ember);
    // 壁炉台复古圆钟＋双烛台
    const clock = cyl(0.085, 0.085, 0.04, m.gold, -0.6, 1.28, -0.74, 12);
    clock.rotation.x = Math.PI / 2;
    clock.castShadow = false;
    g.add(clock);
    for (const dx of [-0.32, 0.32]) {
      const cdl = cyl(0.018, 0.028, 0.12, fm.creamSoft, -0.6 + dx, 1.25, -0.74, 8);
      cdl.castShadow = false;
      g.add(cdl);
    }

    // 5. 玄关小圆地毯＋南墙东侧窄边柜（留出主门 x 0.025~1.075 完整进门缓冲）
    addRug(g, fm.wicker, 0.55, 2.28, 0.82, 0.58, true);
    g.add(box(0.5, 0.56, 0.26, fm.cream, 1.53, 0.28, 2.65, false));
    g.add(box(0.54, 0.034, 0.29, fm.oak, 1.53, 0.577, 2.65, false));
    addDeskLamp(g, m, 1.53, 0.594, 2.65);
    addPendantLantern(g, m, 0.85, 2.43, 0.45, 0.38);

    /* ---------- 1F 餐厅（东侧 x 1.55~3.525, z -1.85~1.65） ---------- */
    // 1. 法式原木长餐桌（x 2.08~3.02, z -0.85~0.55, 高 0.56）
    g.add(box(0.94, 0.05, 1.4, fm.oak, 2.55, 0.535, -0.15, true));
    for (const dx of [-0.4, 0.4]) {
      for (const dz of [-0.62, 0.62]) {
        const leg = cyl(0.024, 0.018, 0.51, fm.cream, 2.55 + dx, 0.255, -0.15 + dz, 8);
        leg.castShadow = false;
        g.add(leg);
      }
    }
    // 桌旗＋双层法式点心架
    g.add(box(0.28, 0.028, 1.18, fm.creamSoft, 2.55, 0.574, -0.15, false));
    const standStem = cyl(0.012, 0.018, 0.22, m.gold, 2.55, 0.69, -0.15, 8);
    standStem.castShadow = false;
    g.add(standStem);
    const tier1 = cyl(0.11, 0.11, 0.028, fm.creamSoft, 2.55, 0.64, -0.15, 12);
    tier1.castShadow = false;
    g.add(tier1);
    const tier2 = cyl(0.075, 0.075, 0.028, fm.creamSoft, 2.55, 0.74, -0.15, 12);
    tier2.castShadow = false;
    g.add(tier2);
    // 4 把法式圆背餐椅（东西各 2 把，背后均留拉开净空）
    addFrenchChair(g, fm, 1.84, -0.45, Math.PI / 2, fm.linen, fm.cream);
    addFrenchChair(g, fm, 1.84, 0.15, Math.PI / 2, fm.linen, fm.cream);
    addFrenchChair(g, fm, 3.26, -0.45, -Math.PI / 2, fm.linen, fm.cream);
    addFrenchChair(g, fm, 3.26, 0.15, -Math.PI / 2, fm.linen, fm.cream);
    // 2. 靠东墙南段法式餐边柜（x 3.12~3.49, z 1.55~2.45, 高 0.58，不挡窗）
    g.add(box(0.36, 0.54, 0.9, fm.cream, 3.31, 0.27, 2.0, false));
    g.add(box(0.39, 0.036, 0.94, fm.oak, 3.31, 0.558, 2.0, false));
    addPottedPlant(g, fm, m, 3.31, 0.576, 1.72, 0.72, true);
    addDeskLamp(g, m, 3.31, 0.576, 2.26);
    addPendantLantern(g, m, 2.55, 2.43, -0.15, 0.36);

    /* ---------- 1F 西南玻璃花房（圆心 (-1.2, 0.5), R=2.38，东口 x=-1.2 畅通） ---------- */
    addRug(g, fm.wicker, -2.18, 1.68, 1.15, 1.15, true);
    addWingbackChair(g, fm, -2.25, 1.65, Math.PI * 0.25, fm.linen, fm.sage);
    // 花房圆茶几（不挡入口）
    const sTblTop = cyl(0.24, 0.24, 0.036, fm.oak, -1.72, 0.42, 2.08, 14);
    sTblTop.castShadow = false;
    g.add(sTblTop);
    const sTblLeg = cyl(0.03, 0.045, 0.4, fm.cream, -1.72, 0.2, 2.08, 8);
    sTblLeg.castShadow = false;
    g.add(sTblLeg);
    // 弧形玻璃内侧错落盆栽群（绝不挡住东口 x=-1.2）
    addPottedPlant(g, fm, m, -3.05, 0, 0.98, 1.18, true);
    addPottedPlant(g, fm, m, -2.85, 0, 1.88, 1.0, true);
    addPottedPlant(g, fm, m, -1.98, 0, 2.52, 0.95, false);
    addPottedPlant(g, fm, m, -2.55, 0, 0.82, 0.78, true);

    /* ---------- 1F 北面茶室（x 0.08~3.52, z -5.07~-2.98，浅奶油木色系，中间通廊畅通） ---------- */
    addRug(g, fm.linen, 0.8, -4.03, 1.25, 1.55, false);
    // 低矮浅奶油木茶桌（x 0.42~1.18, z -4.38~-3.68, 高 0.28）
    g.add(box(0.76, 0.045, 0.7, fm.oak, 0.8, 0.2575, -4.03, true));
    for (const dx of [-0.32, 0.32]) {
      for (const dz of [-0.29, 0.29]) {
        g.add(box(0.055, 0.235, 0.055, fm.oak, 0.8 + dx, 0.1175, -4.03 + dz, false));
      }
    }
    // 瓷茶壶＋茶杯
    const teaPot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), fm.creamSoft);
    teaPot.position.set(0.75, 0.33, -4.03);
    teaPot.castShadow = false;
    g.add(teaPot);
    for (const [cx, cz] of [[0.92, -4.16], [0.92, -3.9]] as const) {
      const cup = cyl(0.028, 0.022, 0.045, fm.blush, cx, 0.303, cz, 8);
      cup.castShadow = false;
      g.add(cup);
    }
    // 2 块茶室软坐垫（高度 0.11H 对齐 cushion 落点）
    for (const [cz, cMat] of [[-4.58, fm.blush], [-3.48, fm.creamSoft]] as const) {
      const cush = cyl(0.22, 0.23, 0.082, cMat, 0.8, 0.069, cz, 14);
      cush.castShadow = false;
      g.add(cush);
    }
    // 东侧浅奶油木矮茶柜（贴东墙 x 3.08~3.48, z -4.55~-3.45，绝不挡南北两门！）
    g.add(box(0.38, 0.6, 1.1, fm.cream, 3.28, 0.3, -4.0, false));
    g.add(box(0.41, 0.036, 1.14, fm.oak, 3.28, 0.618, -4.0, false));
    addPottedPlant(g, fm, m, 3.28, 0.636, -4.32, 0.72, true);
    const teaCaddy = cyl(0.055, 0.055, 0.13, fm.sage, 3.28, 0.7, -3.78, 8);
    teaCaddy.castShadow = false;
    g.add(teaCaddy);
    // 东侧圆蒲团（避开中间南北门通廊 x 1.3~2.5）
    addPouf(g, fm, 2.75, -4.0, fm.linenWarm);
  }

  /* ========================================================================
   * 2F 软装（furn_2f，baseY = 3.00）：4人工作室＋书房＋卧室A＋走廊＋弧形露台
   * ======================================================================== */
  {
    const g = makeFloorGroup(G, "furn_2f", FLOOR_Y.f2);

    /* ---------- 2F 西侧 4 人工作室（IMG_0316.JPG 核心房间！） ---------- */
    // 1. 面对面 2+2 法式工作长桌（x -2.55~-0.75, z -1.55~-0.65, 高 0.56）
    g.add(box(1.8, 0.055, 0.9, fm.oak, -1.65, 0.5325, -1.1, true));
    g.add(box(1.7, 0.07, 0.82, fm.cream, -1.65, 0.47, -1.1, false)); // 法式桌围裙边
    for (const dx of [-0.82, 0.82]) {
      for (const dz of [-0.38, 0.38]) {
        const leg = cyl(0.028, 0.02, 0.48, fm.cream, -1.65 + dx, 0.24, -1.1 + dz, 8);
        leg.castShadow = false;
        g.add(leg);
      }
    }
    // 4 把法式圆背雕花书椅（Work_Desk 4 座）
    addFrenchChair(g, fm, -2.1, -1.82, 0, fm.linen, fm.cream);
    addFrenchChair(g, fm, -1.2, -1.82, 0, fm.linen, fm.cream);
    addFrenchChair(g, fm, -2.1, -0.38, Math.PI, fm.linen, fm.cream);
    addFrenchChair(g, fm, -1.2, -0.38, Math.PI, fm.linen, fm.cream);

    // 桌面 4 台笔记本电脑＋2 盏暖黄铜台灯＋笔筒/笔记本（IMG_0316.JPG 办公氛围！）
    addLaptop(g, fm, -2.1, 0.56, -1.32, Math.PI);
    addLaptop(g, fm, -1.2, 0.56, -1.32, Math.PI);
    addLaptop(g, fm, -2.1, 0.56, -0.88, 0);
    addLaptop(g, fm, -1.2, 0.56, -0.88, 0);
    addDeskLamp(g, m, -2.42, 0.56, -1.1);
    addDeskLamp(g, m, -0.88, 0.56, -1.1);
    // 中央笔筒与文具
    const cup1 = cyl(0.032, 0.028, 0.09, fm.blush, -1.65, 0.605, -1.1, 8);
    cup1.castShadow = false;
    g.add(cup1);
    g.add(box(0.14, 0.028, 0.18, fm.creamSoft, -1.65, 0.574, -0.88, false));

    // 2. 北墙满墙蜂蜜木色书架（避开两扇北窗 w2f_n_tea / w2f_n_studio，窗下配矮书柜）
    addBookcase(g, fm, -3.14, -2.63, 0.68, 2.02, 0.3, 0, 11); // 西北角满墙高书柜
    addBookcase(g, fm, -0.03, -2.63, 0.7, 2.02, 0.3, 0, 23); // 东北段满墙高书柜
    addBookcase(g, fm, -1.6, -2.63, 2.25, 0.56, 0.28, 0, 37); // 窗下连排矮书柜（高 0.56 < 窗台 0.65）

    // 3. 西南角阅读休闲单椅＋针织圆脚凳＋编织圆地毯（还原 IMG_0316.JPG 右下角！）
    addRug(g, fm.wicker, -2.85, -0.18, 1.05, 1.05, true);
    addWingbackChair(g, fm, -3.05, -0.2, Math.PI * 0.3, fm.linen, fm.blush);
    addPouf(g, fm, -2.52, 0.04, fm.creamSoft);

    // 4. 工作室南墙软木灵感板（IMG_0316.JPG 同款！）＋编织收纳篮
    addWallFrame(g, fm, -1.65, 1.38, 0.29, 0.76, 0.52, Math.PI, fm.cork);
    g.add(box(0.28, 0.24, 0.28, fm.wicker, -0.92, 0.12, 0.14, false));
    addPottedPlant(g, fm, m, -3.28, 0, -2.18, 0.82, false);
    addPendantLantern(g, m, -1.65, 2.43, -1.1, 0.38);

    /* ---------- 2F 东北书房／阅读角（x 1.45~3.525, z -2.825~-0.45） ---------- */
    addBookcase(g, fm, 3.32, -2.4, 0.76, 2.02, 0.3, -Math.PI / 2, 51); // 东北满墙高书柜
    addBookcase(g, fm, 3.33, -1.45, 0.96, 0.56, 0.28, -Math.PI / 2, 67); // 东窗下矮书柜
    addRug(g, fm.linenWarm, 2.45, -1.55, 1.15, 1.15, true);
    addWingbackChair(g, fm, 2.48, -1.55, -Math.PI * 0.72, fm.linen, fm.sage);
    addPouf(g, fm, 2.1, -1.25, fm.wicker);
    // 阅读小圆边几＋暖台灯
    const rSide = cyl(0.18, 0.18, 0.034, fm.oak, 2.52, 0.44, -2.25, 12);
    rSide.castShadow = false;
    g.add(rSide);
    const rLeg = cyl(0.025, 0.035, 0.42, fm.cream, 2.52, 0.21, -2.25, 8);
    rLeg.castShadow = false;
    g.add(rLeg);
    addDeskLamp(g, m, 2.52, 0.457, -2.25);

    /* ---------- 2F 东南卧室 A（2 张普通单人床 Life_Sleep，避开移门与南阳台门） ---------- */
    addRug(g, fm.linenWarm, 2.15, 0.96, 0.85, 1.6, false);
    // 床头朝东（rotY = -Math.PI / 2 使 local -Z 指向 +X 东墙）
    addFrenchBed(g, fm, 2.93, 0.4, -Math.PI / 2, fm.linen, fm.blush, false);
    addFrenchBed(g, fm, 2.93, 1.53, -Math.PI / 2, fm.linen, fm.sage, false);
    addNightstand(g, fm, m, 3.3, 0.96, true);
    addWallFrame(g, fm, 1.47, 1.35, 0.75, 0.36, 0.44, Math.PI / 2, fm.blush);
    addPendantLantern(g, m, 2.45, 2.43, 0.96, 0.38);

    /* ---------- 2F 走廊大厅（南墙奶油白小斗柜，避开露台门与卧室移门） ---------- */
    g.add(box(0.78, 0.56, 0.3, fm.cream, 0.35, 0.28, 2.64, false));
    g.add(box(0.82, 0.036, 0.33, fm.oak, 0.35, 0.578, 2.64, false));
    addPottedPlant(g, fm, m, 0.12, 0.596, 2.64, 0.7, true);
    addDeskLamp(g, m, 0.58, 0.596, 2.64);

    /* ---------- 2F 西南弧形露台（户外法式咖啡桌椅，避开 x=-1.2 双开玻璃门） ---------- */
    const bTop = cyl(0.28, 0.28, 0.036, fm.cream, -2.25, 0.52, 1.65, 14);
    bTop.castShadow = false;
    g.add(bTop);
    const bStem = cyl(0.025, 0.04, 0.5, fm.cream, -2.25, 0.25, 1.65, 8);
    bStem.castShadow = false;
    g.add(bStem);
    const bBase = cyl(0.18, 0.2, 0.032, fm.cream, -2.25, 0.016, 1.65, 10);
    bBase.castShadow = false;
    g.add(bBase);
    addFrenchChair(g, fm, -2.72, 1.65, Math.PI / 2, fm.blush, fm.cream);
    addFrenchChair(g, fm, -1.78, 1.65, -Math.PI / 2, fm.blush, fm.cream);
    addPottedPlant(g, fm, m, -3.15, 0, 0.95, 0.85, true);
    addPottedPlant(g, fm, m, -1.65, 0, 2.58, 0.8, true);
  }

  /* ========================================================================
   * 3F 阁楼卧室 B（furn_3f，baseY = 5.55）：对称双床＋矮书柜＋单椅＋双暖光吊灯
   * ======================================================================== */
  {
    const g = makeFloorGroup(G, "furn_3f", FLOOR_Y.f3);
    const ridgeRelY = RIDGE_Y - FLOOR_Y.f3; // 2.43

    // 中央编织长地毯（脊下走廊 x 1.48~2.28）
    addRug(g, fm.linenWarm, 1.875, 0.35, 0.86, 2.55, false);

    // 对称双单人床（床头贴东西膝墙，lowHeadboard=true 保证高 0.58 < 0.67H 膝墙不穿坡顶！）
    addFrenchBed(g, fm, 0.87, 0.6, Math.PI / 2, fm.linen, fm.blush, true); // 西床（床头朝西）
    addFrenchBed(g, fm, 2.93, 0.6, -Math.PI / 2, fm.linen, fm.dustyPink, true); // 东床（床头朝东）

    // 两张床头小柜＋暖黄铜床头灯
    addNightstand(g, fm, m, 0.52, 1.24, true);
    addNightstand(g, fm, m, 3.28, 1.24, true);

    // 东北角低矮书柜＋舒适亚麻阅读单椅（完全避开电梯井道 x 0.43~1.37, z -2.62~-1.33）
    addBookcase(g, fm, 3.3, -1.95, 1.15, 0.6, 0.28, -Math.PI / 2, 83);
    addRug(g, fm.wicker, 2.45, -1.85, 0.92, 0.92, true);
    addWingbackChair(g, fm, 2.48, -1.85, -Math.PI * 0.78, fm.linen, fm.blush);

    // 南山墙圆窗下奶油白小储物长凳（x 1.45~2.30, z 2.42~2.76）
    g.add(box(0.84, 0.34, 0.34, fm.cream, 1.875, 0.17, 2.58, false));
    g.add(box(0.8, 0.045, 0.3, fm.blush, 1.875, 0.3625, 2.58, false));

    // IMG_0316.JPG 3F 标志性屋脊双暖光吊灯（沿屋脊 x=1.875 悬垂）
    addPendantLantern(g, m, 1.875, ridgeRelY - 0.08, -0.75, 0.52);
    addPendantLantern(g, m, 1.875, ridgeRelY - 0.08, 1.15, 0.52);
  }

  return { groups: G, materials: fm.all };
}
