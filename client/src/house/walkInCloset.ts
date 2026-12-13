import * as T from "three";
import type { createCollection } from "./collectionPieces";
import { easedSlab } from "./diningDesign";
import { applyTopFinish } from "./tabletopFinishes";
import type { Materials } from "./materials";

type Palette = ReturnType<typeof createCollection>;

/**
 * 2F 东南巴黎精品法式衣帽间布局（x ∈ [1.25, 3.525], z ∈ [-0.25, 2.825]）。
 * 严守东墙窗洞 w2f_e_a2 (z = 0.85..2.05, 窗台 0.80H) 与南阳台门 (x = 1.80..2.90)，
 * 并完整留出四个角色走道节点（closet_south / closet_aisle_w / closet_north / closet_vanity_app）。
 */
export const F2_CLOSET = {
  rug: { x: 2.34, z: 1.15, w: 1.92, d: 2.32 },
  island: {
    x: 2.12, z: 0.90, w: 0.48, d: 0.68, h: 0.56,
    footprint: { x0: 1.84, x1: 2.40, z0: 0.56, z1: 1.56 },
  },
  dressRack: {
    x: 3.31, z: 0.27, w: 1.02, d: 0.40, h: 2.18, turn: -Math.PI / 2,
    footprint: { x0: 3.11, x1: 3.51, z0: -0.24, z1: 0.78 },
  },
  vanity: {
    x: 3.28, z: 1.45, w: 0.96, d: 0.36, h: 0.56, turn: -Math.PI / 2,
    footprint: { x0: 3.10, x1: 3.46, z0: 0.97, z1: 1.93 },
  },
  vanityStool: {
    x: 2.84, z: 1.45, r: 0.155, seatHeight: 0.30,
    approach: { x: 2.66, z: 1.76 },
    facingDeg: 90,
    footprint: { x0: 2.685, x1: 2.995, z0: 1.295, z1: 1.605, radius: 0.155 },
  },
  bagTower: {
    x: 3.31, z: 2.43, w: 0.68, d: 0.38, h: 2.18, turn: -Math.PI / 2,
    footprint: { x0: 3.12, x1: 3.50, z0: 2.09, z1: 2.77 },
  },
  fullMirror: {
    x: 1.52, z: 2.38, rot: Math.PI * 0.84,
    footprint: { x0: 1.30, x1: 1.76, z0: 2.18, z1: 2.60 },
  },
  dressForm: {
    x: 1.52, z: 0.08, r: 0.18,
    footprint: { x0: 1.34, x1: 1.70, z0: -0.10, z1: 0.26, radius: 0.18 },
  },
} as const;

function boxPart(
  w: number, h: number, d: number, mat: T.Material,
  x: number, y: number, z: number, castShadow = false,
): T.Mesh {
  const mesh = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
}

function cylPart(
  rt: number, rb: number, h: number, mat: T.Material,
  x: number, y: number, z: number, seg = 14,
): T.Mesh {
  const mesh = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

/** 拱形壁龛正面门框（带圆拱镂空） */
function archWallFrame(
  outerW: number, outerH: number, archW: number, archSpringY: number,
  depth: number, mat: T.Material,
): T.Mesh {
  const hw = outerW / 2;
  const s = new T.Shape();
  s.moveTo(-hw, 0);
  s.lineTo(hw, 0);
  s.lineTo(hw, outerH);
  s.lineTo(-hw, outerH);
  s.closePath();

  const ar = archW / 2;
  const hole = new T.Path();
  hole.moveTo(-ar, 0.055);
  hole.lineTo(ar, 0.055);
  hole.lineTo(ar, archSpringY);
  hole.absarc(0, archSpringY, ar, 0, Math.PI, false);
  hole.closePath();
  s.holes.push(hole);

  const mesh = new T.Mesh(
    new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 18 }),
    mat,
  );
  mesh.receiveShadow = true;
  return mesh;
}

/** 精致法式手提包（带梯形包身、翻盖、金属锁扣与双提手） */
function luxuryHandbag(
  bodyMat: T.Material, brassMat: T.Material, scale = 1, style: "kelly" | "tote" | "clutch" = "kelly",
): T.Group {
  const g = new T.Group();
  const w = (style === "tote" ? 0.132 : style === "clutch" ? 0.115 : 0.118) * scale;
  const h = (style === "tote" ? 0.096 : style === "clutch" ? 0.064 : 0.086) * scale;
  const d = (style === "clutch" ? 0.044 : 0.058) * scale;

  const body = boxPart(w, h, d, bodyMat, 0, h / 2, 0);
  g.add(body);
  // 翻盖与包扣
  if (style !== "tote") {
    g.add(boxPart(w * 1.03, h * 0.42, d * 1.06, bodyMat, 0, h * 0.74, 0.002 * scale));
    g.add(boxPart(w * 0.86, 0.008 * scale, d * 1.09, brassMat, 0, h * 0.56, 0.002 * scale));
  } else {
    g.add(boxPart(w * 0.92, 0.012 * scale, d * 1.04, brassMat, 0, h * 0.88, 0));
  }
  g.add(boxPart(0.018 * scale, 0.015 * scale, 0.010 * scale, brassMat, 0, h * 0.55, d / 2 + 0.004 * scale));

  if (style !== "clutch") {
    for (const hz of style === "tote" ? [-0.014 * scale, 0.014 * scale] : [0]) {
      const handle = new T.Mesh(
        new T.TorusGeometry(0.028 * scale, 0.0048 * scale, 6, 12, Math.PI),
        style === "tote" ? bodyMat : brassMat,
      );
      handle.position.set(0, h - 0.002 * scale, hz);
      g.add(handle);
    }
  }
  return g;
}

/** 法式丝带圆形礼帽盒 */
function hatBox(
  r: number, h: number, baseMat: T.Material, lidMat: T.Material, ribbonMat: T.Material,
): T.Group {
  const g = new T.Group();
  g.add(cylPart(r, r, h, baseMat, 0, h / 2, 0, 16));
  g.add(cylPart(r * 1.06, r * 1.06, 0.020, lidMat, 0, h + 0.007, 0, 16));
  g.add(cylPart(r * 1.02, r * 1.02, 0.013, ribbonMat, 0, h * 0.54, 0, 16));
  const bow = new T.Mesh(new T.SphereGeometry(0.016, 7, 5), ribbonMat);
  bow.scale.set(1.4, 0.7, 0.7);
  bow.position.set(0, h + 0.022, 0);
  g.add(bow);
  return g;
}

/** 方形缎带礼物盒 */
function giftBox(
  w: number, h: number, d: number, boxMat: T.Material, ribbonMat: T.Material,
): T.Group {
  const g = new T.Group();
  g.add(boxPart(w, h, d, boxMat, 0, h / 2, 0));
  g.add(boxPart(w + 0.008, 0.018, d + 0.008, boxMat, 0, h - 0.006, 0));
  g.add(boxPart(0.015, h + 0.005, d + 0.012, ribbonMat, 0, h / 2, 0));
  g.add(boxPart(w + 0.012, h + 0.005, 0.015, ribbonMat, 0, h / 2, 0));
  const knot = new T.Mesh(new T.SphereGeometry(0.016, 7, 5), ribbonMat);
  knot.scale.set(1.5, 0.65, 1.1);
  knot.position.set(0, h + 0.012, 0);
  g.add(knot);
  return g;
}

/** 一双精致高跟鞋 */
function heelPair(shoeMat: T.Material, soleMat: T.Material, brassMat: T.Material, scale = 1): T.Group {
  const g = new T.Group();
  for (const [i, side] of ([-1, 1] as const).entries()) {
    const s = new T.Group();
    s.position.set(side * 0.044 * scale, 0, i === 1 ? 0.014 * scale : 0);
    s.rotation.y = side * -0.10;
    s.add(boxPart(0.040 * scale, 0.014 * scale, 0.112 * scale, soleMat, 0, 0.008 * scale, 0));
    s.add(boxPart(0.038 * scale, 0.026 * scale, 0.056 * scale, shoeMat, 0, 0.022 * scale, 0.026 * scale));
    s.add(boxPart(0.036 * scale, 0.036 * scale, 0.028 * scale, shoeMat, 0, 0.030 * scale, -0.040 * scale));
    s.add(cylPart(0.005 * scale, 0.0035 * scale, 0.036 * scale, brassMat, 0, 0.018 * scale, -0.046 * scale, 6));
    g.add(s);
  }
  return g;
}

/** 一双高筒白色小皮靴（复刻参考图行李箱长凳上的高筒白靴） */
function kneeHighBoots(bootMat: T.Material, soleMat: T.Material, scale = 1): T.Group {
  const g = new T.Group();
  for (const side of [-1, 1] as const) {
    const b = new T.Group();
    b.position.set(side * 0.048 * scale, 0, side === 1 ? 0.008 * scale : 0);
    b.rotation.y = side * 0.06;
    // 鞋底与鞋头
    b.add(boxPart(0.050 * scale, 0.016 * scale, 0.125 * scale, soleMat, 0, 0.008 * scale, 0.018 * scale));
    b.add(boxPart(0.048 * scale, 0.036 * scale, 0.072 * scale, bootMat, 0, 0.030 * scale, 0.042 * scale));
    // 修长靴筒
    b.add(cylPart(0.031 * scale, 0.025 * scale, 0.215 * scale, bootMat, 0, 0.125 * scale, -0.014 * scale, 12));
    b.add(cylPart(0.033 * scale, 0.032 * scale, 0.014 * scale, bootMat, 0, 0.232 * scale, -0.014 * scale, 12));
    // 粗高跟
    b.add(boxPart(0.028 * scale, 0.038 * scale, 0.030 * scale, soleMat, 0, 0.019 * scale, -0.032 * scale));
    g.add(b);
  }
  return g;
}

function perfumeBottle(
  glassMat: T.Material, liquidMat: T.Material, capMat: T.Material, scale = 1,
): T.Group {
  const g = new T.Group();
  const base = cylPart(0.021 * scale, 0.019 * scale, 0.044 * scale, liquidMat, 0, 0.022 * scale, 0, 10);
  const shell = cylPart(0.025 * scale, 0.023 * scale, 0.049 * scale, glassMat, 0, 0.025 * scale, 0, 10);
  shell.userData.skipVillaPicking = true;
  const neck = cylPart(0.008 * scale, 0.010 * scale, 0.013 * scale, capMat, 0, 0.055 * scale, 0, 8);
  const stopper = new T.Mesh(new T.SphereGeometry(0.012 * scale, 8, 6), capMat);
  stopper.position.y = 0.070 * scale;
  g.add(base, shell, neck, stopper);
  return g;
}

/** 定制莫兰迪灰蓝×奶白法式边框提花地毯纹理 */
function createBoutiqueRugTexture(): T.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const w = 256, h = 320;
  const cv = document.createElement("canvas");
  cv.width = w; cv.height = h;
  const ctx = cv.getContext("2d");
  if (!ctx) return null;

  // 柔和奶白底
  ctx.fillStyle = "#fbf7f0";
  ctx.fillRect(0, 0, w, h);

  // 微妙编织颗粒
  ctx.fillStyle = "rgba(195,180,170,0.07)";
  for (let y = 0; y < h; y += 4) {
    ctx.fillRect(0, y, w, 1);
  }

  // 外框清新薄荷鼠尾草法式花边
  ctx.strokeStyle = "#b7d6c6";
  ctx.lineWidth = 16;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  // 内侧珍珠玫瑰银细滚边
  ctx.strokeStyle = "#e6ced8";
  ctx.lineWidth = 3;
  ctx.strokeRect(27, 27, w - 54, h - 54);

  // 二道柔和粉雾细边
  ctx.strokeStyle = "#f2dae3";
  ctx.lineWidth = 4;
  ctx.strokeRect(35, 35, w - 70, h - 70);

  // 边框小菱形暗花
  ctx.fillStyle = "#f6fbf8";
  for (let x = 22; x < w - 20; x += 18) {
    for (const y of [14, h - 14]) {
      ctx.beginPath();
      ctx.moveTo(x, y - 4); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 4, y);
      ctx.closePath(); ctx.fill();
    }
  }
  for (let y = 26; y < h - 24; y += 18) {
    for (const x of [14, w - 14]) {
      ctx.beginPath();
      ctx.moveTo(x, y - 4); ctx.lineTo(x + 4, y); ctx.lineTo(x, y + 4); ctx.lineTo(x - 4, y);
      ctx.closePath(); ctx.fill();
    }
  }

  // 中心法式椭圆徽章暗纹
  ctx.strokeStyle = "rgba(183,214,198,0.42)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2, 54, 78, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = "rgba(234,205,217,0.52)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(w / 2, h / 2, 42, 62, 0, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new T.CanvasTexture(cv);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export interface WalkInClosetBuild {
  /** 独立摆放家具（定制地毯、阶梯大理石中岛＋行李箱长凳、梳妆凳、穿衣镜、晚礼服人台），不随东墙隐藏。 */
  freeGroup: T.Group;
  /** 贴东墙顶天立地家具（双拱内置挂衣柜、窗下梳妆台、六层灯光包鞋柜），随 wall_2f_e 剖视隐藏。 */
  eastWallGroup: T.Group;
  materials: T.Material[];
}

export function buildWalkInCloset(
  p: Palette,
  m: Materials,
  tabletop?: T.MeshStandardMaterial,
): WalkInClosetBuild {
  const mats: T.Material[] = [];
  const makeMat = (params: T.MeshStandardMaterialParameters) => {
    const mat = new T.MeshStandardMaterial(params);
    mats.push(mat);
    return mat;
  };

  const ivory = p.suiteIvory;
  const cream = p.cream;
  const brass = p.brass;

  // 轻盈清透的巴黎四姐妹高定色系（摒弃沉重黑灰与过饱和暗色）
  const velvetMint = makeMat({ color: 0x92c8ae, roughness: 0.84 });
  const burgundyLeather = makeMat({ color: 0xb45c78, roughness: 0.48, metalness: 0.06 });
  const cognacLeather = makeMat({ color: 0xd49c74, roughness: 0.58 });
  const navySuit = makeMat({ color: 0x7aa8cc, roughness: 0.78 });
  const charcoalGown = makeMat({ color: 0xcab0e2, roughness: 0.72 });
  const pearlCouture = makeMat({ color: 0xfff0f5, roughness: 0.62, emissive: 0xffeef4, emissiveIntensity: 0.05 });
  const blushSilk = makeMat({ color: 0xf8c2d2, roughness: 0.72 });
  const berryDress = makeMat({ color: 0xeb88a8, roughness: 0.76 });
  const powderBlue = makeMat({ color: 0x96cce6, roughness: 0.76 });
  const dustySlate = makeMat({ color: 0x8db8d2, roughness: 0.80 });
  const sageCloth = makeMat({ color: 0x96c9ae, roughness: 0.80 });
  const butterSilk = makeMat({ color: 0xf7d89c, roughness: 0.72 });
  const champagneSilk = makeMat({ color: 0xfff6ec, roughness: 0.68 });
  const warmMarble = makeMat({ color: 0xfffaf2, roughness: 0.24, metalness: 0.05 });
  const marbleVein = makeMat({ color: 0xf2e8e2, roughness: 0.30, metalness: 0.05 });
  const pearlWhite = makeMat({ color: 0xffffff, roughness: 0.24, metalness: 0.10 });
  const oliveFoliage = makeMat({ color: 0x7aa474, roughness: 0.86 });
  const blossomWhite = makeMat({ color: 0xfffdf8, roughness: 0.74 });
  const roseBloom = makeMat({ color: 0xf08eab, roughness: 0.74 });
  const alcoveBack = makeMat({ color: 0xf4ebe0, roughness: 0.88 });
  const shelfGlow = makeMat({
    color: 0xfff3d8, roughness: 0.30,
    emissive: 0xffe4b4, emissiveIntensity: 0.72,
  });
  const mirrorGlass = makeMat({
    color: 0xf0eef6, roughness: 0.08, metalness: 0.76,
    emissive: 0xfff0e4, emissiveIntensity: 0.10,
  });
  const showcaseGlass = makeMat({
    color: 0xfffcf8, roughness: 0.08, metalness: 0.12,
    transparent: true, opacity: 0.24, depthWrite: false,
  });
  const vanityTopMat = tabletop ?? warmMarble;

  const freeGroup = new T.Group();
  freeGroup.name = "f2_walk_in_closet_free";
  const eastWallGroup = new T.Group();
  eastWallGroup.name = "f2_walk_in_closet_east";

  /* ----------------------------------------------------------------------
   * 0. 莫兰迪灰蓝×奶白法式边框提花地毯（复刻参考图精品区地毯）
   * ---------------------------------------------------------------------- */
  {
    const { x, z, w, d } = F2_CLOSET.rug;
    const rugTex = createBoutiqueRugTexture();
    if (rugTex) p.registerTexture(rugTex);
    const rugMat = makeMat({
      color: 0xffffff,
      map: rugTex ?? undefined,
      roughness: 0.94,
    });
    const rug = new T.Mesh(new T.BoxGeometry(w, 0.008, d), rugMat);
    rug.name = "closet_boutique_rug";
    rug.position.set(x, 0.005, z);
    rug.receiveShadow = true;
    rug.castShadow = false;
    freeGroup.add(rug);
  }

  /* ----------------------------------------------------------------------
   * 1. 阶梯大理石首饰中岛 + 复古铆钉皮带行李箱长凳（closet_jewelry_island）
   *    直接呼应参考图中央阶梯石材岛台＋花束＋双层饰品架＋行李箱长凳配酒红包与白长靴
   * ---------------------------------------------------------------------- */
  {
    const { x, z, w, d, h } = F2_CLOSET.island;
    const island = new T.Group();
    island.name = "closet_jewelry_island";
    island.position.set(x, 0, z);

    // 1A. 主大理石展示岛台（奶油金丝大理石体块 + 香槟金踢脚线 + 侧边抽屉嵌线）
    island.add(boxPart(w + 0.02, 0.036, d + 0.02, brass, 0, 0.018, 0));
    island.add(boxPart(w, h - 0.072, d, warmMarble, 0, 0.036 + (h - 0.072) / 2, 0, true));
    // 大理石顶部厚台面与亮金装饰嵌条
    island.add(easedSlab(w + 0.026, d + 0.026, 0.038, 0.016, 0.004, warmMarble, 0, h, 0));
    island.add(boxPart(w + 0.030, 0.010, d + 0.030, brass, 0, h - 0.038, 0));
    // 东西两侧精致抽屉凹框与金把手
    for (const side of [-1, 1]) {
      for (const rowY of [0.16, 0.34]) {
        island.add(boxPart(0.010, 0.145, d - 0.09, marbleVein, side * (w / 2 + 0.003), rowY, 0));
        island.add(boxPart(0.010, 0.010, 0.105, brass, side * (w / 2 + 0.012), rowY, 0));
      }
    }

    // 1B. 南侧低一级阶梯展示石台（局部 z = 0.24..0.44, 高度 0.42H）
    const stepH = 0.42;
    island.add(boxPart(w * 0.96, 0.030, 0.18, brass, 0, 0.015, d / 2 + 0.08));
    island.add(boxPart(w * 0.94, stepH - 0.06, 0.17, marbleVein, 0, 0.030 + (stepH - 0.06) / 2, d / 2 + 0.08));
    island.add(easedSlab(w * 0.98, 0.19, 0.032, 0.012, 0.004, warmMarble, 0, stepH, d / 2 + 0.08));

    // 1C. 岛台顶部华丽陈列：
    // (a) 盛放白玫瑰与淡粉芍药的高脚花瓶花束（参考图视觉焦点）
    const vaseX = -0.05, vaseZ = -0.14;
    island.add(cylPart(0.052, 0.044, 0.115, pearlWhite, vaseX, h + 0.058, vaseZ, 14));
    island.add(cylPart(0.056, 0.054, 0.012, brass, vaseX, h + 0.112, vaseZ, 14));
    for (let i = 0; i < 11; i++) {
      const a = i * 2.39996;
      const r = i === 0 ? 0 : 0.028 + (i % 3) * 0.026;
      const bh = 0.155 + (i % 4) * 0.028;
      const bx = vaseX + Math.cos(a) * r;
      const bz = vaseZ + Math.sin(a) * r;
      // 绿叶衬底
      if (i % 2 === 0) {
        const leaf = new T.Mesh(new T.SphereGeometry(0.028, 7, 5), oliveFoliage);
        leaf.scale.set(1.2, 0.55, 0.85);
        leaf.position.set(vaseX + Math.cos(a + 0.4) * (r + 0.022), h + bh - 0.032, vaseZ + Math.sin(a + 0.4) * (r + 0.022));
        island.add(leaf);
      }
      const bloom = new T.Mesh(
        new T.SphereGeometry(0.024 + (i % 2) * 0.006, 8, 6),
        i % 3 === 0 ? roseBloom : blossomWhite,
      );
      bloom.position.set(bx, h + bh, bz);
      island.add(bloom);
    }

    // (b) 双层香槟金首饰展示架（参考图同款双层圆盘塔）
    const standX = 0.12, standZ = -0.02;
    island.add(cylPart(0.040, 0.048, 0.012, brass, standX, h + 0.006, standZ, 12));
    island.add(cylPart(0.008, 0.009, 0.17, brass, standX, h + 0.09, standZ, 8));
    island.add(cylPart(0.072, 0.068, 0.010, pearlWhite, standX, h + 0.072, standZ, 16));
    island.add(cylPart(0.052, 0.048, 0.010, pearlWhite, standX, h + 0.148, standZ, 16));
    const standTop = new T.Mesh(new T.TorusGeometry(0.014, 0.0035, 6, 12), brass);
    standTop.position.set(standX, h + 0.184, standZ);
    island.add(standTop);
    // 盘上微缩戒指与珍珠手链
    const bracelet = new T.Mesh(new T.TorusGeometry(0.028, 0.005, 6, 12), pearlWhite);
    bracelet.rotation.x = Math.PI / 2;
    bracelet.position.set(standX - 0.02, h + 0.082, standZ + 0.015);
    island.add(bracelet);

    // (c) 雾霾蓝法式精品手提包 + 奶油白托特包 + 翻开的时尚画册 + 水晶香水
    const blueBag = luxuryHandbag(dustySlate, brass, 1.05, "kelly");
    blueBag.position.set(-0.08, h, 0.12);
    blueBag.rotation.y = 0.42;
    island.add(blueBag);

    const creamBag = luxuryHandbag(champagneSilk, brass, 0.95, "tote");
    creamBag.position.set(0.11, h, -0.22);
    creamBag.rotation.y = -0.45;
    island.add(creamBag);

    // 时尚杂志与香水
    const book = boxPart(0.125, 0.016, 0.160, charcoalGown, 0.08, h + 0.008, 0.18);
    book.rotation.y = -0.18;
    island.add(book);
    const page = boxPart(0.110, 0.004, 0.142, pearlWhite, 0.08, h + 0.018, 0.18);
    page.rotation.y = -0.18;
    island.add(page);

    const p1 = perfumeBottle(showcaseGlass, blushSilk, brass, 1.0);
    p1.position.set(-0.14, h, 0.24);
    island.add(p1);

    // 低阶梯台面上的白色高跟鞋与香薰蜡烛
    const stepHeels = heelPair(pearlWhite, marbleVein, brass, 0.92);
    stepHeels.position.set(-0.10, stepH, d / 2 + 0.08);
    stepHeels.rotation.y = 0.35;
    island.add(stepHeels);
    island.add(cylPart(0.024, 0.024, 0.044, burgundyLeather, 0.12, stepH + 0.022, d / 2 + 0.08, 12));

    // 1D. 复古奶白×焦糖皮带行李箱长凳（置于岛台南缘局部 z = 0.54，世界 z = 1.44）
    const trunk = new T.Group();
    trunk.name = "closet_steamer_trunk_bench";
    trunk.position.set(0, 0, d / 2 + 0.21);
    const tw = 0.54, th = 0.25, td = 0.23;
    // 主箱体与微鼓顶盖
    trunk.add(boxPart(tw, th - 0.03, td, champagneSilk, 0, (th - 0.03) / 2 + 0.02, 0, true));
    trunk.add(easedSlab(tw + 0.012, td + 0.012, 0.042, 0.014, 0.004, pearlWhite, 0, th + 0.015, 0));
    // 四角焦糖皮质包角与底部包边
    trunk.add(boxPart(tw + 0.010, 0.024, td + 0.010, cognacLeather, 0, 0.012, 0));
    trunk.add(boxPart(tw + 0.014, 0.016, td + 0.014, cognacLeather, 0, th - 0.018, 0));
    // 三道经典纵贯焦糖皮革束带 + 香槟金搭扣
    for (const sx of [-0.18, 0, 0.18]) {
      trunk.add(boxPart(0.030, th + 0.012, td + 0.018, cognacLeather, sx, th / 2 + 0.004, 0));
      trunk.add(boxPart(0.034, 0.024, 0.010, brass, sx, th * 0.62, td / 2 + 0.012));
      trunk.add(boxPart(0.034, 0.024, 0.010, brass, sx, th * 0.62, -td / 2 - 0.012));
    }
    // 两侧行李箱提手
    for (const sx of [-1, 1]) {
      trunk.add(boxPart(0.014, 0.020, 0.085, cognacLeather, sx * (tw / 2 + 0.008), th * 0.52, 0));
    }
    // 箱顶标志性单品：酒红手提包 + 白色高筒皮靴（参考图点睛之笔）
    const trunkBag = luxuryHandbag(burgundyLeather, brass, 1.12, "kelly");
    trunkBag.position.set(-0.12, th + 0.015, 0.0);
    trunkBag.rotation.y = 0.16;
    trunk.add(trunkBag);

    const boots = kneeHighBoots(pearlWhite, marbleVein, 0.96);
    boots.position.set(0.13, th + 0.015, -0.01);
    boots.rotation.y = -0.18;
    trunk.add(boots);

    island.add(trunk);
    freeGroup.add(island);
  }

  /* ----------------------------------------------------------------------
   * 2. 东墙北段 · 顶天立地双拱法式内置挂衣柜（closet_dress_rack, h = 2.18H）
   *    双层满挂西装、大衣、真丝衬衫与礼服，下层折叠针织衫与礼盒，彻底告别单薄小衣架
   * ---------------------------------------------------------------------- */
  {
    const { x, z, w, d, h, turn } = F2_CLOSET.dressRack;
    const rack = new T.Group();
    rack.name = "closet_dress_rack";
    rack.position.set(x, 0, z);
    rack.rotation.y = turn; // 局部 +Z 朝西进入房间，局部 X 沿墙南北

    // 顶天立地柜体背板、双侧厚雕花护墙柱与顶部阶梯檐口
    rack.add(boxPart(w, h, 0.024, alcoveBack, 0, h / 2, -d / 2 + 0.012));
    for (const sx of [-1, 1]) {
      rack.add(boxPart(0.048, h, d, ivory, sx * (w / 2 - 0.024), h / 2, 0, true));
      // 护墙柱立体装饰线框
      rack.add(boxPart(0.024, h - 0.24, 0.014, marbleVein, sx * (w / 2 - 0.024), h / 2, d / 2 + 0.005));
    }
    // 中间分隔立板，形成左右双拱壁龛（参考图标志性双圆拱衣柜）
    rack.add(boxPart(0.042, h - 0.08, d - 0.02, ivory, 0, (h - 0.08) / 2 + 0.04, -0.005));

    // 底踢脚 + 顶冠阶梯石膏线 + 亮金顶线
    rack.add(boxPart(w + 0.03, 0.060, d + 0.03, ivory, 0, 0.030, 0.01));
    rack.add(easedSlab(w + 0.06, d + 0.06, 0.056, 0.018, 0.004, ivory, 0, h, 0.015));
    rack.add(boxPart(w + 0.05, 0.014, 0.018, brass, 0, h - 0.056, d / 2 + 0.022));

    // 左右双圆拱正面门框（完美包覆两个挂衣拱洞）
    const bayW = (w - 0.138) / 2; // 每拱净宽 ~0.44
    for (const bayIdx of [-1, 1] as const) {
      const bx = bayIdx * (bayW / 2 + 0.021);
      const frame = archWallFrame(bayW + 0.044, h - 0.055, bayW - 0.03, 1.72, 0.026, ivory);
      frame.position.set(bx, 0, d / 2 - 0.022);
      rack.add(frame);

      // 拱洞内部暖光隐形灯带（上下各一，精品店氛围拉满）
      rack.add(boxPart(bayW - 0.06, 0.012, 0.018, shelfGlow, bx, 1.73, -d / 2 + 0.045));
    }

    // 左拱（bayIdx = -1）：双层短款外套＋真丝衬衫满挂区
    const leftX = -(bayW / 2 + 0.021);
    rack.add(boxPart(bayW, 0.022, d - 0.04, ivory, leftX, 0.96, -0.005));
    for (const rodY of [1.66, 0.90]) {
      const rod = cylPart(0.009, 0.009, bayW - 0.02, brass, leftX, rodY, 0.02, 8);
      rod.rotation.z = Math.PI / 2;
      rack.add(rod);
    }
    const upperLeftGarments: readonly [number, T.Material, number][] = [
      [-0.145, navySuit, 0.56],
      [-0.095, dustySlate, 0.54],
      [-0.045, champagneSilk, 0.52],
      [0.005, cognacLeather, 0.56],
      [0.055, blushSilk, 0.52],
      [0.105, berryDress, 0.56],
      [0.150, pearlWhite, 0.50],
    ];
    const lowerLeftGarments: readonly [number, T.Material, number][] = [
      [-0.145, pearlWhite, 0.54],
      [-0.095, champagneSilk, 0.56],
      [-0.045, powderBlue, 0.52],
      [0.005, navySuit, 0.56],
      [0.055, sageCloth, 0.54],
      [0.105, blushSilk, 0.54],
      [0.150, charcoalGown, 0.56],
    ];
    const hangRow = (baseX: number, rodY: number, items: readonly [number, T.Material, number][]) => {
      for (const [dx, mat, len] of items) {
        const hanger = new T.Group();
        hanger.position.set(baseX + dx, rodY, 0.02);
        const hook = new T.Mesh(new T.TorusGeometry(0.012, 0.0026, 4, 8, Math.PI * 1.25), brass);
        hook.position.set(0, -0.005, 0);
        hook.rotation.y = Math.PI / 2;
        hanger.add(hook);
        hanger.add(boxPart(0.012, 0.008, 0.22, brass, 0, -0.036, 0));
        const cloth = boxPart(0.034, len, 0.22, mat, 0, -0.042 - len / 2, 0);
        hanger.add(cloth);
        rack.add(hanger);
      }
    };
    hangRow(leftX, 1.66, upperLeftGarments);
    hangRow(leftX, 0.90, lowerLeftGarments);

    // 右拱（bayIdx = +1）：长款礼服大衣挂区 + 底层叠放毛衣与收纳盒
    const rightX = bayW / 2 + 0.021;
    const rightRod = cylPart(0.009, 0.009, bayW - 0.02, brass, rightX, 1.66, 0.02, 8);
    rightRod.rotation.z = Math.PI / 2;
    rack.add(rightRod);
    const longGowns: readonly [number, T.Material, number][] = [
      [-0.145, blushSilk, 1.06],
      [-0.085, powderBlue, 1.12],
      [-0.025, champagneSilk, 1.08],
      [0.035, berryDress, 1.14],
      [0.095, sageCloth, 1.04],
      [0.148, navySuit, 1.10],
    ];
    for (const [dx, mat, len] of longGowns) {
      const hanger = new T.Group();
      hanger.position.set(rightX + dx, 1.66, 0.02);
      hanger.add(boxPart(0.012, 0.008, 0.22, brass, 0, -0.036, 0));
      const skirt = cylPart(0.032, 0.056, len, mat, 0, -0.042 - len / 2, 0, 8);
      skirt.scale.set(0.60, 1, 2.1);
      hanger.add(skirt);
      rack.add(hanger);
    }
    // 右拱底层层板 + 叠放羊绒衫 + 精品手袋
    rack.add(boxPart(bayW, 0.022, d - 0.04, ivory, rightX, 0.40, -0.005));
    rack.add(easedSlab(0.16, 0.22, 0.044, 0.016, 0.004, pearlWhite, rightX - 0.09, 0.44, 0.01));
    rack.add(easedSlab(0.15, 0.21, 0.042, 0.016, 0.004, blushSilk, rightX - 0.09, 0.484, 0.01));
    rack.add(easedSlab(0.14, 0.20, 0.038, 0.016, 0.004, powderBlue, rightX - 0.09, 0.526, 0.01));
    const cubbyBag = luxuryHandbag(navySuit, brass, 1.0, "tote");
    cubbyBag.position.set(rightX + 0.09, 0.412, 0.02);
    cubbyBag.rotation.y = -0.15;
    rack.add(cubbyBag);
    const lowShoes = heelPair(berryDress, marbleVein, brass, 0.95);
    lowShoes.position.set(rightX, 0.062, 0.04);
    rack.add(lowShoes);
    const lowShoes2 = heelPair(pearlWhite, marbleVein, brass, 0.95);
    lowShoes2.position.set(leftX, 0.062, 0.04);
    rack.add(lowShoes2);

    eastWallGroup.add(rack);
  }

  /* ----------------------------------------------------------------------
   * 3. 东窗下法式梳妆台（closet_vanity_table）& 莓果粉丝绒圆凳（closet_vanity_stool）
   * ---------------------------------------------------------------------- */
  {
    const { x, z, w, d, h, turn } = F2_CLOSET.vanity;
    const vanity = new T.Group();
    vanity.name = "closet_vanity_table";
    vanity.position.set(x, 0, z);
    vanity.rotation.y = turn;

    const top = easedSlab(w, d, 0.032, 0.026, 0.004, vanityTopMat, 0, h, 0);
    if (tabletop) applyTopFinish(top, tabletop, "porcelain");
    vanity.add(top);

    vanity.add(boxPart(w - 0.06, 0.105, d - 0.04, ivory, 0, h - 0.084, 0, true));
    for (const dx of [-0.28, 0, 0.28]) {
      vanity.add(boxPart(0.235, 0.076, 0.012, cream, dx, h - 0.084, d / 2 - 0.016));
      const knob = new T.Mesh(new T.SphereGeometry(0.011, 7, 5), brass);
      knob.position.set(dx, h - 0.084, d / 2 - 0.002);
      vanity.add(knob);
    }

    for (const lx of [-w / 2 + 0.055, w / 2 - 0.055]) {
      for (const lz of [-d / 2 + 0.045, d / 2 - 0.045]) {
        vanity.add(cylPart(0.018, 0.012, h - 0.13, ivory, lx, (h - 0.13) / 2, lz, 10));
        vanity.add(cylPart(0.014, 0.012, 0.032, brass, lx, 0.016, lz, 8));
      }
    }

    // 桌面椭圆梳妆镜（严控在东窗台 0.80H 下缘附近，不挡海景）
    const mirrorStand = new T.Group();
    mirrorStand.position.set(0, h, -0.04);
    mirrorStand.add(cylPart(0.056, 0.066, 0.014, brass, 0, 0.007, 0, 14));
    mirrorStand.add(cylPart(0.010, 0.012, 0.082, brass, 0, 0.048, 0, 8));
    const ovalRim = new T.Mesh(new T.TorusGeometry(0.112, 0.011, 8, 22), brass);
    ovalRim.scale.set(0.84, 1.06, 1);
    ovalRim.position.set(0, 0.180, 0.005);
    mirrorStand.add(ovalRim);
    const ovalPlate = new T.Mesh(new T.CircleGeometry(0.109, 22), mirrorGlass);
    ovalPlate.scale.set(0.84, 1.06, 1);
    ovalPlate.position.set(0, 0.180, 0.007);
    mirrorStand.add(ovalPlate);
    const ovalBack = new T.Mesh(new T.CircleGeometry(0.111, 22), ivory);
    ovalBack.scale.set(0.84, 1.06, 1);
    ovalBack.rotation.y = Math.PI;
    ovalBack.position.set(0, 0.180, -0.002);
    mirrorStand.add(ovalBack);
    vanity.add(mirrorStand);

    // 奶白暖光球灯 + 香水刷筒
    const lampX = -0.34, lampZ = -0.02;
    vanity.add(cylPart(0.036, 0.044, 0.016, brass, lampX, h + 0.008, lampZ, 12));
    vanity.add(cylPart(0.008, 0.009, 0.11, brass, lampX, h + 0.068, lampZ, 8));
    const globe = new T.Mesh(new T.SphereGeometry(0.052, 12, 10), m.lampWarm);
    globe.position.set(lampX, h + 0.145, lampZ);
    vanity.add(globe);

    const vp = perfumeBottle(showcaseGlass, blushSilk, brass, 0.95);
    vp.position.set(0.24, h, -0.01);
    vanity.add(vp);
    vanity.add(cylPart(0.028, 0.024, 0.068, berryDress, 0.35, h + 0.034, -0.02, 12));
    for (const [bx, bz, tilt] of [[-0.008, 0.004, 0.18], [0.006, -0.006, -0.15], [0.002, 0.008, 0.08]] as const) {
      const brush = cylPart(0.003, 0.0025, 0.095, brass, 0.35 + bx, h + 0.068, -0.02 + bz, 6);
      brush.rotation.z = tilt;
      vanity.add(brush);
    }
    vanity.add(cylPart(0.032, 0.032, 0.014, berryDress, -0.18, h + 0.007, 0.06, 12));
    eastWallGroup.add(vanity);

    // 清新薄荷绿丝绒拉扣梳妆圆凳（告别过多粉色小凳）
    const st = F2_CLOSET.vanityStool;
    const stool = new T.Group();
    stool.name = "closet_vanity_stool";
    stool.position.set(st.x, 0, st.z);
    for (let i = 0; i < 4; i++) {
      const a = (i + 0.5) * Math.PI / 2;
      stool.add(cylPart(0.013, 0.010, st.seatHeight - 0.07, ivory,
        Math.cos(a) * 0.095, (st.seatHeight - 0.07) / 2, Math.sin(a) * 0.095, 8));
      stool.add(cylPart(0.011, 0.010, 0.025, brass,
        Math.cos(a) * 0.095, 0.0125, Math.sin(a) * 0.095, 8));
    }
    const ring = new T.Mesh(new T.TorusGeometry(0.095, 0.006, 6, 18), brass);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.09;
    stool.add(ring);
    stool.add(cylPart(st.r, st.r * 0.96, 0.084, velvetMint, 0, st.seatHeight - 0.042, 0, 20));
    const piping = new T.Mesh(new T.TorusGeometry(st.r * 0.99, 0.006, 6, 22), brass);
    piping.rotation.x = Math.PI / 2;
    piping.position.y = st.seatHeight - 0.080;
    stool.add(piping);
    const tuft = new T.Mesh(new T.SphereGeometry(0.016, 8, 6), brass);
    tuft.scale.set(1, 0.45, 1);
    tuft.position.y = st.seatHeight + 0.002;
    stool.add(tuft);
    freeGroup.add(stool);
  }

  /* ----------------------------------------------------------------------
   * 4. 东南角 · 顶天立地六层灯光高定手袋与鞋履展示柜（closet_bag_tower, h = 2.18H）
   *    双列 6 层精品格子＋柔和层板灯带，摆满焦糖/酒红/奶油/雾蓝名包、礼盒、首饰颈模与高跟鞋
   * ---------------------------------------------------------------------- */
  {
    const { x, z, w, d, h, turn } = F2_CLOSET.bagTower;
    const tower = new T.Group();
    tower.name = "closet_bag_tower";
    tower.position.set(x, 0, z);
    tower.rotation.y = turn;

    // 柜体背板、双侧壁柱、中隔板与顶冠檐口
    tower.add(boxPart(w, h, 0.024, alcoveBack, 0, h / 2, -d / 2 + 0.012));
    for (const sx of [-1, 1]) {
      tower.add(boxPart(0.042, h, d, ivory, sx * (w / 2 - 0.021), h / 2, 0, true));
      tower.add(boxPart(0.020, h - 0.16, 0.014, marbleVein, sx * (w / 2 - 0.021), h / 2, d / 2 + 0.005));
    }
    tower.add(boxPart(0.026, h - 0.10, d - 0.03, ivory, 0, h / 2, -0.005));
    tower.add(boxPart(w + 0.028, 0.056, d + 0.028, ivory, 0, 0.028, 0.008));
    tower.add(easedSlab(w + 0.056, d + 0.056, 0.054, 0.018, 0.004, ivory, 0, h, 0.014));
    tower.add(boxPart(w + 0.046, 0.014, 0.018, brass, 0, h - 0.054, d / 2 + 0.020));

    // 6 层精品展示隔板 + 每层暖光隐藏灯带
    const shelfYs = [0.06, 0.40, 0.74, 1.08, 1.42, 1.76];
    const colL = -(w - 0.11) / 4;
    const colR = (w - 0.11) / 4;
    for (const sy of shelfYs) {
      tower.add(boxPart(w - 0.084, 0.020, d - 0.032, ivory, 0, sy, 0.004));
      tower.add(boxPart(w - 0.084, 0.009, 0.012, brass, 0, sy, d / 2 - 0.008));
      if (sy > 0.1) {
        tower.add(boxPart(w - 0.10, 0.009, 0.016, shelfGlow, 0, sy - 0.015, -d / 2 + 0.045));
      }
    }
    tower.add(boxPart(w - 0.10, 0.010, 0.016, shelfGlow, 0, h - 0.065, -d / 2 + 0.045));

    // 第 6 层（顶层 y = 1.77）：焦糖凯莉包 + 丝带礼盒
    const bTopR = luxuryHandbag(cognacLeather, brass, 1.18, "kelly");
    bTopR.position.set(colR, 1.772, 0.02); bTopR.rotation.y = -0.18;
    const gTopL = giftBox(0.14, 0.085, 0.12, champagneSilk, brass);
    gTopL.position.set(colL, 1.772, 0.01);
    tower.add(bTopR, gTopL);

    // 第 5 层（y = 1.43）：珍珠白手袋 + 雾蓝手提包 + 迷你花瓶
    const b5L = luxuryHandbag(blushSilk, brass, 1.10, "kelly");
    b5L.position.set(colL, 1.432, 0.02); b5L.rotation.y = 0.22;
    const b5R = luxuryHandbag(champagneSilk, brass, 1.12, "tote");
    b5R.position.set(colR - 0.02, 1.432, 0.02); b5R.rotation.y = -0.16;
    tower.add(b5L, b5R);

    // 第 4 层（y = 1.09）：圆帽盒 + 水晶香水阵
    const hb4 = hatBox(0.082, 0.088, pearlWhite, blushSilk, brass);
    hb4.position.set(colR, 1.092, 0.01);
    const pf4a = perfumeBottle(showcaseGlass, berryDress, brass, 1.0);
    pf4a.position.set(colL - 0.045, 1.092, 0.02);
    const pf4b = perfumeBottle(showcaseGlass, powderBlue, pearlWhite, 0.90);
    pf4b.position.set(colL + 0.035, 1.092, 0.02);
    tower.add(hb4, pf4a, pf4b);

    // 第 3 层（y = 0.75）：天鹅绒项链展示胸像 + 莓果粉手包
    const bust = new T.Group();
    bust.position.set(colL, 0.752, 0.02);
    bust.add(cylPart(0.036, 0.044, 0.016, brass, 0, 0.008, 0, 10));
    bust.add(cylPart(0.032, 0.052, 0.115, charcoalGown, 0, 0.072, 0, 10));
    const neckPearl = new T.Mesh(new T.TorusGeometry(0.032, 0.005, 5, 12), pearlWhite);
    neckPearl.rotation.x = Math.PI / 2 + 0.35;
    neckPearl.position.set(0, 0.098, 0.014);
    bust.add(neckPearl);
    const b3R = luxuryHandbag(berryDress, brass, 1.05, "clutch");
    b3R.position.set(colR, 0.752, 0.02); b3R.rotation.y = -0.20;
    tower.add(bust, b3R);

    // 第 2 层（y = 0.41）：大号精品购物袋 + 黑色高跟鞋
    const shopBag = luxuryHandbag(pearlWhite, charcoalGown, 1.24, "tote");
    shopBag.position.set(colL, 0.412, 0.02); shopBag.rotation.y = 0.12;
    const heels2 = heelPair(charcoalGown, cognacLeather, brass, 1.0);
    heels2.position.set(colR, 0.412, 0.02);
    tower.add(shopBag, heels2);

    // 第 1 层（底层 y = 0.07）：酒红托特包 + 莓果高跟鞋
    const heels1 = heelPair(burgundyLeather, marbleVein, brass, 1.0);
    heels1.position.set(colL, 0.072, 0.03);
    const b1R = luxuryHandbag(burgundyLeather, brass, 1.15, "tote");
    b1R.position.set(colR, 0.072, 0.02); b1R.rotation.y = -0.14;
    tower.add(heels1, b1R);

    eastWallGroup.add(tower);
  }

  /* ----------------------------------------------------------------------
   * 5. 西南角 · 低矮通透的试鞋小圆墩＋法式丝带帽盒叠堆＋白山茶盆栽（移除遮挡视角的大落地镜）
   * ---------------------------------------------------------------------- */
  {
    const { x, z, rot } = F2_CLOSET.fullMirror;
    const corner = new T.Group();
    corner.name = "closet_full_mirror";
    corner.position.set(x, 0, z);
    corner.rotation.y = rot;

    // 低矮柔和丁香紫拉扣试衣圆墩（与薄荷绿梳妆凳、奶油杏大厅圆墩形成多彩马卡龙混搭）
    corner.add(cylPart(0.145, 0.132, 0.026, brass, -0.02, 0.013, 0.02, 18));
    corner.add(cylPart(0.162, 0.156, 0.215, charcoalGown, -0.02, 0.134, 0.02, 20));
    const poufCap = new T.Mesh(new T.SphereGeometry(0.160, 18, 10), charcoalGown);
    poufCap.scale.set(1, 0.26, 1);
    poufCap.position.set(-0.02, 0.240, 0.02);
    corner.add(poufCap);
    const poufPiping = new T.Mesh(new T.TorusGeometry(0.160, 0.006, 6, 22), pearlWhite);
    poufPiping.rotation.x = Math.PI / 2;
    poufPiping.position.set(-0.02, 0.236, 0.02);
    corner.add(poufPiping);

    // 错落法式帽盒叠堆（奶油白、晴空蓝、淡丁香，代表四姐妹收藏）
    const hb1 = hatBox(0.092, 0.088, butterSilk, pearlWhite, brass);
    hb1.position.set(0.19, 0, -0.10);
    const hb2 = hatBox(0.072, 0.072, powderBlue, pearlWhite, brass);
    hb2.position.set(0.19, 0.092, -0.10);
    const hb3 = hatBox(0.056, 0.058, charcoalGown, pearlWhite, blushSilk);
    hb3.position.set(0.19, 0.168, -0.10);
    corner.add(hb1, hb2, hb3);

    // 旁侧白色竖棱陶瓷盆栽（小橄榄与白山茶，点亮西南角）
    const pot = new T.Group();
    pot.position.set(0.28, 0, 0.08);
    pot.add(cylPart(0.088, 0.068, 0.135, pearlWhite, 0, 0.068, 0, 14));
    pot.add(cylPart(0.092, 0.088, 0.012, brass, 0, 0.135, 0, 14));
    pot.add(cylPart(0.011, 0.014, 0.28, cognacLeather, 0, 0.25, 0, 7));
    for (let i = 0; i < 8; i++) {
      const a = i * 2.39996;
      const rr = i === 0 ? 0 : 0.040 + (i % 3) * 0.020;
      const ly = 0.36 + (i % 4) * 0.042;
      const tuft = new T.Mesh(new T.SphereGeometry(0.038 + (i % 2) * 0.010, 7, 5), i % 3 === 0 ? blossomWhite : oliveFoliage);
      tuft.position.set(Math.cos(a) * rr, ly, Math.sin(a) * rr);
      pot.add(tuft);
    }
    corner.add(pot);

    freeGroup.add(corner);
  }

  /* ----------------------------------------------------------------------
   * 6. 高定珍珠白×浅蔷薇法式薄纱晚礼服人台 + 堆叠缎带礼盒 + 白色高跟鞋（closet_dress_form）
   * ---------------------------------------------------------------------- */
  {
    const { x, z } = F2_CLOSET.dressForm;
    const form = new T.Group();
    form.name = "closet_dress_form";
    form.position.set(x, 0, z);

    // 珍珠玫瑰银底盘与立柱
    form.add(cylPart(0.11, 0.125, 0.016, brass, 0, 0.008, 0, 16));
    form.add(cylPart(0.014, 0.018, 0.56, brass, 0, 0.29, 0, 10));

    // 及地法式珍珠白高定纱裙（通透柔和，不再是沉重黑剪影）
    const gownProfile: [number, number][] = [
      [0.175, 0.012],
      [0.155, 0.095],
      [0.122, 0.26],
      [0.104, 0.44],
      [0.116, 0.58],
      [0.072, 0.76],
      [0.102, 0.90],
      [0.090, 0.99],
      [0.038, 1.05],
      [0.032, 1.11],
      [0.0, 1.12],
    ];
    const gown = new T.Mesh(
      new T.LatheGeometry(gownProfile.map(([r, y]) => new T.Vector2(r, y)), 22),
      pearlCouture,
    );
    gown.scale.set(1.08, 1, 0.86);
    gown.receiveShadow = true;
    gown.castShadow = true;
    form.add(gown);

    // 裙摆柔和浅粉蕾丝镶边 + 纤细珍珠领链 + 浅蔷薇缎带腰封 + 颈顶雕花球
    const hemTrim = new T.Mesh(new T.TorusGeometry(0.168, 0.011, 6, 22), blushSilk);
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.scale.set(1.08, 0.86, 1);
    hemTrim.position.y = 0.024;
    form.add(hemTrim);
    const collar = new T.Mesh(new T.TorusGeometry(0.048, 0.006, 6, 16), pearlWhite);
    collar.rotation.x = Math.PI / 2 + 0.22;
    collar.position.set(0, 1.022, 0.010);
    form.add(collar);
    const waistChain = cylPart(0.076, 0.078, 0.022, blushSilk, 0, 0.765, 0, 16);
    waistChain.scale.set(1.08, 1, 0.86);
    form.add(waistChain);
    const finial = new T.Mesh(new T.SphereGeometry(0.022, 10, 8), brass);
    finial.position.y = 1.14;
    form.add(finial);

    // 人台脚边：错落堆叠的缎带礼物盒 + 一双白色尖头高跟鞋
    const g1 = giftBox(0.15, 0.10, 0.14, blushSilk, berryDress);
    g1.position.set(0.18, 0, -0.04); g1.rotation.y = 0.24;
    const g2 = giftBox(0.115, 0.075, 0.11, pearlWhite, brass);
    g2.position.set(0.19, 0.10, -0.05); g2.rotation.y = -0.18;
    const g3 = giftBox(0.12, 0.07, 0.12, powderBlue, pearlWhite);
    g3.position.set(0.12, 0, 0.11); g3.rotation.y = -0.34;
    const formHeels = heelPair(pearlWhite, marbleVein, brass, 0.94);
    formHeels.position.set(-0.04, 0, 0.18);
    formHeels.rotation.y = 0.42;
    form.add(g1, g2, g3, formHeels);

    freeGroup.add(form);
  }

  return { freeGroup, eastWallGroup, materials: mats };
}
