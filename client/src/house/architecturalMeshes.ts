import * as THREE from "three";
import { markBreathingCurtain } from "./indoorLife";
import type { Materials } from "./materials";
import { studioCasement } from "./westStudio";

/** Construction primitives and opening dressings; finish/lighting lives in materials.ts. */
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
    exteriorDecor?: boolean;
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
  if(opts.exteriorDecor!==false){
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
  if(opts.exteriorDecor!==false && facing!=="n"&&w>=.64){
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
  if (opts.exteriorDecor!==false && opts.curtain) {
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
  dressingGrid = false, exteriorDecor = true,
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
    studioCasement(parent,m,cx,cy,cz,w,h,rise,exteriorDecor);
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
    if(exteriorDecor){
      const outer = new THREE.Shape(), opening = new THREE.Path();
      trace(outer,w+.16,-h/2-.035,h/2+.065);
      trace(opening,w+.028,-h/2-.013,h/2+.013);
      outer.holes.push(opening);
      const casing = new THREE.Mesh(new THREE.ExtrudeGeometry(outer,{depth:.045,bevelEnabled:false,curveSegments:8}),m.windowTrim);
      placeOnWall(casing,cx,cy,cz,facing,.075);
      casing.receiveShadow=true;parent.add(casing);
    }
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
    if(exteriorDecor) addTieBackCurtains(grid,m,cx,cy,cz,w,h,facing,"pink");
  }

}

/** v17 唯一圆窗 C（3F 正面尖顶）：内凹极透清玻璃＋鲜奶油白双层圆窗套＋精致细十字窗格。 */
export function dressRoundWindow(
  parent: THREE.Group, mat: Materials,
  cx: number, cy: number, cz: number, r: number,
  facing: "n" | "s", exteriorDecor = true,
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

  if(exteriorDecor){
    const casing = circleRingMesh(r + 0.11, r - 0.025, 0.05, mat.windowTrim);
    placeOnWall(casing, cx, cy, cz, facing, 0.075);
    parent.add(casing);
    // A narrow champagne reveal reads as an antique oculus without obscuring the glass.
    const reveal=circleRingMesh(r+.046,r+.033,.012,mat.windowTrim);
    placeOnWall(reveal,cx,cy,cz,facing,.125);parent.add(reveal);
  }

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
